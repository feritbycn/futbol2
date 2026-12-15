import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import * as V34 from '../web-app/src/game/v34';
import { ECO, applyEcoCfg } from '../web-app/src/game/ecoCfg';
import { mkSave } from './simlib';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let now = 1_800_000_000_000; const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm', now: () => now } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
const adm = { 'x-admin-token': 'adm' }; const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const start = () => { const s = mkSave('M-TR-4'); s.money = 100_000; const t0 = 1_000_000; expect(V34.scoutStart(s, { ...V34.DEFAULT_CRIT }, t0).ok).toBe(true); return { s, t0 }; };

describe('Aşama 13: gözlemci reklam hızlandırma', () => {
  it('reklam sonrası KALAN sürenin %50\'si kısalır (ilk anda değil, reklamın doğrulandığı andaki kalan)', () => {
    const { s, t0 } = start(); const j0 = V34.v34(s).scout!; const total = j0.endAt - j0.startAt; const t1 = t0 + 5 * 60_000; const left = j0.endAt - V34.now(s, t1); const r = V34.scoutAdApply(s, 'tx1', t1);
    expect(r.ok).toBe(true); expect(r.before).toBe(left); expect(r.after).toBe(Math.round(left * 0.5)); expect(V34.v34(s).scout!.endAt - V34.now(s, t1)).toBe(r.after); expect(total).toBeGreaterThan(0);
  });
  it('araştırma başına tek hak: ikinci reklam reddedilir; aynı olay yeniden gelirse tekrar uygulanmaz', () => {
    const { s, t0 } = start(); expect(V34.scoutAdApply(s, 'a1', t0 + 1000).ok).toBe(true); const end = V34.v34(s).scout!.endAt;
    expect(V34.scoutAdApply(s, 'a1', t0 + 2000)).toMatchObject({ ok: true, replay: true }); expect(V34.v34(s).scout!.endAt).toBe(end); expect(V34.scoutAdApply(s, 'a2', t0 + 2000)).toMatchObject({ ok: false, err: 'ad_used' });
    expect(V34.scoutAdCheck(s, t0 + 3000).err).toBe('ad_used');
  });
  it('minimum kalan süre, kapalı ayar, aktif araştırma yok → reddedilir ve süre değişmez', () => {
    const { s, t0 } = start(); const j0 = V34.v34(s).scout!; const e0 = j0.endAt; expect(V34.scoutAdApply(s, 'x', j0.endAt - 30_000)).toMatchObject({ ok: false, err: 'too_short' }); expect(j0.endAt).toBe(e0);
    const prev = ECO.obs.adEnabled; try { applyEcoCfg({ obs: { adEnabled: false } }); expect(V34.scoutAdCheck(s, t0).err).toBe('ad_disabled'); } finally { applyEcoCfg({ obs: { adEnabled: prev } }); }
    const s2 = mkSave('M-TR-4'); expect(V34.scoutAdCheck(s2).err).toBe('no_job');
  });
  it('yönetim ayarı yüzdeyi ve hakkı değiştirir (%30, 2 hak)', () => {
    const o = { ...ECO.obs }; try { applyEcoCfg({ obs: { adReducePct: 30, adsPerResearch: 2 } }); const { s, t0 } = start(); const left = V34.v34(s).scout!.endAt - V34.now(s, t0); expect(V34.scoutAdApply(s, 'p1', t0).after).toBe(Math.round(left * 0.7)); expect(V34.scoutAdApply(s, 'p2', t0 + 1000).ok).toBe(true); expect(V34.scoutAdApply(s, 'p3', t0 + 2000).err).toBe('ad_used'); } finally { applyEcoCfg({ obs: o }); }
  });
  it('sunucu: kalan süreyi hesaplar, araştırma başına hak, idempotent olay, günlük sınır, geçersiz girdi, yetki', async () => {
    const u = (await j('POST', '/api/register', { password: 'sifre123' })).d; const h = bearer(u.token); const ms = 10 * 60_000;
    const a = await j('POST', '/api/me/scout/ad', { researchId: 'sc-1', opId: 'op-111111', leftMs: ms }, h); expect(a.d).toMatchObject({ ok: true, dup: false, pct: 50, newLeftMs: ms / 2, cutMs: ms / 2, endAt: now + ms / 2 });
    expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-1', opId: 'op-111111', leftMs: ms }, h)).d.dup).toBe(true); expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-1', opId: 'op-222222', leftMs: ms }, h)).d.error).toBe('ad_used');
    expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-2', opId: 'op-333333', leftMs: 10_000 }, h)).d.error).toBe('too_short'); expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-2', opId: 'op-3', leftMs: -5 }, h)).s).toBe(400); expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-2', opId: 'op-444444', leftMs: ms })).s).toBe(401);
    for (let i = 3; i <= 6; i++) expect((await j('POST', '/api/me/scout/ad', { researchId: `sc-${i}`, opId: `op-9999${i}`, leftMs: ms }, h)).d.ok).toBe(true); expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-9', opId: 'op-999999', leftMs: ms }, h)).d.error).toBe('daily_limit');
    now += 24 * 3600_000; expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-10', opId: 'op-101010', leftMs: ms }, h)).d.ok).toBe(true);
  });
  it('yönetimden kapatılınca sunucu reddeder ve ayar önizlemesi kaydetmez; arayüz kapalı nedenini yazar', async () => {
    const u = (await j('POST', '/api/register', { password: 'sifre123' })).d; await j('PUT', '/admin/eco/cfg', { cfg: { obs: { adEnabled: false } }, reason: 'deneme' }, adm);
    expect((await j('POST', '/api/me/scout/ad', { researchId: 'sc-x', opId: 'op-x-12345', leftMs: 600_000 }, bearer(u.token))).d.error).toBe('ad_disabled'); await j('PUT', '/admin/eco/cfg', { cfg: { obs: { adEnabled: true } }, reason: 'geri' }, adm);
    const ui = rd('web-app/src/screens/v34.tsx'); for (const k of ['Reklam izle: süre', 'ads_unavailable', 'süre değişmedi', 'v34-rg']) expect(ui).toContain(k);
  });
});
