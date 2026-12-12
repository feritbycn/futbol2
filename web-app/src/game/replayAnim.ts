// V3.7.1: tekrar saha animasyonu — SAF fonksiyonlar (oyun durumuna yazmaz). Motor oyuncu konumu kaydetmediği için yerleşim "olay temelli temsili"dir:
// top = motorun kaydettiği top konumları (Hermite ile sürekli), oyuncular = diziliş + topa/oyun yönüne göre sürekli kayma + oyuncuya özgü (deterministik) koşu fazları.
import { FORMATIONS } from '@fi/shared';
import type { Rec, RepEv, Timeline } from './replay';
import * as PL from './posLib';

export const hs = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const u01 = (s: string) => hs(s) / 4294967296;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const FULL = 300;

export interface KF { at: number; x: number; y: number; s: number; lin?: boolean; shot?: { side: 0 | 1; res: string; ox: number; oy: number } }
export interface Slot { id: string; no: number; pos: string; bx: number; by: number; k: 0 | 1 | 2 | 3; p: number[]; nm: string }
export interface Ctx { path: Float32Array; pstep: number; rec: Rec; tl: Timeline; kf: KF[]; slots: [Slot[], Slot[]]; subs: { at: number; side: 0 | 1; inn: string; out: string }[]; reds: { at: number; side: 0 | 1; id: string }[]; total: number }
export interface Dot { id: string; no: number; side: 0 | 1; x: number; y: number; k: number; carrier?: boolean; nm: string }
export interface Seg { x1: number; y1: number; x2: number; y2: number; a: number; side: 0 | 1; kind: 'ball' | 'shot' | 'run'; res?: string }
export interface Frame { ball: { x: number; y: number }; poss: number; dots: Dot[]; lines: Seg[]; minuteHint?: number }

const GK = 0, DF = 1, MF = 2, FW = 3;
const kOf = (pos: string): 0 | 1 | 2 | 3 => (pos === 'GK' ? GK : /^(CB|LB|RB|LWB|RWB)$/.test(pos) ? DF : /^(ST|CF|LW|RW|SS)$/.test(pos) ? FW : MF);

function mkSlots(rec: Rec, side: 0 | 1): Slot[] {
  const pl = (side === 0 ? rec.players.home : rec.players.away).filter((p) => p.st); const f = FORMATIONS.find((x) => x.id === (side === 0 ? rec.form?.home : rec.form?.away)) || FORMATIONS[0];
  const left = [...pl]; const out: Slot[] = [];
  f.slots.forEach((sl, i) => { let j = left.findIndex((p) => p.pos === sl.pos); if (j < 0) j = left.findIndex((p) => kOf(p.pos) === kOf(sl.pos)); if (j < 0) j = 0; const p = left.splice(j, 1)[0]; if (!p) return;
    const k = kOf(sl.pos); const id = `${rec.key}:${p.id}`; out.push({ id: p.id, no: i + 1, pos: sl.pos, bx: sl.y, by: sl.x, k, p: [u01(id + 'a') * 6.28, u01(id + 'b') * 6.28, 5.5 + u01(id + 'c') * 5, 8.5 + u01(id + 'd') * 6], nm: p.n }); });
  return out;
}
function shotEnd(ev: RepEv, side: 0 | 1, k: string): { x: number; y: number; res: string } | null {
  const gx = side === 0 ? 1 : 0, dir = side === 0 ? 1 : -1; const oy = ev.py ?? 0.5; const j = u01(`${k}:${ev.i}:shot`) - 0.5;
  switch (ev.ty) { case 'goal': case 'penaltyScored': return { x: gx, y: clamp(0.5 + (oy - 0.5) * 0.4 + j * 0.1, 0.44, 0.56), res: 'goal' };
    case 'save': return { x: gx - dir * 0.025, y: clamp(0.5 + (oy - 0.5) * 0.3 + j * 0.08, 0.44, 0.56), res: 'save' };
    case 'post': return { x: gx, y: j < 0 ? 0.455 : 0.545, res: 'post' }; case 'block': return { x: (ev.px ?? 0.88) + dir * 0.035, y: clamp(oy + j * 0.08, 0.2, 0.8), res: 'block' };
    case 'miss': return { x: gx + dir * 0.012, y: 0.5 + (j < 0 ? -1 : 1) * (0.1 + Math.abs(j) * 0.1), res: 'miss' }; default: return null; }
}
const shooterSide = (ev: RepEv): 0 | 1 => ((ev.ty === 'save' ? (ev.sd === 'home' ? 1 : 0) : ev.sd === 'home' ? 0 : 1) as 0 | 1);
const SHOT_T = new Set(['goal', 'penaltyScored', 'save', 'post', 'block', 'miss']);

