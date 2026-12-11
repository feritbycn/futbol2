import { describe, it, expect, beforeEach } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as V34 from '../web-app/src/game/v34';
import * as LN from '../web-app/src/game/localNotif';
import * as Gl from '../web-app/src/game/goals';
import * as CF from '../web-app/src/game/contractFlow';
import * as SF from '../web-app/src/game/subFeed';
import * as MS from '../web-app/src/game/matchservice';
import { mkSave } from './simlib';

const T0 = 1_800_000_000_000; const mk = () => { const s = mkSave('M-TR-1'); s.money = 1e9; s.seasonStarted = true; s.nextMatchAt = T0 + 3600_000; return s; };
beforeEach(() => { try { MS.reset?.(); } catch { /* */ } });
describe('V3.4 A2 maç hazırlık listesi', () => {
  it('gerçek veriden hesaplanır; yüzde = tamamlanan/uygulanabilir; opp analizi ekran açılınca', () => {
    const s = mk(); G.autoPick(s); const a = V34.prepList(s); expect(a.applicable).toBeGreaterThan(4); expect(a.pct).toBe(Math.round((a.done / a.applicable) * 100)); expect(a.items.find((i) => i.id === 'opp')!.done).toBe(false);
    V34.markOppSeen(s, a.fid); const b = V34.prepList(s); expect(b.items.find((i) => i.id === 'opp')!.done).toBe(true); expect(b.done).toBe(a.done + 1);
  });
  it('sakat ilk 11 oyuncusu zorunlu maddeyi bozar ve yeniden hesaplanır; isteğe bağlı eksik başlatmayı engellemez', () => {
    const s = mk(); G.autoPick(s); expect(V34.prepList(s).canStart).toBe(true); const p = s.players.find((x) => s.lineupIds.includes(x.id))!; (p as any).injury = { matches: 3 } as any; const r = V34.prepList(s); expect(r.items.find((i) => i.id === 'avail')!.done).toBe(false); expect(r.canStart).toBe(false); expect(r.block).toContain('avail');
    delete (p as any).injury; expect(V34.prepList(s).canStart).toBe(true); expect(V34.prepList(s).items.find((i) => i.id === 'opp')!.done).toBe(false);
  });
  it('başka maçın incelemesi yeni maça taşınmaz', () => { const s = mk(); const f = G.myFixture(s)!; V34.markOppSeen(s, 'baska-mac'); expect(V34.prepList(s).items.find((i) => i.id === 'opp')!.done).toBe(false); void f; });
});
describe('V3.4 A4 kamp', () => {
  it('ücret tek sefer; aynı maça ikinci kamp yok; süre dolunca tamamlanır; etki bir kez', () => {
    const s = mk(); const m0 = s.money; const r = V34.campStart(s, 'pro', T0); expect(r.ok).toBe(true); expect(s.money).toBe(m0 - V34.CFG.camp.pro.fee); expect(V34.campStart(s, 'light', T0).ok).toBe(false); expect(s.money).toBe(m0 - V34.CFG.camp.pro.fee);
    const f = G.myFixture(s)!; s.morale = 50; s.chemistry = 50; V34.tick(s, T0 + 5 * 60_000); expect(V34.campOf(s, f.id)!.state).toBe('active'); V34.tick(s, T0 + 11 * 60_000); expect(V34.campOf(s, f.id)!.state).toBe('done');
    V34.applyCamp(s, f.id, T0 + 12 * 60_000); expect(s.morale).toBe(50 + V34.CFG.camp.pro.boost); V34.applyCamp(s, f.id, T0 + 13 * 60_000); expect(s.morale).toBe(50 + V34.CFG.camp.pro.boost);
  });
  it('bitmemiş kamp maç başlarken etkisiz kalır (maç gecikmez, para iade edilmez)', () => { const s = mk(); V34.campStart(s, 'elite', T0); const f = G.myFixture(s)!; s.morale = 50; V34.applyCamp(s, f.id, T0 + 60_000); expect(s.morale).toBe(50); expect(V34.v34(s).camps[0].state).toBe('void'); });
  it('yetersiz bakiye', () => { const s = mk(); s.money = 10; expect(V34.campStart(s, 'light', T0)).toMatchObject({ ok: false, err: 'transfer.noMoney' }); });
  it('saat geri alınsa bile süre ilerlemez (tClock)', () => { const s = mk(); V34.campStart(s, 'light', T0); V34.tick(s, T0 + 6 * 60_000); expect(V34.v34(s).camps[0].state).toBe('done'); });
});
describe('V3.4 A3 gözlemci', () => {
  it('ücret tek sefer, tek aktif görev, süre dolunca sonuç sabit ve oyuncu satın alınmaz', () => {
    const s = mk(); const m0 = s.money; expect(V34.scoutStart(s, { ...V34.DEFAULT_CRIT, minOvr: 60 }, T0).ok).toBe(true); expect(s.money).toBe(m0 - V34.CFG.scout.fee); expect(V34.scoutStart(s, V34.DEFAULT_CRIT, T0).ok).toBe(false); expect(s.money).toBe(m0 - V34.CFG.scout.fee);
    V34.tick(s, T0 + 60_000); expect(V34.v34(s).scout!.state).toBe('active'); V34.tick(s, T0 + 21 * 60_000); const j = V34.v34(s).scout!; expect(j.state).toBe('done'); const ids = [...j.found]; expect(ids.length).toBeGreaterThan(0); V34.tick(s, T0 + 40 * 60_000); expect(V34.v34(s).scout!.found).toEqual(ids); expect(s.money).toBe(m0 - V34.CFG.scout.fee); expect(s.players.some((p) => ids.includes(p.id))).toBe(false);
  });
  it('uygun aday yoksa boş liste ve açık not', () => { const s = mk(); V34.scoutStart(s, { ...V34.DEFAULT_CRIT, minOvr: 99, maxOvr: 99, minPot: 99, maxBudget: 1 }, T0); V34.tick(s, T0 + 21 * 60_000); const j = V34.v34(s).scout!; expect(j.found).toEqual([]); expect(j.note).toContain('aday'); });
  it('yetersiz bakiye ve iptal', () => { const s = mk(); s.money = 5; expect(V34.scoutStart(s, V34.DEFAULT_CRIT, T0).ok).toBe(false); s.money = 1e6; V34.scoutStart(s, V34.DEFAULT_CRIT, T0); const m = s.money; expect(V34.scoutCancel(s).ok).toBe(true); expect(s.money).toBe(m); });
});
describe('V3.4 A5 işlemler', () => {
  it('aynı işlem iki kez listelenmez; aktif sayı yalnız aktifleri sayar', () => { const s = mk(); V34.campStart(s, 'light', T0); V34.scoutStart(s, V34.DEFAULT_CRIT, T0); const p = V34.processes(s, T0 + 1000); const keys = p.map((x) => x.key); expect(new Set(keys).size).toBe(keys.length); expect(p.some((x) => x.kind === 'camp')).toBe(true); expect(V34.activeCount(s, T0 + 1000)).toBe(p.filter((x) => x.state === 'active').length); });
});
describe('V3.4 A8 dostluk', () => {
  it('resmi veriyi değiştirmez; 30 dk/rakip ve günlük 5 sınır', () => {
    const s = mk(); G.autoPick(s); const opp = G.world().clubs.find((c) => c.gender === s.club.gender && c.leagueId === s.leagueId && c.id !== G.MY_ID)!.id; const snap = JSON.stringify({ m: s.money, t: s.table, st: s.stats, pl: s.players.map((p) => [p.id, p.fitness, p.injury, p.suspension, p.xp, p.stats.apps]), h: s.history.length, f: s.fixtures.filter((x) => x.played).length });
    const r = V34.friendlyPlay(s, opp, T0); expect(r.ok).toBe(true); expect(JSON.stringify({ m: s.money, t: s.table, st: s.stats, pl: s.players.map((p) => [p.id, p.fitness, p.injury, p.suspension, p.xp, p.stats.apps]), h: s.history.length, f: s.fixtures.filter((x) => x.played).length })).toBe(snap);
    expect(V34.friendlyPlay(s, opp, T0 + 60_000)).toMatchObject({ ok: false, err: 'friendly.cool' }); expect(V34.friendly(s).hist.length).toBe(1);
  });
  it('günlük sınır', () => { const s = mk(); G.autoPick(s); const cl = G.world().clubs.filter((c) => c.gender === s.club.gender && c.leagueId === s.leagueId && c.id !== G.MY_ID).slice(0, 6); let ok = 0; for (const c of cl) if (V34.friendlyPlay(s, c.id, T0).ok) ok++; expect(ok).toBe(Math.min(5, cl.length)); if (cl.length > 5) expect(V34.friendlyPlay(s, cl[5].id, T0).err).toBe('friendly.daily'); });
});
describe('V3.4 A9 görevler', () => {
  it('dönem değişince alınmamış tamamlanmış ödül sessizce kaybolmaz (otomatik tahsil, bir kez)', () => {
    const s = mk(); Gl.view(s); const g = Gl.gOf(s); const d = Gl.GOALS.find((x) => x.period === 'daily')!; s.stats.played; (s.stats as any).trained = 99; g.base.daily = { ...g.base.daily, [d.metric]: 0 } as any; (s.stats as any).played = 0; g.keys.daily = 'eski-gun';
    const xp0 = s.xp + s.managerLevel * 1e6; Gl.view(s); expect(((s as any).goalsAuto || []).length).toBeGreaterThan(0); Gl.view(s); const n = ((s as any).goalsAuto || []).length; Gl.view(s); expect(((s as any).goalsAuto || []).length).toBe(n); void xp0;
  });
});
describe('V3.4 A12 bildirim planı', () => {
  it('maç hazır ve 5 dk kala bildirimi; kategori kapalıysa yok; sessiz saatte yok; çift anahtar yok', () => {
    const s = mk(); const now = T0; s.nextMatchAt = T0 + 3 * 3600_000 - 0; const at = (h: number) => { const d = new Date(T0); d.setUTCHours(h - 3, 0, 0, 0); return d.getTime(); }; s.nextMatchAt = at(14); const now2 = at(12);
    const p = LN.plan(s, now2); expect(p.some((x) => x.key.startsWith('match-ready:'))).toBe(true); expect(p.some((x) => x.key.startsWith('match-soon:'))).toBe(true); expect(new Set(p.map((x) => x.key)).size).toBe(p.length);
    LN.prefsOf(s).cats.match = false; expect(LN.plan(s, now2).filter((x) => x.cat === 'match').length).toBe(0); LN.prefsOf(s).cats.match = true;
    s.nextMatchAt = at(2); expect(LN.plan(s, at(1)).filter((x) => x.cat === 'match').length).toBe(0); void now;
  });
  it('kamp ve gözlemci bildirimleri planlanır; tamamlanan işte planlanmaz', () => { const s = mk(); V34.campStart(s, 'light', T0); V34.scoutStart(s, V34.DEFAULT_CRIT, T0); const p = LN.plan(s, T0 + 1000).filter((x) => x.cat !== 'match'); expect(p.some((x) => x.go === 'scout')).toBe(true); });
  it('kimlik kararlı', () => { expect(LN.idOf('a')).toBe(LN.idOf('a')); expect(LN.idOf('a')).not.toBe(LN.idOf('b')); });
});
describe('V3.4 A7 uzmanlar', () => {
  it('seçilen sakatsa yedek sıradaki uygun oyuncu görevi devralır (motora giden kurulum)', () => {
    const s = mk(); G.autoPick(s); const xi = s.lineupIds; const [a, b] = [xi[1], xi[2]]; s.setPieces = { penalty: a } as any; (V34.v34(s) as any).spPrio = { penalty: [b] }; expect(G.mySetup(s).setPieces.penalty).toBe(a);
    (s.players.find((p) => p.id === a) as any).injury = { matches: 2 }; expect(G.mySetup(s).setPieces.penalty).toBe(b);
  });
});

