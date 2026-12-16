import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanStats, levelOf, STAT_DEFAULTS } from '../server/src/clanStats';
import { AiRivals } from '../server/src/aiRivals';
import { AI_LOGOS, weekKey } from '@fi/shared';

const T0 = Date.UTC(2026, 11, 16, 9, 0, 0); const H = 3_600_000, D = 86_400_000;
const mkLog = (sums: Record<string, any[]>) => ({ sums: async (id: number) => sums[String(id)] || [] }) as any;
const mk = (clock = { t: T0 }, sums: Record<string, any[]> = {}, members: Record<number, number[]> = {}) => { const st = new MemoryStore() as any; const cs = new ClanStats(st, mkLog(sums), async (id) => (members[id] ? { members: Object.fromEntries(members[id].map((u) => [u, { userId: u }])) } : undefined), () => clock.t); return { st, cs, clock }; };

describe('V4.3.11 klan istatistikleri', () => {
  it('100 yapay zekâ klanı: 20/35/25/15/5 üye dağılımı, kapasite 20', async () => {
    const { cs } = mk(); const sids = Array.from({ length: 100 }, (_, i) => `SIM-C-${String(i + 1).padStart(3, '0')}`); await cs.ensureSim(sids);
    const m = await Promise.all(sids.map((s) => cs.simMem(s))); expect(m.every((x) => x.cap === 20)).toBe(true);
    const n = m.map((x) => x.n); expect(n.filter((x) => x === 20).length).toBe(20); expect(n.filter((x) => x >= 15 && x <= 19).length).toBe(35); expect(n.filter((x) => x >= 10 && x <= 14).length).toBe(25); expect(n.filter((x) => x >= 5 && x <= 9).length).toBe(15); expect(n.filter((x) => x >= 1 && x <= 4).length).toBe(5);
    await cs.ensureSim(sids); expect((await Promise.all(sids.map((s) => cs.simMem(s)))).map((x) => x.n)).toEqual(n); // tekrar çağrı kayıtları değiştirmez
  });
  it('başarı oranı: kazanılan / tamamlanan savaş; haftalık ve tüm zamanlar ayrı; savaş yoksa null', async () => {
    const wk = weekKey(T0); const mkS = (r: string, w: number, i: number) => ({ i: `w${i}`, e: T0, wk: w, s: 10, r, gf: 0, ga: 0, p: 0, g: 0 }); const sums = { '7': [...Array.from({ length: 40 }, (_, i) => mkS('W', i < 3 ? wk : wk - 5, i)), ...Array.from({ length: 10 }, (_, i) => mkS(i < 2 ? 'L' : 'D', wk - 5, 100 + i))], '8': [] };
    const { cs } = mk({ t: T0 }, sums as any); const s = await cs.success(7); expect(s.all).toMatchObject({ played: 50, wins: 40, pct: 80 }); expect(s.week).toMatchObject({ played: 3, wins: 3, pct: 100 }); expect((await cs.success(8)).all.pct).toBeNull();
  });
  it('aktiflik: son 168 saatte en az bir geçerli işlem; giriş sayılmaz; çoklu işlem tek üye; 17/20 = %85', async () => {
    const members = { 5: Array.from({ length: 20 }, (_, i) => 1000 + i) }; const { cs, st, clock } = mk({ t: T0 }, {}, members);
    for (let i = 0; i < 17; i++) { await cs.mark(1000 + i, 'match', T0 - D); if (i % 2) await cs.mark(1000 + i, 'train', T0 - 2 * H); } await st.kvPut('seen:1018', T0); // yalnız giriş
    await cs.mark(1019, 'donate', T0 - 8 * D); // pencere dışı
    const a = (await cs.forClan({ id: 5 })).activity; expect(a).toMatchObject({ active: 17, total: 20, pct: 85, simulated: false, hours: 168 }); expect(a.level.key).toBe('veryActive');
    clock.t += 30 * 60_000; expect((await cs.forClan({ id: 5 })).activity.at).toBe(a.at); // saatlik önbellek
    clock.t += 2 * H; expect((await cs.forClan({ id: 5 })).activity.at).toBeGreaterThan(a.at);
  });
  it('haftalık sıralama sıfırlansa da aktiflik sürekli geriye dönük 168 saat esas alır; pencere kayar', async () => {
    const members = { 6: [1, 2] }; const { cs, clock } = mk({ t: T0 }, {}, members); await cs.mark(1, 'war', T0 - 6 * D); await cs.mark(2, 'task', T0 - 1 * H); expect((await cs.forClan({ id: 6 })).activity.active).toBe(2); clock.t += 2 * D; expect((await cs.forClan({ id: 6 })).activity.active).toBe(1);
  });
  it('simülasyon klan aktifliği gerçek insan aktifliğinden ayrı ve "simulated" işaretli', async () => {
    const { cs } = mk(); await cs.ensureSim(['SIM-C-001']); const a = (await cs.forClan({ sid: 'SIM-C-001' })).activity; expect(a.simulated).toBe(true); expect(a.real).toEqual({ active: 0, total: 0 }); expect(a.sim.total).toBeGreaterThan(0);
  });
  it('bulut kaydı: maç/antrenman sayacı artınca etkinlik; ilk kayıt ve değişmeyen sayaç etkinlik değildir', async () => {
    const { cs, st } = mk(); await cs.fromSave(9, JSON.stringify({ stats: { played: 5, trained: 2 } })); expect(await st.kvGet('act:u:9')).toBeUndefined(); await cs.fromSave(9, JSON.stringify({ stats: { played: 5, trained: 2 } })); expect(await st.kvGet('act:u:9')).toBeUndefined();
    await cs.fromSave(9, JSON.stringify({ stats: { played: 6, trained: 2 } })); const a = await st.kvGet('act:u:9'); expect(a.match).toBe(T0); expect(a.train).toBeUndefined();
  });
  it('renk sınırları ve admin ayarı doğrulaması', async () => {
    const l = STAT_DEFAULTS.limits; expect([100, 80, 79, 50, 49, 20, 19, 0].map((p) => levelOf(p, l).key)).toEqual(['veryActive', 'veryActive', 'active', 'active', 'mid', 'mid', 'low', 'low']);
    const { cs } = mk(); expect(await cs.setCfg({ hours: 72 }, 'a')).toMatchObject({ ok: false, err: 'reason_required' }); expect(await cs.setCfg({ reason: 'test', hours: 0 }, 'a')).toMatchObject({ ok: false }); expect(await cs.setCfg({ reason: 'test', limits: { mid: 60 } }, 'a')).toMatchObject({ ok: false, err: 'invalid:limits' }); expect(await cs.setCfg({ reason: 'test', dist: [{ pct: 50, min: 1, max: 5 }] }, 'a')).toMatchObject({ ok: false, err: 'dist_sum' });
    const r: any = await cs.setCfg({ reason: 'test', hours: 72, kinds: ['war', 'donate'], limits: { veryActive: 90, active: 60, mid: 30 } }, 'a'); expect(r.ok).toBe(true); expect((await cs.cfg()).hours).toBe(72);
  });
  it('AI klan sayısı 100\'e tamamlanır; mevcut klanlar silinmez; ad/TAG/logo benzersiz', async () => {
    const st = new MemoryStore() as any; const clock = { t: T0 }; const ai = new AiRivals(st, () => clock.t); await ai.setCfg({ clanCount: 20, autoReduce: false, reason: 'test' } as any, 'a'); const g1 = await ai.group('clan'); expect(g1.rivals.length).toBe(20); const ids = g1.rivals.map((r) => r.sid);
    await st.kvPut('airv:cfg', { ...(await st.kvGet('airv:cfg')) }); await ai.setCfg({ clanCount: 100, reason: 'test' } as any, 'a'); const g2 = await ai.group('clan'); expect(g2.rivals.length).toBe(100); expect(ids.every((i) => g2.rivals.some((r) => r.sid === i))).toBe(true);
    expect(new Set(g2.rivals.map((r) => r.name.toLowerCase())).size).toBe(100); expect(new Set(g2.rivals.map((r) => r.tag)).size).toBe(100); expect(new Set(g2.rivals.map((r) => r.logo)).size).toBe(100); expect(AI_LOGOS.length).toBe(100);
  });
  it('eski kayıtlı ayar (klan 20, düşürme kademeleri) bir kez 100\'e taşınır', async () => {
    const st = new MemoryStore() as any; const ai = new AiRivals(st, () => T0); await st.kvPut('airv:cfg', { clanCount: 20, clanTiers: [[5, 20], [10, 15]], autoReduce: true, version: 3 }); await ai.migrate(); const c = await ai.cfg(); expect(c.clanCount).toBe(100); expect(c.clanTiers).toEqual([[1_000_000, 300]]); await ai.setCfg({ clanCount: 60, reason: 'elle' } as any, 'a'); await ai.migrate(); expect((await ai.cfg()).clanCount).toBe(60);
  });
});