export function makeCtx(rec: Rec, tl: Timeline): Ctx {
  const total = Math.max(1, rec.ticks || rec.ev[rec.ev.length - 1]?.t || 1); const kf: KF[] = [];
  const push = (k: KF) => { if (!kf.length || k.at > kf[kf.length - 1].at + 0.02) kf.push(k); };
  const base: { at: number; x: number; y: number; s: number }[] = [];
  if (tl.mode === 'full' && rec.bt?.length) for (const b of rec.bt) base.push({ at: (b[0] / total) * FULL, x: b[1], y: b[2], s: b[3] === 0 ? 1 : 0 });
  else for (const it of tl.items) if (it.ev.px != null && it.ev.py != null) base.push({ at: it.at, x: it.ev.px, y: it.ev.py, s: (it.ev.ty === 'save' || it.ev.ty === 'foul' ? (it.ev.sd === 'home' ? 0 : 1) : it.ev.sd === 'home' ? 1 : 0) });
  if (!base.length || base[0].at > 0.01) base.unshift({ at: 0, x: 0.5, y: 0.5, s: 1 });
  const shots = new Map<number, RepEv>(); for (const it of tl.items) if (SHOT_T.has(it.ev.ty) && it.ev.px != null) shots.set(Math.round(it.at * 100), it.ev);
  const extra: KF[] = []; for (const it of tl.items) { if (!SHOT_T.has(it.ev.ty)) continue; const sd = shooterSide(it.ev); const e = shotEnd(it.ev, sd, rec.key); if (!e) continue; const ox = it.ev.px ?? 0.88, oy = it.ev.py ?? 0.5;
    extra.push({ at: it.at, x: ox, y: oy, s: sd === 0 ? 1 : 0, lin: true, shot: { side: sd, res: e.res, ox, oy } }); extra.push({ at: it.at + 0.5, x: e.x, y: e.y, s: sd === 0 ? 1 : 0, lin: true });
    if (e.res === 'goal') { extra.push({ at: it.at + 2.2, x: e.x, y: e.y, s: sd === 0 ? 1 : 0 }); extra.push({ at: it.at + 3.4, x: 0.5, y: 0.5, s: sd === 0 ? 0 : 1 }); } }
  // V3.9: kayıtlı senaryo kimliğinden (ev.vid) hücum geliştirme anahtarları: şuttan önceki ~1.6 sn'de pas ağı/koşu rotası; eski kayıtlarda (vid yok) eklenmez.
  const lead: KF[] = []; const win: [number, number][] = [];
  for (const it of tl.items) { if (!SHOT_T.has(it.ev.ty) || !it.ev.vid || it.ev.px == null) continue; const v = PL.BY_ID.get(it.ev.vid); if (!v || it.ev.av !== PL.ANIM_VERSION) continue; const sd = shooterSide(it.ev); const pl = PL.plan(v, `${rec.key}:${it.ev.i}`); const pre = pl.pts.slice(0, -1); if (pre.length < 2) continue;
    const ox = it.ev.px, oy = it.ev.py ?? 0.5; const last = pre[pre.length - 1]; const dur = Math.min(1.7, Math.max(0.6, it.at - (win.length ? win[win.length - 1][1] : 0) - 0.3)); if (dur < 0.6) continue; const t0 = it.at - dur;
    pre.forEach((q, i) => { const f = i / (pre.length - 1); let x = q.x + (ox - last.x) * f, y = q.y + (oy - last.y) * f; if (sd === 1) { x = 1 - x; y = 1 - y; } lead.push({ at: t0 + f * (dur - 0.05), x: clamp(x, 0.02, 0.98), y: clamp(y, 0.03, 0.97), s: sd === 0 ? 1 : 0, lin: q.k !== 'c' }); }); win.push([t0 - 0.02, it.at - 0.01]); }
  const inWin = (a: number) => win.some((w) => a > w[0] && a < w[1]); for (let i = base.length - 1; i >= 0; i--) if (inWin(base[i].at)) base.splice(i, 1);
  if (lead.length) for (const l of lead) extra.push(l);
  const all = [...base.map((b) => ({ ...b } as KF)), ...extra].sort((a, b) => a.at - b.at || (a.lin ? 1 : 0) - (b.lin ? 1 : 0));
  // aynı anda iki konum: şut kaydı baz konumu geçersiz kılar; çok yakın anahtarları ele
  for (const k of all) { const l = kf[kf.length - 1]; if (l && k.at - l.at < 0.02) { if ((k.shot && !l.shot) || (k.lin && !l.shot && !l.lin)) kf[kf.length - 1] = k; continue; } push(k); }
  const subs: Ctx['subs'] = [], reds: Ctx['reds'] = [];
  for (const it of tl.items) { const e = it.ev; if (e.ty === 'sub' && e.p && e.o) subs.push({ at: it.at, side: e.sd === 'home' ? 0 : 1, inn: e.p, out: e.o }); if ((e.ty === 'red' || e.ty === 'secondYellow') && e.p) reds.push({ at: it.at, side: e.sd === 'home' ? 0 : 1, id: e.p }); }
  const ctx: Ctx = { path: new Float32Array(0), pstep: 1 / 60, rec, tl, kf, slots: [mkSlots(rec, 0), mkSlots(rec, 1)], subs, reds, total }; buildPath(ctx); return ctx;
}
/** Ham top hedefini (motor kayıtları) hız sınırlı kritik sönümlü yayla izler: ışınlanma yok, arama (seek) için önceden hesaplı ⇒ deterministik. */
const VMAX = 1.1, OMEGA = 8;
function buildPath(ctx: Ctx) { const n = Math.ceil((ctx.tl.duration + 5) / ctx.pstep) + 1; const P = new Float32Array(n * 3); let ss = ctx.kf[0]?.s ?? 1; const ka = 1 - Math.exp(-ctx.pstep / 0.55); let x = ctx.kf[0]?.x ?? 0.5, y = ctx.kf[0]?.y ?? 0.5, vx = 0, vy = 0; const dt = ctx.pstep;
  for (let i = 0; i < n; i++) { const r = rawAt(ctx, i * dt); const ax = OMEGA * OMEGA * (r.x - x) - 2 * OMEGA * vx, ay = OMEGA * OMEGA * (r.y - y) - 2 * OMEGA * vy; vx += ax * dt; vy += ay * dt; const sp = Math.hypot(vx, vy); if (sp > VMAX) { vx *= VMAX / sp; vy *= VMAX / sp; } x += vx * dt; y += vy * dt; ss += (r.s - ss) * ka; P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = ss; }
  ctx.path = P; }

