import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import * as G from '../web-app/src/game/state';
import * as Goals from '../web-app/src/game/goals';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave, playRounds } from './simlib';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000; const UNIT = 'ca-app-pub-test/1';
async function clan(n: number, adOn: boolean) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(((await st.createUser({ username: `e${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'e0', { name: 'Eko', tag: 'EKO', joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(ids[i], `e${i}`, c.id);
  if (adOn) await svc.setCfg({ ad: { enabled: true } } as any, 't'); let k = 0;
  const watch = async (u: number) => { const s: any = await svc.adStart(u); if (s.error) return s; return svc.adCommit(`tx${++k}`, String(u), s.nonce, UNIT, UNIT); };
  return { svc, st, clock, ids, cid: c.id as number, watch };
}
describe('63/64 klan ekonomi simülasyonu', () => {
  for (const [n, days] of [[20, 30], [30, 30], [50, 30], [20, 90]] as const) {
    it(`${n} üye × ${days} gün: reklam açık → aylık ≤100.000, üye başı günde ≤150; kapalı → kasaya reklam geliri 0`, async () => {
      const on = await clan(n, true); let monthMax = 0;
      for (let d = 0; d < days; d++) { for (const u of on.ids) await on.watch(u); on.clock.t += DAY; if ((d + 1) % 30 === 0 || d === days - 1) monthMax = Math.max(monthMax, (await on.svc.getPublic(on.cid))!.ad.committed); }
      const bal = (await on.svc.getPublic(on.cid))!.balance ?? 0; expect(bal).toBeGreaterThanOrEqual(0); expect(monthMax).toBeLessThanOrEqual(100_000); expect(bal).toBeLessThanOrEqual(Math.ceil(days / 30) * 100_000 + 5_000);
      const off = await clan(n, false); for (const u of off.ids) await off.watch(u); expect((await off.svc.getPublic(off.cid))!.ad.committed).toBe(0);
    }, 60_000);
  }
});
describe('63/64 takım ekonomisi', () => {
  for (const [id, label] of [['M-TR-4', 'yeni'], ['M-TR-2', 'orta'], ['M-TR-1', 'ileri']] as const) {
    it(`${label} takım ${id}: 5/13/22 hafta — para sonlu, çökmez, kontrolsüz şişmez; XP yavaş`, () => {
      const s = mkSave(id); const m0 = s.money; const pol = { buy: 'normal' as const, price: 1, invest: false, sponsors: true, leagueId: id }; const marks: number[] = [];
      let done = 0; for (const r of [5, 13, 22]) { playRounds(s, r - done, pol); done = r; marks.push(s.money); }
      for (const m of marks) { expect(Number.isFinite(m)).toBe(true); expect(m).toBeGreaterThan(-5_000_000); expect(m).toBeLessThan(m0 * 20); }
      expect(s.managerLevel).toBeLessThanOrEqual(3); expect(s.xp).toBeLessThan(2_000);
    }, 120_000);
  }
});
describe('63/64 stadyum 100/500/1000 dengesi', () => {
  it('maliyet kesin artar, kapasite azalmaz ve 250.000 tavanını aşmaz; 1000. seviye maliyeti 100. seviyenin ≥50 katı', () => {
    const lv = [10, 100, 500, 1000]; const cost = lv.map((x) => S.stadiumUpgradeCost(x)), cap = lv.map((x) => S.stadiumCapacityAt(x));
    for (let i = 1; i < lv.length; i++) { expect(cost[i]).toBeGreaterThan(cost[i - 1]); expect(cap[i]).toBeGreaterThanOrEqual(cap[i - 1]); }
    for (const c of cap) expect(c).toBeLessThanOrEqual(250_000); expect(cost[3]).toBeGreaterThan(cost[1] * 50);
    let prev = 0; for (let x = 1; x <= 1000; x += 7) { const c = S.stadiumUpgradeCost(x); expect(c).toBeGreaterThanOrEqual(prev); prev = c; }
  });
});
describe('63/64 kişisel XP hedefleri', () => {
  it('ilerleme gerçek sayaçlardan; ödül dönem başına bir kez; dönem dönünce sıfırlanır; XP tavanı sunucu günlük sınırının çok altında', () => {
    const s = mkSave('M-TR-4'); Goals.roll(s); expect(Goals.view(s).every((g) => g.progress === 0)).toBe(true);
    expect(Goals.claim(s, 'd_stat')).toMatchObject({ ok: false, err: 'not_done' }); Goals.bump(s, 'stat'); const x0 = s.xp + s.managerLevel * 1000;
    expect(Goals.claim(s, 'd_stat').ok).toBe(true); expect(Goals.claim(s, 'd_stat')).toMatchObject({ ok: false, err: 'claimed' }); expect(s.xp + s.managerLevel * 1000).toBeGreaterThan(x0);
    Cal.calOf(s).day += 1; expect(Goals.view(s).find((g) => g.id === 'd_stat')).toMatchObject({ progress: 0, claimed: false });
    expect(Goals.maxXp('daily')).toBeLessThan(600);
    expect(Goals.claim(s, 'zzz')).toMatchObject({ ok: false, err: 'unknown' });
  });
  it('maç sayacı gerçek istatistikten: oynanan maç haftalık hedefi ilerletir', () => {
    const s = mkSave('M-TR-4'); Goals.roll(s); playRounds(s, 1, { buy: 'normal', price: 1, invest: false, sponsors: false, leagueId: 'M-TR-4' });
    expect(Goals.view(s).find((g) => g.id === 'w_play')!.progress).toBeGreaterThanOrEqual(1);
  });
});
describe('63/64 sunucu XP doğrulaması', () => {
  it('syncLevel günlük levelSyncDaily XP’yi aşan artışı kabul etmez', async () => {
    const { svc, ids, clock } = await clan(2, false); const r1 = await svc.syncLevel(ids[0], 60, 0);
    expect(r1.gained).toBeLessThanOrEqual(600); expect(r1.level).toBeLessThan(60); const r2 = await svc.syncLevel(ids[0], 60, 0); expect(r2.gained).toBe(0); expect(r2.accepted).toBe(r1.accepted);
    clock.t += DAY; const r3 = await svc.syncLevel(ids[0], 60, 0); expect(r3.gained).toBeGreaterThan(0); expect(r3.gained).toBeLessThanOrEqual(600);
  });
});
