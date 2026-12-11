import { describe, it, expect, beforeEach } from 'vitest';
import { TC, mergeTrainCfg, TC_DEFAULT, isAvailable, hazardFor, pickInjury, fullMatchInjury, INJ_KINDS } from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import * as TR from '../web-app/src/game/train';
import * as IR from '../web-app/src/game/injuryRt';
import * as MS from '../web-app/src/game/matchservice';
import * as MT from '../web-app/src/game/matchToasts';
import { VC, mergeVarCfg } from '../web-app/src/game/varCfg';
import { useStore } from '../web-app/src/game/store';
import { team } from './helpers';

const T0 = 1_800_000_000_000, MIN = 60_000, H = 3_600_000;
const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
const fld = (s: G.Save, i = 0) => s.players.filter((p) => p.position !== 'GK' && !p.injury)[i];
beforeEach(() => { TC.cfg = mergeTrainCfg(null); VC.cfg = mergeVarCfg(null); });

describe('V3.5 A7: gerçek zamanlı antrenman süreleri ve reklam', () => {
  it('varsayılan süreler: hafif 1 sa, normal 2 sa, yoğun 4 sa', () => {
    const s = mk('a7a'); const [a, b, c] = [fld(s, 0), fld(s, 1), fld(s, 2)]; TR.start(s, [a.id], 'shoot', undefined, 'light', T0); TR.start(s, [b.id], 'shoot', undefined, 'normal', T0); TR.start(s, [c.id], 'shoot', undefined, 'intense', T0);
    expect(TR.jobs(s).map((j) => j.endAt - j.startAt)).toEqual([1 * H, 2 * H, 4 * H]);
  });
  it('reklam: kalan süre yarıya iner, antrenman başına yalnız bir kez; doğrulanmamış ve aynı ödül kimliği reddedilir; bitiş sonrası uygulanmaz', () => {
    const s = mk('a7b'); const p = fld(s); TR.start(s, [p.id], 'shoot', undefined, 'normal', T0); const j = TR.jobOf(s, p.id)!;
    expect(TR.halveWithAd(s, p.id, 'r0', false, T0 + 30 * MIN)).toEqual({ ok: false, err: 'unverified' }); expect(j.endAt).toBe(T0 + 2 * H);
    const r = TR.halveWithAd(s, p.id, 'r1', true, T0 + 30 * MIN); expect(r.ok).toBe(true); expect(j.endAt).toBe(T0 + 30 * MIN + 45 * MIN); // kalan 90 dk → 45 dk
    expect(TR.halveWithAd(s, p.id, 'r2', true, T0 + 40 * MIN)).toEqual({ ok: false, err: 'used' }); expect(TR.halveWithAd(s, p.id, 'r1', true, T0 + 41 * MIN)).toMatchObject({ ok: false }); expect(j.endAt).toBe(T0 + 75 * MIN);
    const q = fld(s, 1); TR.start(s, [q.id], 'shoot', undefined, 'light', T0); expect(TR.halveWithAd(s, q.id, 'r1', true, T0 + 1000)).toEqual({ ok: false, err: 'reward' }); // aynı rewardId ikinci antrenmanda işlenmez
    expect(TR.halveWithAd(s, q.id, 'r9', true, T0 + 2 * H)).toEqual({ ok: false, err: 'done' });
  });
});