function findSeg(kf: KF[], t: number) { let lo = 0, hi = kf.length - 1; if (t <= kf[0].at) return 0; if (t >= kf[hi].at) return hi - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (kf[m].at <= t) lo = m; else hi = m; } return lo; }
export function ballAt(ctx: Ctx, t: number): { x: number; y: number; s: number } {
  const r = rawAt(ctx, t); const P = ctx.path; if (!P.length) return r; const f = clamp(t, 0, (P.length / 3 - 2) * ctx.pstep) / ctx.pstep; const i = Math.floor(f), w = f - i; return { x: clamp(P[3 * i] + (P[3 * i + 3] - P[3 * i]) * w, 0, 1), y: clamp(P[3 * i + 1] + (P[3 * i + 4] - P[3 * i + 1]) * w, 0, 1), s: P[3 * i + 2] + (P[3 * i + 5] - P[3 * i + 2]) * w };
}
function rawAt(ctx: Ctx, t: number): { x: number; y: number; s: number } {
  const kf = ctx.kf; if (kf.length < 2) return { x: kf[0]?.x ?? 0.5, y: kf[0]?.y ?? 0.5, s: kf[0]?.s ?? 1 };
  const i = findSeg(kf, t), a = kf[i], b = kf[i + 1]; const dt = Math.max(0.001, b.at - a.at); const p = clamp((t - a.at) / dt, 0, 1);
  let x: number, y: number;
  if (a.lin || b.lin) { x = a.x + (b.x - a.x) * p; y = a.y + (b.y - a.y) * p; }
  else { const p0 = kf[i - 1] || a, p3 = kf[i + 2] || b; const mx0 = (b.x - p0.x) / Math.max(0.05, b.at - p0.at) * dt, my0 = (b.y - p0.y) / Math.max(0.05, b.at - p0.at) * dt, mx1 = (p3.x - a.x) / Math.max(0.05, p3.at - a.at) * dt, my1 = (p3.y - a.y) / Math.max(0.05, p3.at - a.at) * dt;
    const k = 0.7; const h00 = 2 * p ** 3 - 3 * p ** 2 + 1, h10 = p ** 3 - 2 * p ** 2 + p, h01 = -2 * p ** 3 + 3 * p ** 2, h11 = p ** 3 - p ** 2; x = h00 * a.x + h10 * mx0 * k + h01 * b.x + h11 * mx1 * k; y = h00 * a.y + h10 * my0 * k + h01 * b.y + h11 * my1 * k; }
  const win = Math.min(1.2, dt); const w = a.s !== b.s ? clamp((p * dt - (dt - win)) / win, 0, 1) : 0; const s = a.s + (b.s - a.s) * (w * w * (3 - 2 * w));
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1), s };
}

