import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as RP from '../web-app/src/game/replay';
import * as RA from '../web-app/src/game/replayAnim';
import { simulateMatch } from '@fi/match-engine';
import { team } from './helpers';

const sv = () => G.newSave({ lang: 'tr', username: 'an' + Math.random().toString(36).slice(2, 7), guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
const S = sv(); const fx = S.fixtures[0];
const recs: RP.Rec[] = []; const results: any[] = [];
const mkRecs = (n: number) => { while (recs.length < n) { const i = recs.length; const r = simulateMatch({ id: 'a' + i, seed: 'anim' + i, home: team(55 + (i % 7) * 4, 'h' + i), away: team(60 + (i % 5) * 3, 'a' + i), rules: { extraTime: i % 6 === 0, penalties: i % 6 === 0 } as any }); results.push(r); const k = RP.record(S, { id: 'an' + i, home: fx.home, away: fx.away, round: 1 }, r, { kind: i % 3 ? 'league' : 'cup', name: 'x' }); recs.push(RP.recOf(S, k)!); } return recs; };

describe('V3.7.1 akıcı animasyon', () => {
  it('kayıt v2: top izi + diziliş, boyut makul, olay kimlikleri benzersiz', () => {
    mkRecs(24); for (const r of recs) { expect(r.v).toBe(2); expect(r.bt!.length).toBeGreaterThan(20); expect(r.form!.home).toBeTruthy(); expect(JSON.stringify(r).length).toBeLessThan(90_000); for (let i = 1; i < r.bt!.length; i++) expect(r.bt![i][0]).toBeGreaterThanOrEqual(r.bt![i - 1][0]); }
    const sz = recs.map((r) => JSON.stringify(r).length); console.log('KAYIT BOYUTU KB ort/maks', Math.round(sz.reduce((a, b) => a + b, 0) / sz.length / 1024), Math.round(Math.max(...sz) / 1024));
  });
  it('1x tam tekrar: ışınlanma yok (top ≤0.05/kare@30fps, oyuncu ≤0.06/kare), 24 maç', () => {
    let maxBall = 0, maxDot = 0, worst = '';
    for (const r of recs) { const tl = RP.timeline(r, 'full'); const ctx = RA.makeCtx(r, tl); const subAt = ctx.subs.map((x) => x.at).concat(ctx.reds.map((x) => x.at)); let prev: RA.Frame | null = null; let pt = 0;
      for (let t = 0; t <= tl.duration; t += 1 / 30) { const f = RA.frameAt(ctx, t); if (prev) { const bd = Math.hypot(f.ball.x - prev.ball.x, f.ball.y - prev.ball.y); maxBall = Math.max(maxBall, bd); if (bd > 0.05) worst = `${r.key} t=${t.toFixed(2)} ball ${bd.toFixed(3)}`;
          if (!subAt.some((a) => Math.abs(a - t) < 0.1)) { const m = new Map(prev.dots.map((d) => [d.side + d.id, d])); for (const d of f.dots) { const o = m.get(d.side + d.id); if (!o) continue; const dd = Math.hypot(d.x - o.x, d.y - o.y); if (dd > maxDot) { maxDot = dd; } } } } prev = f; pt = t; } void pt; }
    console.log('MAKS KARE ADIMI top', maxBall.toFixed(4), 'oyuncu', maxDot.toFixed(4), worst);
    expect(maxBall).toBeLessThan(0.05); expect(maxDot).toBeLessThan(0.06);
  }, 120000);
  it('donma yok: her 5 sn’lik pencerede oyuncular belirgin hareket eder; top+oyuncu 4 sn boyunca sabit kalmaz', () => {
    for (const r of recs.slice(0, 8)) { const tl = RP.timeline(r, 'full'); const ctx = RA.makeCtx(r, tl); for (let t = 5; t + 5 < tl.duration - 8; t += 5) { let mv = 0; let p = RA.frameAt(ctx, t); for (let k = 1; k <= 150; k++) { const f = RA.frameAt(ctx, t + k / 30); p.dots.forEach((d) => { const o = f.dots.find((q) => q.id === d.id && q.side === d.side); if (o) mv += Math.hypot(o.x - d.x, o.y - d.y); }); p = f; } expect(mv).toBeGreaterThan(0.15); } }
  });
  it('deterministik: aynı maç iki kez izlenince aynı kareler; farklı maçlar birbirinin kopyası değil', () => {
    const sig = recs.map((r) => { const c = RA.makeCtx(r, RP.timeline(r, 'full')); const f = RA.frameAt(c, 120); const g = RA.frameAt(RA.makeCtx(r, RP.timeline(r, 'full')), 120); expect(JSON.stringify(g)).toBe(JSON.stringify(f)); return f.dots.map((d) => `${d.x.toFixed(3)},${d.y.toFixed(3)}`).join('|'); });
    expect(new Set(sig).size).toBe(sig.length);
  });
  it('şut anahtarları yalnız kayıtlı sonuçla biter (çizgi yok); gol dışı şut skoru etkilemez', () => {
    let n = 0; const map: Record<string, string> = { goal: 'goal', penaltyScored: 'goal', save: 'save', post: 'post', block: 'block', miss: 'miss' };
    for (const r of recs) { const ctx = RA.makeCtx(r, RP.timeline(r, 'full')); const shots = ctx.kf.filter((k) => k.shot); const seen = new Set<number>(); const evs = r.ev.filter((e) => { if (!map[e.ty] || seen.has(e.t)) return false; seen.add(e.t); return true; }); expect(shots.length).toBe(evs.length); n += shots.length; shots.forEach((k, i) => expect(k.shot!.res).toBe(map[evs[i].ty]));
      for (const e of evs) { const t = (e.t / ctx.total) * 300; const f = RA.frameAt(ctx, t + 0.25); expect(f.lines.length).toBe(0); /* V3.7.2: şut/pas çizgisi yok */ expect(RP.viewAt(RP.timeline(r, 'full'), t - 0.01).score[0] + RP.viewAt(RP.timeline(r, 'full'), t - 0.01).score[1]).toBeLessThanOrEqual(r.score[0] + r.score[1]); } }
    expect(n).toBeGreaterThan(100);
  });
  it('kırmızı kart/oyuncu değişikliği: atılan oyuncu çizilmez, giren kimlikle devam eder', () => {
    let reds = 0, subs = 0; for (const r of recs) { const ctx = RA.makeCtx(r, RP.timeline(r, 'full')); const end = RA.frameAt(ctx, 299); for (const x of ctx.reds) { reds++; expect(end.dots.some((d) => d.id === x.id)).toBe(false); expect(end.dots.filter((d) => d.side === x.side).length).toBeLessThan(11 + 0.5); } for (const x of ctx.subs) { subs++; const after = RA.frameAt(ctx, Math.min(299, x.at + 0.5)); expect(after.dots.some((d) => d.id === x.out && d.side === x.side)).toBe(false); } expect(RA.frameAt(ctx, 1).dots.length).toBe(22); }
    expect(subs).toBeGreaterThanOrEqual(1); void reds;
  });
  it('ofsayt: karar sonrası çizgiler doğru x’te; savunma çizgisi 2. son rakip; hücum yönüne göre; deterministik; çeşitli senaryolar', () => {
    const kinds = new Set<string>(); let n = 0, away = 0;
    for (const r of recs) for (const e of r.ev.filter((x) => RA.isOffsideEv(x))) { const sp = RA.offsideSpec(r, e); if (!sp) continue; n++; kinds.add(sp.kind); if (sp.side === 1) away++;
      const line = Number(e.d!.line); expect(sp.xl).toBeCloseTo(sp.side === 0 ? line : 1 - line, 6); expect((sp.xa - sp.xl) * sp.dir).toBeGreaterThan(0.0149); expect(sp.defs.filter((d) => Math.abs(d.x - sp.xl) < 1e-9).length).toBe(1); for (const d of sp.defs) expect((sp.xl - d.x) * sp.dir).toBeGreaterThanOrEqual(-1e-9);
      expect((sp.xl - sp.xp) * sp.dir).toBeGreaterThan(0.05); expect(JSON.stringify(RA.offsideSpec(r, e))).toBe(JSON.stringify(sp));
      const a = RA.offsideFrame(sp, 0), b = RA.offsideFrame(sp, RA.OFF_T.run + 0.5), c = RA.offsideFrame(sp, RA.OFF_T.run + RA.OFF_T.freeze + RA.OFF_T.fly + 0.2);
      expect(a.verdict).toBe(false); expect(b.phase).toBe('freeze'); expect(b.passFrozen).toBe(true); expect(b.verdict).toBe(false); expect(c.verdict).toBe(true);
      const rv = b.dots.find((d) => d.role === 'recv')!; expect((rv.x - sp.xl) * sp.dir).toBeGreaterThan(0); expect(rv.x).toBeCloseTo(sp.xa, 6); // pas anında alıcı gerçekten ofsayt konumunda
      const r0 = a.dots.find((d) => d.role === 'recv')!; expect((r0.x - sp.xl) * sp.dir).toBeLessThan(0); // koşu başlangıcında geride
      expect(RA.offsideVerdictText(sp).sub.length).toBeGreaterThan(10); }
    console.log('OFSAYT analizi', n, 'senaryo türü', [...kinds].join(','), 'deplasman', away);
    expect(n).toBeGreaterThan(15); expect(kinds.size).toBeGreaterThanOrEqual(3);
  });
  it('eski kayıt (top izi/ofsayt verisi yok): sahte çizgi çizilmez; kareler yine de üretilir', () => {
    const r = JSON.parse(JSON.stringify(recs[0])) as RP.Rec; delete r.bt; delete r.form; for (const e of r.ev) if (e.d) delete e.d.line; for (const e of r.ev.filter((x) => RA.isOffsideEv(x))) expect(RA.offsideSpec(r, e)).toBeNull();
    const ctx = RA.makeCtx(r, RP.timeline(r, 'full')); expect(RA.frameAt(ctx, 50).dots.length).toBe(22); const s2 = RA.makeCtx(r, RP.timeline(r, 'summary')); expect(RA.frameAt(s2, 5).dots.length).toBe(22);
  });
  it('özet/gol modunda da sürekli kare; olay anlatımı yalnız kayıttan, aynı cümle tekrarlanmaz', () => {
    for (const r of recs.slice(0, 6)) for (const m of ['summary', 'goals'] as const) { if (m === 'goals' && !RP.supported(r).includes('goals')) continue; const tl = RP.timeline(r, m); const c = RA.makeCtx(r, tl); for (let t = 0; t <= tl.duration; t += 0.5) { const f = RA.frameAt(c, t); expect(Number.isFinite(f.ball.x + f.ball.y)).toBe(true); } }
    const sh = recs.flatMap((r) => r.ev.filter((e) => e.ty === 'save').slice(0, 3).map((e) => RA.describe(r, e))); expect(new Set(sh).size).toBeGreaterThan(3);
  });
  it('tekrar izleme + animasyon kariyer kaydını değiştirmez', () => { const x = sv(); const snap = JSON.stringify(x); for (const r of recs.slice(0, 5)) { const c = RA.makeCtx(r, RP.timeline(r, 'full')); for (let t = 0; t < 300; t += 3) RA.frameAt(c, t); } expect(JSON.stringify(x)).toBe(snap); });
});

describe('V3.7.2 doğal top: kesik çizgi yok, kısa gerçek iz, determinizm', () => {
  it('hiçbir karede kesik/uzun çizgi yok; iz yalnız topun geçtiği son ≤150 ms içinde, kısa ve hız eşiğiyle; aynı kayıt aynı kareleri üretir', () => {
    mkRecs(8); let withTrail = 0, frames = 0;
    for (const r of recs.slice(0, 8)) { const ctx = RA.makeCtx(r, RP.timeline(r, 'full')); const ctx2 = RA.makeCtx(r, RP.timeline(r, 'full'));
      for (let t = 0; t < 299; t += 0.37) { const f = RA.frameAt(ctx, t); frames++; expect(f.lines.length).toBe(0); expect(f.ballZ).toBeGreaterThanOrEqual(0); expect(f.ballZ).toBeLessThanOrEqual(0.05);
        if (f.trail.length) { withTrail++; const a = f.trail[0], b = f.trail[f.trail.length - 1]; expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.3); expect(Math.abs(b.x - f.ball.x) + Math.abs(b.y - f.ball.y)).toBeLessThan(1e-6); }
        expect(JSON.stringify(RA.frameAt(ctx2, t))).toBe(JSON.stringify(f)); } }
    expect(frames).toBeGreaterThan(500); expect(withTrail).toBeLessThan(frames * 0.5);
  });
  it('çizim kodunda setLineDash yalnız VAR ofsayt analizinde (normal akışta yok)', () => {
    const src = require('node:fs').readFileSync('web-app/src/game/replayAnim.ts', 'utf8'); const draw = src.slice(src.indexOf('export function draw('));
    const normal = draw.slice(draw.indexOf('if (!f) return;')); expect(normal).not.toContain('setLineDash'); expect(normal).not.toContain('arrow(');
    expect(draw).toContain('fr.pass && sp.var');
  });
});
describe('V3.7.2 oynatıcı güvenliği (kaynak)', () => {
  it('bitişte kendiliğinden başa dönmez; arka plana geçince duraklar; tek rAF döngüsü temizlenir; delta sınırlı', () => {
    const s = require('node:fs').readFileSync('web-app/src/screens/replay.tsx', 'utf8');
    expect(s).toContain('np >= tl.duration) { np = tl.duration; setPlaying(false); }'); expect(s).toContain("visibilityState !== 'visible'"); expect(s).toContain('cancelAnimationFrame(raf)'); expect(s).toContain('Math.min(raw, 100)'); expect((s.match(/requestAnimationFrame\(loop\)/g) || []).length).toBe(2);
  });
});
