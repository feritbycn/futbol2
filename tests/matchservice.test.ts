import { describe, it, expect, beforeEach } from 'vitest';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import { useStore } from '../web-app/src/game/store';
import * as MS from '../web-app/src/game/matchservice';
import { LIVE } from '../web-app/src/game/live';

const mk = () => G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } });
const init = () => { MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); return s; };
const fxOf = () => G.myFixture(useStore.getState().save as G.Save)!;
const T0 = 1_000_000;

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
  it('arka plan toast: ekran live değilken gol/kart/ilk yarı/sonuç bildirimi gelir; live ekranındayken toast yok', () => {
    const msgs: string[] = []; const un = useStore.subscribe((st) => { if (st.toast) msgs.push(st.toast); }); const f = fxOf(); MS.start(f.id, T0); MS.advance(T0 + 3_600_000); un();
    expect(msgs.some((m) => m.includes('İlk yarı'))).toBe(true); expect(msgs.some((m) => m.includes('Maç bitti'))).toBe(true);
    init(); useStore.setState({ screen: 'live' } as any); const m2: string[] = []; const un2 = useStore.subscribe((st) => { if (st.toast) m2.push(st.toast); }); MS.start(fxOf().id, T0); MS.advance(T0 + 3_600_000); un2(); expect(m2.length).toBe(0);
  });
  it('duraklatma/panel ilerlemeyi durdurur, arka planda devam yeniden başlatır; hız çarpanı uygulanır', () => {
    const sv = MS.start(fxOf().id, T0).svc!; MS.advance(T0 + 10_000); const t1 = sv.engine.tick; MS.setPaused(true); MS.advance(T0 + 20_000); expect(sv.engine.tick).toBe(t1);
    MS.background(); const base = sv.lastWall; MS.advance(base + 10_000); expect(sv.engine.tick).toBe(t1 + 40); MS.setSpeed(2); MS.advance(base + 20_000); expect(sv.engine.tick).toBe(t1 + 40 + 80);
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
