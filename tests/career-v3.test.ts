import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as K from '../web-app/src/game/careerHist';
import * as Cups from '../web-app/src/game/cups';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
describe('51/64 futbolcu kariyer geçmişi', () => {
  it('lig maçları sezon × kulüp satırına yazılır; toplamlar oyuncu istatistiğiyle birebir; dakika bilinir', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 6, POL);
    let any = 0; for (const p of s.players) { const t = K.totals(s, p.id); expect(t.all.apps).toBe(p.stats.apps); expect(t.all.goals).toBe(p.stats.goals); expect(t.all.assists).toBe(p.stats.assists); expect(t.all.yellow).toBe(p.stats.yellow);
      if (p.stats.apps > 0) { any++; const ln = K.seasons(s, p.id)[0]; expect(ln.season).toBe(s.season); expect(ln.club).toBe('ME'); expect(ln.clubName).toBe(s.club.name); if (t.league.apps > 0) expect(t.league.minutes).toBeGreaterThan(0); expect(t.prior.apps).toBe(0); } }
    expect(any).toBeGreaterThan(10);
  });
  it('geçmiş veri yoksa uydurulmaz: eski istatistik tek "önceki toplam" satırı (sezon/kulüp/dakika bilinmiyor), yeni maçlar üstüne eklenir', () => {
    const s = mkSave('M-TR-1'); const p = s.players.find((x) => s.lineupIds.includes(x.id))!; p.stats.apps = 10; p.stats.starts = 8; p.stats.goals = 3; p.stats.assists = 2; p.stats.ratingSum = 70;
    expect(K.careerOf(s, p.id)).toBeUndefined(); playRounds(s, 3, POL); const c = K.careerOf(s, p.id)!; const prior = c.rows.filter((r) => r.comp === 'prior'); expect(prior.length).toBe(1);
    expect(prior[0]).toMatchObject({ season: null, club: null, clubName: null, minutes: null, apps: 10, goals: 3, assists: 2 }); const t = K.totals(s, p.id); expect(t.all.minutes).toBeNull(); expect(t.all.apps).toBe(p.stats.apps); expect(t.prior.apps).toBe(10);
    const ln = K.seasons(s, p.id); expect(ln[0].season).toBeNull(); expect(ln.length).toBeGreaterThanOrEqual(1);
  });
  it('ZORUNLU: transfer sonrası kariyer istatistikleri aynı ID ile kalır; transfer geçmişi ücretle yazılır', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 5, POL); s.money += 1e7; const p = s.players.filter((x) => x.stats.apps > 0 && (x as any)._loanLeft == null)[0]; const id = p.id; const before = K.totals(s, id).all; expect(before.apps).toBeGreaterThan(0);
    expect(K.transfers(s, id)).toEqual([]); Cal.calOf(s).day = 130; /* V4.0.3: kış dönemi açık */ const r = G.sell(s, id); expect(r.ok).toBe(true); expect(s.players.some((x) => x.id === id)).toBe(false);
    const after = K.totals(s, id).all; expect(after).toEqual(before); expect(K.careerOf(s, id)!.id).toBe(id);
    const tr = K.transfers(s, id); expect(tr.length).toBe(1); expect(tr[0].kind).toBe('sell'); expect(tr[0].fee).toBeGreaterThan(0); expect(tr[0].from).toBe(s.club.name); expect(tr[0].season).toBe(s.season);
    const row = K.roster(s).find((x) => x.id === id)!; expect(row.active).toBe(false); expect(row.apps).toBe(before.apps);
  });
  it('lig ve kupa ayrı; kupa maçları gerçek kupa akışından yazılır', () => {
    const s = mkSave('M-TR-1'); const ed = Cups.cupsOf(s).eds.find((e) => e.cup === 'national')!; for (let i = 0; i < 14 && !Cups.myNext(ed); i++) playRounds(s, 1, POL); const f = Cups.myNext(ed)!; playRounds(s, Math.max(1, f.round + 1 - s.round + 1), POL);
    const cupApps = s.players.reduce((a, p) => a + K.totals(s, p.id).cup.apps, 0); const leagueApps = s.players.reduce((a, p) => a + K.totals(s, p.id).league.apps, 0);
    expect(cupApps).toBeGreaterThan(0); expect(leagueApps).toBeGreaterThan(cupApps); for (const p of s.players) { const t = K.totals(s, p.id); expect(t.all.apps).toBe(p.stats.apps); expect(t.league.apps + t.cup.apps + t.prior.apps).toBe(p.stats.apps); }
  });
  it('başarılar arşivden: şampiyon kadro/oynayan oyuncuya; oynamayan kupaya sayılmaz', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 3, POL); const p = s.players.find((x) => x.stats.apps > 0)!, q = s.players.find((x) => x.stats.apps === 0 && x.id !== p.id)!; const arch = Cups.cupsOf(s).archive;
    arch.push({ id: `league:${s.season}`, cup: 'league', season: s.season, place: 'champion', day: 0, squad: [] } as any, { id: 'cupx', cup: 'world', season: s.season, place: 'champion', day: 0, squad: [{ id: q.id, name: q.name, pos: q.position }] } as any);
    expect(K.honours(s, p.id).map((h) => h.cup)).toEqual(['league']); expect(K.honours(s, q.id).map((h) => h.cup)).toEqual(['world']);
  });
  it('sakatlık kaydı; sözleşmesi biten genç ayrılır, 34+ emekli olur (aynı kimlik, geçmişi korunur)', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 2, POL); const old = s.players[1], young = s.players[2]; old.age = 36; old.contract.seasonsLeft = 1; young.age = 24; young.contract.seasonsLeft = 1; const oid = old.id, yid = young.id;
    K.recordInjury(s, young, 'hamstring', 3); expect(K.careerOf(s, yid)!.injuries).toEqual([{ season: s.season, round: s.round, type: 'hamstring', matches: 3 }]);
    playRounds(s, G.totalRounds(s) - s.round + 1, POL); const sum = G.endSeason(s); G.startNextSeason(s, sum);
    expect(K.careerOf(s, oid)!.end).toMatchObject({ kind: 'retired', age: 36 }); expect(K.careerOf(s, yid)!.end).toMatchObject({ kind: 'expired', age: 24 }); expect(s.players.some((x) => x.id === oid)).toBe(false);
    expect(K.totals(s, oid).all.apps).toBeGreaterThanOrEqual(0); expect(K.roster(s).find((x) => x.id === oid)!.active).toBe(false);
  });
  it('yeni sezonda yeni satır; ek kayıt olmadan eski kayıt (v1 save) açılır', () => {
    const s = mkSave('M-TR-1'); playRounds(s, G.totalRounds(s) + 2, POL); const p = s.players.find((x) => K.seasons(s, x.id).length >= 2)!; expect(p).toBeTruthy(); const ln = K.seasons(s, p.id); expect(ln[0].season).toBeLessThan(ln[1].season!);
    const old = JSON.parse(JSON.stringify(s)); delete old.pcareer; expect(K.roster(old).length).toBe(old.players.length); expect(K.seasons(old, old.players[0].id)).toEqual([]); expect(Cal.roundsOf(old)).toBeGreaterThan(0);
  });
});
