import { describe, it, expect } from 'vitest';
import { FORMATIONS } from '@fi/shared';
import { layoutLineup } from '../web-app/src/screens/main';
describe('V3.1/13 formasyon kart ölçüsü', () => {
  for (const [W, maxH] of [[351, 230], [401, 280], [320, 200], [560, 360]] as const) it(`W=${W} maxH=${maxH}: tüm dizilişlerde aynı kart ölçüsü, 11 kart, taşma/örtüşme yok`, () => {
    const sizes = new Set<number>();
    for (const f of FORMATIONS) { const L = layoutLineup(f.slots as any, W, maxH); sizes.add(L.cw); expect(L.cells.length).toBe(11); expect(L.H).toBeLessThanOrEqual(maxH + 1);
      for (const c of L.cells) { expect(c.x - L.cw / 2).toBeGreaterThanOrEqual(3.5); expect(c.x + L.cw / 2).toBeLessThanOrEqual(W - 3.5); expect(c.y + L.ch / 2).toBeLessThanOrEqual(L.H + 0.5); expect(c.y - L.ch / 2).toBeGreaterThanOrEqual(-0.5); }
      for (let i = 0; i < L.cells.length; i++) for (let j = i + 1; j < L.cells.length; j++) { const a = L.cells[i], b = L.cells[j]; const ox = Math.abs(a.x - b.x) < L.cw - 0.5, oy = Math.abs(a.y - b.y) < L.ch - 0.5; expect(ox && oy).toBe(false); } }
    expect(sizes.size).toBe(1);
  });
  it('art arda 40 formasyon değişimi: ölçü kümülatif değişmez (saf fonksiyon)', () => { const base = layoutLineup(FORMATIONS[0].slots as any, 351, 230).cw; for (let i = 0; i < 40; i++) expect(layoutLineup(FORMATIONS[i % FORMATIONS.length].slots as any, 351, 230).cw).toBe(base); });
  it('okunabilir alt sınır: yeterli alanda kart ≥ 30px', () => { expect(layoutLineup(FORMATIONS[0].slots as any, 401, 280).cw).toBeGreaterThanOrEqual(30); });
});
