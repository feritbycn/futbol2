import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.40 paket mağazası sadeleştirme', () => {
  const t = rd('web-app/src/screens/packs.tsx'), c = rd('web-app/src/styles.css');
  it('yalnız Al ve Aç; Satın al düğmesi yok; onay penceresi; çift dokunuş koruması; içerik/olasılık duruyor', () => {
    expect(t.slice(t.indexOf('pk-grid'), t.indexOf('{sel &&'))).not.toContain("'Buy')"); expect(t).toContain("L('Al ve Aç', 'Buy & Open')"); expect(t).toContain('askConfirm('); expect(t).toContain('busyBuy.current'); expect(t).not.toContain("window.confirm");
    expect(t).toContain("L('İçerik ve olasılıklar', 'Contents & odds')"); expect(t).toContain('className="pk-price"'); expect(t).toContain('GEN {dd.ovr[0]}–{dd.ovr[1]}'); expect(t).toContain("{L('futbolcu', 'player')}");
    expect(t).toContain('P.buy(x, ty'); expect(t).toContain('P.open(x, id)'); expect(t).toContain("tab === 'inv'");
  });
  it('2/3/4 sütun duyarlı ızgara', () => { expect(c).toMatch(/\.pk-grid\{[^}]*repeat\(2,minmax\(0,1fr\)\)/); expect(c).toMatch(/min-width:640px\)\{\.pk-grid\{grid-template-columns:repeat\(3/); expect(c).toMatch(/min-width:1000px\)\{\.pk-grid\{grid-template-columns:repeat\(4/); });
});
