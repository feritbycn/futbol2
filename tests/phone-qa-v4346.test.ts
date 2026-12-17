import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../web-app/src/styles.css', import.meta.url), 'utf8');
const gm = readFileSync(new URL('../web-app/src/screens/gmarket.tsx', import.meta.url), 'utf8');
describe('V4.3.46 telefon kontrol turu düzeltmeleri', () => {
  it('maç kartı butonları taşmaz, taktik seçenekleri kesilmez, oyuncu paneli kapat düğmesi panel içinde', () => {
    expect(css).toMatch(/\.mtc-btns\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
    expect(css).toMatch(/\.seg button\{flex:1 0 auto\}/);
    expect(css).toMatch(/\.team3 \.pp\{position:relative;max-height:none/);
    expect(css).toMatch(/\.gm-sorts\{flex-wrap:wrap/);
  });
  it('Global Pazar kapalı mesajı dönem durumuyla çelişmez', () => { expect(gm).not.toContain('aşamalı yayında'); expect(gm).toContain('henüz yönetim tarafından açılmadı'); });
});
