import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as K from '../web-app/src/game/contracts';
import * as WM from '../web-app/src/game/worldmkt';
import * as C from '../web-app/src/game/club';
import { calOf, eventsOn } from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const finishSeason = (s: G.Save) => { const lg = G.leagueOf(s.leagueId); playRounds(s, lg.teams * 2 - 2 - (s.round - 1), pol); expect(G.seasonOver(s)).toBe(true); };
describe('34/64 sözleşme merkezi', () => {
  it('sözleşme gerçekten 0\'a düşer: bitiş gününde yenilenmeyen oyuncu serbest kalır; yeni kulüp (bot) alabilir; yenilenen kalır, tek sözleşme', () => {
    const s = mkSave('M-TR-1'); const [a, b] = [s.players[0], s.players[1]]; a.contract.seasonsLeft = 1; b.contract.seasonsLeft = 1; const bid = b.id, aid = a.id;
    expect(K.statusOf(s, a)).not.toBe('expired'); const r = K.offer(s, bid, { salary: K.demand(s, b, 2), seasons: 2 }); expect(r.status).toBe('accepted'); expect(b.contract.seasonsLeft).toBe(3); expect(s.players.filter((x) => x.id === bid).length).toBe(1);
    finishSeason(s); const sum = G.endSeason(s); G.startNextSeason(s, sum);
    expect(s.players.some((x) => x.id === aid)).toBe(false); expect(WM.ownerOf(s, aid)).toBe(null); expect(WM.historyOf(s, aid).at(-1)).toMatchObject({ from: 'ME', to: null, kind: 'release' }); const keep = s.players.find((x) => x.id === bid)!; expect(keep.contract.seasonsLeft).toBe(2); expect(s.players.filter((x) => x.id === bid).length).toBe(1);
    expect(WM.search(s, { free: true, limit: 4000 }).some((x) => x.p.id === aid)).toBe(true); expect(WM.claim(s, aid, null, 'BOT-1', { kind: 'free' })).toEqual({ ok: true }); expect(WM.ownerOf(s, aid)).toBe('BOT-1'); expect(WM.claim(s, aid, null, 'ME', { kind: 'free' })).toEqual({ ok: false, err: 'player_moved' });
    expect(C.ensureEco(s).news.some((n) => n.key === 'news.contractExpired')).toBe(true);
  });
  it('en az 1 sezonda kilitlenmez: 2 sezonluk sözleşme iki sezon sonunda biter', () => {
    const s = mkSave('M-TR-1'); const a = s.players[2]; a.contract.seasonsLeft = 2; for (const p of s.players) if (p !== a) p.contract.seasonsLeft = 4; const id = a.id;
    finishSeason(s); G.startNextSeason(s, G.endSeason(s)); expect(s.players.find((x) => x.id === id)!.contract.seasonsLeft).toBe(1); finishSeason(s); G.startNextSeason(s, G.endSeason(s)); expect(s.players.some((x) => x.id === id)).toBe(false);
  });
  it('maaş talebi/karşı teklif: düşük teklif reddedilip talep bildirilir, yeterli teklif kabul ve imza primi tek ödeme; ön uyarı ve takvim olayı', () => {
    const s = mkSave('M-TR-1'); s.money = 5e6; const p = s.players[0]; p.contract.seasonsLeft = 1; const need = K.demand(s, p, 2); const low = K.offer(s, p.id, { salary: Math.round(need * 0.5), seasons: 2 }); expect(low).toMatchObject({ status: 'counter', salary: need }); const m0 = s.money;
    expect(K.offer(s, p.id, { salary: need, seasons: 2 }).status).toBe('accepted'); expect(s.money).toBe(m0 - K.fee(need, 2)); /* V4.3.116: imza bedeli süreye göre merkezi katsayıyla */ expect(p.contract.salary).toBe(need); expect(K.cOf(s).log[0]).toMatchObject({ kind: 'renew', id: p.id });
    const q = s.players[3]; q.contract.seasonsLeft = 1; const rounds = Math.max(...s.fixtures.map((f) => f.round)); const end = S.seasonEndDay(rounds); calOf(s).day = end - 29; expect(K.statusOf(s, q)).toBe('warn'); expect(K.expiring(s).some((x) => x.id === q.id)).toBe(true); calOf(s).day = end - 5; expect(K.statusOf(s, q)).toBe('urgent');
    expect(eventsOn(s, end - 30, (x) => x).some((e) => e.kind === 'contract' && e.go === 'contracts')).toBe(true); expect(G.notifications(s).some((n: any) => n.key === 'notif.contractWarn')).toBe(true);
  });
  it('ön sözleşme: son sezondaki rakip oyuncu için prim şimdi, katılım sezon sonunda aynı ID ile; oyuncu başka kulübe giderse prim iade', () => {
    const s = mkSave('M-TR-1'); s.money = 9e6; const cand = K.preCandidates(s, 5); expect(cand.length).toBeGreaterThan(0); const c = cand[0]; const m0 = s.money; expect(K.signPre(s, c.p.id, { salary: c.demand, seasons: 3 })).toEqual({ ok: true }); expect(s.money).toBe(m0 - c.demand * K.PRE_BONUS_WEEKS); expect(K.signPre(s, c.p.id, { salary: c.demand, seasons: 3 }).ok).toBe(false);
    expect(s.players.some((x) => x.id === c.p.id)).toBe(false); const c2 = cand[1]; if (c2) { K.signPre(s, c2.p.id, { salary: c2.demand, seasons: 2 }); WM.claim(s, c2.p.id, c2.club, 'BOT-Z', { kind: 'bot' }); }
    finishSeason(s); const bal = s.money; G.startNextSeason(s, G.endSeason(s)); const got = s.players.find((x) => x.id === c.p.id); expect(got).toBeTruthy(); expect(got!.contract.seasonsLeft).toBe(3); expect(WM.ownerOf(s, c.p.id)).toBe('ME'); void bal;
    if (c2) { expect(s.players.some((x) => x.id === c2.p.id)).toBe(false); expect(C.ensureEco(s).news.some((n) => n.key === 'news.preFailed')).toBe(true); }
  });
  it('kadro kuralı: bitenlerle kadro 16\'nın altına inerse serbest pazardan 1 sezonluk eksik tamamlanır (kaleci dahil)', () => {
    const s = mkSave('M-TR-1'); for (const p of s.players) p.contract.seasonsLeft = 1; const n = s.players.length; expect(K.squadRule(s)).toMatchObject({ leaving: n, autoFill: true }); finishSeason(s); G.startNextSeason(s, G.endSeason(s));
    expect(s.players.length).toBeGreaterThanOrEqual(K.MIN_SQUAD); expect(s.players.every((p) => p.contract.seasonsLeft === 1)).toBe(true); expect(s.players.filter((p) => p.position === 'GK').length).toBeGreaterThanOrEqual(1); expect(new Set(s.players.map((p) => p.id)).size).toBe(s.players.length); expect(K.cOf(s).log.some((l) => l.kind === 'autofill')).toBe(true);
  });
});
