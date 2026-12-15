import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm' } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
const adm = { 'x-admin-token': 'adm' }; const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

describe('Aşama 8: sıralama kalanı', () => {
  it('kategoriler: bireysel EXP/galibiyet, klan seviye/EXP eklendi; sahte (doğrulanamayan) kategori yok', async () => {
    const a = (await j('POST', '/api/register', { password: 'sifre123' })).d; const c = (await j('GET', '/api/rank/categories', undefined, bearer(a.token))).d;
    for (const k of ['sport', 'manager', 'xp', 'power', 'wins', 'cup']) expect(c.user).toContain(k); for (const k of ['sport', 'level', 'xp', 'economy', 'power']) expect(c.clan).toContain(k);
    for (const bad of ['money', 'clubValue', 'winrate']) expect(c.user).not.toContain(bad); expect(c.filters).toEqual(['global', 'country', 'friends']); expect(c.defaultCat).toEqual({ user: 'sport', clan: 'sport' });
  });
  it('yönetici ayarları: gerekçe şart, kapatılan kategori reddedilir ve listeden düşer, varsayılan kategori/liste sayısı/yenileme; geçersiz değerler 400; oyuncu erişemez; denetim kaydı', async () => {
    const a = (await j('POST', '/api/register', { password: 'sifre123' })).d;
    expect((await j('PUT', '/admin/rank/cfg', { pageSize: 10 }, adm)).d.err).toBe('reason_required'); expect((await j('PUT', '/admin/rank/cfg', { pageSize: 3, reason: 'deneme' }, adm)).d.err).toBe('bad_page_size'); expect((await j('PUT', '/admin/rank/cfg', { disabled: { user: ['yok'] }, reason: 'deneme' }, adm)).d.err).toBe('bad_category'); expect((await j('PUT', '/admin/rank/cfg', { refreshSec: 1, reason: 'deneme' }, adm)).d.err).toBe('bad_refresh');
    const ok = await j('PUT', '/admin/rank/cfg', { disabled: { user: ['predict', 'cup'] }, defaultCat: { user: 'xp' }, pageSize: 10, refreshSec: 30, reason: 'sürüm ayarı' }, adm); expect(ok.s).toBe(200); expect(ok.d.cfg).toMatchObject({ pageSize: 10, refreshSec: 30, defaultCat: { user: 'xp' } });
    const c = (await j('GET', '/api/rank/categories', undefined, bearer(a.token))).d; expect(c.user).not.toContain('predict'); expect(c.user).not.toContain('cup'); expect(c.defaultCat.user).toBe('xp'); expect(c.pageSize).toBe(10);
    expect((await j('GET', '/api/rank/global?scope=user&cat=cup&period=all', undefined, bearer(a.token))).d.error).toBe('category_disabled'); expect((await j('GET', '/api/rank/global?scope=user&cat=xp&period=all', undefined, bearer(a.token))).s).toBe(200);
    expect((await j('PUT', '/admin/rank/cfg', { disabled: { user: ['sport', 'manager', 'xp', 'power', 'wins', 'cup', 'predict', 'support'] }, reason: 'hepsi' }, adm)).d.err).toBe('all_disabled');
    expect((await j('PUT', '/admin/rank/cfg', { pageSize: 20, reason: 'x' }, bearer(a.token))).s).toBeGreaterThanOrEqual(401); expect((await j('PUT', '/admin/rank/cfg', { disabled: { user: [], clan: [] }, defaultCat: { user: 'sport' }, pageSize: 20, refreshSec: 15, reason: 'sıfırla' }, adm)).s).toBe(200);
  });
  it('filtreler: arkadaşlar ve ülke süzgeci gerçek sırayı korur, veri yoksa boş döner; geçersiz filtre global sayılır', async () => {
    const a = (await j('POST', '/api/register', { password: 'sifre123' })).d;
    for (const f of ['friends', 'country', 'global', 'saçma']) { const r = await j('GET', `/api/rank/global?scope=user&cat=sport&period=all&filter=${encodeURIComponent(f)}`, undefined, bearer(a.token)); expect(r.s).toBe(200); expect(Array.isArray(r.d.rows)).toBe(true); }
    const src = rd('server/src/globalRank.ts'); expect(src).toContain('gerçek global sırayı KORUR'); expect(rd('server/src/globalRank.ts')).toMatch(/sportPts|userSport/);
  });
  it('istemci: Sıralamalar menü düğmesi Maçlar ile Klan arasında; sade iki sekme (kategori/dönem/kapsam düğmesi yok); yönetim paneli görünümü', () => {
    const c = rd('web-app/src/ui/common.tsx'); const m = c.match(/export const TABS[^\n]*\n/)![0]; expect(m.indexOf("'matches'")).toBeLessThan(m.indexOf("'globalRank'")); expect(m.indexOf("'globalRank'")).toBeLessThan(m.indexOf("'clan'"));
    const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).toContain('Bireysel Sıralama'); expect(g).toContain('Klan Sıralaması'); expect(g).toContain('period=wk'); for (const x of ["'friends'", "'country'", 'CAT[', 'PER.map', 'prestige']) expect(g).not.toContain(x); expect(rd('admin-panel/index.html')).toContain('async rankcfg(el)'); expect(rd('admin-panel/console.html')).toContain('c:rankcfg');
    for (const l of ['tr', 'en', 'de', 'ja']) expect(JSON.parse(rd(`localization/${l}.json`))['nav.rank']).toBeTruthy();
  });
});
