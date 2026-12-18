import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.60 Global Pazar arayüz', () => {
  const u = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); const css = readFileSync('web-app/src/styles.css', 'utf8');
  it('filtre paneli "Tamam" ile kapanır, aramayı araç çubuğundaki "Ara" düğmesi yapar', () => {
    expect(u).toContain("{L('Tamam', 'Done')}"); expect(u).toContain('onClick={apply} aria-label'); expect(u).toContain('setShowF(false)'); expect(u).not.toContain("onApply={apply}");
  });
  it('arka yüz kart yüksekliğini büyütmez; açılır listelerde modern ok var; sistem etiketi ve pazar cüzdanı yok', () => {
    expect(css).toContain('.gm-flip .flip-face.back{position:absolute'); expect(css).toContain('select:not([multiple]):not([size]){-webkit-appearance:none'); expect(css).toContain('%23EAC34E');
    expect(u).not.toContain('Pazar cüzdanı'); expect(u).toContain('const SysTag = (_: { sys: boolean }) => null');
  });
});
