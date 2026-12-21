import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const pk = readFileSync('web-app/src/screens/packs.tsx', 'utf8');
const cw = readFileSync('web-app/src/screens/clanWars.tsx', 'utf8');
const css = readFileSync('web-app/src/styles.css', 'utf8');
describe('V4.3.191 paket sonucu ve klan sonuç etiketi', () => {
  it('paket sonuç penceresinde Tekrar Aç ve Kapat var; sayfa değişmez', () => {
    expect(pk).toContain('pk-again');
    expect(pk).toContain('pk-close');
    expect(pk).toMatch(/onClick=\{\(\) => \{ if \(nx\) open\(nx\.id\); \}\}/);
    expect(css).toContain('.pk-acts2');
  });
  it('klan savaşı ayrıntısında sonuç etiketi puan eşitse averajla belirlenir', () => {
    expect(cw).toContain('Puanlar eşit • averajla belirlendi');
    expect(cw).toContain('pts[0] !== pts[1] ? pts[0] - pts[1] : gf - ga');
  });
});
describe('V4.3.192 averajla sonuç kartı', () => {
  it('geçmiş kartında Averajla Galibiyet/Mağlubiyet ve açıklama yalnız averajla bitenlerde', () => {
    expect(cw).toContain('Averajla Galibiyet');
    expect(cw).toContain('Averajla Mağlubiyet');
    expect(cw).toMatch(/mine === th && res !== 'd' && <small className="cw-tbi">/);
    expect(cw).toContain('Puan eşitliği nedeniyle gol averajı belirleyici oldu.');
    expect(css).toContain('.cw-tbi');
  });
});
