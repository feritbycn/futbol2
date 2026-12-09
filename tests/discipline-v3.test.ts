import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as D from '../web-app/src/game/discipline';
import * as Cups from '../web-app/src/game/cups';
import { calOf, goToDay } from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const DAY = 86_400_000; const NOW = Date.UTC(2026, 0, 10, 12);
const ban = (s: G.Save, i: number, kind: S.PenaltyKind, total: number, comp: 'league' | 'cup' | 'clan' = 'league') => { const p = s.players[i]; p.suspension = total; D.recordPenalty(s, p.id, { kind, total, matchId: `m${i}`, opponent: 'X', comp, round: 1, minute: 33, reason: 'test' }); D.disc(s).inv.yellowPardon = 9; D.disc(s).inv.redReduce = 9; return p; };
describe('41/64 disiplin merkezi', () => {
  it('günde 2 farklı oyuncu (reklam + ürün ORTAK): üçüncü oyuncuya hem ürün hem reklam reddedilir; aynı oyuncuya devam serbest', () => {
    const s = mkSave('M-TR-1'); const a = ban(s, 0, 'yellowAcc', 1), b = ban(s, 1, 'yellowAcc', 1), c = ban(s, 2, 'yellowAcc', 1), x = ban(s, 3, 'redNormal', 3);
    expect(D.adWatched(s, a.id, NOW)).toMatchObject({ ok: true, info: { reduced: true } }); expect(D.useProduct(s, 'yellowPardon', b.id, NOW).ok).toBe(true); expect(b.suspension).toBe(0);
    expect(D.useProduct(s, 'yellowPardon', c.id, NOW)).toEqual({ ok: false, err: 'player_limit' }); expect(D.adWatched(s, c.id, NOW)).toEqual({ ok: false, err: 'player_limit' }); expect(D.useProduct(s, 'redReduce', x.id, NOW)).toEqual({ ok: false, err: 'player_limit' }); expect(c.suspension).toBe(1); expect(D.disc(s).inv.yellowPardon).toBe(8);
    expect(D.todayUse(s, NOW).players.sort()).toEqual([a.id, b.id].sort()); expect(D.useProduct(s, 'yellowPardon', c.id, NOW + DAY).ok).toBe(true); // ertesi İstanbul günü yenilenir
  });
  it('aynı oyuncu aynı ceza günde en fazla 1 maç azalır (ürün+reklam birlikte); ertesi gün devam', () => {
    const s = mkSave('M-TR-1'); const p = ban(s, 0, 'redNormal', 3); expect(D.useProduct(s, 'redReduce', p.id, NOW)).toMatchObject({ ok: true, info: { left: 2 } }); expect(D.useProduct(s, 'redReduce', p.id, NOW)).toEqual({ ok: false, err: 'penalty_daily_limit' });
    for (let i = 0; i < 3; i++) D.adWatched(s, p.id, NOW); expect(p.suspension).toBe(2); expect(D.useProduct(s, 'redReduce', p.id, NOW + DAY)).toMatchObject({ ok: true, info: { left: 1 } }); expect(D.disc(s).inv.redReduce).toBe(7);
  });
  it('ağır ceza, kurul cezası ve resmi klan kartı ürün/reklamla azalmaz; ürün düşmez; yanlış tür reddedilir', () => {
    const s = mkSave('M-TR-1'); const sev = ban(s, 0, 'redSevere', 4), brd = ban(s, 1, 'board', 5); (s as any).clan = { id: 1 }; const cl = ban(s, 2, 'redNormal', 3, 'clan'); const yel = ban(s, 3, 'yellowAcc', 1);
    expect(D.useProduct(s, 'redReduce', sev.id, NOW)).toEqual({ ok: false, err: 'severe' }); expect(D.useProduct(s, 'redReduce', brd.id, NOW)).toEqual({ ok: false, err: 'severe' }); expect(D.useProduct(s, 'redReduce', cl.id, NOW)).toEqual({ ok: false, err: 'official_clan' });
    expect(D.useProduct(s, 'redReduce', yel.id, NOW)).toEqual({ ok: false, err: 'wrong_kind' }); expect(D.adWatched(s, sev.id, NOW).ok).toBe(false); expect(D.adWatched(s, brd.id, NOW).ok).toBe(false); expect([sev.suspension, brd.suspension, cl.suspension, yel.suspension]).toEqual([4, 5, 3, 1]); expect(D.disc(s).inv.redReduce).toBe(9);
    D.disc(s).inv.defenseFile = 1; const r = D.appealPenalty(s, sev.id, true); expect(r.ok).toBe(true); expect(sev.suspension).toBeGreaterThanOrEqual(3); expect(D.appealPenalty(s, sev.id, false)).toEqual({ ok: false, err: 'appeal_used' }); // ağır cezada itiraz tam kaldırmaz, tek hak
  });
  it('ilerleme ceza ID\'sine bağlı ve kalıcı; tamamlanınca bir kez düşer, tekrar ödül yok; doğal bitişte kayıt kapanır ve ilerleme silinir', () => {
    const s = mkSave('M-TR-1'); const p = ban(s, 0, 'redNormal', 3); const id = D.activeOf(s, p.id)!.id; D.adWatched(s, p.id, NOW); D.adWatched(s, p.id, NOW); expect(D.disc(s).ads[id]).toBe(2); expect(p.suspension).toBe(3);
    const r = D.adWatched(s, p.id, NOW); expect(r).toMatchObject({ ok: true, info: { reduced: true } }); expect(p.suspension).toBe(2); expect(D.disc(s).ads[id]).toBe(0); expect(D.adWatched(s, p.id, NOW)).toEqual({ ok: false, err: 'penalty_daily_limit' }); expect(p.suspension).toBe(2);
    D.adWatched(s, p.id, NOW + DAY); expect(D.disc(s).ads[id]).toBe(1); p.suspension = 1; D.onSuspensionsTick(s, [p.id]); p.suspension = 0; D.onSuspensionsTick(s, [p.id]); const rec: any = D.disc(s).pen.find((x) => x.id === id); expect(rec.ended).toBeTruthy(); expect(D.disc(s).ads[id]).toBeUndefined();
  });
  it('ceza yalnız GEÇERLİ resmi maçla düşer: gün atlama düşürmez, lig maçı düşürür, kupa maçı düşürür; aktif maçta (canlı) ürün/reklam/itiraz kapalı', async () => {
    const s = mkSave('M-TR-1'); const p = s.players[s.players.length - 1]; p.suspension = 3; D.recordPenalty(s, p.id, { kind: 'redNormal', total: 3, matchId: 'x', opponent: 'Y', comp: 'league', round: 1, minute: 10, reason: 'red' }); s.lineupIds = s.lineupIds.filter((i) => i !== p.id);
    goToDay(s, calOf(s).day + 3); expect(p.suspension).toBe(3); playRounds(s, 1, pol); expect(p.suspension).toBe(2);
    const live = await import('../web-app/src/game/live'); const lv: any = live; if (typeof lv.__setLive === 'function') { lv.__setLive('m1'); expect(D.useProduct(s, 'redReduce', p.id, NOW)).toEqual({ ok: false, err: 'in_match' }); expect(D.appealPenalty(s, p.id, false)).toEqual({ ok: false, err: 'in_match' }); lv.__setLive(null); }
    const ids = s.clubsInLeague.filter((x) => x !== 'ME').slice(0, 15); const ed = S.buildEdition('europe', s.season, [{ id: 'ME', strength: 90, country: 'TR' }, ...ids.map((id, i) => ({ id, strength: 70 - i, country: G.clubDef(s, id).country }))], 'ME', 38); Cups.cupsOf(s).eds.push(ed); p.suspension = 2;
    const r = Cups.playMine(s, ed.id, { force: true, auto: true }); expect(r.ok).toBe(true); expect(p.suspension).toBeLessThanOrEqual(1); // kupa maçı resmi: ceza 1 düştü (oyuncu oynamadı)
  });
});
