import { describe, it, expect } from 'vitest';
import * as PL from '../web-app/src/game/posLib';
describe('V3.9 pozisyon kütüphanesi', () => {
  it('her olay tipi asgari benzersiz varyanta sahip; toplam ≥ 1340; kimlik ve imzalar benzersiz', () => {
    const rep: string[] = []; let total = 0;
    for (const t of Object.keys(PL.MIN_VARIANTS) as PL.PType[]) { const n = PL.countOf(t); total += n; rep.push(`${t}:${n}`); expect(n, t).toBeGreaterThanOrEqual(PL.MIN_VARIANTS[t]); }
    expect(total).toBeGreaterThanOrEqual(1340); expect(new Set(PL.CATALOG.map((v) => v.vid)).size).toBe(PL.CATALOG.length); expect(new Set(PL.CATALOG.map((v) => v.sig)).size).toBe(PL.CATALOG.length);
    const folded = new Set(PL.CATALOG.map(PL.foldedSig)).size; console.log('KATALOG', total, rep.join(' '), 'aynaKatlanmis', folded); expect(folded).toBeGreaterThan(total * 0.5);
  });
  it('gol: 15 ailenin her birinde ≥10 alt varyant; planlar geçerli ve yapısal olarak farklı', () => {
    const fams = new Map<string, number>(); for (const v of PL.BY_TYPE.goal) fams.set(v.fam, (fams.get(v.fam) || 0) + 1); expect(fams.size).toBe(15); for (const n of fams.values()) expect(n).toBeGreaterThanOrEqual(10);
    const shapes = new Set<string>(); for (const v of PL.BY_TYPE.goal) { const p = PL.plan(v, 's'); expect(p.pts.length).toBeGreaterThanOrEqual(2); for (const q of p.pts) { expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x).toBeLessThanOrEqual(1.05); expect(q.y).toBeGreaterThanOrEqual(0); expect(q.y).toBeLessThanOrEqual(1); }
      shapes.add(p.pts.map((q) => `${q.k}${Math.round(q.x * 50)}${Math.round(q.y * 50)}`).join('-')); } expect(shapes.size).toBeGreaterThan(PL.BY_TYPE.goal.length * 0.75);
  });
  it('aynı tohum → aynı varyant/plan (deterministik); farklı maç → çeşitlilik', () => {
    const a = PL.pick('goal', { matchId: 'm1', eventId: 5 }), b = PL.pick('goal', { matchId: 'm1', eventId: 5 }); expect(a.vid).toBe(b.vid); expect(JSON.stringify(PL.plan(a, 'x'))).toBe(JSON.stringify(PL.plan(b, 'x')));
    const set = new Set<string>(); for (let i = 0; i < 200; i++) set.add(PL.pick('goal', { matchId: 'm' + i, eventId: 1 }).vid); expect(set.size).toBeGreaterThan(60);
  });
  it('tekrar önleme: 10.000 maç — aynı maçta son 10 varyant ve son 3 aile tekrar etmez (aday varken)', () => {
    let bad = 0, totalPicks = 0; const use = new Map<string, number>();
    for (let m = 0; m < 10000; m++) { const h = PL.newHist(); for (let e = 0; e < 6; e++) { const ty: PL.PType = (['goal', 'save', 'miss', 'attack', 'corner', 'offside'] as PL.PType[])[e]; const hh = ty === 'goal' || ty === 'attack' ? h : PL.newHist();
      const v = PL.pick(ty, { matchId: 'mm' + m, eventId: e + m * 7 }, h); const last3 = h.fams.slice(-3); if (h.vids.slice(-10).includes(v.vid) || last3.includes(v.fam)) bad++; PL.remember(h, v); totalPicks++; use.set(v.vid, (use.get(v.vid) || 0) + 1); void hh; } }
    console.log('PICKS', totalPicks, 'ihlal', bad, 'kullanilan', use.size); expect(bad).toBe(0); expect(use.size).toBeGreaterThan(400);
  });
  it('tek maçta aynı tipte art arda 40 seçim: aile art arda tekrar etmez, son 10 varyant tekrar etmez', () => {
    const h = PL.newHist(); let prev = ''; for (let i = 0; i < 40; i++) { const v = PL.pick('goal', { matchId: 'z', eventId: i }, h); expect(v.fam).not.toBe(prev); expect(h.vids.slice(-10)).not.toContain(v.vid); prev = v.fam; PL.remember(h, v); }
  });
  it('anlatım: ana olay başına ≥15 şablon, yer tutucular doldurulur, sonuç sızdırmaz tipler ayrı', () => {
    for (const t of PL.NARR_TYPES) expect(PL.narrCount(t)).toBeGreaterThanOrEqual(15); const s = PL.narrate('goal', { seed: 'a', p: 'Kaya', t: 'YFK', d: 'sol' }); expect(s).not.toContain('{'); expect(PL.narrate('attack', { seed: 'a' })).not.toMatch(/gol/i);
  });
  it('olay eşlemesi: bilinmeyen tür null; kütüphane olay/skor üretmez (yalnız plan döner)', () => { expect(PL.typeOfEvent('kickoff')).toBeNull(); expect(PL.typeOfEvent('goal')).toBe('goal'); const p = PL.plan(PL.BY_TYPE.save[0], 's'); expect(Object.keys(p)).not.toContain('score'); });
});
