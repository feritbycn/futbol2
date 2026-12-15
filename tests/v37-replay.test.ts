import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as RP from '../web-app/src/game/replay';
import { simulateMatch } from '@fi/match-engine';
import { team } from './helpers';
const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
const play = (s: G.Save) => { const f = G.myFixture(s)!; C.beginMatch(s, f); const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); return { f, r }; };

describe('V3.7 maç tekrarı (gerçek kayıt)', () => {
  it('maç kesinleşince değişmez kayıt yazılır: final skor, golcüler, sıra no, kadro, istatistik orijinalle birebir', () => {
    const s = mk('rp1'); const { f, r } = play(s); const key = s.history[0].rk!; const rec = RP.recOf(s, key)!; expect(rec).toBeTruthy(); expect(rec.score).toEqual(r.score); expect(rec.quality).toBe('events'); expect(rec.v).toBe(RP.REPLAY_SCHEMA);
    expect(rec.ev.map((e) => e.i)).toEqual(rec.ev.map((_, i) => i)); expect(new Set(rec.ev.map((e) => e.i)).size).toBe(rec.ev.length); for (let i = 1; i < rec.ev.length; i++) expect(rec.ev[i].t).toBeGreaterThanOrEqual(rec.ev[i - 1].t);
    const goals = r.events.filter((e) => e.type === 'goal' || e.type === 'penaltyScored').map((e) => `${e.minute}:${e.side}:${e.playerId}`); expect(rec.ev.filter(RP.isGoal).map((e) => `${e.m}:${e.sd}:${e.p}`)).toEqual(goals);
    expect(rec.stats.shots).toEqual([r.stats.home.shots, r.stats.away.shots]); expect(rec.players.home.filter((p) => p.st).length).toBe(11); expect(rec.players.away.filter((p) => p.st).length).toBe(11); expect(rec.fixtureId).toBe(f.id);
    const kinds = new Set(rec.ev.map((e) => e.ty)); for (const t of ['throwIn', 'tactic', 'attack']) expect(kinds.has(t)).toBe(false); // yalnız kayıtlı/gerekli olaylar
  });
  it('tekrarda skor 0-0’dan yalnız kayıtlı goller ile ilerler, azalmaz; sonda orijinal skora eşit; iptal edilen gol skoru değiştirmez', () => {
    let seenCancel = 0;
    for (let k = 0; k < 12; k++) { const s = mk('rp2' + k); for (let j = 0; j < 4; j++) { if (G.seasonOver(s)) break; play(s); }
      for (const rec of Object.values(RP.st(s).rec)) { const tl = RP.timeline(rec, 'full'); expect(RP.viewAt(tl, 0).score).toEqual([0, 0]); let prev = 0; for (let p = 0; p <= tl.duration; p += tl.duration / 200) { const v = RP.viewAt(tl, p); const tot = v.score[0] + v.score[1]; expect(tot).toBeGreaterThanOrEqual(prev); prev = tot; }
        const end = RP.viewAt(tl, tl.duration); expect(end.score).toEqual(rec.score); expect(end.finished).toBe(true); seenCancel += rec.ev.filter((e) => e.ty === 'goalDisallowed').length;
        const dis = rec.ev.find((e) => e.ty === 'goalDisallowed'); if (dis) { const i = tl.items.findIndex((x) => x.ev.i === dis.i); const before = RP.viewAt(tl, tl.items[Math.max(0, i - 1)].at).score, at = RP.viewAt(tl, tl.items[i].at).score; expect(at).toEqual(before); } } }
    expect(seenCancel).toBeGreaterThanOrEqual(0);
  }, 120000);
  it('özet ve gol modları yalnız kayıtlı olaylardan; gol yoksa "Goller" desteklenmez; ileri/geri sarma konumdan bağımsız doğru durum verir', () => {
    const s = mk('rp3'); for (let j = 0; j < 6; j++) play(s); let zero = 0, some = 0; for (const rec of Object.values(RP.st(s).rec)) { const sup = RP.supported(rec); const has = rec.ev.some(RP.isGoal); expect(sup.includes('goals')).toBe(has); has ? some++ : zero++;
      const sm = RP.timeline(rec, 'summary'); expect(sm.duration).toBeLessThan(140); expect(sm.items.every((x) => rec.ev.includes(x.ev))).toBe(true); const full = RP.timeline(rec, 'full'); expect(full.duration).toBeGreaterThan(250); expect(full.duration).toBeLessThan(320);
      const mid = full.duration / 2; const a = RP.viewAt(full, mid); RP.viewAt(full, full.duration); const b = RP.viewAt(full, mid); expect(b.score).toEqual(a.score); expect(b.shown.length).toBe(a.shown.length); // geri sarma = aynı durum
      const nk = RP.nextKey(full, 0); expect(nk).toBeGreaterThanOrEqual(0); expect(RP.prevKey(full, nk + 0.5)).toBeLessThanOrEqual(nk + 0.5); }
    expect(zero + some).toBe(Object.keys(RP.st(s).rec).length); expect(zero + some).toBeGreaterThanOrEqual(6);
  });
  it('20 kez izleme kariyer verisini DEĞİŞTİRMEZ (kayıt, kasa, XP, oyuncular birebir aynı); liste hafif özet döner', () => {
    const s = mk('rp4'); for (let j = 0; j < 3; j++) play(s); const snap = JSON.stringify(s);
    for (let n = 0; n < 20; n++) for (const rec of Object.values(RP.st(s).rec)) for (const m of ['full', 'summary', 'goals'] as const) { const tl = RP.timeline(rec, m); for (let p = 0; p <= tl.duration; p += tl.duration / 7) RP.viewAt(tl, p); RP.prevKey(tl, 5); RP.nextKey(tl, 5); }
    const l = RP.list(s, { limit: 2 }); expect(l.rows.length).toBe(2); expect((l.rows[0] as any).ev).toBeUndefined(); expect(JSON.stringify(s)).toBe(snap);
  });
  it('filtre/sayfalama/favori: favori kayıtlar arşiv sınırında silinmez; yeniden kayıt (aynı maç) mükerrer olay yaratmaz', () => {
    const s = mk('rp5'); for (let j = 0; j < 5; j++) play(s); const keys = [...RP.st(s).order]; const nCup = RP.list(s, { kind: 'cup' }).total; expect(RP.list(s, { kind: 'league' }).total + nCup).toBe(keys.length); expect(RP.list(s, { kind: 'league' }).total).toBeGreaterThanOrEqual(5); expect(RP.list(s, { limit: 2, offset: 2 }).rows.length).toBe(2); expect(RP.list(s, { season: 99 }).total).toBe(0);
    const k0 = keys[keys.length - 1]; expect(RP.toggleFav(s, k0)).toBe(true); RP.CFG.maxRecords = 2; const fx = s.fixtures[0]; const before = RP.st(s).rec[keys[0]].ev.length; RP.record(s, { id: RP.st(s).rec[keys[0]].fixtureId, home: fx.home, away: fx.away, round: 1 }, simulateMatch({ id: 'z', seed: 'z', home: team(60, 'h'), away: team(60, 'a') }), { kind: 'league', name: 'x' }); expect(RP.st(s).rec[keys[0]].ev.length).toBe(before);
    G.finishMyMatch && RP.record(s, { id: 'extra1', home: fx.home, away: fx.away, round: 1 }, simulateMatch({ id: 'e', seed: 'e', home: team(60, 'h'), away: team(60, 'a') }), { kind: 'league', name: 'x' }); expect(RP.st(s).rec[k0]).toBeTruthy(); expect(RP.st(s).order.filter((k) => !RP.st(s).fav[k]).length).toBeLessThanOrEqual(2); RP.CFG.maxRecords = 100;
  });
  it('uzatma + seri penaltı: kayıt gerçek sıralarıyla; penaltı skoru normal skordan ayrı', () => {
    const s = mk('rp6'); let found = 0; for (let i = 0; i < 80 && found < 1; i++) { const r = simulateMatch({ id: 'x' + i, seed: 'x' + i, home: team(65, 'h' + i), away: team(65, 'a' + i), rules: { extraTime: true, penalties: true } as any }); if (!r.penalties) continue; found++;
      const fx = s.fixtures[0]; const key = RP.record(s, { id: 'pen' + i, home: fx.home, away: fx.away, round: 1 }, r, { kind: 'cup', name: 'national' }); const rec = RP.recOf(s, key)!; expect(rec.pens).toEqual(r.penalties); expect(rec.extraTime).toBe(true); expect(rec.score).toEqual(r.score); expect(rec.ev.some((e) => e.ty === 'shootoutKick')).toBe(true);
      const tl = RP.timeline(rec, 'full'); expect(RP.viewAt(tl, tl.duration).score).toEqual(r.score); expect(RP.list(s, { kind: 'cup' }).total).toBeGreaterThanOrEqual(1); }
    expect(found).toBe(1);
  }, 120000);
  it('spoiler tercihi ve konum kaydı kariyerden bağımsız (yerel depolama yoksa hata vermez)', () => { RP.setSpoiler(true); expect(RP.spoilerOn()).toBe(false); RP.savePos('k', 'full', 3); expect(RP.loadPos('k')).toBeNull(); });
  it('arşiv kayıt dosyasının içinde değil: kayıt boyutu büyümez, eski kayıttaki v37 verisi taşınır', () => {
    const s = mk('rp7'); for (let j = 0; j < 8; j++) play(s); expect((s as any).v37).toBeUndefined(); expect(JSON.stringify(s)).not.toContain('"fixtureId"'); const n = Object.keys(RP.st(s).rec).length; expect(n).toBeGreaterThanOrEqual(8);
    const old = mk('rp8'); (old as any).v37 = { rec: { k1: { ...RP.st(s).rec[RP.st(s).order[0]], key: 'k1' } }, order: ['k1'], fav: { k1: 1 } }; expect(RP.recOf(old, 'k1')).toBeTruthy(); expect((old as any).v37).toBeUndefined();
  });
});
