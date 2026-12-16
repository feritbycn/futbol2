import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { layoutLineup } from '../web-app/src/screens/main';
import { FORMATIONS } from '@fi/shared';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const fl = Object.values(FORMATIONS) as any[];
describe('V4.3.32 Takımım: oyuncu işlem paneli + büyük kartlar', () => {
  it('formasyona göre dinamik boyut: 11 kart, çakışma yok, panel açıkken de (dar sahada)', () => {
    for (const f of fl) for (const [maxH, W] of [[200, 420], [236, 740], [200, 300], [330, 1000], [560, 1100], [640, 390]]) {
      const L = layoutLineup(f.slots, W, maxH, true); expect(L.cells.length).toBe(11); expect(L.H).toBeLessThanOrEqual(maxH + 1);
      const r = (c: { x: number; y: number }) => ({ l: c.x - L.cw / 2, rr: c.x + L.cw / 2, t: c.y - L.ch / 2, b: c.y + L.ch / 2 });
      for (let i = 0; i < 11; i++) for (let j = i + 1; j < 11; j++) { const a = r(L.cells[i]), b = r(L.cells[j]); expect(a.l < b.rr - 0.5 && b.l < a.rr - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5).toBe(false); }
      for (const c of L.cells) { expect(c.x - L.cw / 2).toBeGreaterThanOrEqual(0); expect(c.x + L.cw / 2).toBeLessThanOrEqual(W); }
    }
  });
  it('formasyona özel boyut, ortak (en kısıtlı) boyuttan küçük değildir ve 4 satırlı dizilişlerde belirgin büyüktür', () => {
    let gain = 0; for (const f of fl) { const a = layoutLineup(f.slots, 420, 200, true).cw, b = layoutLineup(f.slots, 420, 200).cw; expect(a).toBeGreaterThanOrEqual(b); gain = Math.max(gain, a / b); }
    console.log('maks kart büyüme (formasyona özel / ortak):', gain.toFixed(2)); expect(gain).toBeGreaterThan(1.15);
  });
  it('yapı: panel, 6 işlem, seçim tek başına değişiklik yapmaz, tam ekranda yan panel', () => {
    const m = rd('web-app/src/screens/main.tsx');
    for (const k of ['PlayerActionPanel', 'Futbolcu Bilgileri', 'Antrenman Aktarımı', 'Özel Yetenekler', "go('trainXfer'", "go('skills'", "go('training'", 'fsv-body', 'swapFrom']) expect(m).toContain(k);
    const tap = m.slice(m.indexOf('const tap = (id: string)'), m.indexOf('const closePanel'));
    expect(tap).toContain('setPanelId(id)'); expect(tap).not.toMatch(/swap\(|askSwap\(/); // yalnız "Değiştir" modunda doSwapFlow çağrılır
    expect(tap).toContain('doSwapFlow(from, id)');
    const c = rd('web-app/src/styles.css'); for (const k of ['.pp{', '.pp-on', '.fsv-body', 'safe-area-inset-bottom']) expect(c).toContain(k);
    expect(m).not.toMatch(/window\.confirm|[^a-zA-Z.]confirm\(/);
  });
});
