import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { layoutLineup } from '../web-app/src/screens/main';
import { FORMATIONS } from '@fi/shared';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const fl = Object.values(FORMATIONS) as any[];
describe('V4.3.28 Takımım: genişletilmiş saha', () => {
  it('her formasyonda 11 kart, çakışma yok, oran sabit (tam ekran ölçüleri: telefon yatay, tablet, masaüstü)', () => {
    for (const f of fl) for (const [maxH, W] of [[236, 740], [330, 1000], [560, 1100], [640, 390]]) {
      const L = layoutLineup(f.slots, W, maxH); expect(L.cells.length).toBe(11); expect(L.H).toBeLessThanOrEqual(maxH + 1);
      const r = (c: { x: number; y: number }) => ({ l: c.x - L.cw / 2, rr: c.x + L.cw / 2, t: c.y - L.ch / 2, b: c.y + L.ch / 2 });
      for (let i = 0; i < 11; i++) for (let j = i + 1; j < 11; j++) { const a = r(L.cells[i]), b = r(L.cells[j]); expect(a.l < b.rr - 0.5 && b.l < a.rr - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5).toBe(false); }
      expect(Math.abs(L.ch / L.cw - 1.3)).toBeLessThan(0.01);
    }
  });
  it('genişletilmiş saha kartları normal görünümden belirgin büyüktür (yatay telefon)', () => {
    const gains = fl.map((f) => layoutLineup(f.slots, 740, 236).cw / layoutLineup(f.slots, 400, 168).cw); const min = Math.min(...gains); console.log('kart büyüme çarpanı min/ort', min.toFixed(2), (gains.reduce((a, b) => a + b, 0) / gains.length).toFixed(2));
    expect(min).toBeGreaterThan(1.2);
  });
  it('yapı: tam ekran düğmesi, normal görünüm, yedek ayrı bölüm, daraltılabilir paneller', () => {
    const m = rd('web-app/src/screens/main.tsx'); for (const k of ['pit-fs', 'team-fsv', 'fill', 'Normal görünüm', 'tc-lbtn', 'BenchStrip']) expect(m).toContain(k);
    const c = rd('web-app/src/styles.css'); for (const k of ['.pit-fs{', '.team-fsv{', '.tc-lbtn', 'overflow-x:auto']) expect(c).toContain(k);
  });
});
