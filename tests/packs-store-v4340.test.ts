import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.40 paket mağazası sadeleştirme', () => {
  const t = rd('web-app/src/screens/packs.tsx'), c = rd('web-app/src/styles.css');
  it('yalnız Al ve Aç; Satın al düğmesi yok; onay penceresi; çift dokunuş koruması; içerik/olasılık duruyor', () => {
    const mk = rd('web-app/src/screens/market.tsx'); expect(t).not.toContain('pk-grid'); expect(mk).toContain("L('Satın Al ve Aç', 'Buy & Open')"); expect(mk).toContain('askConfirm('); expect(t).toContain('busyBuy.current'); expect(t).not.toContain('window.confirm'); expect(mk).not.toContain('window.confirm');
    expect(mk).toContain('Olasılıklar'); expect(mk).toContain('mk-pkp'); expect(mk).toContain('GEN {d.ovr[0]}–{d.ovr[1]}'); expect(mk).toContain("{L('Futbolcu', 'Player')}");
    expect(mk).toContain("P.buy(x, buyT as any, 'store'"); expect(t).toContain('P.open(x, id)');
  });
  it('2/3/4 sütun duyarlı ızgara', () => { expect(c).toMatch(/\.pk-grid\{[^}]*repeat\(2,minmax\(0,1fr\)\)/); expect(c).toMatch(/min-width:640px\)\{\.pk-grid\{grid-template-columns:repeat\(3/); expect(c).toMatch(/min-width:1000px\)\{\.pk-grid\{grid-template-columns:repeat\(4/); });
});
