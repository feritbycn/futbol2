import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as LR from '../web-app/src/game/liveRender';
import * as MS from '../web-app/src/game/matchservice';
import * as G from '../web-app/src/game/state';
import { useStore } from '../web-app/src/game/store';
import { CT } from '../web-app/src/game/careerTime';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// sahte RAF: elle ilerletilir
const mkRaf = () => { let q: FrameRequestCallback[] = []; let t = 0; const calls = { n: 0, cancelled: 0 }; return { calls, raf: (f: FrameRequestCallback) => { calls.n++; q.push(f); return q.length; }, caf: () => { calls.cancelled++; q = []; }, step: (ms = 16) => { t += ms; const cur = q; q = []; cur.forEach((f) => f(t)); }, pending: () => q.length }; };
let clock = 0; const now = () => clock;
const fakeCanvas = (ctx: any) => ({ width: 0, height: 0, style: {} as any, getContext: () => ctx }) as any; const wrap = { clientWidth: 400, clientHeight: 300 } as any;
const g = () => { const calls: string[] = []; return new Proxy({ calls }, { get: (t: any, k: string) => (k === 'calls' ? calls : (..._a: any[]) => { calls.push(k); }), set: () => true }) as any; };
const fr = (x = 0.5): LR.FramePts => ({ players: [{ id: 'a', x, y: 0.5, side: 'home', num: 9 }, { id: 'b', x: 0.2, y: 0.3, side: 'away', num: 4 }], ball: { x, y: 0.5 } });

describe('Aşama 16: canlı saha render döngüsü', () => {
  beforeEach(() => { clock = 0; });
  it('çizim hata verse bile döngü DURMAZ (rAF önce planlanır); hata sonrası kendiliğinden toparlanır', () => {
    const r = mkRaf(); let n = 0, ok = 0; const st: string[] = []; const stop = LR.startRenderLoop({ raf: r.raf, caf: r.caf, now, doc: { hidden: false }, onStatus: (s) => st.push(s), render: () => { n++; if (n <= 5) throw new Error('boom'); ok++; } });
    for (let i = 0; i < 40; i++) { clock += 300; r.step(); } expect(ok).toBeGreaterThan(5); expect(r.pending()).toBe(1); expect(st).toContain('reconnecting'); expect(st.at(-1)).toBe('ok'); expect(LR.RDIAG.recoveries).toBeGreaterThan(0); stop();
  });
  it('sürekli hata: açık hata bildirimi, ama sonsuz hızlı hata döngüsü yok (geri çekilme) ve döngü yaşar', () => {
    const r = mkRaf(); let n = 0; const st: string[] = []; const stop = LR.startRenderLoop({ raf: r.raf, caf: r.caf, now, doc: { hidden: false }, onStatus: (s) => st.push(s), render: () => { n++; throw new Error('always'); } });
    for (let i = 0; i < 3000; i++) { clock += 20; r.step(20); } expect(st).toContain('error'); expect(n).toBeLessThan(1500); expect(r.pending()).toBe(1); stop();
  });
  it('tek aktif döngü: yenisi eskisini durdurur; stop() sonrası rAF planlanmaz; görünmezken çizilmez', () => {
    const r1 = mkRaf(), r2 = mkRaf(); let a = 0, b = 0; const s1 = LR.startRenderLoop({ raf: r1.raf, caf: r1.caf, now, doc: { hidden: false }, render: () => a++ }); r1.step(); expect(a).toBe(1);
    const s2 = LR.startRenderLoop({ raf: r2.raf, caf: r2.caf, now, doc: { hidden: false }, render: () => b++ }); expect(r1.calls.cancelled).toBe(1); r1.step(); expect(a).toBe(1); r2.step(); expect(b).toBe(1); expect(LR.activeLoops()).toBe(1);
    s2(); expect(r2.pending()).toBe(0); r2.step(); expect(b).toBe(1); expect(LR.activeLoops()).toBe(0); s1();
    const r3 = mkRaf(); let h = 0; const doc = { hidden: true }; const s3 = LR.startRenderLoop({ raf: r3.raf, caf: r3.caf, now, doc, render: () => h++ }); r3.step(); r3.step(); expect(h).toBe(0); doc.hidden = false; r3.step(); expect(h).toBe(1); s3();
  });
  it('drawLive: geçersiz boyut güvenle bekler; null context hata fırlatır (döngü yakalar); NaN/boş kare son geçerli kareyi kullanır', () => {
    const ctx = g(); const c = fakeCanvas(ctx); expect(LR.drawLive(c, { clientWidth: 0, clientHeight: 0 } as any, 0.5, fr(), fr(), { home: '#f00', away: '#00f' })).toBe(false);
    expect(() => LR.drawLive(fakeCanvas(null), wrap, 0.5, fr(), fr(), { home: '#f00', away: '#00f' })).toThrow('no_2d_context');
    expect(LR.drawLive(c, wrap, 0.5, fr(0.3), fr(0.4), { home: '#f00', away: '#00f' })).toBe(true); const n0 = ctx.calls.length;
    expect(LR.drawLive(c, wrap, NaN, undefined, { players: [], ball: { x: NaN, y: NaN } } as any, { home: '#f00', away: '#00f' })).toBe(true); expect(ctx.calls.length).toBeGreaterThan(n0); expect(LR.RDIAG.invalid).toBeGreaterThan(0);
    expect(LR.drawLive(c, wrap, 0.5, fr(), { players: [{ id: 'z', x: NaN, y: Infinity, side: 'home' }], ball: { x: 0.5, y: 0.5 } } as any, { home: 'bozuk', away: undefined as any })).toBe(true);
  });
  it('sabit saha çizgileri önbellekte (her karede yeniden çizilmez)', () => { const src = rd('web-app/src/game/liveRender.ts'); expect(src).toContain('pitchCache'); expect(src).toContain('requestAnimationFrame'); expect(rd('web-app/src/screens/match.tsx')).toContain('LR.startRenderLoop'); expect(rd('web-app/src/screens/match.tsx')).not.toContain('raf = requestAnimationFrame(loop)'); });
});

