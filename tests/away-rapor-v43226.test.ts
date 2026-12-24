import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as NL from '../web-app/src/game/notifLog';
import * as R from '../web-app/src/game/awayReport';
import * as J from '../web-app/src/game/jobs';
import * as WR from '../web-app/src/game/wageReq';
import { jobName, SYS_NAMES } from '../web-app/src/game/labels';
import { srvTitle } from '../web-app/src/screens/away';
import { eventsOn } from '../web-app/src/game/calendar';
import { summaryOf } from '../web-app/src/screens/match';
const rd = (p: string) => readFileSync(p, 'utf8'); const H = 3600_000;
const mk = (n: string): G.Save => { const s = G.newSave({ lang: 'tr', username: n, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any); (s as any).seasonStarted = true; return s; };
const leave = (s: G.Save) => { const at = Date.now() - 3 * H; NL.sync(s, at - H); NL.touchSeen(s, at); return at; };
const play = (s: G.Save, n: number) => { for (let i = 0; i < n; i++) { const f = G.myFixture(s)!; G.autoPick(s); G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f)) as any); } };
const add = (s: G.Save, n: number, at: number, o: any) => { for (let i = 0; i < n; i++) NL.addEntry(s, { ...o, id: `${o.id}${i}`, body: `${s.players[i % s.players.length].name} · x` }, at + H + i); };
const cat = (r: R.Report, id: string) => r.cats.find((c) => c.id === id);

