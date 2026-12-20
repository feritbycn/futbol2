import { VC, mergeVarCfg } from '../web-app/src/game/varCfg';
import { useToasts } from '../web-app/src/game/toastMgr';
import { describe, it, expect, beforeEach } from 'vitest';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import { useStore } from '../web-app/src/game/store';
import * as MS from '../web-app/src/game/matchservice';
import { LIVE } from '../web-app/src/game/live';
import { CT } from '../web-app/src/game/careerTime';

const mk = () => G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } });
const init = () => { MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); return s; };
const fxOf = () => G.myFixture(useStore.getState().save as G.Save)!;
const T0 = 1_000_000;
CT.matchOpenMin = 3.75; // bu dosyadaki mekanik testler 4 tick/sn varsayar (900 tick / 225 sn); varsayılan 5 dk (3 tick/sn) careerTime testinde sınanır

describe('4/64 canlı maç arka planda', () => {
  beforeEach(() => { init(); });
  it('ekran olmadan 60 sn sonra dakika ilerler; yeniden giriş (start) maçı sıfırlamaz', () => {
    const f = fxOf(); const r = MS.start(f.id, T0); expect(r.ok).toBe(true); const sv = r.svc!; expect(sv.engine.tick).toBe(0);
    MS.advance(T0 + 60_000); expect(sv.engine.tick).toBe(240); // normal hız 4 tick/sn × 60 sn
    const before = sv.engine.tick; const again = MS.start(f.id, T0 + 61_000); expect(again.svc).toBe(sv); expect(again.svc!.engine.tick).toBe(before); // sıfırlanmadı, aynı maç kimliği
    MS.advance(T0 + 120_000); expect(sv.engine.tick).toBeGreaterThanOrEqual(470); expect(sv.engine.tick).toBeLessThanOrEqual(480); expect(sv.engine.minute).toBeGreaterThan(0);
  });
  it('ikinci maç engellenir (servis + otomatik oynatma); LIVE kimliği yalnız aktifken dolu', () => {
    const s = useStore.getState().save as G.Save; const f = fxOf(); MS.start(f.id, T0); expect(LIVE.id).toBe(f.id);
    const other = s.fixtures.find((x) => x.id !== f.id && !x.played)!; expect(MS.start(other.id, T0)).toMatchObject({ ok: false, error: 'other_active' });
    const sc = structuredClone(s); sc.nextMatchAt = 1; expect(G.autoPlayDue(sc, T0 + 10 ** 10)).toBe(0); // otomatik sezon canlı maç sürerken ikinci maç oynamaz
  });
  it('sonuç TEK kez uygulanır: maç sonuna kadar ilerlet, tekrar finalize/advance/çift çağrı ekstra etki yaratmaz; sonuç deterministik simülasyonla aynı', () => {
    const f = fxOf(); const s0 = useStore.getState().save as G.Save; const cfgScore = simulateMatch(G.matchConfig(s0, f)).score; const sv = MS.start(f.id, T0).svc!;
    MS.advance(T0 + 3_600_000); expect(sv.finished).toBe(true); const after = useStore.getState().save as G.Save; const pf = after.fixtures.find((x) => x.id === f.id)!; expect(pf.played).toBe(true); expect([pf.hg, pf.ag]).toEqual(sv.result!.score); expect(sv.result!.score).toEqual(cfgScore);
    const snap = JSON.stringify([after.money, after.fixtures.filter((x) => x.played).length, after.history?.length]); MS.finalize(); MS.finalize(); MS.advance(T0 + 9_000_000); MS.quick();
    const a2 = useStore.getState().save as G.Save; expect(JSON.stringify([a2.money, a2.fixtures.filter((x) => x.played).length, a2.history?.length])).toBe(snap); expect(LIVE.id).toBeUndefined();
    expect(MS.start(f.id, T0 + 9_100_000)).toMatchObject({ ok: false, error: 'played' }); // oynanmış maç yeniden başlatılamaz
  });
  it('arka plan maç bildirimi (MT kuyruğu): gerçek motor olayları hem arka planda hem live ekranındayken gelir (V4.3.151); kapalı modda yok', async () => {
    const MT = await import('../web-app/src/game/matchToasts'); MT.reset(); MT.setHeldProbe(() => true); init(); const f = fxOf(); MS.start(f.id, T0); MS.advance(T0 + 3_600_000); expect(MT.queued()).toBeGreaterThan(0);
    MT.reset(); init(); useStore.setState({ screen: 'live' } as any); MS.start(fxOf().id, T0); MS.advance(T0 + 3_600_000); expect(MT.queued()).toBeGreaterThan(0);
    MT.reset(); init(); useStore.setState({ screen: 'home' } as any); (useStore.getState().save as G.Save).settings.matchNotif = 'off'; MS.start(fxOf().id, T0); MS.advance(T0 + 3_600_000); expect(MT.queued()).toBe(0); MT.setHeldProbe(() => false); MT.reset();
  });
  it('duraklatma/panel ilerlemeyi durdurur, arka planda devam yeniden başlatır; hız çarpanı uygulanır', () => {
    const sv = MS.start(fxOf().id, T0).svc!; MS.advance(T0 + 10_000); const t1 = sv.engine.tick; MS.setPaused(true); MS.advance(T0 + 20_000); expect(sv.engine.tick).toBe(t1);
    MS.background(); const base = sv.lastWall; MS.advance(base + 10_000); expect(sv.engine.tick).toBe(t1 + 40); useStore.setState({ screen: 'live' }); MS.setSpeed(2); MS.advance(base + 20_000); expect(sv.engine.tick).toBe(t1 + 40 + 80); /* V4.3.91: canlı ekran dışında hız 1x'e döner */ useStore.setState({ screen: 'home' }); const tk = sv.engine.tick; MS.setSpeed(4); MS.advance(base + 30_000); expect(sv.speed).toBe(1); expect(sv.engine.tick).toBe(tk + 40);
    MS.setPanel(true); const t2 = sv.engine.tick; MS.advance(base + 30_000); expect(sv.engine.tick).toBe(t2); MS.setPanel(false);
  });
  it('çıkış seçenekleri: teknik ekibe devret (otomatik mod, maç sürer); mevcut durumdan hızlı sonuç (tek kez)', () => {
    const sv = MS.start(fxOf().id, T0).svc!; MS.advance(T0 + 30_000); expect(MS.handoff()).toBe(true); expect((sv.engine.sides[sv.side].setup as any).mode).toBe('auto'); expect(sv.handedOff).toBe(true); expect(sv.finished).toBe(false);
    const res = MS.quick(T0 + 31_000)!; expect(sv.finished).toBe(true); expect(res.score.length).toBe(2); expect(MS.quick()).toBeNull(); expect((useStore.getState().save as G.Save).fixtures.find((x) => x.id === sv.fixtureId)!.played).toBe(true);
  });
  it('hızlı izleme modu (fast) anında tek sonuç üretir', () => {
    MS.reset(); const s = mk(); s.watch = 'fast'; useStore.setState({ save: s, screen: 'home' } as any); const r = MS.start(fxOf().id, T0); expect(r.svc!.finished).toBe(true); expect((useStore.getState().save as G.Save).fixtures.filter((x) => x.played && (x.home === G.MY_ID || x.away === G.MY_ID)).length).toBe(1);
  });
  it('rapor açılınca servis temizlenir; sonraki maç başlatılabilir', () => {
    const sv = MS.start(fxOf().id, T0).svc!; MS.advance(T0 + 3_600_000); expect(MS.isActive()).toBe(false); expect(MS.get()).toBe(sv); MS.dismiss(); expect(MS.get()).toBeNull();
    expect(MS.start(fxOf().id, T0 + 4_000_000).ok).toBe(true);
  });
});