const KX = [0.04, 0.38, 0.55, 0.68], KY = [0.12, 0.22, 0.26, 0.28], PUSH = [0.0, 0.03, 0.06, 0.10], AX = [0.004, 0.010, 0.018, 0.030], AY = [0.006, 0.012, 0.020, 0.030];
export function frameAt(ctx: Ctx, t: number): Frame {
  const ball = ballAt(ctx, t); const dots: Dot[] = [];
  for (const side of [0, 1] as const) {
    const dir = side === 0 ? 1 : -1; const pw = side === 0 ? ball.s : 1 - ball.s; const list = ctx.slots[side]; const out: Dot[] = [];
    const swap = new Map<string, string>(); for (const sb of ctx.subs) if (sb.side === side && sb.at <= t) swap.set(sb.out, sb.inn);
    const gone = new Set(ctx.reds.filter((r) => r.side === side && r.at <= t).map((r) => r.id));
    for (const sl of list) { let id = sl.id; for (let g = 0; g < 3 && swap.has(id); g++) id = swap.get(id)!; if (gone.has(sl.id) || gone.has(id)) continue;
      const bx = side === 0 ? sl.bx : 1 - sl.bx, by = side === 0 ? sl.by : 1 - sl.by; const k = sl.k; const tw = Math.PI * 2;
      let x = bx + (ball.x - 0.5) * KX[k] + dir * (pw * PUSH[k] - (1 - pw) * (k >= MF ? 0.03 : 0)) + (AX[k] * (1 + (k === FW ? pw * 0.6 : 0))) * (Math.sin(tw * t / sl.p[2] + sl.p[0]) + 0.5 * Math.sin(tw * t / sl.p[3] + sl.p[1]));
      let y = by + (ball.y - by) * KY[k] + AY[k] * (Math.sin(tw * t / sl.p[3] + sl.p[0] * 1.3) + 0.5 * Math.sin(tw * t / sl.p[2] + sl.p[1] * 0.7));
      if (k !== GK) { const d = Math.hypot(ball.x - x, (ball.y - y) * 0.65); const g = Math.pow(Math.max(0, 1 - d / 0.17), 2) * (0.5 + 0.35 * pw) * (0.7 + 0.3 * pw); x += (ball.x - x) * g; y += (ball.y - y) * g; }
      out.push({ id, no: sl.no, side, x: clamp(x, 0.015, 0.985), y: clamp(y, 0.03, 0.97), k, nm: sl.nm }); }
    dots.push(...out);
  }
  { const n = dots.length, ox = new Float64Array(n), oy = new Float64Array(n); const m = 0.034; // Jacobi: sıra bağımsız ve süreklidir (eşiğe doğru itme 0'a gider)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = dots[i], b = dots[j]; const dx = b.x - a.x, dy = (b.y - a.y) * 0.65; const d = Math.hypot(dx, dy); if (d < m && d > 1e-6) { const f = (m - d) / 2 / d * 0.8; ox[i] -= dx * f; oy[i] -= dy * f / 0.65; ox[j] += dx * f; oy[j] += dy * f / 0.65; } }
    for (let i = 0; i < n; i++) { dots[i].x = clamp(dots[i].x + ox[i], 0.015, 0.985); dots[i].y = clamp(dots[i].y + oy[i], 0.03, 0.97); } }
  let ci = -1, cd = 9; const ps = ball.s > 0.5 ? 0 : 1; dots.forEach((d, i) => { if (d.side !== ps || d.k === GK) return; const dd = Math.hypot(d.x - ball.x, (d.y - ball.y) * 0.65); if (dd < cd) { cd = dd; ci = i; } }); if (ci >= 0 && cd < 0.12) dots[ci].carrier = true;
  const lines: Seg[] = []; const side: 0 | 1 = ps;
  const i0 = findSeg(ctx.kf, t); for (const j of [i0 - 1, i0, i0 + 1]) { const a = ctx.kf[j]; const b = ctx.kf[j + 1]; if (!a?.shot || !b) continue; const end = b.at; if (t < a.at || t > end + 0.35) continue; const pr = clamp((t - a.at) / (end - a.at), 0, 1); const al = t > end ? 1 - (t - end) / 0.35 : 1;
    lines.push({ x1: a.x, y1: a.y, x2: a.x + (b.x - a.x) * pr, y2: a.y + (b.y - a.y) * pr, a: al, side: a.shot.side, kind: 'shot', res: pr >= 1 ? a.shot.res : undefined }); }
  if (!lines.length) { const b0 = ballAt(ctx, Math.max(0, t - 0.7)); const dist = Math.hypot(ball.x - b0.x, ball.y - b0.y); if (dist > 0.07) lines.push({ x1: b0.x, y1: b0.y, x2: ball.x, y2: ball.y, a: clamp(dist * 4, 0.25, 0.8), side, kind: 'ball' }); }
  if (ci >= 0 && !lines.some((l) => l.kind === 'shot')) { const d0 = frameDot(ctx, t - 0.5, dots[ci].id, dots[ci].side); if (d0) { const dd = Math.hypot(dots[ci].x - d0.x, dots[ci].y - d0.y); if (dd > 0.012) { const nx = (dots[ci].x - d0.x) / dd, ny = (dots[ci].y - d0.y) / dd; lines.push({ x1: dots[ci].x, y1: dots[ci].y, x2: dots[ci].x + nx * 0.05, y2: dots[ci].y + ny * 0.05, a: 0.7, side, kind: 'run' }); } } }
  return { ball: { x: ball.x, y: ball.y }, poss: ps, dots, lines };
}
function frameDot(ctx: Ctx, t: number, id: string, side: 0 | 1): { x: number; y: number } | null { const f = frameAtLite(ctx, Math.max(0, t), id, side); return f; }
function frameAtLite(ctx: Ctx, t: number, id: string, side: 0 | 1) { const sl = ctx.slots[side].find((s) => s.id === id); if (!sl) return null; const ball = ballAt(ctx, t); const dir = side === 0 ? 1 : -1; const pw = side === 0 ? ball.s : 1 - ball.s; const k = sl.k; const bx = side === 0 ? sl.bx : 1 - sl.bx, by = side === 0 ? sl.by : 1 - sl.by; const tw = Math.PI * 2;
  let x = bx + (ball.x - 0.5) * KX[k] + dir * (pw * PUSH[k]) + AX[k] * (Math.sin(tw * t / sl.p[2] + sl.p[0]) + 0.5 * Math.sin(tw * t / sl.p[3] + sl.p[1])); let y = by + (ball.y - by) * KY[k] + AY[k] * (Math.sin(tw * t / sl.p[3] + sl.p[0] * 1.3) + 0.5 * Math.sin(tw * t / sl.p[2] + sl.p[1] * 0.7));
  if (k !== GK) { const d = Math.hypot(ball.x - x, (ball.y - y) * 0.65); const g = Math.pow(Math.max(0, 1 - d / 0.17), 2) * (0.5 + 0.35 * pw) * (0.7 + 0.3 * pw); x += (ball.x - x) * g; y += (ball.y - y) * g; } return { x, y }; }

