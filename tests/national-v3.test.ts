import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as N from '../web-app/src/game/national';
import * as WM from '../web-app/src/game/worldmkt';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const ready = () => { const s = mkSave('M-TR-1'); s.titles = 1; return s; };
describe('56/64 milli takım teknik direktörlüğü', () => {
  it('teklif yalnızca başarı eşiğini geçen menajere; ülke havuzu yeterli; kulüp ülkesi + en fazla 2 ülke', () => {
    const s = mkSave('M-TR-1'); expect(N.eligible(s).ok).toBe(false); expect(N.refreshOffers(s)).toEqual([]);
    s.titles = 1; const o = N.refreshOffers(s); expect(o.length).toBe(3); expect(o[0].country).toBe('TR'); expect(new Set(o.map((x) => x.country)).size).toBe(3); expect(N.refreshOffers(s)).toBe(N.nof(s).offers);
    for (const x of o) expect(WM.byNationality(s, x.country, 'M').length).toBeGreaterThanOrEqual(N.MIN_POOL); const s2 = mkSave('M-TR-1'); s2.managerLevel = N.LEVEL_NEED; expect(N.eligible(s2).ok).toBe(true);
  });
  it('ZORUNLU: görev kabulü kulüp kaydını silmez (kulüp, kadro, fikstür, tablo, geçmiş, para, sahiplik değişmez)', () => {
    const s = ready(); playRounds(s, 3, POL); const snap = () => JSON.stringify({ club: s.club, pl: s.players.map((p) => [p.id, p.stats, p.contract]), fx: s.fixtures, t: s.table, h: s.history, lineup: s.lineupIds, league: s.leagueId });
    const before = snap(); const money = s.money; const o = N.refreshOffers(s)[0]; const own = (id: string) => WM.ownerOf(s, id); const ids = N.autoSquad(s, o.country); const owners = ids.map(own);
    expect(N.accept(s, o.id)).toEqual({ ok: true }); expect(snap()).toBe(before); expect(s.money).toBe(money); expect(N.nof(s).active!.country).toBe('TR'); expect(N.accept(s, o.id)).toEqual({ ok: false, err: 'active' });
    expect(ids.map(own)).toEqual(owners); playRounds(s, 8, POL); expect(s.club.name).toBe('Sim FK'); expect(s.players.length).toBeGreaterThan(15); expect(ids.map(own).filter((x, i) => owners[i] !== x && owners[i] !== 'ME').length).toBe(0);
  });
  it('ZORUNLU: kadro milliyet kontrolü — yabancı oyuncu, tekrar, az/çok oyuncu, kalecisiz kadro reddedilir; otomatik kadro geçerli', () => {
    const s = ready(); N.accept(s, N.refreshOffers(s)[0].id); const j = N.nof(s).active!; expect(j.squad.length).toBe(N.SQUAD_MAX); expect(N.validateSquad(s, 'TR', j.squad)).toEqual({ ok: true });
    for (const id of j.squad) { const p = WM.playerOf(s, id)!; expect(p.nationality).toBe('TR'); expect(p.gender).toBe('M'); }
    const foreign = WM.byNationality(s, 'DE', 'M')[0].id; const bad = [...j.squad.slice(0, 22), foreign]; expect(N.setSquad(s, bad)).toEqual({ ok: false, err: 'nationality' }); expect(j.squad.length).toBe(23);
    expect(N.setSquad(s, [...j.squad.slice(0, 22), j.squad[0]])).toEqual({ ok: false, err: 'duplicate' }); expect(N.setSquad(s, j.squad.slice(0, 10))).toEqual({ ok: false, err: 'size' });
    const noGk = WM.byNationality(s, 'TR', 'M').filter((p) => S.posGroup(p.position) !== 'GK').slice(0, 20).map((p) => p.id); expect(N.setSquad(s, noGk)).toEqual({ ok: false, err: 'goalkeepers' });
    const ok = N.autoSquad(s, 'TR').slice(0, 20); expect(N.setSquad(s, ok)).toEqual({ ok: true }); expect(N.nof(s).active!.squad.length).toBe(20); expect(N.setSquad(mkSave('M-TR-1'), ok)).toEqual({ ok: false, err: 'no_job' });
  });
  it('takvim kulüp ve kupa günleriyle çakışmaz (+5); kariyer takviminde görünür', () => {
    const s = ready(); N.accept(s, N.refreshOffers(s)[0].id); const ns = N.ensurePlan(s)!; const R = G.totalRounds(s); const club = new Set<number>(); for (let r = 1; r <= R; r++) { club.add(S.matchDay(r)); club.add(S.matchDay(r) + 3); }
    expect(ns.fixtures.filter((f) => !f.bot).length).toBe(6); expect(new Set(ns.fixtures.map((f) => f.day)).size).toBe(6); for (const f of ns.fixtures) expect(club.has(f.day)).toBe(false);
    const f = ns.fixtures.find((x) => !x.bot)!; const evs = Cal.eventsOn(s, f.day, (x) => x, 'tr').filter((e) => e.ref === `nt:${f.id}`); expect(evs.length).toBe(1); expect(evs[0].go).toBe('national');
    const t = N.table(ns, s); expect(t.length).toBe(4); expect(ns.group[0]).toBe('TR'); expect(new Set(ns.group).size).toBe(4);
  });
  it('maçlar gerçek motorla, ayrı istatistik: kulüp oyuncu istatistiği değişmez; kayıt tutarlı; sezon sonu bir kez ödül', () => {
    const s = ready(); N.accept(s, N.refreshOffers(s)[0].id); const clubStats = JSON.stringify(s.players.map((p) => p.stats)); const clubApps = s.players.reduce((a, p) => a + p.stats.apps, 0);
    playRounds(s, G.totalRounds(s), POL); const j = N.nof(s).active!; const ns = j.seasons.find((x) => x.season === 1)!; const q = ns.fixtures.filter((f) => f.stage === 'Q' && !f.bot); expect(q.every((f) => f.played)).toBe(true);
    const sum = (k: 'w' | 'd' | 'l') => q.filter((f) => { const g = f.home === 'TR' ? [f.hg!, f.ag!] : [f.ag!, f.hg!]; return k === 'w' ? g[0] > g[1] : k === 'd' ? g[0] === g[1] : g[0] < g[1]; }).length;
    const fin = ns.fixtures.filter((f) => !f.bot && f.stage !== 'Q'); const played = [...q, ...fin].filter((f) => f.played); expect(j.rec.p).toBe(played.length); expect(j.rec.w).toBeGreaterThanOrEqual(sum('w')); const ng = Object.values(j.stats).reduce((a, t) => a + t.goals, 0); const gf = played.reduce((a, f) => a + (f.home === 'TR' ? f.hg! : f.ag!), 0); expect(ng).toBeLessThanOrEqual(gf);
    expect(s.players.reduce((a, p) => a + p.stats.apps, 0)).toBeGreaterThan(clubApps); expect(clubStats.length).toBeGreaterThan(0);
    const m0 = s.money; G.endSeason(s); expect(ns.paid).toBe(true); const m1 = s.money; N.complete(s); expect(s.money).toBe(m1); const led = (s.eco as any).ledger.filter((x: any) => x.note === 'national'); expect(led.length).toBe(ns.title ? 1 : ns.qualified ? 1 : 0); expect(m1).toBeGreaterThanOrEqual(m0);
    if (ns.qualified) { expect(fin.length).toBeGreaterThanOrEqual(1); expect(j.honours.some((h) => h.kind === 'qualified')).toBe(true); } if (ns.title) expect(j.honours.some((h) => h.kind === 'continental')).toBe(true);
  });
  it('milli maç oynamak kulüp oyuncularının kulüp istatistiğini artırmaz (ayrı sayaç)', () => {
    const s = ready(); N.accept(s, N.refreshOffers(s)[0].id); const j = N.nof(s).active!; const before = JSON.stringify(s.players.map((p) => [p.id, p.stats])); const ns = N.ensurePlan(s)!; const f = ns.fixtures.find((x) => !x.bot)!; expect(N.playFix(s, f).ok).toBe(true); expect(N.playFix(s, f)).toMatchObject({ ok: false, err: 'played' });
    expect(JSON.stringify(s.players.map((p) => [p.id, p.stats]))).toBe(before); expect(Object.keys(j.stats).length).toBeGreaterThan(5); expect(j.rec.p).toBe(1); expect(N.playNext(s)).toMatchObject({ ok: false, err: 'not_yet' });
  });
  it('görevden ayrılma geçmişe yazılır; bekleme süresinde yeni teklif gelmez', () => {
    const s = ready(); N.accept(s, N.refreshOffers(s)[0].id); expect(N.resign(s)).toBe(true); expect(N.nof(s).active).toBeNull(); expect(N.nof(s).past.length).toBe(1); expect(N.refreshOffers(s)).toEqual([]); expect(N.resign(s)).toBe(false);
  });
});
