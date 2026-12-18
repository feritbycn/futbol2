import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'node:fs';
import * as MT from '../web-app/src/game/matchToasts';

const base = { home: 'TES', away: 'EBI', dur: 3000, m: 88, min: "88'", who: '', label: 'X', at: 0 } as any;
describe('V4.3.117 maç sonu bildirimleri', () => {
  beforeEach(() => { MT.setHeldProbe(() => false); MT.reset(); });
  it('maç bittikten sonra gelen oyuncu değişikliği gösterilmez; yeni maç başlayınca tekrar çalışır', () => {
    expect(MT.push({ ...base, key: 'a:ft', kind: 'fulltime', big: true })).toBe(true);
    expect(MT.push({ ...base, key: 'a:sub', kind: 'sub', big: false })).toBe(false);
    expect(MT.push({ ...base, key: 'b:start', kind: 'start', big: true, m: 0 })).toBe(true);
    expect(MT.push({ ...base, key: 'b:sub', kind: 'sub', big: false, m: 0 })).toBe(true);
  });
  it('maç sonu geldiğinde kuyrukta bekleyen küçük bildirimler atılır', () => {
    MT.push({ ...base, key: 'c:big', kind: 'goal', big: true });
    MT.push({ ...base, key: 'c:s1', kind: 'sub', big: false });
    MT.push({ ...base, key: 'c:ft', kind: 'fulltime', big: true });
    expect(MT.queued()).toBeLessThanOrEqual(2);
  });
  it('üst şerit: sığmazsa önce ok/yazı küçülür, kısaltmalar en son gizlenir', () => {
    const css = fs.readFileSync('web-app/src/styles.css', 'utf8');
    expect(css).toMatch(/\.hlive-sm\.c1 \.hl-arrow/); expect(css).not.toMatch(/\.hlive-sm\.c1 \.hl-short\{display:none\}/); expect(css).toMatch(/\.hlive-sm\.c2 \.hl-short\{display:none\}/);
  });
  it('ana sayfa lig tablosu tüm takımları listeler (filtre yok)', () => {
    const m = fs.readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(m).not.toMatch(/more \|\| i < 3 \|\| Math\.abs\(i \+ 1 - myRank\)/); expect(m).toMatch(/lt-r/);
  });
});
describe('V4.3.117 finans raporu test bölümü', () => {
  it('şampiyonluk test ekranında 1./2./3. örnek finans raporu düğmeleri var ve gerçek kayda yazmaz', () => {
    const c = fs.readFileSync('web-app/src/screens/champTest.tsx', 'utf8');
    expect(c).toContain('SeasonFinanceReport'); expect(c).toContain('[1, 2, 3] as const'); expect(c).toContain('readOnly'); expect(c).not.toMatch(/mutate|finHist|sealSeason/);
  });
});