// ───────── OFSAYT ANALİZİ (temsili 2D; motor 'line'/'margin' anlık görüntüsünü kaydeder, oyuncu konumu kaydetmez) ─────────
export interface OffSpec { ev: RepEv; side: 0 | 1; dir: 1 | -1; xl: number; xa: number; xp: number; yp: number; ya: number; kind: 'through' | 'wing' | 'cross' | 'counter' | 'trap'; goalCancelled: boolean; var: boolean; passer: string; recv: string; passerNo?: number; recvNo?: number; defs: { x: number; y: number; no: number }[]; mates: { x: number; y: number; no: number }[]; gk: { x: number; y: number }; label: string }
export const OFF_T = { run: 1.5, freeze: 1.1, fly: 0.9, verdict: 1.9 }; export const OFF_TOTAL = OFF_T.run + OFF_T.freeze + OFF_T.fly + OFF_T.verdict;
export const isOffsideEv = (e: RepEv) => e.ty === 'offside' || (e.ty === 'goalDisallowed' && e.d?.reason === 'offside');
export function offsideSpec(rec: Rec, ev: RepEv): OffSpec | null {
  if (!isOffsideEv(ev) || ev.d?.line == null) return null; const side: 0 | 1 = ev.sd === 'home' ? 0 : 1; const dir = side === 0 ? 1 : -1; const k = `${rec.key}:${ev.i}:off`;
  const line = clamp(Number(ev.d.line), 0.5, 0.92), margin = Math.max(0.015, Number(ev.d.margin) || 0.02); const xl = side === 0 ? line : 1 - line; const xa = xl + dir * margin;
  const r = u01(k); const kinds: OffSpec['kind'][] = ['through', 'wing', 'counter', 'trap', 'cross']; let kind = kinds[hs(k) % 5]; if (kind === 'cross' && line < 0.72) kind = 'wing';
  const wide = u01(k + 'w') < 0.5 ? 0.14 : 0.86; const yp = kind === 'wing' || kind === 'cross' ? wide : clamp(0.5 + (u01(k + 'y') - 0.5) * 0.3, 0.3, 0.7);
  const ya = kind === 'cross' ? clamp(0.5 + (u01(k + 'a') - 0.5) * 0.2, 0.4, 0.6) : clamp(0.5 + (u01(k + 'a') - 0.5) * 0.45, 0.2, 0.8);
  const back = kind === 'counter' ? 0.36 : kind === 'cross' ? 0.18 : 0.16 + r * 0.14; const xp = clamp(xl - dir * back, 0.08, 0.92);
  const dslots = rec.players[side === 0 ? 'away' : 'home'].filter((p) => p.st); const aslots = ctxSlots(rec, side); const dsl = ctxSlots(rec, side === 0 ? 1 : 0);
  const nDef = 4; const lineIdx = hs(k + 'd') % nDef; const defs: OffSpec['defs'] = []; const ys = [0.2, 0.4, 0.62, 0.82].map((v, i) => clamp(v + (u01(k + 'dy' + i) - 0.5) * 0.08, 0.1, 0.9));
  const dfs = dsl.filter((s) => s.k === DF); for (let i = 0; i < nDef; i++) defs.push({ x: i === lineIdx ? xl : xl - dir * (0.012 + u01(k + 'dx' + i) * 0.05), y: ys[i], no: dfs[i]?.no ?? i + 2 });
  const mates: OffSpec['mates'] = []; const mf = aslots.filter((s) => s.k >= MF); for (let i = 0; i < 3; i++) mates.push({ x: clamp(xl - dir * (0.1 + u01(k + 'm' + i) * 0.28), 0.05, 0.95), y: clamp(0.15 + i * 0.35 + (u01(k + 'my' + i) - 0.5) * 0.1, 0.1, 0.9), no: mf[i]?.no ?? 6 + i });
  const rsl = aslots.find((s) => s.id === ev.p); const psl = aslots.find((s) => s.nm === ev.d?.passer || rec.names[s.id] === ev.d?.passer);
  void dslots;
  return { ev, side, dir, xl, xa, xp, yp, ya, kind, goalCancelled: ev.ty === 'goalDisallowed', var: !!ev.d?.var, passer: String(ev.d?.passer || ''), recv: (ev.p && rec.names[ev.p]) || '', passerNo: psl?.no, recvNo: rsl?.no, defs, mates, gk: { x: side === 0 ? 0.97 : 0.03, y: 0.5 }, label: 'Temsili 2D çizgi' };
}
function ctxSlots(rec: Rec, side: 0 | 1) { return mkSlots(rec, side); }
export type OffPhase = 'run' | 'freeze' | 'fly' | 'verdict';
export interface OffFrame { phase: OffPhase; ta: number; dots: { x: number; y: number; no: number; side: 0 | 1; role: 'recv' | 'pass' | 'def' | 'mate' | 'gk'; hot?: boolean }[]; ball: { x: number; y: number }; xl: number; xa: number; showLines: boolean; verdict: boolean; pass: { x1: number; y1: number; x2: number; y2: number; p: number; curve: number } | null; passFrozen: boolean }
const ease = (p: number) => p * p * (3 - 2 * p);
export function offsideFrame(sp: OffSpec, ta: number): OffFrame {
  const T = OFF_T; const t = clamp(ta, 0, OFF_TOTAL); const phase: OffPhase = t < T.run ? 'run' : t < T.run + T.freeze ? 'freeze' : t < T.run + T.freeze + T.fly ? 'fly' : 'verdict';
  const runP = ease(clamp(t / T.run, 0, 1)); const flyP = ease(clamp((t - T.run - T.freeze) / T.fly, 0, 1)); const dir = sp.dir; const trap = sp.kind === 'trap'; const stepUp = trap ? 0.045 * (1 - runP) : 0;
  const r0x = sp.xl - dir * (0.07 + (sp.kind === 'counter' ? 0.12 : 0)), recvX = r0x + (sp.xa - r0x) * runP, recvY = sp.ya + (sp.kind === 'wing' ? (0.5 - sp.ya) * 0.0 : 0) * (1 - runP) + (sp.kind === 'through' ? (sp.yp - sp.ya) * 0.35 * (1 - runP) : 0);
  const drift = (t < T.run + T.freeze ? 0 : 1) * 0.0; void drift;
  const dots: OffFrame['dots'] = []; const sideD: 0 | 1 = sp.side === 0 ? 1 : 0;
  sp.defs.forEach((d, i) => dots.push({ x: d.x - dir * (i === 0 ? 0 : 0) - dir * stepUp * (Math.abs(d.x - sp.xl) < 1e-6 ? 1 : 0.7), y: d.y, no: d.no, side: sideD, role: 'def' }));
  dots.push({ x: sp.gk.x, y: sp.gk.y, no: 1, side: sideD, role: 'gk' });
  sp.mates.forEach((m, i) => dots.push({ x: m.x + dir * runP * 0.03 * (i + 1) * 0.4, y: m.y, no: m.no, side: sp.side, role: 'mate' }));
  const passerX = sp.xp + dir * 0.015 * runP, passerY = sp.yp;
  dots.push({ x: passerX, y: passerY, no: sp.passerNo ?? 10, side: sp.side, role: 'pass', hot: true });
  const recvEnd = { x: sp.xa + dir * 0.03 * flyP, y: sp.ya };
  dots.push({ x: t < T.run + T.freeze ? recvX : recvEnd.x, y: t < T.run + T.freeze ? recvY : recvEnd.y, no: sp.recvNo ?? 9, side: sp.side, role: 'recv', hot: true });
  const curve = sp.kind === 'cross' ? 0.14 : sp.kind === 'wing' || sp.kind === 'counter' ? 0.07 : 0.03;
  const bx = passerX + dir * 0.02, by = passerY; const tgt = { x: sp.xa + dir * 0.0, y: sp.ya };
  const ball = flyP > 0 ? { x: bx + (tgt.x - bx) * flyP, y: by + (tgt.y - by) * flyP - Math.sin(flyP * Math.PI) * curve * (tgt.y < by ? 1 : -1) * 0.5 } : { x: bx, y: by };
  const showLines = t >= T.run * 0.85; const pp = clamp((t - T.run * 0.9) / (T.freeze + T.fly * 0.8), 0, 1);
  return { phase, ta: t, dots, ball, xl: sp.xl, xa: sp.xa, showLines, verdict: phase === 'verdict', pass: showLines ? { x1: bx, y1: by, x2: tgt.x, y2: tgt.y, p: pp, curve } : null, passFrozen: phase === 'freeze' };
}
export function offsideVerdictText(sp: OffSpec): { head: string; sub: string; cancelled: boolean } {
  const who = sp.recv ? `${sp.recvNo ?? ''}${sp.recvNo ? ' numaralı ' : ''}${sp.recv}` : `${sp.recvNo ?? 9} numaralı oyuncu`;
  return sp.goalCancelled ? { head: 'GOL İPTAL — OFSAYT', sub: `${who} pas anında ofsayt konumunda: gol geçerli değil, skor değişmedi.`, cancelled: true }
    : { head: 'OFSAYT', sub: `${who} pas anında ofsayt konumunda. Oyun endirekt serbest vuruşla devam ediyor.`, cancelled: false };
}

