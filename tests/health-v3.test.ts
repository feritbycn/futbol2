import { describe, it, expect } from 'vitest';
import * as IC from '../web-app/src/game/injuryCase';
import * as D from '../web-app/src/game/discipline';
import * as G from '../web-app/src/game/state';
import * as Career from '../web-app/src/game/careerHist';
import { mkSave } from './simlib';

const rd = (s: G.Save) => ({ day: (x: G.Save) => D.rollDay(x), limitHealth: D.cfgOf(s).limits.health, limitTotal: D.cfgOf(s).totalAdsPerDay });
function hurt(s: G.Save, type: string, n: number) { const p = s.players[3]; Career.recordInjury(s, p, type, n); p.injury = { type: type as any, matchesLeft: n } as any; return p; }
describe('24 sağlık merkezi', () => {
  it('sakatlık dosyası: ağırlık, kaçırılacak gerçek maçlar, dönüş haftası/günü, tıbbi alt sınır, nüks tahmini', () => {
    const s = mkSave('M-TR-4'); const p = hurt(s, 'muscle', 3); const c = IC.caseOf(s, p)!; expect(c.severity).toBe('medium'); expect(c.left).toBe(3); expect(c.missed.length).toBe(3); expect(c.missed[0].round).toBeGreaterThanOrEqual(s.round); expect(c.returnRound).toBe(c.missed[2].round + 1); expect(c.returnDay).not.toBeNull(); expect(c.minSafe).toBe(1); expect(c.relapse).toBe(3); expect(IC.daysFor(3)).toBe(21);
  });
  it('yoğun tedavi planı: 3 maç → 1 maç; iki sağlık reklamı hakkı tüketir; aynı vakada ikinci plan yok; ağır sakatlık uygun değil; maç sırasında yapılamaz', () => {
    const s = mkSave('M-TR-4'); const p = hurt(s, 'muscle', 3); expect(IC.planAfter(3, 'muscle')).toBe(1); const r = IC.intensivePlan(s, p.id, rd(s)); expect(r).toMatchObject({ ok: true, before: 3, after: 1 }); expect(p.injury!.matchesLeft).toBe(1); expect(D.catUse(s, 'health')).toBe(2);
    expect(IC.intensivePlan(s, p.id, rd(s)).ok).toBe(false); expect(D.rewardAd(s, 'health', p.id)).toMatchObject({ ok: false }); const q = hurt(s, 'long', 12); expect(IC.caseOf(s, q)!.planEligible).toBe(false); expect(IC.intensivePlan(s, q.id, rd(s)).ok).toBe(false);
  });
  it('günlük sağlık reklam sınırı (2) aşılamaz; tek standart reklam kalan sürenin ~%20\'sini azaltır, ağır sakatlığı silmez', () => {
    const s = mkSave('M-TR-4'); const a = hurt(s, 'muscle', 3); expect(IC.intensivePlan(s, a.id, rd(s)).ok).toBe(true); const b = s.players[4]; Career.recordInjury(s, b, 'ankle', 4); b.injury = { type: 'ankle', matchesLeft: 4 } as any; expect(IC.intensivePlan(s, b.id, rd(s))).toMatchObject({ ok: false, err: 'category_limit' });
    const s2 = mkSave('M-TR-4'); const h = hurt(s2, 'long', 20); const r = D.rewardAd(s2, 'health', h.id); expect(r.ok).toBe(true); expect(h.injury!.matchesLeft).toBeGreaterThan(10);
  });
  it('erken dönenin nüksü: oynamazsa değişmez; oynarsa seed ile deterministik; aynı girdi aynı sonuç; işaret bir kez tüketilir', () => {
    const mk = () => { const s = mkSave('M-TR-4'); const p = hurt(s, 'muscle', 3); IC.intensivePlan(s, p.id, rd(s)); const q = s.players[3]; q.injury!.matchesLeft = 0; IC.markEarly(s, q, { ...IC.caseOf(s, q)!, left: 0, treated: 2 } as any); q.injury = null; return { s, q }; };
    const { s, q } = mk(); expect((q as any)._early.risk).toBeGreaterThan(5); expect(IC.afterMatch(s, new Set(), 'k')).toEqual([]); expect((q as any)._early).toBeDefined();
    let hit = 0; for (let i = 0; i < 400; i++) { const m = mk(); if (IC.afterMatch(m.s, new Set([m.q.id]), `seed${i}`).length) hit++; } expect(hit).toBeGreaterThan(20); expect(hit).toBeLessThan(200);
    const a = mk(), b = mk(); expect(IC.afterMatch(a.s, new Set([a.q.id]), 'same')).toEqual(IC.afterMatch(b.s, new Set([b.q.id]), 'same')); expect((a.q as any)._early).toBeUndefined();
  });
});
