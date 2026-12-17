import { describe, it, expect, beforeEach } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as Cal from '../web-app/src/game/calendar';
import * as D from '../web-app/src/game/discipline';
import * as MS from '../web-app/src/game/matchservice';
import { useStore } from '../web-app/src/game/store';
import { simulateMatch } from '@fi/match-engine';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const noCups = (s: any) => { s.cups = { rights: [], eds: [], archive: [] }; return s; }; // lig takvimi testleri kupasız; kupa birleşimi v3-stage11'de
const mk = () => noCups(G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } }));
const nm = (id: string) => id;
const play = (s: G.Save) => { const f = G.myFixture(s)!; G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); return f; };

describe('6/64 kariyer takvimi', () => {
  beforeEach(() => { MS.reset(); });
  it('tarih matematiği: sezon 1 Eylül, maç günleri 7 gün arayla, ay ızgarası 42 hücre ve gün eşlemesi tutarlı', () => {
    expect(S.dateOf(1, 0).toISOString().slice(0, 10)).toBe('2026-09-01'); expect(S.dateOf(2, 0).toISOString().slice(0, 10)).toBe('2027-09-01');
    expect(S.matchDay(1)).toBe(6); expect(S.matchDay(2) - S.matchDay(1)).toBe(7); expect(S.dayOf(1, 2026, 8, 9)).toBe(8);
    const g = S.monthGrid(1, 2026, 8); expect(g.length).toBe(42); const cell = g.find((c) => c.inMonth && c.d === 9)!; expect(cell.day).toBe(8); expect(g[0].d).toBeGreaterThan(0);
    expect(S.windowOpen(10)).toBe(true); expect(S.windowOpen(80)).toBe(false);
  });
  it('olaylar gerçek kayıtlardan: maç günü fikstürden, oynanınca skor ve gelir geçmişten; işler ve sezon sonu', () => {
    const s = mk(); const f = Cal.nextMatch(s)!; const md = S.matchDay(f.round); const e = Cal.eventsOn(s, md, nm); expect(e.some((x) => x.kind === 'match' && x.ref === f.id && x.played === false)).toBe(true); expect(e.some((x) => x.kind === 'income' && x.source === 'rule')).toBe(true);
    expect(Cal.eventsOn(s, md + 1, nm).some((x) => x.kind === 'rest')).toBe(false); // oynanmadan dinlenme günü yok
    play(s); const e2 = Cal.eventsOn(s, md, nm); const m = e2.find((x) => x.kind === 'match')!; expect(m.played).toBe(true); expect(m.detail).toMatch(/^\d+–\d+$/); expect(e2.some((x) => x.kind === 'income' && x.source === 'record')).toBe(true); expect(Cal.eventsOn(s, md + 1, nm).some((x) => x.kind === 'rest')).toBe(true);
    expect(Cal.eventsOn(s, S.seasonEndDay(Cal.roundsOf(s)), nm).some((x) => x.kind === 'season')).toBe(true);
    const j = { id: 'J1', kind: 'training' as const, label: 'Antrenman', total: 72, left: 48, ads: 0, prods: 0, done: false, round: 1, meta: {} }; ((s as any).jobs ||= []).push(j); expect(Cal.eventsOn(s, Cal.calRead(s).day + 2, nm).some((x) => x.kind === 'job' && x.ref === 'J1')).toBe(true);
  });
  it('sonraki gün / sonraki maça git / belirli tarihe git: maç gününde durur, geçmişe gidilmez, aradaki günler tek kez işlenir', () => {
    const s = mk(); const f = Cal.nextMatch(s)!; const md = S.matchDay(f.round); expect(Cal.calRead(s).day).toBe(0);
    const r1 = Cal.advanceDay(s); expect(r1).toMatchObject({ ok: true, from: 0, to: 1 }); expect(Cal.goToDay(s, 3)).toMatchObject({ ok: true, to: 3, reason: 'target_reached' });
    const far = Cal.goToDay(s, md + 20); expect(far.to).toBe(md); expect(far.reason).toBe('match_due'); expect(Cal.advanceDay(s)).toMatchObject({ ok: false, reason: 'match_due' }); expect(Cal.goToDay(s, 2)).toMatchObject({ ok: false, reason: 'target_reached', days: 0 });
    play(s); expect(Cal.calRead(s).day).toBe(md); const nx = Cal.goToNextMatch(s); expect(nx.to).toBe(S.matchDay(f.round + 1)); expect(nx.reason).toBe('match_due');
  });
  it('gün atlamada para/sponsor/ceza/reklam-klan tarihi DEĞİŞMEZ (iki sponsor ödemesi yok); ceza yalnız oynanan maçla azalır', () => {
    const s = mk(); const p = s.players[3]; p.suspension = 2; D.recordPenalty(s, p.id, { kind: 'redNormal', total: 2, matchId: 'x', opponent: 'X', comp: 'league', round: 1, minute: 30, reason: 'r' }); G.autoPick(s); expect(s.lineupIds.includes(p.id)).toBe(false); expect(s.benchIds.includes(p.id)).toBe(false); // cezalı oyuncu kadroda olamaz (aksi halde maçta oynar ve ceza düşmez)
    const snap = () => JSON.stringify({ money: s.money, diamonds: s.diamonds, sus: s.players.map((q) => q.suspension), adsDay: s.adsDay, adsToday: s.adsToday, use: D.disc(s).use, hist: s.history.length, fans: s.fans });
    const before = snap(); const md = S.matchDay(Cal.nextMatch(s)!.round); Cal.goToDay(s, md); expect(Cal.calRead(s).day).toBe(md); expect(snap()).toBe(before); // gün atlama hiçbir ekonomik/ceza/reklam değerine dokunmaz
    const moneyBefore = s.money; play(s); expect(s.players[3].suspension).toBeLessThan(2); expect(s.history.length).toBe(1); expect(s.money).not.toBe(moneyBefore); // maç sonucu ekonomiyi bir kez işler
    const m2 = s.money; Cal.advanceDay(s); Cal.advanceDay(s); expect(s.money).toBe(m2);
  });
  it('süreli işler günlük 24 saat ilerler; tur toplamı sabit 168 saat (maç sonunda kalan eklenir, çift sayım yok)', () => {
    const run = (days: number) => { const s = mk(); const j = { id: 'J', kind: 'scout' as const, label: 'Gözlem', total: 400, left: 400, ads: 0, prods: 0, done: false, round: 1, meta: {} }; ((s as any).jobs ||= []).push(j); const md = S.matchDay(1); Cal.goToDay(s, days); const mid = (s as any).jobs[0].left; Cal.goToDay(s, md); play(s); return { mid, end: (s as any).jobs[0].left }; };
    const a = run(3), b = run(5); expect(a.mid).toBe(400 - 72); expect(b.mid).toBe(400 - 120); expect(a.end).toBe(400 - 168); expect(b.end).toBe(400 - 168); // gün gün de olsa doğrudan maça gitse de aynı sonuç
    const s = mk(); ((s as any).jobs ||= []).push({ id: 'J', kind: 'scout', label: 'G', total: 400, left: 400, ads: 0, prods: 0, done: false, round: 1, meta: {} }); play(s); expect((s as any).jobs[0].left).toBe(400 - 168); expect(Cal.calRead(s).day).toBe(S.matchDay(1));
  });
  it('aktif canlı maçta gün atlama yok; kritik karar (takım kurulmamış) durdurur', () => {
    const s = mk(); useStore.setState({ save: s, screen: 'home' } as any); const f = Cal.nextMatch(s)!; MS.start(f.id, 1); expect(Cal.advanceDay(s)).toMatchObject({ ok: false, reason: 'live_match', days: 0 }); expect(Cal.goToDay(s, 4)).toMatchObject({ ok: false, reason: 'live_match' }); MS.reset();
    (s as any).pendingClub = true; expect(Cal.advanceDay(s)).toMatchObject({ ok: false, reason: 'critical' });
  });
  it('eski kayıt migration: takvim yoksa oynanan son tura göre türetilir; yeni sezonda sıfırlanır; veri kaybı yok', () => {
    const s = mk(); play(s); play(s); delete (s as any).cal; const day = S.matchDay(2); expect(Cal.calRead(s).day).toBe(day); expect(Cal.calOf(s).day).toBe(day); expect((s as any).cal.season).toBe(1);
    const r = G.endSeason ? null : null; void r; s.season = 2; s.fixtures = []; expect(Cal.calRead(s)).toMatchObject({ season: 2, day: 0 });
  });
});