describe('Aşama 16: motor zamanlayıcısı dayanıklılığı', () => {
  const mk = () => G.newSave({ lang: 'tr', username: 'RenderT', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
  it('olay abonesi hata fırlatsa da motor ilerler, bump/persist atlanmaz; hata sayılır', () => {
    CT.matchOpenMin = 3.75; MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); const f = G.myFixture(s)!; const T0 = 7_000_000; const sv = MS.start(f.id, T0).svc!;
    const off = MS.onEvents(() => { throw new Error('abone patladı'); }); const v0 = MS.version(); let t = T0; for (let i = 0; i < 400; i++) { t += 250; MS.advance(t); } off();
    expect(sv.engine.tick).toBeGreaterThan(50); expect(MS.version()).toBeGreaterThan(v0); expect(MS.DIAG.errors).toBeGreaterThan(0); expect(MS.DIAG.advances).toBeGreaterThan(300); MS.reset();
  });
  it('panel açılıp kapanınca yalnız panel duraklaması kalkar; bilinçli duraklatma yanlışlıkla iptal olmaz; arka plana alınca bayraklar temizlenir', () => {
    CT.matchOpenMin = 3.75; MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); const f = G.myFixture(s)!; const sv = MS.start(f.id, 8_000_000).svc!;
    MS.setPaused(true); MS.setPanel(true); MS.setPanel(false); expect(sv.paused).toBe(true); expect(sv.panelPause).toBe(false); MS.setPaused(false); MS.setPanel(true); const t0 = sv.engine.tick; MS.advance(8_000_000 + 5000); expect(sv.engine.tick).toBe(t0);
    MS.background(); expect(sv.panelPause).toBe(false); expect(sv.paused).toBe(false); MS.advance(Date.now() + 9000); expect(sv.engine.tick).toBeGreaterThan(t0); MS.reset();
  });
});
