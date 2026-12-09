import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as LR from '../web-app/src/game/locker';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const top = (s: G.Save) => [...s.players].sort((a, b) => b.ovr - a.ovr);
const bench = (s: G.Save, id: string, n: number) => { const others = top(s).filter((p) => p.id !== id).slice(0, 11).map((p) => p.id); for (let i = 0; i < n; i++) { s.round++; LR.onMatch(s, { won: true, drew: false, started: others, played: others }); } };
const play = (s: G.Save, id: string, n: number) => { const xi = top(s).slice(0, 11).map((p) => p.id); if (!xi.includes(id)) xi[10] = id; for (let i = 0; i < n; i++) { s.round++; LR.onMatch(s, { won: true, drew: false, started: xi, played: xi }); } };
describe('36/64 soyunma odası', () => {
  it('yedek kalan yıldız tepki verir (ruh hali düşer, sebep "yedek", ayrılma isteği); doğru yönetimle toparlanır', () => {
    const s = mkSave('M-TR-1'); const star = top(s)[2]; star.morale = 60; const m0 = LR.moodOf(s, star); expect(LR.roleOf(s, star.id)).toBe('star');
    bench(s, star.id, 9); const m1 = LR.moodOf(s, star); expect(m1).toBeLessThan(m0 - 15); expect(LR.reasonOf(s, star)).toBe('bench'); expect(LR.satOf(s, star.id).recent.filter((x) => x === 'N').length).toBeGreaterThanOrEqual(4);
    expect(LR.lOf(s).leave[star.id]?.status).toBe('open'); expect(LR.openLeaves(s).map((p) => p.id)).toContain(star.id);
    expect(LR.explain(s, star.id)).toEqual({ ok: true }); expect(LR.explain(s, star.id)).toEqual({ ok: false, err: 'cooldown' }); expect(LR.promiseStart(s, star.id).ok).toBe(true); expect(LR.promiseStart(s, star.id)).toEqual({ ok: false, err: 'exists' });
    play(s, star.id, 8); const m2 = LR.moodOf(s, star); expect(m2).toBeGreaterThan(m1 + 15); expect(LR.lOf(s).promises[0].status).toBe('kept'); expect(LR.lOf(s).leave[star.id].status).toBe('kept'); expect(LR.reasonOf(s, star)).not.toBe('bench');
  });
  it('tutulmayan söz: güven ve oyuncu memnuniyeti düşer, sonuç tek sefer', () => {
    const s = mkSave('M-TR-1'); const p = top(s)[1]; LR.promiseStart(s, p.id); const t0 = LR.lOf(s).trust; bench(s, p.id, 7); const pr = LR.lOf(s).promises[0]; expect(pr.status).toBe('broken'); const t1 = LR.lOf(s).trust; expect(t1).toBeLessThan(t0); bench(s, p.id, 3); expect(LR.lOf(s).promises.length).toBe(1); expect(LR.lOf(s).promises[0].status).toBe('broken');
  });
  it('maaş memnuniyeti: düşük maaş %, prim sezonda bir kez ve ekonomiye işler; takım konuşması tur başına bir kez; toplantı bekleme', () => {
    const s = mkSave('M-TR-1'); s.money = 1e6; const p = top(s)[0]; const w0 = LR.wageSat(s, p); p.contract.salary = Math.round(p.contract.salary * 0.5); expect(LR.wageSat(s, p)).toBeLessThan(w0); const m0 = s.money; expect(LR.bonus(s, p.id)).toEqual({ ok: true }); expect(s.money).toBe(m0 - p.contract.salary * LR.BONUS_WEEKS); expect(LR.bonus(s, p.id)).toEqual({ ok: false, err: 'already' });
    expect(LR.teamTalk(s, 'calm').ok).toBe(true); expect(LR.teamTalk(s, 'motivate')).toEqual({ ok: false, err: 'cooldown' }); expect(LR.meeting(s).ok).toBe(true); expect(LR.meeting(s)).toEqual({ ok: false, err: 'cooldown' }); s.round += 4; expect(LR.meeting(s).ok).toBe(true); s.money = 0; const q = top(s)[3]; expect(LR.bonus(s, q.id)).toEqual({ ok: false, err: 'common.insufficient' });
  });
  it('kaptan atanır; ikna güven gerektirir; gerçek maç döngüsü kancası çalışır ve takım morali dengeli kalır', () => {
    const s = mkSave('M-TR-1'); const c = top(s)[0]; expect(LR.setCaptain(s, c.id)).toEqual({ ok: true }); expect(LR.setCaptain(s, c.id).ok).toBe(false); const x = top(s)[4]; LR.lOf(s).leave[x.id] = { season: 1, round: 1, status: 'open' }; LR.lOf(s).trust = 30; expect(LR.resolveLeave(s, x.id, 'persuade')).toEqual({ ok: false, err: 'low_trust' }); LR.lOf(s).trust = 60; expect(LR.resolveLeave(s, x.id, 'persuade')).toEqual({ ok: true }); expect(LR.resolveLeave(s, x.id, 'list').ok).toBe(false);
    const s2 = mkSave('M-TR-1'); playRounds(s2, 6, pol); expect(Object.keys(LR.lOf(s2).sat).length).toBeGreaterThan(10); expect(LR.satOf(s2, s2.players[0].id).recent.length).toBeGreaterThan(0); expect(s2.morale).toBeGreaterThanOrEqual(15); expect(s2.morale).toBeLessThanOrEqual(100);
  });
});
