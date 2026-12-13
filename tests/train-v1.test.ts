import { describe, it, expect, beforeEach } from 'vitest';
import { simulateMatch } from '@fi/match-engine';
import { AREA_ATTRS, TC, TC_DEFAULT, mergeTrainCfg, fullMatchInjury, effFatigue, fatLevel, genProgress, contOvr, applySession, applyRest, generatePlayer, createRng } from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as TR from '../web-app/src/game/train';
import * as NL from '../web-app/src/game/notifLog';
import { team } from './helpers';
const mkSave = (n: number) => G.newSave({ lang: 'tr', username: 'tr' + n, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';

const T0 = 1_800_000_000_000; const MIN = 60_000;
// V3.5: varsayılan süreler 1/2/4 saat (tests/v35-stages.test.ts); bu eski dosya, yönetim panelinden ayarlanabilir kısa süreli yapılandırmayla çalışır.
beforeEach(() => { TC.cfg = mergeTrainCfg({ mins: { light: 5, normal: 10, intense: 20 } }); });
const field = (s: G.Save) => s.players.find((p) => p.position !== 'GK' && !p.injury)!;
describe('süreli antrenman', () => {
  it('yoğunluğa göre süre (5/10/20 dk); aynı oyuncuya ikinci iş, sakata ve uygun olmayan alana iş verilemez', () => {
    const s = mkSave(1); const [a, b, c] = s.players.filter((p) => p.position !== 'GK');
    const r1 = TR.start(s, [a.id], 'shoot', 'finishing', 'light', T0); const r2 = TR.start(s, [b.id], 'shoot', undefined, 'normal', T0); const r3 = TR.start(s, [c.id], 'shoot', undefined, 'intense', T0);
    expect([r1, r2, r3].every((r) => r.started.length === 1)).toBe(true); const J = TR.jobs(s);
    expect(J[0].endAt - J[0].startAt).toBe(5 * MIN); expect(J[1].endAt - J[1].startAt).toBe(10 * MIN); expect(J[2].endAt - J[2].startAt).toBe(20 * MIN);
    expect(TR.start(s, [a.id], 'speed', undefined, 'light', T0 + 1000).rejected[0].err).toBe('busy'); expect(TR.jobs(s).length).toBe(3);
    const gk = s.players.find((p) => p.position === 'GK')!; expect(TR.start(s, [gk.id], 'shoot', undefined, 'light', T0).rejected[0].err).toBe('badArea'); expect(TR.start(s, [a.id], 'keeper', undefined, 'light', T0 + 99).rejected[0].err).toBe('busy');
    const inj = s.players.filter((p) => p.position !== 'GK')[5]; inj.injury = { type: 'muscle', matchesLeft: 2 } as any; expect(TR.start(s, [inj.id], 'speed', undefined, 'light', T0).rejected[0].err).toBe('injured');
  });
  it('uygulama kapalıyken devam eder: süre dolunca tek sefer tamamlanır, tekrar tick ikinci kez gelişim vermez, bildirim tekil', () => {
    const s = mkSave(2); const p = field(s); p.potential = 99; TR.start(s, [p.id], 'shoot', 'finishing', 'normal', T0);
    expect(TR.tick(s, T0 + 5 * MIN)).toBe(0); expect(TR.jobs(s).length).toBe(1); const tp0 = JSON.stringify(p.tp);
    expect(TR.tick(s, T0 + 3 * 3600_000)).toBe(1); const after = JSON.stringify([p.attrs, p.tp, p.fitness, p.fatigue]); expect(JSON.stringify(p.tp)).not.toBe(tp0);
    expect(TR.tick(s, T0 + 4 * 3600_000)).toBe(0); expect(JSON.stringify([p.attrs, p.tp, p.fitness, p.fatigue])).toBe(after);
    const ent = ((s as any).nlog as NL.NEntry[]).filter((x) => x.id.startsWith('tr:')); expect(ent.length).toBe(1); expect(ent[0].cat).toBe('training'); expect(ent[0].title).toBe('ANTRENMAN TAMAMLANDI');
  });
  it('telefon saati geri alınırsa antrenman uzamaz veya dondurulmaz (tek yönlü saat)', () => {
    const s = mkSave(3); const p = field(s); TR.start(s, [p.id], 'speed', undefined, 'light', T0); TR.clock(s, T0 + 4 * MIN); expect(TR.clock(s, T0 - 10 * 3600_000)).toBe(T0 + 4 * MIN);
    expect(TR.tick(s, T0 - 10 * 3600_000)).toBe(0); expect(TR.tick(s, T0 + 5 * MIN)).toBe(1);
  });
  it('şut antrenmanı yalnız şut özelliklerini, hız antrenmanı yalnız hız özelliklerini geliştirir', () => {
    for (const [area, keys] of [['shoot', AREA_ATTRS.shoot], ['speed', AREA_ATTRS.speed]] as const) {
      const p: any = generatePlayer(createRng('area' + area), { position: 'ST', ovr: 55, age: 18, gender: 'M' } as any); p.potential = 95; const before = { ...p.attrs };
      for (let i = 0; i < 30; i++) { p.fatigue = 0; p.fitness = 100; applySession(p, area, undefined, 'normal'); }
      const changed = Object.keys(p.attrs).filter((k) => p.attrs[k] !== (before as any)[k]); expect(changed.length).toBeGreaterThan(0); expect(changed.every((k) => (keys as readonly string[]).includes(k))).toBe(true);
    }
  });
  const sessions = (age: number, ovr: number) => { let tot = 0; for (let i = 0; i < 10; i++) { const p: any = generatePlayer(createRng(`s${age}${ovr}${i}`), { position: 'ST', ovr, age, gender: 'M' } as any); p.potential = 99; p.morale = 70; const o = p.ovr; let k = 0; while (p.ovr < o + 1 && k < 600) { p.fitness = 100; p.fatigue = 0; applySession(p, 'shoot', 'finishing', 'normal'); k++; } tot += k; } return tot / 10; };
  it('yaşa göre gelişim: genç yaşlıdan hızlı; spec tablosuna yakın (GEN ~50)', () => {
    const y = sessions(17, 50), m = sessions(25, 50), o = sessions(33, 50); expect(y).toBeLessThan(m); expect(m).toBeLessThan(o); expect(y).toBeGreaterThanOrEqual(2); expect(y).toBeLessThanOrEqual(5); expect(m).toBeGreaterThanOrEqual(4); expect(m).toBeLessThanOrEqual(9); expect(o).toBeGreaterThanOrEqual(12); expect(o).toBeLessThanOrEqual(26);
  });
  it('yüksek GEN daha yavaş; 90+ kontrollü; potansiyel tavanı aşılmaz', () => {
    expect(sessions(25, 85)).toBeGreaterThan(sessions(25, 60) * 2.5); expect(sessions(25, 91)).toBeGreaterThan(sessions(25, 80) * 2);
    const p: any = generatePlayer(createRng('cap'), { position: 'ST', ovr: 70, age: 18, gender: 'M' } as any); p.potential = p.ovr + 1; for (let i = 0; i < 200; i++) { p.fatigue = 0; p.fitness = 100; applySession(p, 'shoot', 'finishing', 'intense'); } expect(p.ovr).toBeLessThanOrEqual(p.potential);
  });
  it('gelişim % gerçek hesaptan: antrenman ilerledikçe artar, +1 GEN olunca sıfırlanıp düşer; sahte değil', () => {
    const p: any = generatePlayer(createRng('gp'), { position: 'ST', ovr: 55, age: 19, gender: 'M' } as any); p.potential = 95; let last = -1, drops = 0; const c0 = contOvr(p);
    for (let i = 0; i < 12; i++) { const o = p.ovr; p.fatigue = 0; p.fitness = 100; applySession(p, 'shoot', 'finishing', 'normal'); const g = genProgress(p); if (p.ovr === o) expect(g.pct).toBeGreaterThanOrEqual(last); else drops++; last = g.pct; expect(g.pct).toBeGreaterThanOrEqual(0); expect(g.pct).toBeLessThan(100); }
    expect(contOvr(p)).toBeGreaterThan(c0);
  });
  it('V3.8: antrenman sakatlığı çok nadir (yoğun %0.5); oluşursa kaynak TRAINING; elle antrenman (trainPlayer) sakatlık üretmez', () => {
    const s = mkSave(4); for (let i = 0; i < 400; i++) { for (const p of s.players) { p.fitness = 20; p.fatigue = 95; } const ids = s.players.map((p) => p.id); TR.start(s, ids, 'shoot', undefined, 'intense', T0 + i * 30 * MIN); TR.start(s, ids, 'keeper', undefined, 'intense', T0 + i * 30 * MIN); TR.tick(s, T0 + (i + 1) * 30 * MIN); }
    const inj = s.players.filter((p: any) => p.injury); expect(inj.length).toBeLessThanOrEqual(4); expect(inj.every((p: any) => p.injury.source === 'TRAINING')).toBe(true); const q: any = s.players[3]; delete q.injury; q.fitness = 90; q.fatigue = 0; G.trainPlayer(s, q.id, 'shooting', { free: true }); expect(q.injury).toBeFalsy();
  });
  it('yoğun antrenman yorgunluğu/kondisyon kaybını artırır; dinlenme geri toparlar; hafif < normal < yoğun', () => {
    const f = (i: 'light' | 'normal' | 'intense') => { const p: any = generatePlayer(createRng('f' + i), { position: 'CM', ovr: 60, age: 25, gender: 'M' } as any); p.fitness = 100; p.fatigue = 0; applySession(p, 'pass', undefined, i); return [100 - p.fitness, p.fatigue]; };
    const [l, n, h] = [f('light'), f('normal'), f('intense')]; expect(l[0]).toBeLessThan(n[0]); expect(n[0]).toBeLessThan(h[0]); expect(l[1]).toBeLessThan(n[1]); expect(n[1]).toBeLessThan(h[1]);
    const p: any = generatePlayer(createRng('rest'), { position: 'CM', ovr: 60, age: 25, gender: 'M' } as any); p.fitness = 50; p.fatigue = 70; const r = applyRest(p); expect(p.fitness).toBeGreaterThan(50); expect(p.fatigue).toBeLessThan(70); expect(r.fitGain).toBeGreaterThan(0);
  });
  it('yorgunluk durumları ve tam maç sakatlık ihtimali spec bantlarında', () => {
    const P = (fat: number, fit = 100) => ({ fitness: fit, fatigue: fat, age: 26, attrs: { stamina: 60 } } as any);
    const bands: [number, number, number][] = [[5, 0.0025, 0.0035], [30, 0.007, 0.007], [50, 0.015, 0.015], [70, 0.03, 0.03], [90, 0.06, 0.06]]; for (const [fat, lo, hi] of bands) { const v = fullMatchInjury(P(fat)); expect(v).toBeGreaterThanOrEqual(lo * 0.9); expect(v).toBeLessThanOrEqual(hi * 1.05); }
    expect(fatLevel(10)).toBe('rested'); expect(fatLevel(30)).toBe('slight'); expect(fatLevel(50)).toBe('tired'); expect(fatLevel(70)).toBe('very'); expect(fatLevel(95)).toBe('exhausted');
    expect(fullMatchInjury({ ...P(30), age: 35 })).toBeGreaterThan(fullMatchInjury(P(30))); expect(effFatigue({ fitness: 40 } as any)).toBeGreaterThan(0);
  });
  it('maç motoru: yorgun takım dinlenmişten belirgin çok sakatlanır; dinlenmiş takımda maç başı sakatlık düşük', () => {
    const run = (fit: number, fat: number) => { let inj = 0; const N = 40; for (let i = 0; i < N; i++) { const h = team(70, `h${i}`), a = team(70, `a${i}`); for (const l of [...h.lineup, ...a.lineup]) { l.player.fitness = fit; (l.player as any).fatigue = fat; } inj += simulateMatch({ id: `m${i}`, seed: `inj${i}`, home: h, away: a }).injuries.length; } return inj / N; };
    const rested = run(100, 0), tired = run(65, 70), ex = run(50, 90); expect(rested).toBeLessThan(0.35); expect(tired).toBeGreaterThan(rested * 3); expect(ex).toBeGreaterThan(tired);
  });
  it('maç oynayan oyuncunun antrenmanı maç süresi kadar duraklar; oynamayanınki aynı kalır', () => {
    const s = mkSave(5); const [a, b] = s.players.filter((p) => p.position !== 'GK'); TR.start(s, [a.id, b.id], 'pass', undefined, 'normal', T0); const e0 = TR.jobs(s).map((j) => j.endAt);
    TR.onMatchPlayed(s, new Set([a.id])); const J = TR.jobs(s); expect(J[0].endAt).toBe(e0[0] + TC.cfg.matchPauseMin * MIN); expect(J[1].endAt).toBe(e0[1]);
  });
  it('toplu antrenman: birden çok oyuncu başlar, çift iş oluşmaz', () => {
    const s = mkSave(6); const ids = s.players.filter((p) => p.position !== 'GK').slice(0, 8).map((p) => p.id); const r = TR.start(s, ids, 'defend', undefined, 'light', T0); expect(r.started.length).toBe(8); const r2 = TR.start(s, ids, 'defend', undefined, 'light', T0 + 10); expect(r2.started.length).toBe(0); expect(r2.rejected.every((x) => x.err === 'busy')).toBe(true);
  });
  it('otomatik TD: yorgunu dinlendirir, sakata dokunmaz, ilk 11e yalnız hafif verir, günlük sınırı aşmaz, para/elmas harcamaz', () => {
    const s = mkSave(7); const money0 = s.money, dia0 = s.diamonds; const xi = new Set(s.lineupIds); const tired = s.players.find((p) => !xi.has(p.id) && p.position !== 'GK')!; tired.fatigue = 80; tired.fitness = 50; const hurt = s.players.find((p) => !xi.has(p.id) && p.position !== 'GK' && p.id !== tired.id)!; hurt.injury = { type: 'muscle', matchesLeft: 2 } as any;
    const r = TR.autoManage(s, T0); expect(r.rested).toBeGreaterThan(0); expect(TR.jobOf(s, tired.id)!.kind).toBe('rest'); expect(TR.jobOf(s, hurt.id)).toBeUndefined();
    for (const id of s.lineupIds) { const j = TR.jobOf(s, id); if (j && j.kind === 'train') expect(j.intensity).toBe('light'); }
    expect(s.money).toBe(money0); expect(s.diamonds).toBe(dia0);
    for (let k = 1; k < 30; k++) { TR.tick(s, T0 + k * 40 * MIN); TR.autoManage(s, T0 + k * 40 * MIN); } const e = ((s as any).tAuto as Record<string, { n: number }>)[s.players[2].id]; expect(e.n).toBeLessThanOrEqual(TC.cfg.autoMaxPerDay);
  });
  it('yönetim ayarı: süreler değişir (yeni işlere), devam eden iş etkilenmez; uç değerler sınırlanır', () => {
    const s = mkSave(8); const [a, b] = s.players.filter((p) => p.position !== 'GK'); TR.start(s, [a.id], 'pass', undefined, 'normal', T0); TC.cfg = mergeTrainCfg({ ...TC_DEFAULT, mins: { light: 2, normal: 3, intense: 7 } }); TR.start(s, [b.id], 'pass', undefined, 'normal', T0);
    const J = TR.jobs(s); expect(J[0].endAt - J[0].startAt).toBe(10 * MIN); expect(J[1].endAt - J[1].startAt).toBe(3 * MIN); expect(mergeTrainCfg({ mins: { light: -5, normal: 99999, intense: 'x' } }).mins).toEqual({ light: 1, normal: 1440, intense: 240 });
  });
  it('sunucu: /api/train/config varsayılanı verir; yönetici güncelleyince herkese yansır', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try { const d = await (await fetch(`${base}/api/train/config`)).json(); expect(d.cfg.mins.normal).toBe(TC_DEFAULT.mins.normal);
      const put = await fetch(`${base}/admin/train-cfg`, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ mins: { light: 4 }, restMin: 45 }) }); expect(put.status).toBe(200);
      const d2 = await (await fetch(`${base}/api/train/config`)).json(); expect(d2.cfg.mins.light).toBe(4); expect(d2.cfg.mins.normal).toBe(TC_DEFAULT.mins.normal); expect(d2.cfg.restMin).toBe(45);
      expect((await fetch(`${base}/admin/train-cfg`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBeGreaterThanOrEqual(401);
    } finally { server.close(); }
  });
});

describe('3/5: tesis kapasitesi ve canlı diziliş', () => {
  it('kapasite varsayılan sınırsız; admin açınca eşzamanlı antrenman kapasitesi uygulanır (taban + seviye × katsayı); dinlenme sayılmaz', () => {
    const s = mkSave(30); const ids = s.players.filter((p) => p.position !== 'GK').slice(0, 10).map((p) => p.id); expect(TR.capacity(s)).toBe(Infinity);
    TC.cfg = mergeTrainCfg({ capBase: 3, capPerLevel: 2, mins: { light: 5, normal: 10, intense: 20 } }); s.facilities.training = 1; expect(TR.capacity(s)).toBe(5);
    const r = TR.start(s, ids, 'pass', undefined, 'light', T0); expect(r.started.length).toBe(5); expect(r.rejected.filter((x) => x.err === 'full').length).toBe(5);
    expect(TR.startRest(s, [ids[7]], T0).started.length).toBe(1); TR.tick(s, T0 + 6 * MIN); expect(TR.start(s, [ids[8]], 'pass', undefined, 'light', T0 + 6 * MIN).started.length).toBe(1);
  });
  it('maç içi diziliş değişimi motorda gerçek yuvalara uygulanır (ilk 11 korunur)', async () => {
    const { MatchEngine } = await import('@fi/match-engine'); const h = team(70, 'h'), a = team(70, 'a'); const e = new MatchEngine({ id: 'f1', seed: 'f1', home: h, away: a } as any);
    for (let i = 0; i < 120; i++) e.step(); const before = e.snapshot().lineups.filter((l: any) => l.side === 'home' && l.active).map((l: any) => l.playerId ?? l.id).sort(); let ok = false; for (let i = 0; i < 400 && !ok; i++) { const r = e.command('home', { type: 'formation', id: '3-5-2' }); ok = r.ok; if (!ok) e.step(); }
    expect(ok).toBe(true); const after = e.snapshot().lineups.filter((l: any) => l.side === 'home' && l.active).map((l: any) => l.playerId ?? l.id).sort(); expect(after).toEqual(before);
  });
});
