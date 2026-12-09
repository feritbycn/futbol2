import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as D from '../web-app/src/game/discipline';
import * as Lk from '../web-app/src/game/locker';
import { mkSave } from './simlib';

const NOW = Date.UTC(2026, 0, 10, 12), DAY = 86_400_000;
const ads = (s: G.Save) => { (D.disc(s) as any).cfg = S.mergeDiscCfg({ adsEnabled: true }); };
describe('45/64 kondisyon ve motivasyon', () => {
  it('fiyatlar 5/10/35 enerji, 5/25/40 motivasyon; etkiler +10/+20/takım +10', () => {
    const c = D.cfgOf(mkSave('M-TR-1')); expect([c.prices.energySmall, c.prices.energyMid, c.prices.energyTeam]).toEqual([5, 10, 35]); expect([c.prices.moraleIndiv, c.prices.moraleTeam, c.prices.moraleMeeting]).toEqual([5, 25, 40]); expect([c.effects.energySmall, c.effects.energyMid, c.effects.energyTeam]).toEqual([10, 20, 10]);
  });
  it('kondisyon 100’ü geçmez; reklam +10 günde 3, oyuncu başına 1; 4. oyuncu category_limit; ertesi gün yenilenir', () => {
    const s = mkSave('M-TR-1'); ads(s); const [a, b, c, e] = s.players; a.fitness = 95; b.fitness = 50; c.fitness = 50; e.fitness = 50; D.disc(s).inv.energyMid = 3;
    expect(D.rewardAd(s, 'fitness', a.id, NOW)).toMatchObject({ ok: true, info: { before: 95, after: 100 } }); expect(a.fitness).toBe(100); expect(D.rewardAd(s, 'fitness', a.id, NOW)).toEqual({ ok: false, err: 'already_full' });
    expect(D.rewardAd(s, 'fitness', b.id, NOW).ok).toBe(true); expect(b.fitness).toBe(60); expect(D.rewardAd(s, 'fitness', b.id, NOW)).toEqual({ ok: false, err: 'player_once' }); expect(D.rewardAd(s, 'fitness', c.id, NOW).ok).toBe(true); expect(D.rewardAd(s, 'fitness', e.id, NOW)).toEqual({ ok: false, err: 'category_limit' }); expect(e.fitness).toBe(50);
    expect(D.rewardAd(s, 'fitness', e.id, NOW + DAY).ok).toBe(true); const f = s.players[4]; f.fitness = 90; D.applyProduct(s, 'energyMid', f.id); expect(f.fitness).toBe(100);
  });
  it('moral reklamı +5, günde 2, oyuncu başı 1; tavan 85; kategori ve genel 10 kota birlikte işler', () => {
    const s = mkSave('M-TR-1'); ads(s); const P = s.players; P.slice(0, 6).forEach((p) => { p.morale = 50; p.fitness = 50; p.injury = null; });
    expect(D.rewardAd(s, 'morale', P[0].id, NOW)).toMatchObject({ ok: true, info: { before: 50, after: 55 } }); expect(D.rewardAd(s, 'morale', P[0].id, NOW)).toEqual({ ok: false, err: 'player_once' }); expect(D.rewardAd(s, 'morale', P[1].id, NOW).ok).toBe(true); expect(D.rewardAd(s, 'morale', P[2].id, NOW)).toEqual({ ok: false, err: 'category_limit' });
    const cap = D.cfgOf(s).moraleProdCap; P[3].morale = cap - 2; expect(D.rewardAd(s, 'morale', P[3].id, NOW + DAY)).toMatchObject({ ok: true, info: { after: cap } });
    const t = mkSave('M-TR-1'); ads(t); t.players.forEach((p) => { p.fitness = 40; p.morale = 40; p.injury = null; }); let ok = 0; const cats: ('fitness' | 'morale' | 'health')[] = ['fitness', 'fitness', 'fitness', 'morale', 'morale']; for (const [i, c] of cats.entries()) if (D.rewardAd(t, c, t.players[i].id, NOW).ok) ok++; expect(ok).toBe(5); expect((D.todayUse(t, NOW) as any).total).toBe(5);
    (D.todayUse(t, NOW) as any).total = D.cfgOf(t).totalAdsPerDay; expect(D.rewardAd(t, 'fitness', t.players[9].id, NOW)).toEqual({ ok: false, err: 'total_limit' }); // genel tavan kategori boş olsa da uygulanır
  });
  it('ürünle moral tavanı 85; takım ürünü sakat/cezalıyı atlar; yetersiz kullanımda ürün düşmez', () => {
    const s = mkSave('M-TR-1'); const d = D.disc(s); d.inv.moraleTeam = 2; d.inv.energyTeam = 1; s.players.forEach((p) => { p.morale = 80; p.fitness = 70; p.injury = null; p.suspension = 0; }); const inj = s.players[0], sus = s.players[1]; inj.injury = { type: 'muscle', matchesLeft: 3 } as any; sus.suspension = 2; inj.morale = sus.morale = 80; inj.fitness = sus.fitness = 70;
    const r = D.applyProduct(s, 'moraleTeam', undefined); expect(r.ok).toBe(true); expect(s.players[2].morale).toBe(85); expect(inj.morale).toBe(80); expect(sus.morale).toBe(80); expect(D.applyProduct(s, 'moraleTeam')).toEqual({ ok: false, err: 'already_full' }); expect(d.inv.moraleTeam).toBe(1);
    D.applyProduct(s, 'energyTeam'); expect(s.players[2].fitness).toBe(80); expect(inj.fitness).toBe(70);
  });
  it('temel sorun (maaş/süre/söz) ürünle/reklamla örtülmez: moral en fazla 60; sorun yoksa 85', () => {
    const s = mkSave('M-TR-1'); ads(s); const p = s.players[0]; p.morale = 55; p.contract.salary = 1; expect(Lk.wageSat(s, p)).toBeLessThan(55); expect(Lk.coreProblem(s, p)).toBe(true); expect(D.moraleLimit(s, p)).toBe(60);
    D.disc(s).inv.moraleIndiv = 3; expect(D.applyProduct(s, 'moraleIndiv', p.id)).toMatchObject({ ok: true, info: { after: 60 } }); expect(D.applyProduct(s, 'moraleIndiv', p.id)).toEqual({ ok: false, err: 'core_problem' }); expect(D.disc(s).inv.moraleIndiv).toBe(2); expect(D.rewardAd(s, 'morale', p.id, NOW)).toEqual({ ok: false, err: 'core_problem' }); expect(D.catUse(s, 'morale', NOW)).toBe(0);
    const q = s.players[1]; q.morale = 50; q.contract.salary = 1e9; Lk.lOf(s).leave[q.id] = undefined as any; delete Lk.lOf(s).leave[q.id]; Lk.satOf(s, q.id).play = 80; expect(Lk.coreProblem(s, q)).toBe(false); expect(D.moraleLimit(s, q)).toBe(85);
    const r = s.players[2]; Lk.lOf(s).leave[r.id] = { season: s.season, round: 1, status: 'open' }; expect(Lk.coreProblem(s, r)).toBe(true);
  });
  it('maç sırasında (canlı) ürün/reklam kapalı', async () => {
    const s = mkSave('M-TR-1'); ads(s); const L = await import('../web-app/src/game/live'); const p = s.players[0]; p.fitness = 40; D.disc(s).inv.energySmall = 1; L.LIVE.id = 'x'; expect(D.applyProduct(s, 'energySmall', p.id)).toEqual({ ok: false, err: 'in_match' }); expect(D.rewardAd(s, 'fitness', p.id, NOW)).toEqual({ ok: false, err: 'in_match' }); L.LIVE.id = undefined; expect(p.fitness).toBe(40); expect(D.disc(s).inv.energySmall).toBe(1);
  });
});