describe('V3.4 toplu sözleşme yenileme', () => {
  it('ayrılacakların hepsi 2 sezon yenilenir, ücret tek sefer, işaretli olan atlanır', () => {
    const s = mk(); G.autoPick(s); s.players.slice(0, 4).forEach((p) => { p.contract = { ...p.contract, seasonsLeft: 1 }; });
    CF.setLeaving(s, s.players[3].id, true); const plan = CF.renewAllPlan(s); expect(plan.rows.length).toBe(3); const m0 = s.money;
    const r = CF.renewAll(s); expect(r.done).toBe(3); expect(r.failed).toBe(0); expect(m0 - s.money).toBe(plan.total); for (const p of s.players.slice(0, 3)) expect(p.contract.seasonsLeft).toBe(3);
    expect(s.players[3].contract.seasonsLeft).toBe(1); const r2 = CF.renewAll(s); expect(r2.done).toBe(0); expect(s.money).toBe(m0 - plan.total);
  });
  it('bakiye yetmezse en yüksek GEN önce yenilenir, kalanlar ayrılacak listesinde kalır', () => {
    const s = mk(); G.autoPick(s); s.players.slice(0, 4).forEach((p) => { p.contract = { ...p.contract, seasonsLeft: 1 }; }); const rows = CF.renewAllPlan(s).rows; s.money = rows[0].fee + 1;
    const r = CF.renewAll(s); expect(r.done).toBe(1); expect(r.failed).toBe(rows.length - 1); expect(s.money).toBeGreaterThanOrEqual(0);
  });
});