describe('V4.3.226 kulüp faaliyet raporu', () => {
  it('maçlar, antrenman ve finans gerçek kayıttan; 14 maç eksiksiz sayılır; ekranı açmak hiçbir bakiyeyi değiştirmez', () => {
    const s = mk('r1'); play(s, 2); const at = leave(s); const l0 = C.ensureEco(s).nextLedger; play(s, 14); NL.sync(s); add(s, 72, at, { id: 'tr:a', cat: 'training', icon: 'dumbbell', title: 'ANTRENMAN TAMAMLANDI' }); add(s, 7, at, { id: 'tr:b', cat: 'training', icon: 'heart', title: 'DİNLENME TAMAMLANDI' });
    const dg = NL.takeAwayDigest(s)!; expect(dg.rows.find((x) => x.k === 'matches')!.val).toBe(String(dg.d.matches)); const snap = JSON.stringify([s.money, s.diamonds, C.ensureEco(s).ledger, s.players.length, s.history]);
    R.openRep(s); const r = R.buildReport(s); const lig = r.matches.filter((m) => m.key.startsWith('l:')); expect(lig).toHaveLength(14); expect(new Set(r.matches.map((m) => m.rk || m.key)).size).toBe(r.matches.length); expect(dg.d.matches).toBe(r.matches.length); expect(r.trainings).toBe(72); expect(r.mins).toBeGreaterThanOrEqual(179);
    expect(cat(r, 'training')!.lines).toEqual(expect.arrayContaining(['72 antrenman tamamlandı.', '7 futbolcu dinlenerek toparlandı.'])); expect(cat(r, 'matches')!.lines[0]).toBe(`${r.matches.length} maç otomatik oynandı.`);
    const led = C.ensureEco(s).ledger.filter((l: any) => l.id >= l0); const inc = led.filter((l: any) => l.amt > 0).reduce((a: number, l: any) => a + l.amt, 0), exp = -led.filter((l: any) => l.amt < 0).reduce((a: number, l: any) => a + l.amt, 0); expect(r.fin).toMatchObject({ inc, exp, net: inc - exp }); expect(r.fin.rows.reduce((a, x) => a + x.amt, 0)).toBe(inc - exp); expect(r.fin.rows.find((x) => x.id === 'match')!.amt).toBeGreaterThan(0);
    for (const m of lig) { const h = summaryOf(s, { key: m.rk }) as any; const q = s.history.find((x) => x.rk === m.rk)!; expect([h.round, h.gf, h.ga]).toEqual([q.round, q.gf, q.ga]); expect(m.res).toBe(q.gf > q.ga ? 'W' : q.gf < q.ga ? 'L' : 'D'); expect(m.date).toMatch(/\d{4}/); }
    for (let i = 0; i < 3; i++) { R.openRep(s); R.buildReport(s); } expect(JSON.stringify([s.money, s.diamonds, C.ensureEco(s).ledger, s.players.length, s.history])).toBe(snap); expect(((s as any).nlog as any[]).filter((x) => x.id.startsWith('tr:')).length).toBe(79); // özgün bildirimler durur
  });
  it('görüntülenen gelişme yeniden "yeni" olmaz; görüntülenmeyen yokluk sonrakine eklenir', () => {
    const s = mk('r2'); let at = leave(s); add(s, 3, at, { id: 'tr:a', cat: 'training', icon: 'dumbbell', title: 't' }); expect(NL.takeAwayDigest(s)).toBeTruthy(); expect(NL.takeAwayDigest(s)).toBeNull(); (s as any).lastSeen = Date.now() - 2 * H; at = Date.now() - 2 * H; (s as any).awayRep.spans[0].to = at - 1; for (const x of (s as any).nlog) if (x.id.startsWith('tr:a')) x.at = at - 10; add(s, 2, at, { id: 'tr:b', cat: 'training', icon: 'dumbbell', title: 't' }); NL.takeAwayDigest(s); expect(R.buildReport(s).trainings).toBe(5); // ikisi de rapora girer
    R.openRep(s); expect(G.notifications(s).some((n) => n.key === 'notif.away')).toBe(false); (s as any).lastSeen = Date.now() - H; for (const x of (s as any).nlog) if (x.id.startsWith('tr:')) x.at = Date.now() - 2 * H; NL.addEntry(s, { id: 'tr:c', cat: 'training', icon: 'dumbbell', title: 't', body: 'Yeni · x' }, Date.now() - 1000); NL.takeAwayDigest(s); expect(R.buildReport(s).trainings).toBe(1);
  });
  it('gelişme yoksa rapor boş, sıfır kategori gösterilmez', () => { const s = mk('r3'); leave(s); expect(NL.takeAwayDigest(s)).toBeNull(); const r = R.buildReport(s); expect([r.total, r.cats.length, r.champs.length]).toEqual([0, 0, 0]); });
  it('teknik kimlik görünmez: seat/capacity ve 22 sistemin tamamı Türkçe; süreçler ve takvim de aynı adı kullanır', () => {
    expect(S.STADIUM_SYSTEMS.every((x) => SYS_NAMES[x.id])).toBe(true); const j = (sys: string, level = 1): any => ({ id: `ss-${sys}`, kind: 'stadsys', label: `${sys} ${level}`, total: 1, left: 0, ads: 0, prods: 0, done: true, round: 1, meta: { sys, level } }); expect(jobName(j('seat'))).toBe('Koltuk konforu · Seviye 1'); expect(jobName(j('capacity'))).toBe('Kapasite · Seviye 1'); for (const x of S.STADIUM_SYSTEMS) if (x.id !== 'var' && x.id !== 'vip') expect(jobName(j(x.id))).not.toMatch(new RegExp(`\\b${x.id}\\b`));
    const s = mk('r4'); J.jobsOf(s).push(j('seat'), j('capacity')); R.openRep(s); const c = cat(R.buildReport(s), 'stadium')!; expect(c.lines[0]).toBe('2 tesis geliştirmesi tamamlandı.'); expect(c.items.map((x) => x.title).join()).toMatch(/Koltuk konforu.*Kapasite/); expect(JSON.stringify(R.buildReport(s).cats)).not.toMatch(/seat 1|capacity 1/);
    J.jobsOf(s).push({ ...j('seat', 2), id: 'q', done: false, left: 1 }); const days = Array.from({ length: 4 }, (_, i) => eventsOn(s, ((s as any).cal?.day ?? 0) + i, (x) => x)).flat(); expect(days.map((e) => e.title).join()).not.toMatch(/seat/); expect(rd('web-app/src/screens/jobs.tsx')).toContain("stadsys: ['Stadyum sistemi'"); expect(rd('web-app/src/screens/jobs.tsx')).not.toContain('j.label');
    for (const x of ['tournament_final', 'league_promotion', 'bilinmeyen_tur']) expect(srvTitle({ key: 'n', kind: 'news', type: x, ts: 1, go: 'clan' })).not.toContain('_');
  });
  it('önemli gelişmeler şu anki durumdan ve doğru ekrana; çözülünce düşer', () => {
    const s = mk('r5'); const at = leave(s); const [a, b, c] = s.players; s.offers = [{ id: 'O1', playerId: a.id, club: 'X', price: 5000 }]; WR.wOf(s).reqs.push({ id: 'w1', pid: b.id, season: 1, round: 1, cause: 'offer', cur: 100, ask: 150, deadline: 9, status: 'open' } as any); c.injury = { type: 'x', matchesLeft: 2 } as any; NL.addEntry(s, { id: 'trinj:1', cat: 'team', icon: 'injury', tone: 'neg', title: 'S', body: `${c.name} · 2 maç`, params: { pid: c.id } }, at + H); NL.addEntry(s, { id: 'n:77', cat: 'system', icon: 'press', tone: 'neg', key: 'news.press.broken', go: 'press' }, at + H);
    NL.takeAwayDigest(s); const im = () => R.buildReport(s).imp; expect(im().map((x) => [x.key, x.pid, x.go])).toEqual(expect.arrayContaining([['of:O1', a.id, 'offers'], ['wr:w1', b.id, 'wageReq'], [`in:${c.id}`, c.id, 'health'], ['prom', undefined, 'press']])); expect(cat(R.buildReport(s), 'alerts')!.n).toBe(1); s.offers = []; c.injury = null as any; expect(im().some((x) => /^(of|in):/.test(x.key))).toBe(false);
  });
  it('şampiyonluk yalnız yokken kazanılan; ödül defterden okunur, yeniden verilmez; klan savaşı sayısı ve klan olayları birleşir', () => {
    const s = mk('r6'); const cs = ((s as any).cups ||= { eds: [], archive: [] }); cs.archive ||= []; cs.archive.push({ id: 'eski', cup: 'national', season: 1, place: 'champion', day: 1 }); leave(s); cs.archive.push({ id: 'yeni', cup: 'europe', season: 1, place: 'champion', day: 2 }, { id: 'f', cup: 'world', season: 1, place: 'final', day: 3 }); C.book(s, { cat: 'prizes', amt: 9000, key: 'prz:europe:yeni:p1' }); const m = s.money;
    NL.takeAwayDigest(s, undefined, undefined, { wars: { n: 3, w: 2, d: 0, l: 1, names: ['A 9–3'] } }); R.openRep(s, [{ key: 'n:1', kind: 'news', type: 'war_result', ts: 1, go: 'clanWar', data: { result: 'W', mine: 9, theirs: 3 } }, { key: 'l:1', kind: 'finance', type: 'sponsor', ts: 2, go: 'clanFinance', data: { amount: 50 } }] as any); R.openRep(s, [{ key: 'n:1', kind: 'news', type: 'war_result', ts: 1, go: 'clanWar' }] as any);
    const r = R.buildReport(s, { srv: srvTitle }); expect(r.champs.map((x) => [x.id, x.prize])).toEqual([['yeni', 9000]]); expect(s.money).toBe(m); expect(cat(r, 'clan')).toMatchObject({ n: 4, lines: ['3 klan savaşı sonuçlandı.', '2 galibiyet, 1 mağlubiyet', '1 klan gelişmesi.'] }); expect(cat(r, 'clan')!.items.filter((x) => x.key === 'n:1')).toHaveLength(1);
  });
  it('kutlama yalnız düğmeyle ve kayıt yazmadan; menü sırası aynı; süre metni', () => {
    const a = rd('web-app/src/screens/away.tsx'); expect(a).not.toMatch(/playReal|C\.book|addXp|\.money ?[+-]=/); expect(a.match(/CV\.play\(/g)).toHaveLength(1); expect(a).toContain('onClick={() => celeb(c)}'); expect(rd('web-app/src/styles.css')).toContain('.nav-main button{flex:1 1 0;min-height:0'); expect([R.duration(27 * 60), R.duration(65), R.duration(0)]).toEqual(['1 gün 3 sa', '1 sa 5 dk', '1 dk']);
  });
});
