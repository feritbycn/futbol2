import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs'; import { join } from 'node:path';
const rd = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
describe('Aşama 67: futbolcu detayı yeni düzen (kaynak sözleşmesi)', () => {
  const m = rd('web-app/src/screens/main.tsx'); const d = m.slice(m.indexOf('export function PlayerDetail'), m.indexOf('export function PlayerDetail') + 14000);
  it('sol sabit kart + sağ 4 sekme; başlıkta geri/kapat/takip; tek dokunuş çevirme', () => {
    expect(d).toMatch(/pd2-l/); for (const k of ["'gen'", "'skill'", "'career'", "'act'"]) expect(d).toContain(k); expect(d).toMatch(/Futbolcu Detayı/); expect(d).toMatch(/<FlipBox single/); expect(rd('web-app/src/ui/FlipBox.tsx')).toMatch(/if \(single\) \{ flip\(\)/);
  });
  it('işlemler: satış/uzatma Altın adıyla açık onay; kiralık/başkasının oyuncusunda neden yazılı; kariyer verisi yoksa "veri yok"', () => {
    expect(d).toMatch(/askConfirm/); expect(d).toMatch(/Altın karşılığında satılsın/); expect(d).toMatch(/Kiralık oyuncu satılamaz/); expect(d).toMatch(/Henüz kariyer verisi yok/);
  });
  it('düzen CSS: sol ~33%, bağımsız kaydırma, küçük ekran/yatay düzenleme', () => {
    const c = rd('web-app/src/styles.css'); expect(c).toMatch(/\.pd2-l\{flex:0 0 33%/); expect(c).toMatch(/\.pd2-pane\{[^}]*overflow:auto/); expect(c).toMatch(/max-height:480px\) and \(orientation:landscape\)/);
  });
});
