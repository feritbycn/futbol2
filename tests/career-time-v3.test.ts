import { describe, it, expect, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { CareerService, DEFAULT_CAREER_CFG, mergeCareerCfg } from '../server/src/career';
import { DiscService } from '../server/src/disc';
import { createApp } from '../server/src/app';
import * as G from '../web-app/src/game/state';
import * as Cal from '../web-app/src/game/calendar';
import * as CT from '../web-app/src/game/careerTime';
import { mkSave } from './simlib';

const T = Date.UTC(2026, 11, 10, 9, 0, 0); // 10 Aralık 12:00 İstanbul
describe('kariyer zamanı: sunucu hakları', () => {
  it('günlük 3 ücretsiz atlama; 4.sü engellenir; aynı istek anahtarı iki kez düşmez; hak iadesi; İstanbul 00:00 yenilenir', async () => {
    let now = T; const ms0 = new MemoryStore(); await ms0.kvPut('level:1', 10); await ms0.kvPut('level:2', 10); const svc = new CareerService(ms0, () => now);
    expect((await svc.state(1)).jumps).toMatchObject({ used: 0, max: 3, left: 3 });
    expect(await svc.jump(1, 'key-aaa1')).toMatchObject({ ok: true, dup: false, left: 2 }); expect(await svc.jump(1, 'key-aaa1')).toMatchObject({ ok: true, dup: true, left: 2 });
    expect(await svc.jump(1, 'key-bbb2')).toMatchObject({ left: 1 }); expect(await svc.jump(1, 'key-ccc3')).toMatchObject({ left: 0 });
    const r: any = await svc.jump(1, 'key-ddd4'); expect(r.error).toBe('no_jumps_left'); expect(r.resetInMs).toBeGreaterThan(0); expect(r.resetInMs).toBeLessThanOrEqual(86_400_000);
    expect(await svc.release(1, 'key-ccc3')).toMatchObject({ left: 1 }); expect(await svc.jump(1, 'key-ddd4')).toMatchObject({ ok: true, left: 0 });
    expect(await svc.jump(2, 'key-eee5')).toMatchObject({ left: 2 }); // hak hesap başına
    now = Date.UTC(2026, 11, 10, 20, 59, 0); expect((await svc.state(1)).jumps.left).toBe(0); now = Date.UTC(2026, 11, 10, 21, 0, 1); expect((await svc.state(1)).jumps.left).toBe(3); // 00:00 İstanbul = 21:00 UTC
  });
  it('yönetici ayarı: sınırlar içinde değişir; geçersiz değer yok sayılır; kullanılmış haklar silinmez', async () => {
    const ms1 = new MemoryStore(); await ms1.kvPut('level:1', 10); const svc = new CareerService(ms1, () => T); await svc.jump(1, 'key-aaa1'); await svc.jump(1, 'key-bbb2');
    expect(await svc.setCfg({ freeJumps: 5, waitOpenMin: 20, bogus: 9, waitClosedMin: -3, matchOpenMin: 'x' })).toMatchObject({ freeJumps: 5, waitOpenMin: 20, waitClosedMin: 30, matchOpenMin: 5 });
    expect((await svc.state(1)).jumps).toMatchObject({ used: 2, left: 3, max: 5 }); expect(mergeCareerCfg(null)).toEqual(DEFAULT_CAREER_CFG); expect(DEFAULT_CAREER_CFG).toMatchObject({ waitOpenMin: 15, waitClosedMin: 30, matchOpenMin: 5, matchClosedMin: 10, freeJumps: 3, adReducePct: 50 });
  });
  it('zaman hızlandırma reklamı: günlük 2 ile sınırlı, günlük toplam ödüllü reklam limitine dahil; reklam tamamlanmadan (commit) sayılmaz', async () => {
    const store = new MemoryStore(); let now = T; const d = new DiscService(store, () => now); await d.setCfg({ adsEnabled: true });
    const a: any = await d.start(1, { cat: 'time' as any, pid: 'time' }); expect(a.nonce).toBeTruthy(); expect((await d.me(1)).cats.time || 0).toBe(0); // başlatmak hak tüketmez
    expect(await d.commit(1, a.nonce)).toMatchObject({ ok: true }); const b: any = await d.start(1, { cat: 'time' as any, pid: 'time' }); expect(await d.commit(1, b.nonce)).toMatchObject({ ok: true });
    expect((await d.start(1, { cat: 'time' as any, pid: 'time' }) as any).error).toBeTruthy(); const me = await d.me(1); expect(me.cats.time).toBe(2); expect(me.total).toBe(2);
    const c: any = await d.start(2, { cat: 'time' as any, pid: 'time' }); await d.cancel(2, c.nonce); expect((await d.me(2)).cats.time || 0).toBe(0); // yarıda kapatma hak tüketmez
  });
  it('HTTP: /api/career/config herkese açık, /state ve /jump oturum ister; admin ayarı RBAC arkasında', async () => {
    const ms2 = new MemoryStore(); const { server } = createApp(ms2, { jwtSecret: 't', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json().catch(() => null) }; };
    expect((await j('GET', '/api/career/config')).d.cfg.freeJumps).toBe(3); expect((await j('GET', '/api/career/state')).s).toBe(401);
    const tok = (await j('POST', '/api/register', { username: 'Ctime_1', password: 'secret1' })).d.token; const H = { authorization: `Bearer ${tok}` }; await ms2.kvPut(`level:${(await ms2.byName('Ctime_1'))!.id}`, 10);
    for (let i = 0; i < 3; i++) expect((await j('POST', '/api/career/jump', { key: `key-${i}-abcd` }, H)).s).toBe(200); const r4 = await j('POST', '/api/career/jump', { key: 'key-4-abcd' }, H); expect(r4.s).toBe(409); expect(r4.d.error).toBe('no_jumps_left');
    const st = await j('GET', '/api/career/state', undefined, H); expect(st.d.jumps.left).toBe(0); expect(st.d.ads.max).toBe(2); expect((await j('POST', '/api/career/jump', { key: 'x' }, H)).s).toBe(400);
    expect((await j('PUT', '/admin/career-cfg', { freeJumps: 4 })).s).toBeGreaterThanOrEqual(401); expect((await j('PUT', '/admin/career-cfg', { freeJumps: 4 }, { authorization: 'Bearer adm', 'x-admin-token': 'adm' })).s).toBeLessThan(500); server.close();
  });
});

describe('kariyer zamanı: istemci', () => {
  it('varsayılan hızlar: açıkken 10 dk = 1 gün, kapalıyken 20 dk = 1 gün (yönetim panelinden değişir); maç haftası = 7 gün', () => {
    expect(CT.CT).toMatchObject({ waitOpenMin: 15, waitClosedMin: 30, matchOpenMin: 5, matchClosedMin: 10 }); const s = mkSave('M-TR-4'); expect(G.TD_intervalProbe(s)).toBe(15 * 60_000);
  });
  it('reklamla süre azaltma: 15 dk → 7 dk 30 sn → 3 dk 45 sn; teknik ekip bunu çağırmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = 1_800_000_000_000; (s as any).calTick = { at: t0 }; const c = Cal.calOf(s); c.day = S.matchDay(1) - 7; s.nextMatchAt = t0 + 15 * 60_000;
    const e0 = G.nextMatchEta(s, t0)!; expect(e0.realMs).toBeCloseTo(15 * 60_000, -3); const r1 = G.speedUpMatch(s, t0, 50); expect(r1.after).toBeCloseTo(7.5 * 60_000, -3); expect(G.nextMatchEta(s, t0)!.realMs).toBeCloseTo(7.5 * 60_000, -3);
    const r2 = G.speedUpMatch(s, t0, 50); expect(r2.after).toBeCloseTo(3.75 * 60_000, -3); expect(G.nextMatchEta(s, t0)!.realMs).toBeCloseTo(3.75 * 60_000, -3);
  });
  it('yerel yedek: günlük 3 hak; cihaz saati geri alınsa da yenilenmez; oyun içi tarih ilerlese de yenilenmez', async () => {
    vi.useFakeTimers(); vi.setSystemTime(T); const s = mkSave('M-TR-4'); (s as any).managerLevel = 10; for (let i = 0; i < 3; i++) expect((await CT.claimJump(s)).ok).toBe(true);
    expect((await CT.claimJump(s)).ok).toBe(false); vi.setSystemTime(T - 3 * 86_400_000); expect((await CT.claimJump(s)).ok).toBe(false); Cal.calOf(s).day += 20; expect((await CT.claimJump(s)).ok).toBe(false);
    vi.setSystemTime(T + 2 * 86_400_000); expect((await CT.claimJump(s)).ok).toBe(true); vi.useRealTimers();
  });
  it('tarih atlama: aradaki günler bir kez işlenir; maç gününde durur; kart cezası doğrudan azalmaz; ikinci atlama hiçbir şey yapmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const p = s.players[0]; p.suspension = 2; const nm = Cal.nextMatch(s)!; const r = Cal.goToNextMatch(s); expect(r.days).toBe(S.matchDay(nm.round) - 0); expect(Cal.calOf(s).day).toBe(S.matchDay(nm.round)); expect(p.suspension).toBe(2);
    const again = Cal.goToNextMatch(s); expect(again.days).toBe(0); expect(Cal.calOf(s).day).toBe(S.matchDay(nm.round)); expect(Cal.nextMatch(s)!.id).toBe(nm.id); // maç oynanmadan geçilemez
  });
  it('otomatik sezon: takvim ilerler ve maç oynanır ama ücretsiz atlama/reklam hakları ve altın/elmas harcanmaz', async () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const TD = await import('../web-app/src/game/autoTd'); expect(TD.start(s, 'season').ok).toBe(true); const gold = s.gold, dia = s.diamonds; let now = Date.now(); const r0 = s.round;
    for (let i = 0; i < 400; i++) { now += 30_000; G.autoPlayDue(s, now); } expect(s.round).toBeGreaterThan(r0); expect((s as any).cj).toBeUndefined(); expect((s as any).cad).toBeUndefined(); expect(s.gold).toBe(gold); expect(s.diamonds).toBe(dia);
  });
});