// ───────── Olay anlatımı (yalnız kayıtlı olaylardan, değişken cümle) ─────────
const V: Record<string, string[]> = {
  goal: ['{p} golü attı!', '{p} ağları buldu.', 'GOL! {p} topu filelerle buluşturdu.'], shot: ['{p} şut çekti.'], save: ['{p} kritik bir kurtarış yaptı.', 'Kaleci {p} köşeyi kapattı.', '{p} gole izin vermedi.'],
  post: ['{p}’in şutu direkten döndü.', 'Direk! {p} çok az kaçırdı.'], block: ['{p}’in şutu blokta kaldı.', 'Savunma {p}’in vuruşunu engelledi.'], miss: ['{p} kaleyi bulamadı.', '{p}’in şutu auta gitti.'], bigChance: ['{p} büyük bir fırsat yakaladı.'],
  corner: ['{p} kornere gitti.', 'Korner kullanımı: {p}.'], offside: ['Pas anında ofsayt konumu inceleniyor.', '{p} ofsayta düştü.', '{p} savunma arkasına koştu; bayrak havada.'], foul: ['{p} faul yaptı.', 'Hakem {p}’in müdahalesini faul saydı.'], freeKick: ['{p} serbest vuruşa hazırlanıyor.'],
  yellow: ['{p} sarı kart gördü.'], red: ['{p} kırmızı kartla oyundan atıldı.'], secondYellow: ['{p} ikinci sarıdan atıldı.'], injury: ['{p} sakatlandı.'], sub: ['{p} oyuna girdi.', 'Oyuncu değişikliği: {p}.'], penaltyAwarded: ['Penaltı kararı! {p}.'], penaltyScored: ['{p} penaltıyı gole çevirdi.'],
  penaltyMissed: ['{p} penaltıyı kaçırdı.'], penaltySaved: ['Penaltı kurtarıldı! {p}.'], goalDisallowed: ['Gol iptal edildi: {p}.'], varReview: ['VAR incelemesi başladı.'], varDecision: ['VAR kararı açıklandı.'], kickoff: ['Maç başladı.'], halftime: ['Devre arası.'], fulltime: ['Maç sona erdi.'], handball: ['{p} elle oynadı.'], shootoutKick: ['{p} seri penaltı vuruşunu kullandı.'], extraTime: ['Uzatmalara gidiliyor.']
};
export function describe(rec: Rec, ev: RepEv): string { const list = V[ev.ty]; if (!list) return ev.ty; const p = (ev.p && rec.names[ev.p]) || ''; const t = list[hs(`${rec.key}:${ev.i}`) % list.length]; return t.replace('{p}', p).replace(/\s+/g, ' ').trim() || list[0].replace('{p}', ''); }

