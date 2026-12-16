// Canlı maç saha çizimi: TEK render döngüsü, hata dayanıklı, ölçümlü. Maç motorundan bağımsızdır (motor timer'ı ayrı; burada yalnız çizim).
// Önceki sorun: requestAnimationFrame çizimden SONRA planlanıyordu → çizim bir kez hata verirse (context null, NaN, eksik veri) döngü sessizce kalıcı durup saha donuyordu.
export interface PlayerPt { id: string; x: number; y: number; side: 'home' | 'away'; num?: number; hasBall?: boolean }
export interface FramePts { players: PlayerPt[]; ball: { x: number; y: number } }
export type RenderStatus = 'ok' | 'reconnecting' | 'error';
export interface RenderDiag { frames: number; errors: number; lastErr: string; fps: number; avgMs: number; maxMs: number; lastDrawAt: number; w: number; h: number; recoveries: number; lowPerf: boolean; loops: number; invalid: number }
export const RDIAG: RenderDiag = { frames: 0, errors: 0, lastErr: '', fps: 0, avgMs: 0, maxMs: 0, lastDrawAt: 0, w: 0, h: 0, recoveries: 0, lowPerf: false, loops: 0, invalid: 0 };
export const fin = (n: unknown, d = 0.5): number => (typeof n === 'number' && Number.isFinite(n) ? n : d);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
let active: (() => void) | null = null; // maç/ekran başına tek aktif döngü
export const activeLoops = () => RDIAG.loops;
/** Sabit saha çizgileri bir kez çizilir (boyut değişince yenilenir). */
let pitchCache: { key: string; cv: HTMLCanvasElement | OffscreenCanvas } | null = null;
function pitch(W: number, H: number, dpr: number): CanvasImageSource | null {
  const key = `${W}x${H}@${dpr}`; if (pitchCache?.key === key) return pitchCache.cv as CanvasImageSource; if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const g = c.getContext('2d'); if (!g) return null; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#0f5a2c' : '#0d4d26'; g.fillRect((i * W) / 10, 0, W / 10, H); }
  g.strokeStyle = '#ffffffaa'; g.lineWidth = 1.5; g.strokeRect(6, 6, W - 12, H - 12); g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H - 6); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, H * 0.13, 0, 7); g.stroke();
  g.strokeRect(6, H * 0.22, W * 0.14, H * 0.56); g.strokeRect(W - 6 - W * 0.14, H * 0.22, W * 0.14, H * 0.56); g.strokeRect(6, H * 0.36, W * 0.05, H * 0.28); g.strokeRect(W - 6 - W * 0.05, H * 0.36, W * 0.05, H * 0.28);
  pitchCache = { key, cv: c }; return c;
}
const lum = (hex: string) => { const n = parseInt(String(hex || '#888').replace('#', '').padEnd(6, '0').slice(0, 6), 16); if (!Number.isFinite(n)) return 0.5; return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
let lastGood: { prev: FramePts; cur: FramePts } | null = null; // son geçerli kare
/** Verilen kareyi çizer. Geçersiz veri (NaN, eksik oyuncu/top, boş) → son geçerli kare kullanılır; asla fırlatmaz mantığı dışında canvas/context sorunlarında fırlatır (döngü yakalar). */
/** Saha logoları: her takımın KENDİ yarı sahasında soluk logo (varsayılan %15 görünürlük); oyuncu/top çiziminin altında kalır. */
export const PITCH_LOGO_ALPHA = 0.15;
const PL: { home?: CanvasImageSource | null; away?: CanvasImageSource | null; alpha: number } = { alpha: PITCH_LOGO_ALPHA };
export function setPitchLogos(h?: CanvasImageSource | null, a?: CanvasImageSource | null, alpha = PITCH_LOGO_ALPHA) { PL.home = h; PL.away = a; PL.alpha = Math.max(0, Math.min(1, alpha)); }
function drawLogos(g: CanvasRenderingContext2D, W: number, H: number) {
  const sz = Math.min(W * 0.2, H * 0.46); const put = (im: CanvasImageSource | null | undefined, cx: number) => { if (!im) return; const w = (im as any).naturalWidth || (im as any).width || 1, h = (im as any).naturalHeight || (im as any).height || 1; const r = Math.min(sz / w, sz / h); g.drawImage(im, cx - (w * r) / 2, H / 2 - (h * r) / 2, w * r, h * r); };
  g.save(); g.globalAlpha = PL.alpha; try { put(PL.home, W * 0.25); put(PL.away, W * 0.75); } catch { /* görsel hazır değil: atlanır */ } g.restore();
}
export function drawLive(c: HTMLCanvasElement, w: HTMLElement, a: number, prev: FramePts | undefined, cur: FramePts | undefined, colors: { home: string; away: string }, dprCap = 2): boolean {
  const W = Math.floor(Math.min(w.clientWidth, w.clientHeight / 0.64)), H = Math.round(W * 0.64); RDIAG.w = W; RDIAG.h = H; if (!(W >= 50 && H >= 30)) return false; // boyut geçersiz: güvenle bekle, geri gelince çiz
  const dpr = Math.max(1, Math.min(dprCap, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)); if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; }
  const g = c.getContext('2d'); if (!g) throw new Error('no_2d_context'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const valid = (f?: FramePts) => !!f && Array.isArray(f.players) && f.players.length > 0 && !!f.ball && Number.isFinite(f.ball.x) && Number.isFinite(f.ball.y);
  let P = prev, C = cur; if (!valid(C)) { RDIAG.invalid++; if (lastGood) { P = lastGood.prev; C = lastGood.cur; } else { C = undefined; } } else { if (!valid(P)) P = C; lastGood = { prev: P as FramePts, cur: C as FramePts }; }
  const pc = pitch(W, H, dpr); if (pc) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(pc, 0, 0); g.restore(); g.setTransform(dpr, 0, 0, dpr, 0, 0); } else { g.fillStyle = '#0d4d26'; g.fillRect(0, 0, W, H); }
  drawLogos(g, W, H);
  if (!C || !P) return true; const px = (x: number) => 6 + clamp01(fin(x)) * (W - 12), py = (y: number) => 6 + clamp01(fin(y)) * (H - 12); const aa = clamp01(fin(a, 1)); const L = (u: number, v: number) => fin(u) + (fin(v) - fin(u)) * aa;
  const pm = new Map(P.players.map((p) => [p.id, p])); g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of C.players) { if (!p) continue; const q = pm.get(p.id) || p; const x = px(L(q.x, p.x)), y = py(L(q.y, p.y)); const col = (p.side === 'home' ? colors.home : colors.away) || '#888';
    g.beginPath(); g.arc(x, y, p.hasBall ? 9 : 8, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = p.hasBall ? 3 : 1.5; g.strokeStyle = p.hasBall ? '#ffdf8a' : '#fff'; g.stroke(); g.fillStyle = lum(col) > 0.6 ? '#000' : '#fff'; g.fillText(String(p.num ?? ''), x, y + 0.5); }
  const b = C.ball, pb = P.ball; g.beginPath(); g.arc(px(L(pb.x, b.x)), py(L(pb.y, b.y)), 4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); return true;
}
export interface LoopOpts { render: () => void; onStatus?: (s: RenderStatus) => void; raf?: (f: FrameRequestCallback) => number; caf?: (n: number) => void; now?: () => number; doc?: { hidden: boolean } }
/** TEK döngü. requestAnimationFrame HER ZAMAN önce planlanır → çizim hatası döngüyü öldüremez. Hatalar sınırlı loglanır; ardışık hatada 'reconnecting' → 'error' (açık bildirim), sonsuz hata fırtınası yok (hata sonrası seyrek yeniden deneme). */
export function startRenderLoop(o: LoopOpts): () => void {
  if (active) active(); const raf = o.raf || ((f) => requestAnimationFrame(f)), caf = o.caf || ((n) => cancelAnimationFrame(n)), now = o.now || (() => performance.now()), doc = o.doc || (typeof document !== 'undefined' ? document : { hidden: false });
  let id = 0, stopped = false, last = 0, errRun = 0, status: RenderStatus = 'ok', lastWarn = 0, win: number[] = [], retryAt = 0; RDIAG.loops++;
  const setS = (s: RenderStatus) => { if (s !== status) { status = s; try { o.onStatus?.(s); } catch { /* */ } } };
  const tick = (ts: number) => {
    if (stopped) return; id = raf(tick); // ÖNCE planla
    if (doc.hidden) return; const minGap = RDIAG.lowPerf ? 1000 / 30 - 2 : 0; if (ts - last < minGap) return; if (now() < retryAt) return; last = ts;
    const t0 = now(); try { o.render(); if (errRun > 0) { RDIAG.recoveries++; errRun = 0; } setS('ok'); } catch (e) {
      errRun++; RDIAG.errors++; RDIAG.lastErr = String((e as any)?.message || e).slice(0, 120); const t = now(); if (t - lastWarn > 5000) { lastWarn = t; try { console.warn('[live-render]', RDIAG.lastErr, 'x' + errRun); } catch { /* */ } }
      if (errRun >= 3) setS('reconnecting'); if (errRun >= 30) setS('error'); retryAt = now() + Math.min(2000, 50 * errRun); // kontrollü geri çekilme
    }
    const dt = now() - t0; RDIAG.frames++; RDIAG.lastDrawAt = Date.now(); RDIAG.maxMs = Math.max(RDIAG.maxMs * 0.98, dt); win.push(dt); if (win.length > 60) { win.shift(); } RDIAG.avgMs = win.reduce((a, b) => a + b, 0) / win.length;
    if (win.length >= 60 && RDIAG.avgMs > 12 && !RDIAG.lowPerf) RDIAG.lowPerf = true; else if (win.length >= 60 && RDIAG.avgMs < 5 && RDIAG.lowPerf) RDIAG.lowPerf = false; // ölçüme göre kalite (motor hızı değişmez)
  };
  id = raf(tick); const vis = () => { if (!(doc as any).hidden && !stopped) { retryAt = 0; } }; if (typeof document !== 'undefined') document.addEventListener('visibilitychange', vis);
  const stop = () => { if (stopped) return; stopped = true; caf(id); RDIAG.loops = Math.max(0, RDIAG.loops - 1); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', vis); if (active === stop) active = null; };
  active = stop; return stop;
}
