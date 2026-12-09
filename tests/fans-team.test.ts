import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import * as C from '../web-app/src/game/club';
import { mkSave, playRounds } from './simlib';

const ctx = (fans: number, o: any = {}) => ({ fans, prestige: 50, satisfaction: 70, loyalty: 50, ...o });
describe('24/64 taraftar merkezi', () => {
  it('olay oranları: galibiyet +, mağlubiyet −, güçlü rakibi yenmek galibiyetten, zayıfa kaybetmek normal kayıptan büyük etki; seri yalnız tam 5\'te', () => {
    const base = { oppStrength: 70, ownStrength: 70, winStreak: 1, lossStreak: 0 }; const w = S.matchFanDelta(ctx(50_000), { ...base, res: 'W' }), l = S.matchFanDelta(ctx(50_000), { ...base, res: 'L', winStreak: 0, lossStreak: 1 });
    expect(w.delta).toBeGreaterThan(0); expect(l.delta).toBeLessThan(0); expect(w.events).toEqual(['win']); expect(l.events).toEqual(['loss']);
    const bs = S.matchFanDelta(ctx(50_000), { ...base, res: 'W', oppStrength: 90 }); expect(bs.events).toEqual(['beatStrong']); expect(bs.delta).toBeGreaterThan(w.delta);
    const lw = S.matchFanDelta(ctx(50_000), { ...base, res: 'L', oppStrength: 50, winStreak: 0, lossStreak: 1 }); expect(lw.events).toEqual(['loseToWeak']); expect(lw.delta).toBeLessThan(l.delta);
    expect(S.matchFanDelta(ctx(50_000), { ...base, res: 'W', winStreak: 5 }).events).toEqual(['win', 'win5']); expect(S.matchFanDelta(ctx(50_000), { ...base, res: 'W', winStreak: 6 }).events).toEqual(['win']); expect(S.matchFanDelta(ctx(50_000), { ...base, res: 'L', winStreak: 0, lossStreak: 5 }).events).toEqual(['loss', 'loss5']);
    expect(S.matchFanDelta(ctx(50_000), { ...base, res: 'D', winStreak: 0 }).delta).toBe(0);
  });
  it('azalan getiri, küçük kulüp minimumu, sadakat ve prestij etkisi; hiçbir koşulda negatif taraftar yok; kaynak raporu toplamı korur', () => {
    const win = (f: number, o: any = {}) => S.matchFanDelta(ctx(f, o), { res: 'W', oppStrength: 70, ownStrength: 70, winStreak: 1, lossStreak: 0 }).delta;
    expect(win(10_000_000) / 10_000_000).toBeLessThan(win(10_000) / 10_000); expect(win(100)).toBeGreaterThanOrEqual(3); expect(win(10_000, { prestige: 90 })).toBeGreaterThan(win(10_000, { prestige: 10 }));
    const loss = (f: number, loyalty: number) => S.matchFanDelta(ctx(f, { loyalty }), { res: 'L', oppStrength: 70, ownStrength: 70, winStreak: 0, lossStreak: 1 }).delta; expect(loss(100_000, 100)).toBeGreaterThan(loss(100_000, 0)); expect(loss(5, 0)).toBeGreaterThanOrEqual(-5);
    for (const d of [0, 1, 7, 12_345, -999]) expect(Object.values(S.fanReport(d)).reduce((a, b) => a + b, 0)).toBe(d); expect(S.FAN_SOURCE_WEIGHTS).toEqual({ sporting: 0.4, prestige: 0.25, satisfaction: 0.15, affiliated: 0.1, stadium: 0.05, promotion: 0.05 });
  });
  it('gerçek maç döngüsü: her oynanan maç TEK kayıt/TEK fanDelta; aynı maç yeniden kapatılınca taraftar değişmez; kayıtlar taraftar serisiyle tutarlı', () => {
    const s: any = mkSave('M-TR-4'); playRounds(s, 6, { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-4' } as any); const e = C.ensureEco(s); const log = e.fanLog || []; expect(log.length).toBeGreaterThanOrEqual(5);
    const keys = (e.fanSeen || []).filter((k: string) => k.startsWith('m:')); expect(new Set(keys).size).toBe(keys.length); expect(log.length).toBe(keys.length);
    const f = s.fixtures.find((x: any) => e.fanSeen.includes(`m:${x.id}`)); const fans = e.fans, n = log.length; C.settleRound(s, { id: f.id, home: f.home, away: f.away }, { gf: 3, ga: 0, won: true, drew: false }); expect(C.ensureEco(s).fans).toBe(fans); expect(C.ensureEco(s).fanLog!.length).toBe(n);
    for (let i = 1; i < log.length; i++) if (log[i].season === log[i - 1].season) expect(Math.abs(log[i].fans - log[i - 1].fans - log[i].d)).toBeLessThanOrEqual(1 + 0 * i); // kayıtlı değişim = fiilî değişim
  });
  it('maç sonucu bilet talebini gerçekten değiştirir: galibiyet sonrası talep artar, mağlubiyet sonrası düşer', () => {
    const run = (won: boolean) => { const s: any = mkSave('M-TR-4'); playRounds(s, 2, { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-4' } as any); const e = C.ensureEco(s); const next = s.fixtures.find((x: any) => !e.fanSeen.includes(`m:${x.id}`) && (x.home === 'ME' || x.away === 'ME')); const d0 = S.baseDemand(C.saleCtx(s, next).demand); C.settleRound(s, { id: next.id, home: next.home, away: next.away }, { gf: won ? 3 : 0, ga: won ? 0 : 3, won, drew: false });
      const d1 = S.baseDemand({ ...C.saleCtx(s, next).demand, fans: C.ensureEco(s).fans, form: C.saleCtx(s, next).demand.form }); const d0f = S.baseDemand({ ...C.saleCtx(s, next).demand, fans: e.fans - (C.ensureEco(s).fanLog!.at(-1)!.d) }); return { d0, d1, d0f, fansDelta: C.ensureEco(s).fanLog!.at(-1)!.d }; };
    const w = run(true), l = run(false); expect(w.fansDelta).toBeGreaterThan(0); expect(l.fansDelta).toBeLessThan(0); expect(w.d1).toBeGreaterThan(w.d0f); expect(l.d1).toBeLessThan(l.d0f);
  });
  it('sezon olayları (şampiyonluk/terfi/küme) bir kez uygulanır; klan taraftarı ayrıdır (1.000, üye toplamı değil)', async () => {
    const s: any = mkSave('M-TR-4'); const e = C.ensureEco(s); const f0 = e.fans; const a = C.fanSeason(s, 'leagueCup', 'title:1'); const b = C.fanSeason(s, 'leagueCup', 'title:1'); expect(a).toBeGreaterThan(0); expect(b).toBe(0); expect(C.ensureEco(s).fans).toBe(f0 + a); expect(C.fanSeason(s, 'relegation', 'rel:1')).toBeLessThan(0);
    const st = new MemoryStore(); const svc = new ClanService(st, () => Date.UTC(2026, 0, 5)); const ids: number[] = []; for (let i = 0; i < 20; i++) ids.push(((await st.createUser({ username: `f${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(ids[0], 'f0', { name: 'Taraftar', tag: 'TRF', joinMode: 'open' }); for (let i = 1; i < 20; i++) await svc.join(ids[i], `f${i}`, c.id); expect((await svc.getPublic(c.id))!.fans).toBe(1000);
  });
});
