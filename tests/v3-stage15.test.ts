import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { TROPHY_KINDS } from '../web-app/src/ui/TrophyImg';
const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V3 Aşama 15: kupa görselleri', () => {
  it('6 tür; kaynak PNG + 96/192/512 WebP; alfa PNG (RGBA)', () => {
    expect(TROPHY_KINDS).toEqual(['league', 'national', 'continents', 'europe', 'champions', 'world']);
    const names = ['01_lig_sampiyonlugu', '02_ulusal_kupa', '03_kitalar_kupasi', '04_avrupa_elit', '05_sampiyonlar_arenasi', '06_dunya_kulupler_kupasi'];
    for (const n of names) { const p = new URL(`../assets-src/kupalar/${n}.png`, import.meta.url); expect(existsSync(p)).toBe(true); const b = readFileSync(p); expect(b.readUInt32BE(16)).toBe(1254); expect(b[25]).toBe(6); /* color type 6 = RGBA */ }
    for (const k of TROPHY_KINDS) for (const sz of [96, 192, 512]) expect(existsSync(new URL(`../web-app/public/assets/kupalar/${k}_${sz}.webp`, import.meta.url))).toBe(true);
  });
  it('görsel bileşen: şeffaf (fon yok), contain, lazy, düşük grafik/azaltılmış hareket statik, ekran dışında durur', () => {
    const c = src('web-app/src/ui/TrophyImg.tsx'); expect(c).toContain("loading=\"lazy\""); expect(c).toContain("q === 'low'"); expect(c).toContain('reduceMotion'); expect(c).toContain('IntersectionObserver');
    const css = src('web-app/src/styles.css'); expect(css).toMatch(/\.tro img\{[^}]*object-fit:contain/); expect(css).not.toMatch(/\.tro img\{[^}]*background/);
  });
  it('müze: altı kart, sayım gerçek arşivden, kazanılmayan silüet + nasıl kazanılır; kutlama tek sefer', () => {
    const m = src('web-app/src/screens/cupMuseum.tsx'); expect(m).toContain("a.place === 'champion'"); expect(m).toContain('dim={!n}'); expect(m).toContain('HOW'); const a = src('web-app/src/ui/Presenter.tsx'); expect(a).toContain('seenTrophies');
  });
});