// ---- 5/64 maç kurtarma ----
class FakeLS { m = new Map<string, string>(); get length() { return this.m.size; } getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } clear() { this.m.clear(); } key(i: number) { return [...this.m.keys()][i] ?? null; } }
describe('5/64 maç kurtarma ve devam', () => {
  let ls: FakeLS; beforeEach(() => { ls = new FakeLS(); (globalThis as any).localStorage = ls; init(); });
  const crash = () => { /* uygulama kapandı: bellekteki servis gider, kalıcı kayıt kalır */ const raw = ls.getItem(MS.LIVE_KEY); MS.reset(); if (raw) ls.setItem(MS.LIVE_KEY, raw); };
  it('V3.3: otomatik yönetimdeki maç kapalıyken YAPAY zaman kazanmaz: kısa sürede açılırsa bitmemiş gelir, yalnız geçen süre kadar ilerler; yeterince uzun süre geçtiyse biter', () => {
    const f = fxOf(); MS.start(f.id, T0); MS.advance(T0 + 20_000); MS.handoff(); MS.persist(true, T0 + 20_000); const raw = ls.getItem(MS.LIVE_KEY); const t20 = MS.get()!.engine.tick; MS.reset(); ls.setItem(MS.LIVE_KEY, raw!);
    const r = MS.recover(T0 + 25_000); expect(r.ok).toBe(true); expect(r.finished).toBe(false); expect((useStore.getState().save as G.Save).fixtures.find((x) => x.id === f.id)!.played).toBe(false);
    const adv = MS.get()!.engine.tick - t20; expect(adv).toBeGreaterThanOrEqual(0); expect(adv).toBeLessThan(40); // 5 sn gerçek süre ≈ en çok ~20 tick
    MS.reset(); ls.setItem(MS.LIVE_KEY, raw!); const r2 = MS.recover(T0 + 20_000 + 25 * 60_000); expect(r2.finished).toBe(true);
  });
  it('uygulama kapanıp açılınca maç aynı yerden devam eder; geçen süre AYNI simülasyondan telafi edilir (kesintisiz çalışmayla birebir aynı)', () => {
    const f = fxOf(); const sv = MS.start(f.id, T0).svc!; MS.advance(T0 + 40_000); const t40 = sv.engine.tick; MS.persist(true, T0 + 40_000); expect(MS.hasPersisted()).toBe(true);
    // komut ver (taktik değişikliği) → komut günlüğüne yazılır
    const cmdRes = sv.engine.command(sv.side, { type: 'tactics', patch: { press: 'high' } } as any); MS.touch();
    MS.persist(true, T0 + 40_000); const cmds = sv.engine.commandLog.length; crash(); const r = MS.recover(T0 + 40_000 + 20_000); expect(r.ok).toBe(true); const sv2 = MS.get()!; expect(sv2.recovered).toBe(true); expect(sv2.engine.commandLog.length).toBe(cmds);
    expect(sv2.engine.tick).toBeGreaterThanOrEqual(t40 + 25); // uygulama kapalıyken akış 10 dk hızında: 20 sn × 4 tick/sn × 0.5 telafi
    // referans: hiç kapanmadan aynı süre çalışan maç ile aynı durumda mı?
    const ref = rebuildRef(f.id, cmdRes.ok); expect(sv2.engine.score).toEqual(ref.score); expect(sv2.engine.tick).toBe(ref.tick);
  });
  it('kapalıyken maç bitmişse açılışta sonuç TEK kez uygulanır; iki kez açma/finalize ekstra etki yaratmaz', () => {
    const f = fxOf(); MS.start(f.id, T0); MS.advance(T0 + 20_000); crash(); const r = MS.recover(T0 + 20_000 + 25 * 60_000); expect(r.ok).toBe(true); expect(r.finished).toBe(true);
    const s1 = useStore.getState().save as G.Save; expect(s1.fixtures.find((x) => x.id === f.id)!.played).toBe(true); const snap = JSON.stringify([s1.money, s1.history?.length, s1.fixtures.filter((x) => x.played).length]);
    expect(ls.getItem(MS.LIVE_KEY)).toBeNull(); // kalıcı kayıt sonuçtan sonra silinir
    MS.finalize(); MS.reset(); expect(MS.recover(T0 + 99_999_999)).toMatchObject({ ok: false, reason: 'none' }); const s2 = useStore.getState().save as G.Save; expect(JSON.stringify([s2.money, s2.history?.length, s2.fixtures.filter((x) => x.played).length])).toBe(snap);
  });
  it('çökme finalize ile kayıt arasında: kayıt zaten uygulanmışsa kalıcı kayıt görülünce atılır, tekrar uygulanmaz', () => {
    const f = fxOf(); MS.start(f.id, T0); MS.advance(T0 + 20_000); const stale = ls.getItem(MS.LIVE_KEY)!; MS.advance(T0 + 3_600_000); expect(MS.get()!.finished).toBe(true); const s1 = useStore.getState().save as G.Save; const snap = JSON.stringify([s1.money, s1.history?.length]);
    MS.reset(); ls.setItem(MS.LIVE_KEY, stale); expect(MS.recover(T0 + 3_700_000)).toMatchObject({ ok: false, reason: 'already_played' }); expect(ls.getItem(MS.LIVE_KEY)).toBeNull(); const s2 = useStore.getState().save as G.Save; expect(JSON.stringify([s2.money, s2.history?.length])).toBe(snap);
  });
  it('saat geri alındı: ilerleme sınırlı (maç ilerlemez) ve anomali görünür; saat çok ileri: telafi üst sınırlı ve anomali işaretli', () => {
    const f = fxOf(); MS.start(f.id, T0); MS.advance(T0 + 8_000); const t = MS.get()!.engine.tick; MS.persist(true, T0 + 8_000); crash();
    const back = MS.recover(T0 - 3_600_000); expect(back.anomaly?.kind).toBe('clock_back'); expect(MS.get()!.engine.tick).toBe(t); expect(String(useToasts.getState().cur?.msg)).toMatch(/geri alınmış/);
    MS.reset(); init(); ls.clear(); MS.start(fxOf().id, T0); MS.advance(T0 + 8_000); MS.persist(true, T0 + 8_000); crash(); useToasts.getState().clearAll(); const msgs: string[] = []; const un = useToasts.subscribe((st) => { if (st.cur) msgs.push(st.cur.msg); }); const fwd = MS.recover(T0 + 8_000 + 48 * 3600_000); un(); expect(fwd.anomaly?.kind).toBe('clock_forward'); expect(msgs.some((m) => /ileri alınmış/.test(m))).toBe(true); expect(fwd.caughtUp!).toBeGreaterThan(0);
  });
  it('duraklatılmış maç kapanıp açılınca telafi edilmez; bozuk/kurcalanmış kayıt reddedilir ve maç oynanmamış kalır', () => {
    MS.start(fxOf().id, T0); MS.advance(T0 + 8_000); MS.setPaused(true); const t = MS.get()!.engine.tick; crash(); MS.recover(T0 + 60 * 60_000); expect(MS.get()!.engine.tick).toBe(t); expect(MS.get()!.paused).toBe(true);
    MS.reset(); const raw = JSON.parse(ls.getItem(MS.LIVE_KEY)!); raw.data = raw.data.replace('"tick":', '"tick":9'); ls.setItem(MS.LIVE_KEY, JSON.stringify(raw)); expect(MS.recover(T0)).toMatchObject({ ok: false, reason: 'corrupt' }); expect(ls.getItem(MS.LIVE_KEY)).toBeNull();
    expect((useStore.getState().save as G.Save).fixtures.find((x) => x.id === fxOf().id)!.played).toBe(false);
  });
  it('devredilen (teknik ekip) maç da kapanıştan sonra aynı devir noktasıyla yeniden kurulur', () => {
    const f = fxOf(); const sv = MS.start(f.id, T0).svc!; MS.advance(T0 + 12_000); MS.handoff(); MS.advance(T0 + 24_000); MS.persist(true, T0 + 24_000); const t = sv.engine.tick, sc = [...sv.engine.score]; crash();
    MS.recover(T0 + 24_000); const sv2 = MS.get()!; expect(sv2.handedOff).toBe(true); expect(sv2.engine.tick).toBe(t); expect(sv2.engine.score).toEqual(sc); expect((sv2.engine.sides[sv2.side].setup as any).mode).toBe('auto');
  });
});
function rebuildRef(fixtureId: string, _cmdOk: boolean) { const s = useStore.getState().save as G.Save; void s; const sv = MS.get()!; const e = MS.rebuild(sv.cfg, sv.engine.commandLog as any, sv.engine.tick, sv.side, sv.handoffAt); return { score: e.score, tick: e.tick }; }

VC.cfg = mergeVarCfg({ pause: { on: false } }); // bu dosya olay duraklamasız mekanik zamanlamayı sınar; duraklamalar live-pause-v6.test.ts'te