describe('V3.5 A8: iptal, yeniden gönderim, uygunluk', () => {
  it('iptal: GEN/özellik/XP yok, orantılı yorgunluk (normal %75 → +4,5), yeniden gönderim yeni kimlik/%0/tam süre, eski reklam avantajı kaybolur', () => {
    const s = mk('a8a'); const p = fld(s); p.fatigue = 10; const attrs0 = JSON.stringify(p.attrs), xp0 = p.xp, ovr0 = p.ovr; TR.start(s, [p.id], 'shoot', undefined, 'normal', T0); const id1 = TR.jobOf(s, p.id)!.id;
    const r = TR.cancel(s, p.id, T0 + 90 * MIN); expect(r.ok).toBe(true); expect(r.frac).toBeCloseTo(0.75, 5); expect(r.fatigueAdded).toBeCloseTo(4.5, 5); expect(p.fatigue).toBeCloseTo(14.5, 5);
    expect(JSON.stringify(p.attrs)).toBe(attrs0); expect(p.xp).toBe(xp0); expect(p.ovr).toBe(ovr0); expect(TR.jobOf(s, p.id)).toBeUndefined(); expect((p as any).trainBusy).toBeUndefined();
    TR.tick(s, T0 + 5 * H); expect(JSON.stringify(p.attrs)).toBe(attrs0); expect(((s as any).nlog || []).some((x: any) => x.id === `tr:${id1}`)).toBe(false); // eski iş geç tamamlanamaz
    TR.start(s, [p.id], 'shoot', undefined, 'normal', T0 + 100 * MIN); const j2 = TR.jobOf(s, p.id)!; expect(j2.id).not.toBe(id1); expect(j2.endAt - j2.startAt).toBe(2 * H); expect(j2.boost).toBeUndefined(); expect(TR.workedFraction(j2, T0 + 100 * MIN)).toBe(0);
    expect(TR.halveWithAd(s, p.id, 'new', true, T0 + 101 * MIN).ok).toBe(true); // yeni antrenmanda reklam yeniden kullanılabilir (ayrı iş, ayrı ödül)
  });
  it('reklamla atlanan süre çalışılan orana sayılmaz; çift iptal ikinci kez yorgunluk eklemez; biten iş iptal edilemez', () => {
    const s = mk('a8b'); const p = fld(s); p.fatigue = 0; TR.start(s, [p.id], 'shoot', undefined, 'normal', T0); TR.halveWithAd(s, p.id, 'x', true, T0 + 60 * MIN); // 60 dk çalışıldı, kalan 60 → 30
    const c = TR.cancel(s, p.id, T0 + 60 * MIN); expect(c.frac).toBeCloseTo(0.5, 5); expect(p.fatigue).toBeCloseTo(3, 5); expect(TR.cancel(s, p.id, T0 + 61 * MIN)).toEqual({ ok: false, err: 'nojob' }); expect(p.fatigue).toBeCloseTo(3, 5);
    TR.start(s, [p.id], 'shoot', undefined, 'light', T0 + 70 * MIN); expect(TR.cancel(s, p.id, T0 + 70 * MIN + 2 * H).ok).toBe(false);
  });
  it('antrenmandaki oyuncu uygun değil: autoPick, matchConfig (motor kurulumu) ve kadro koruyucusu onu dışarıda bırakır; tamamlanınca geri döner', () => {
    const s = mk('a8c'); G.autoPick(s); const xiId = s.lineupIds[3]; const p = s.players.find((x) => x.id === xiId)!; TR.start(s, [p.id], 'speed', undefined, 'normal', T0); expect(isAvailable(p)).toBe(false);
    const g = G.squadGuard(s); expect(g.lineupIds.includes(p.id)).toBe(false); expect(g.swaps.length).toBe(1); expect(g.lineupIds.length).toBe(11); expect(new Set(g.lineupIds).size).toBe(11);
    const f = G.myFixture(s)!; const cfg = G.matchConfig(s, f); const me = f.home === G.MY_ID ? cfg.home : cfg.away; expect(me.lineup.some((l) => l.player.id === p.id)).toBe(false); expect(me.bench.some((b) => b.id === p.id)).toBe(false);
    G.autoPick(s); expect(s.lineupIds.includes(p.id)).toBe(false); TR.tick(s, T0 + 3 * H); expect(isAvailable(p)).toBe(true); G.autoPick(s);
  });
  it('maç çakışması: bitiş > maç başlangıcı olan antrenmanlar bulunur', () => {
    const s = mk('a8d'); const p = fld(s); TR.start(s, [p.id], 'shoot', undefined, 'normal', T0); expect(TR.conflicts(s, T0 + 1 * H).length).toBe(1); expect(TR.conflicts(s, T0 + 3 * H).length).toBe(0); expect(TR.conflicts(s, null).length).toBe(0);
  });
});

