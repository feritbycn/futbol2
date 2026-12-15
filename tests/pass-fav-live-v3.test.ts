import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import * as SP from '../web-app/src/game/seasonPass';
import * as F from '../web-app/src/game/favTeam';
import * as S from '@fi/shared';

const mk = (): any => ({ money: 0, gold: 0, season: 1, username: 'u', players: [], club: { gender: 'm' }, settings: {} });
describe('44 sezon bileti', () => {
  it('XP idempotent + günlük sınır; ödül bir kez; premium sonradan alan eski seviyeleri talep eder; kilitli/premiumsuz reddedilir', () => {
    const s = mk(); const t0 = Date.UTC(2026, 0, 1, 9); expect(SP.addXp(s, 'match_win', 'm1', t0).gained).toBe(30); expect(SP.addXp(s, 'match_win', 'm1', t0).err).toBe('dup');
    for (let i = 0; i < 10; i++) SP.addXp(s, 'achievement', `a${i}`, t0); expect(SP.passOf(s, t0).dayXp['2026-01-01']).toBe(SP.DAILY_XP_CAP);
    const p = SP.passOf(s, t0); p.xp = 300; expect(SP.levelOf(p.xp)).toBe(3); const r1 = SP.claim(s, 1, 'free', t0); expect(r1.ok).toBe(true); expect(SP.claim(s, 1, 'free', t0).err).toBe('claimed'); expect(SP.claim(s, 5, 'free', t0).err).toBe('locked'); expect(SP.claim(s, 2, 'premium', t0).err).toBe('premium_required');
    s.diamonds = 200; expect(SP.buyPremium(s, t0).ok).toBe(true); expect(s.diamonds).toBe(170); expect(SP.claim(s, 1, 'premium', t0).ok).toBe(true); expect(SP.buyPremium(s, t0).err).toBe('owned');
  });
  it('30 gün sonunda yeni bilet; kazanılmış haklar 7 gün korunur sonra kapanır; tekrar ödül yok', () => {
    const s = mk(); const t0 = Date.UTC(2026, 0, 1); const p = SP.passOf(s, t0); p.xp = 500; const p2 = SP.passOf(s, t0 + 31 * SP.DAY_MS); expect(p2.id).not.toBe(p.id); expect(p2.xp).toBe(0);
    expect(SP.claim({ ...s, pass: p }, 1, 'free', p.end + 3 * SP.DAY_MS).ok).toBe(true); expect(SP.claim({ ...s, pass: { ...p, claimed: {} } }, 1, 'free', p.end + 8 * SP.DAY_MS).err).toBe('expired');
    expect(SP.rewardAt(10, false).kind).toBe('pack_silver'); expect(SP.PASS_LEVELS).toBe(50); expect(SP.PASS_DAYS).toBe(30);
  });
});
describe('45 tuttuğum takım', () => {
  it('katalog düz metin (logo alanı yok); arama; seç/değiştir/kaldır; görünürlük; devre dışı takım seçilemez', () => {
    expect(S.REAL_TEAMS.every((t) => !('logo' in t) && !('crest' in t))).toBe(true); const gs = S.searchTeams('galatasaray')[0]; expect(gs.id).toMatch(/^RT-TR-/); expect(S.searchTeams('süper lig').length).toBeGreaterThan(5);
    const s = mk(); expect(F.set(s, gs.id, [gs.id]).err).toBe('disabled'); expect(F.set(s, gs.id).ok).toBe(true); expect(F.get(s)!.visibility).toBe('friends'); expect(F.visibleTo(F.get(s), 'other')).toBe(false); expect(F.visibleTo(F.get(s), 'friend')).toBe(true);
    F.setVisibility(s, 'hidden'); expect(F.visibleTo(F.get(s), 'friend')).toBe(false); expect(F.visibleTo(F.get(s), 'self')).toBe(true); expect(F.set(s, 'yok').ok).toBe(false); F.clear(s); expect(F.get(s)).toBeUndefined(); expect(S.FAV_DISCLAIMER).toContain('resmî bağlantısı veya sponsorluk');
  });
});
describe('46 gerçek canlı skor (kapalı varsayılan)', () => {
  it('kapalıyken endpoint 404, veri yok; önkoşul eksikken AÇILAMAZ ve neden yazılır; /real-teams kapatılabilir', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; }; const A = { 'x-admin-token': 'bt' };
    expect((await j('GET', '/api/live-score/status')).d.enabled).toBe(false); const u = await j('POST', '/api/register', { username: 'live1', password: 'secret12' }); const au = { authorization: `Bearer ${u.d.token || u.d.tok}` };
    expect((await j('GET', '/api/live-score/RT-TR-GALATASARAY', undefined, au)).status).toBe(404);
    const st = await j('GET', '/admin/live-score', undefined, A); expect(st.d.label).toBe('Gerçek Canlı Skor: Kapalı'); expect(st.d.missing).toContain('api_key_missing'); expect(st.d.ready).toBe(false);
    const on = await j('PUT', '/admin/flags/liveScore', { on: true }, A); expect(on.status).toBe(400); expect((await j('GET', '/api/live-score/status')).d.enabled).toBe(false);
    expect((await j('PUT', '/admin/real-teams', { disabled: ['RT-TR-GALATASARAY'] }, A)).status).toBe(200); expect((await j('GET', '/api/real-teams')).d.disabled).toEqual(['RT-TR-GALATASARAY']);
    await j('PUT', '/admin/flags/favRealTeams', { on: false }, A); expect((await j('GET', '/api/real-teams')).d.enabled).toBe(false); server.close();
  });
});
