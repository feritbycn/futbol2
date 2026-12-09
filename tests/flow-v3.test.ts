import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

describe('toplu antrenman', () => {
  it('toplam ücret = oyuncu sayısı × birim ücret ve gerçekten düşer', () => {
    const s = mkSave('M-TR-4'); s.money = 50_000_000; const id = 'shooting' as any;
    const tid = (['shooting', 'passing', 'physical'] as any[]).find((x) => { try { return G.squadTrainTargets(s, x).length > 0; } catch { return false; } }) || id;
    const n = G.squadTrainTargets(s, tid).length, cost = G.squadTrainCost(s, tid); expect(n).toBeGreaterThan(5); expect(cost).toBeGreaterThan(0);
    const m0 = s.money; const r = G.trainSquad(s, tid); expect(r.ok).toBe(true); expect(r.n).toBe(n); expect(m0 - s.money).toBe(cost); expect(r.paid).toBe(cost);
  });
  it('yetersiz altında hiçbir şey düşmez', () => { const s = mkSave('M-TR-4'); s.money = 1; const m = s.money; const r = G.trainSquad(s, 'shooting' as any); expect(r.ok).toBe(false); expect(s.money).toBe(m); });
});
describe('sezon başlatma ve otomatik maç', () => {
  it('yeni kayıtta sezon başlamamış; otomatik maç oynanmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = false; expect(G.autoPlayDue(s, Date.now() + 99 * 3600_000)).toBe(0); expect(s.round).toBe(1);
  });
  it('başlayınca zamanı gelen maçlar oynanır (telafi en çok 8), erken çağrı oynatmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0 + G.MATCH_INTERVAL_MS;
    expect(G.autoPlayDue(s, t0)).toBe(0); expect(s.round).toBe(1);
    const n = G.autoPlayDue(s, t0 + 2.5 * G.MATCH_INTERVAL_MS); expect(n).toBe(2); expect(s.round).toBe(3);
    expect(s.history.length).toBeGreaterThanOrEqual(2);
  });
});

import * as C from '../web-app/src/game/club';
import { soldTotal } from '@fi/shared';
describe('kademeli bilet satışı', () => {
  it('gerçek zamanlı sezonda satış maça kadar yavaş yavaş artar, tek seferde dolmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0 + 4 * C.MATCH_INTERVAL_MS; C.ensureEco(s).tickets = {};
    const f = C.myHomeFixtures(s).sort((a, b) => a.round - b.round)[0]; const kick = s.nextMatchAt + (f.round - s.round) * C.MATCH_INTERVAL_MS, span = 4 * C.MATCH_INTERVAL_MS;
    const at = (frac: number) => { C.ensureSales(s, kick - span + frac * span); return soldTotal(C.ensureEco(s).tickets[f.id] || { sold: {} } as any); };
    const z = at(0), a = at(0.03), b = at(0.2), c = at(0.95); expect(z).toBe(0); expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThanOrEqual(b); expect(a).toBeLessThan(c / 2);
  });
  it('kombine satışı 6 saatte kademeli ilerler, bitince gelir bir kez işlenir', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; s.nextMatchAt = Date.now() + 99 * 3600_000; const e = C.ensureEco(s);
    const r = C.sellCombine(s); expect(r.ok).toBe(true); expect(e.combine.booked).toBe(false); const t0 = e.combine.startedAt as number, tgt = e.combine.target as number; expect(tgt).toBeGreaterThan(10);
    const m0 = s.money; C.tickCombine(s, t0 + C.COMBINE_MS / 2); expect(e.combine.sold).toBeGreaterThan(0); expect(e.combine.sold).toBeLessThan(tgt); expect(s.money).toBe(m0);
    C.tickCombine(s, t0 + C.COMBINE_MS); expect(e.combine.booked).toBe(true); expect(e.combine.sold).toBe(tgt); expect(s.money).toBeGreaterThan(m0);
    const m1 = s.money; C.tickCombine(s, t0 + 2 * C.COMBINE_MS); expect(s.money).toBe(m1); expect(C.sellCombine(s).ok).toBe(false);
  });
});

describe('sezon başlamadan satış yok', () => {
  it('rt kayıtta sezon başlamadan bilet satılmaz', () => { const s = mkSave('M-TR-4'); s.rt = true; s.seasonStarted = false; C.ensureEco(s).tickets = {}; C.ensureSales(s); expect(Object.keys(C.ensureEco(s).tickets).length).toBe(0); });
});

describe('maç özeti geçmişte saklanır', () => {
  it('otomatik oynanan maç olaylarla birlikte history\'ye yazılır', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0; expect(G.autoPlayDue(s, t0 + 10)).toBe(1);
    const h = s.history[0]; expect(h.sc).toBeTruthy(); expect(h.st && h.st.poss).toBeGreaterThan(0); expect(Array.isArray(h.ev)).toBe(true);
    expect((h.ev || []).filter((e) => e.ty === 'goal' || e.ty === 'penaltyScored').length).toBe(h.sc![0] + h.sc![1]);
  });
});

describe('sarı kart cezası', () => {
  it('3 sarı kartta bir sonraki maç ceza, sayaç sıfırlanır', () => {
    const s = mkSave('M-TR-4'); const f = G.myFixture(s)!; const p = s.players[3]; p.yc = 2; p.suspension = 0;
    const base: any = { score: [0, 0], events: [], stats: { home: { yellow: 0, red: 0, possessionTicks: 1, shots: 0, onTarget: 0, corners: 0, fouls: 0 }, away: { yellow: 0, red: 0, possessionTicks: 1, shots: 0, onTarget: 0, corners: 0, fouls: 0 } }, injuries: [], suspensions: [], motm: p.id,
      players: [{ id: p.id, side: f.home === G.MY_ID ? 'home' : 'away', started: true, goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, tackles: 0, saves: 0, yellow: 1, red: 0, rating: 6.5, minutes: 90, fitnessEnd: 80, pos: 'CM' }] };
    G.finishMyMatch(s, f, base); const q = s.players.find((x) => x.id === p.id)!; expect(q.suspension).toBe(1); expect(q.yc).toBe(0); expect(s.lastYcSusp).toContain(q.name);
  });
});