describe('V3.5 A3/A5: sakatlık riski ve gerçek zamanlı tedavi', () => {
  it('risk tablosu: 0/10/30/50/70/90/100 yorgunluğunda %0,25 … %10 (90 dk), doğrusal ara değer', () => {
    const P = (f: number) => ({ fitness: 100, fatigue: f, age: 26, attrs: { stamina: 60 } } as any); const t: [number, number][] = [[0, 0.0025], [10, 0.0035], [30, 0.007], [50, 0.015], [70, 0.03], [90, 0.06], [100, 0.1]];
    for (const [f, v] of t) expect(fullMatchInjury(P(f))).toBeCloseTo(v * 0.97, 4); const mid = fullMatchInjury(P(20)); expect(mid).toBeGreaterThan(fullMatchInjury(P(10))); expect(mid).toBeLessThan(fullMatchInjury(P(30)));
  });
  it('tehlike dakikaya dağıtılır ve adım sayısından bağımsızdır: 800 veya 900 adımda toplam risk aynı', () => {
    for (const P of [0.0025, 0.03, 0.1]) for (const n of [800, 900, 1800]) { const per = hazardFor(P, 90 / n); expect(1 - Math.pow(1 - per, n)).toBeCloseTo(P, 9); }
  });
  it('tür dağılımı ≈ hafif %75 / orta %20 / ciddi %4 / çok ciddi %1 ve süre aralıkları gerçek zamanlı spec içinde', () => {
    const c: Record<string, number> = {}; let x = 12345; const rnd = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); const N = 40000;
    for (let i = 0; i < N; i++) { const r = pickInjury(rnd(), rnd()); c[r.sev] = (c[r.sev] || 0) + 1; const k = INJ_KINDS.find((q) => q.id === r.kind)!; expect(r.minutes).toBeGreaterThanOrEqual(k.min); expect(r.minutes).toBeLessThanOrEqual(k.max); }
    expect(c.light / N).toBeGreaterThan(0.72); expect(c.light / N).toBeLessThan(0.78); expect(c.medium / N).toBeGreaterThan(0.18); expect(c.medium / N).toBeLessThan(0.22); expect(c.serious / N).toBeGreaterThan(0.03); expect(c.serious / N).toBeLessThan(0.05); expect(c.veryserious / N).toBeGreaterThan(0.004); expect(c.veryserious / N).toBeLessThan(0.016);
    expect(Math.min(...INJ_KINDS.map((k) => k.min))).toBe(15); expect(Math.max(...INJ_KINDS.map((k) => k.max))).toBe(4320);
  });
  it('gerçek motor: dinlenmiş kadroda ~15–40 takım-maçında bir sakatlık; yorgun kadroda belirgin artış; sakatlık kayıtları dakika/tür taşır', () => {
    const rate = (fat: number, N: number) => { let inj = 0; for (let i = 0; i < N; i++) { const h = team(70, 'h' + i), a = team(70, 'a' + i); for (const t of [h, a]) for (const l of t.lineup) (l.player as any).fatigue = fat; const r = simulateMatch({ id: 'p' + i, seed: 'p' + i, home: h, away: a }); inj += r.injuries.length; for (const q of r.injuries) { expect(q.minutes).toBeGreaterThanOrEqual(15); expect(typeof q.kind).toBe('string'); } } return inj / (2 * N); };
    const rested = rate(8, 300), tired = rate(70, 150); expect(1 / rested).toBeGreaterThan(12); expect(1 / rested).toBeLessThan(45); expect(tired).toBeGreaterThan(rested * 4);
  }, 120000);
  it('sakatlık gerçek zamanla biter: çevrimdışı ilerleme, tek bildirim, tekrar sakatlanma yok, saat geri alınırsa uzamaz', () => {
    const s = mk('a5a'); const p = fld(s); expect(IR.apply(s, p, { type: 'muscle', matches: 2, minutes: 240, kind: 'strain' }, T0)).toBe(true); expect(IR.apply(s, p, { type: 'long', matches: 9, minutes: 4000, kind: 'acl' }, T0)).toBe(false); expect(p.injury!.endAt).toBe(T0 + 4 * H);
    TR.clock(s, T0); TR.tick(s, T0 + 1 * H); expect(p.injury).toBeTruthy(); expect(p.injury!.matchesLeft).toBe(2); TR.tick(s, T0 - 5 * H); expect(p.injury!.endAt).toBe(T0 + 4 * H);
    TR.tick(s, T0 + 4 * H + 1); expect(p.injury).toBeNull(); TR.tick(s, T0 + 9 * H); expect(((s as any).nlog as any[]).filter((x) => x.id.startsWith(`inj:${p.id}`)).length).toBe(1);
  });
  it('eski kayıt göç eder (matchesLeft → gerçek süre), tedavi kalan süreyi orantılı kısaltır, tam tedavi sakatlığı bitirir', () => {
    const s = mk('a5b'); const p = fld(s); p.injury = { type: 'long', matchesLeft: 12 } as any; TR.clock(s, T0); TR.tick(s, T0); expect(p.injury!.endAt).toBeGreaterThan(T0); expect(p.injury!.endAt! - T0).toBeLessThanOrEqual(72 * H);
    const q = fld(s, 1); IR.apply(s, q, { type: 'knee', matches: 6, minutes: 720, kind: 'meniscus' }, T0); IR.rescale(q, 6, 3, T0); expect(q.injury!.endAt).toBe(T0 + 360 * MIN); IR.rescale(q, 3, 0, T0); expect(q.injury!.endAt).toBe(T0); TR.tick(s, T0 + 1); expect(q.injury).toBeNull();
  });
});

