import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const m = readFileSync('web-app/src/screens/market.tsx', 'utf8');
const css = readFileSync('web-app/src/styles.css', 'utf8');
describe('V4.3.182 paket onay ve açılış', () => {
  it('onay penceresi iki sütun + sabit alt butonlar', () => {
    for (const c of ['pf2-l', 'pf2-r', 'pf2-f', 'pf2-bal', 'pf2-od']) expect(m).toContain(c);
    expect(m).toContain('Mevcut bakiye'); expect(m).toContain('Satın alma sonrası'); expect(m).toContain('Vazgeç'); expect(m).toContain('d.table.map');
    expect(css).toMatch(/\.pf2\{[^}]*max-height:calc\(100dvh/);
    expect(css).toMatch(/\.pf2-f\{flex:none/);
  });
  it('V4.3.183: %35/%65 sütun, %90 yükseklik, ortalı', () => {
    expect(css).toContain('grid-template-columns:35% 65%!important');
    expect(css).toContain('max-height:90dvh!important');
    expect(css).toMatch(/\.modal:has\(\.pf2\)\{align-items:center!important/);
    expect(m).not.toContain('pf-mod pf2');
  });
  it('parlama alfa maskesine bağlı, foil/beam kapalı, safe-area yok', () => {
    expect(css).toMatch(/\.pkc-pack \.pkc-shine\{[^}]*mask-image:var\(--pimg\)/);
    expect(css).toMatch(/\.pkc-foil,\.pkc-beam\{display:none!important\}/);
    expect(css.split('V4.3.180b')[1]).not.toMatch(/env\(safe-area/);
  });
});
