import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { layoutLineup } from '../web-app/src/screens/main';
import { FORMATIONS } from '@fi/shared';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('10-12/20: Takımım yatay — saha yüksekliğe sığar, kartlar çakışmaz', () => {
  const sizes = [[250, 300], [226, 380], [263, 450], [303, 520]];
  for (const f of Object.values(FORMATIONS) as any[]) {
    it(`${f.id}: tüm 11 kart sahada, çakışma yok, yükseklik sınırı korunur`, () => {
      for (const [maxH, W] of sizes) {
        const L = layoutLineup(f.slots, W, maxH); expect(L.cells.length).toBe(11); expect(L.H).toBeLessThanOrEqual(maxH + 1);
        const r = (c: { x: number; y: number }) => ({ l: c.x - L.cw / 2, rr: c.x + L.cw / 2, t: c.y - L.ch / 2, b: c.y + L.ch / 2 });
        for (const c of L.cells) { const q = r(c); expect(q.l).toBeGreaterThanOrEqual(0); expect(q.rr).toBeLessThanOrEqual(W + 0.5); expect(q.t).toBeGreaterThanOrEqual(0); expect(q.b).toBeLessThanOrEqual(L.H + 0.5); }
        for (let i = 0; i < L.cells.length; i++) for (let j = i + 1; j < L.cells.length; j++) { const a = r(L.cells[i]), b = r(L.cells[j]); const ov = a.l < b.rr - 0.5 && b.l < a.rr - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5; expect(ov).toBe(false); }
        expect(Math.abs(L.ch / L.cw - 1.3)).toBeLessThan(0.01); // kart oranı bozulmaz
      }
    });
  }
  it('maxH verilmezse eski davranış (genişlikten) korunur', () => { const f: any = Object.values(FORMATIONS)[0]; expect(layoutLineup(f.slots, 340).cw).toBeGreaterThan(layoutLineup(f.slots, 340, 150).cw); });
});
describe('10-12/20: yapı (statik)', () => {
  it('TD kartı: altta iki buton (diziliş › ve TD Detay ›), yetenek tam adı, sağdaki Detay yok', () => { const c = rd('web-app/src/ui/CoachPanel.tsx'); expect(c).toContain('tdn-actions'); expect(c).toContain('FormationBadge'); expect(c).toContain('specText(x)'); expect(c).not.toContain('SP_SHORT[x]'); });
  it('üç sütun %29/51/20; dar ekranda yönetim çekmecesi; Takımım ayrı Taktikler kısayolu', () => { const s = rd('web-app/src/styles.css'); expect(s).toContain('minmax(0,29fr) minmax(0,51fr) minmax(0,20fr)'); expect(s).toContain('.tc-r.o-mgr.open{display:flex}'); expect(rd('web-app/src/screens/main.tsx')).toContain("go('tactics')"); });
});
