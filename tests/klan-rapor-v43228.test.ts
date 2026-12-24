import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { INJ_TXT, fitCls, rateCls } from '../web-app/src/ui/WarReport';

const src = readFileSync('web-app/src/ui/WarReport.tsx', 'utf8'), css = readFileSync('web-app/src/styles.css', 'utf8');
describe('V4.3.228 klan maçı sonuç penceresi', () => {
  it('puan kutusu renk aralıkları (ekranda yazan değere göre)', () => {
    expect([10, 9, 8.95, 8.9, 8, 7.9, 7, 6.9, 6, 5.9, 3].map(rateCls)).toEqual(['gold', 'gold', 'gold', 'green', 'green', 'blue', 'blue', 'orange', 'orange', 'red', 'red']);
  });
  it('kondisyon renk aralıkları', () => { expect([100, 70, 69, 40, 39, 0].map(fitCls)).toEqual(['hi', 'hi', 'mid', 'mid', 'low', 'low']); });
  it('her sakatlık türünün Türkçe adı var', () => {
    for (const k of ['muscle', 'fatigue', 'ankle', 'knee', 'contact', 'long']) { expect(INJ_TXT[k][0]).toBeTruthy(); expect(INJ_TXT[k][0]).not.toContain(k); }
    expect(src).not.toContain('{x.type}');
  });
  it('sabit X ve Kapat, içerik üstten başlar, özgün futbolcu kartı açılır', () => {
    expect(src).toContain('wrp-x'); expect(src).toContain('btn full wrp-c'); expect(src).toContain('scrollTop = 0'); expect(src).toContain('<PlayerDetail');
    expect(css).toMatch(/\.wrp-bd\{[^}]*overflow-y:auto/); expect(css).toMatch(/\.wrp-t\{[^}]*repeat\(2,/);
  });
  it('pencere yalnız gösterir; kayıt değiştirmez', () => { expect(src).not.toMatch(/mutate\(|persist\(/); });
});