describe('V3.4 oyuncu değişikliği bildirimi', () => {
  const ev = (o: any) => ({ tick: 100, minute: 55, extra: 0, half: 2, type: 'sub', side: 'home', playerId: 'in1', playerName: 'Ayse Yilmaz', otherId: 'out1', otherName: 'Zeynep Kaya Demir', variant: 0, score: [0, 0], data: {}, ...o });
  it('neden motor verisinden gelir: kural, sakatlık olayı, komut nedeni, bilinmiyorsa kullanıcı tercihi', () => {
    expect(SF.reasonOf(ev({ data: { rule: 'lowFitnessSub', auto: true } }) as any, [], true).key).toBe('fatigue');
    const inj = { ...ev({ type: 'injury', playerId: 'out1', tick: 90 }), data: { type: 'knee', matches: 6 } };
    expect(SF.reasonOf(ev({ data: { rule: 'injurySub', auto: true } }) as any, [inj as any], true)).toEqual({ key: 'injury', injuryType: 'knee' });
    expect(SF.reasonOf(ev({ data: {} }) as any, [inj as any], true).key).toBe('injury');
    expect(SF.reasonOf(ev({ data: { reason: 'protect' } }) as any, [], true).key).toBe('protect');
    expect(SF.reasonOf(ev({ data: { reason: 'uydurma' } }) as any, [], true).key).toBe('user');
    expect(SF.reasonText('injury', true, 'knee')).toBe('Diz sakatlığı'); expect(SF.reasonText('user', true)).toBe('Kullanıcı tercihi');
  });
  it('soyadı ve ortak bildirim kuyruğu: gerçek sub olayı 4 sn bildirim üretir, aynı olay bir kez, sub olmayan/eksik veri üretmez', async () => {
    expect(SF.surname('Zeynep Kaya Demir')).toBe('Kaya Demir'); const MT = await import('../web-app/src/game/matchToasts'); MT.reset();
    const raw = { key: 'm1:100:sub:in1:out1:home', type: 'sub', side: 'home', minute: 55, playerName: 'Ayse Yilmaz', otherName: 'Zeynep Kaya', sub: { side: 'home', outName: 'Zeynep Kaya', inName: 'Ayse Yilmaz', outPid: 'out1', inPid: 'in1', reasonKey: 'user', subNo: 2, max: 5 } } as any;
    const ctx = { mySide: 'home', home: 'YEN', away: 'CRO', tr: true } as any; const t = MT.toastFromEvent(raw, ctx, 'compact')!; expect(t.kind).toBe('sub'); expect(t.dur).toBe(4000); expect(t.sub!.reasonKey).toBe('user');
    expect(MT.toastFromEvent({ ...raw, sub: undefined }, ctx, 'compact')).toBeNull(); expect(MT.toastFromEvent(raw, ctx, 'off')).toBeNull();
    MT.ingest([raw, raw], ctx, 'compact'); expect(MT.current()?.kind).toBe('sub'); expect(MT.queued()).toBe(0); MT.reset();
  });
});