// ───────── Çizim ─────────
export interface Look { home: string; away: string; trails: boolean; effects: boolean }
const lum = (c: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return 0.5; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const dist = (a: string, b: string) => { const f = (c: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(c); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16, (n >> 8) & 255, n & 255]; }; const x = f(a), y = f(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const vivid = (c: string) => { if (lum(c) >= 0.2) return c; const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return c; const n = parseInt(m[1], 16); const f = (v: number) => Math.round(v + (255 - v) * 0.38).toString(16).padStart(2, '0'); return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`; };
export const pickColors = (h: string[], a: string[]) => { const r = pickRaw(h, a); return { home: vivid(r.home), away: vivid(r.away) }; };
const pickRaw = (h: string[], a: string[]) => { const hc = h[0] || '#2b6cb0'; let ac = a[0] || '#c53030'; if (dist(hc, ac) < 110) ac = a[1] && dist(hc, a[1]) >= 110 ? a[1] : (lum(hc) > 0.5 ? '#1c2b4a' : '#f2f2f2'); return { home: hc, away: ac }; };
const layers = new Map<string, HTMLCanvasElement>();
export function pitchLayer(W: number, H: number): HTMLCanvasElement {
  const key = `${W}x${H}`; const c0 = layers.get(key); if (c0) return c0; if (layers.size > 4) layers.clear(); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#1d5a3b' : '#20633f'; g.fillRect((W / 12) * i, 0, W / 12 + 1, H); }
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, H / 250); const X = (v: number) => v * W, Y = (v: number) => v * H; const m = 0.012; g.strokeRect(X(m), Y(m * 1.55), W - X(2 * m), H - Y(2 * m * 1.55));
  g.beginPath(); g.moveTo(X(0.5), Y(m * 1.55)); g.lineTo(X(0.5), H - Y(m * 1.55)); g.stroke(); g.beginPath(); g.arc(X(0.5), Y(0.5), H * 0.13, 0, 7); g.stroke();
  for (const s of [0, 1]) { const bx = s ? X(1 - m) : X(m); const sg = s ? -1 : 1; g.strokeRect(s ? bx - X(0.157) : bx, Y(0.2), X(0.157), Y(0.6)); g.strokeRect(s ? bx - X(0.052) : bx, Y(0.37), X(0.052), Y(0.26)); g.beginPath(); g.arc(bx + sg * X(0.105), Y(0.5), H * 0.1, s ? Math.PI * 0.62 : -Math.PI * 0.38, s ? Math.PI * 1.38 : Math.PI * 0.38); g.stroke(); }
  layers.set(key, c); return c;
}
export function draw(g: CanvasRenderingContext2D, W: number, H: number, f: Frame | null, look: Look, off?: { sp: OffSpec; fr: OffFrame; look: Look } | null) {
  g.clearRect(0, 0, W, H); g.drawImage(pitchLayer(W, H), 0, 0);
  const X = (v: number) => v * W, Y = (v: number) => v * H; const R = Math.max(7, Math.min(H * 0.036, W * 0.02)); const col = (s: 0 | 1) => (s === 0 ? look.home : look.away);
  const dot = (x: number, y: number, c: string, no: number, ring?: string, r = R) => { g.beginPath(); g.arc(X(x), Y(y), r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = Math.max(1, r * 0.14); g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); if (ring) { g.beginPath(); g.arc(X(x), Y(y), r * 1.55, 0, 7); g.lineWidth = Math.max(1.5, r * 0.2); g.strokeStyle = ring; g.stroke(); } g.fillStyle = lum(c) > 0.55 ? '#0b1220' : '#fff'; g.font = `700 ${Math.round(r * 1.05)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(no), X(x), Y(y) + 0.5); };
  const arrow = (x1: number, y1: number, x2: number, y2: number, c: string, w: number, dash: number[] = [], a = 1) => { g.save(); g.globalAlpha = a; g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); g.stroke(); g.setLineDash([]); const an = Math.atan2(Y(y2) - Y(y1), X(x2) - X(x1)); const hl = w * 3.2; g.beginPath(); g.moveTo(X(x2), Y(y2)); g.lineTo(X(x2) - hl * Math.cos(an - 0.45), Y(y2) - hl * Math.sin(an - 0.45)); g.lineTo(X(x2) - hl * Math.cos(an + 0.45), Y(y2) - hl * Math.sin(an + 0.45)); g.closePath(); g.fill(); g.restore(); };
  if (off) { const { sp, fr } = off; const lw = Math.max(1.5, H / 220); const verdictCol = '#ff5d5d';
    if (fr.showLines) { const xa = fr.xa, xl = fr.xl; g.save(); g.globalAlpha = fr.verdict ? 0.28 : 0.14; g.fillStyle = verdictCol; g.fillRect(X(Math.min(xl, xa)), Y(0.03), Math.abs(X(xa) - X(xl)), Y(0.94)); g.restore();
      g.lineWidth = lw * 1.6; g.strokeStyle = '#6fa8ff'; g.beginPath(); g.moveTo(X(xl), Y(0.02)); g.lineTo(X(xl), Y(0.98)); g.stroke(); g.strokeStyle = fr.verdict ? verdictCol : '#f5c94a'; g.beginPath(); g.moveTo(X(xa), Y(0.02)); g.lineTo(X(xa), Y(0.98)); g.stroke(); }
    for (const d of fr.dots) dot(d.x, d.y, col(d.side), d.no, d.role === 'recv' ? (fr.verdict ? verdictCol : '#f5c94a') : d.role === 'pass' ? '#fff' : undefined);
    if (fr.pass) { const p = fr.pass; const px = p.x1 + (p.x2 - p.x1) * p.p, py = p.y1 + (p.y2 - p.y1) * p.p; arrow(p.x1, p.y1, px, py, '#f5d97a', lw * 1.4, [8, 6]); }
    g.beginPath(); g.arc(X(fr.ball.x), Y(fr.ball.y), R * 0.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#0b1220'; g.stroke();
    if (fr.phase === 'freeze') { const w = Math.min(W * 0.3, 170), h = Math.max(22, H * 0.075); g.fillStyle = 'rgba(10,20,38,.92)'; g.beginPath(); g.roundRect(W / 2 - w / 2, 8, w, h, 10); g.fill(); g.fillStyle = '#fff'; g.font = `800 ${Math.round(h * 0.55)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PAS ANI', W / 2, 8 + h / 2); }
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 ${Math.round(Math.max(9, H * 0.032))}px system-ui,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(sp.label, 8, H - 6); return; }
  if (!f) return;
  if (look.trails) for (const l of f.lines) { const c = l.kind === 'shot' ? (l.res === 'goal' ? '#6ee7a0' : l.res === 'post' ? '#ffd166' : '#f5d97a') : col(l.side); if (l.kind === 'run') arrow(l.x1, l.y1, l.x2, l.y2, 'rgba(255,255,255,.8)', Math.max(1.2, H / 300), [], l.a); else if (l.kind === 'shot') arrow(l.x1, l.y1, l.x2, l.y2, c, Math.max(2, H / 150), [], l.a); else { g.save(); g.globalAlpha = l.a; g.strokeStyle = '#f5d97a'; g.lineWidth = Math.max(1.4, H / 260); g.setLineDash([7, 6]); g.beginPath(); g.moveTo(X(l.x1), Y(l.y1)); g.lineTo(X(l.x2), Y(l.y2)); g.stroke(); g.restore(); } }
  for (const d of f.dots) dot(d.x, d.y, col(d.side), d.no, d.carrier ? '#ffd166' : undefined);
  const c = f.dots.find((d) => d.carrier); if (c) { g.fillStyle = '#ffd166'; g.beginPath(); const tx = X(c.x), ty = Y(c.y) - R * 2.05; g.moveTo(tx, ty + 5); g.lineTo(tx - 4, ty - 2); g.lineTo(tx + 4, ty - 2); g.fill(); }
  g.beginPath(); g.arc(X(f.ball.x), Y(f.ball.y), R * 0.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#0b1220'; g.stroke();
}

export const perf = { n: 0, sum: 0, max: 0, long: 0, s: [] as number[] };
export function perfNote(dt: number) { perf.n++; perf.sum += dt; perf.max = Math.max(perf.max, dt); if (dt > 50) perf.long++; if (perf.s.length < 4000) perf.s.push(dt); }
export function perfReport() { const a = [...perf.s].sort((x, y) => x - y); return { frames: perf.n, avg: perf.n ? perf.sum / perf.n : 0, p95: a.length ? a[Math.floor(a.length * 0.95)] : 0, max: perf.max, long: perf.long }; }
export const perfReset = () => { perf.n = 0; perf.sum = 0; perf.max = 0; perf.long = 0; perf.s = []; };