describe('V3.5 A6: kırmızı kart gerekçeleri', () => {
  it('gerçek motor: kırmızılar gerekçe ve ceza aralığı taşır (ikinci sarı 1; net gol şansı 1; tehlikeli 1–2; ağır faul 2–3; şiddet 3–5; sportmenlik dışı/itiraz 2–4; kavga 3–5)', () => {
    const rng: Record<string, [number, number]> = { secondYellow: [1, 1], dogso: [1, 1], dangerous: [1, 2], serious: [2, 3], violent: [3, 5], unsporting: [2, 4], abuse: [2, 4], fight: [3, 5] }; const seen: Record<string, number> = {}; let reds = 0;
    for (let i = 0; i < 700 && reds < 150; i++) { const h = team(65, 'rh' + i, { tactics: { tackling: 'aggressive' } as any }), a = team(65, 'ra' + i, { tactics: { tackling: 'aggressive' } as any }); const r = simulateMatch({ id: 'r' + i, seed: 'r' + i, home: h, away: a }); for (const q of r.suspensions) { reds++; const k = q.reason || 'none'; seen[k] = (seen[k] || 0) + 1; const b = rng[k]; expect(b).toBeTruthy(); expect(q.matches).toBeGreaterThanOrEqual(b[0]); expect(q.matches).toBeLessThanOrEqual(b[1]); } }
    expect(reds).toBeGreaterThan(20); expect(Object.keys(seen).length).toBeGreaterThanOrEqual(3);
  }, 120000);
  it('bildirim metni gerçek gerekçeyi ve cezayı gösterir', () => {
    const C = { mySide: 'home' as const, home: 'A', away: 'B', tr: true }; const t = MT.toastFromEvent({ key: 'k', type: 'red', side: 'home', minute: 50, playerName: 'X', data: { redReason: 'dogso', matches: 1 } } as any, C, 'detailed')!;
    expect(t.extra).toBe('Net gol şansını faulle engelleme · 1 maç ceza'); expect(MT.redText('violent', 4, false)).toBe('Violent conduct · 4-match ban');
  });
});

describe('V3.5 A1: VAR sonucu karar açıklanana kadar gizli', () => {
  it('canlı servis: inceleme başlayınca gol/iptal/karar olayları gizlenir, skor değişmez; süre dolunca tek paket halinde açıklanır', () => {
    VC.cfg = mergeVarCfg({ freq: { goalQuickCheck: 1 } }); let found = 0;
    for (let k = 0; k < 90 && found < 3; k++) {
      MS.reset(); MT.reset(); const s = mk('var' + k); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); const f = G.myFixture(s)!; let t = 9_000_000; const sv = MS.start(f.id, t).svc!;
      for (let i = 0; i < 7000 && !sv.engine.done; i++) {
        t += 250; MS.advance(t); const late = (sv as any).late as { evs: any[]; at: number } | undefined;
        if (late && late.evs.some((e) => e.type === 'varDecision')) { found++; const shown = sv.events; expect(shown.some((e) => e.type === 'varReview')).toBe(true); expect(shown.some((e) => e.type === 'varDecision')).toBe(false);
          const goals = late.evs.filter((e) => e.type === 'goal' || e.type === 'penaltyScored').length; const vs = MS.visibleScore(sv); expect(vs[0] + vs[1]).toBe((sv.engine.score as number[])[0] + (sv.engine.score as number[])[1] - goals);
          expect(shown.some((e) => e.type === 'goal' && e.tick === late.evs[0].tick)).toBe(false); t = late.at + 300; MS.advance(t); expect((sv as any).late === undefined || !(sv as any).late.evs.some((e: any) => e.type === 'varDecision')).toBe(true);
          expect(sv.events.filter((e) => e.type === 'varDecision').length).toBeGreaterThanOrEqual(1); const vs2 = MS.visibleScore(sv); expect(vs2[0] + vs2[1]).toBeGreaterThanOrEqual(vs[0] + vs[1]); break; }
      }
    }
    expect(found).toBeGreaterThan(0);
  }, 240000);
});
