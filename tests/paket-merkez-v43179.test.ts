import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.179 tek paket merkezi', () => {
  it('Market > Paketler: kategoriler, olasılık, ücretsiz paket üstte', () => {
    const m = rd('web-app/src/screens/market.tsx');
    for (const k of ["'Tümü'", "'Standart'", "'Mevki'", "'Özel'", 'Olasılıklar', 'Satın Al', 'mk-pcats']) expect(m).toContain(k);
    expect(m.indexOf('<AdPackCard />')).toBeLessThan(m.indexOf('mk-pcats'));
  });
  it('Paketlerim: satış yok, Markete Git var; geçmiş ve albüm ayrı rota', () => {
    const p = rd('web-app/src/screens/packs.tsx');
    expect(p).toContain('Markete Git'); expect(p).not.toContain('buyAndOpen'); expect(p).toContain('PackHistScreen'); expect(p).toContain('PackAlbumScreen');
    const c = rd('web-app/src/game/centerMap.ts');
    for (const k of ['packHist', 'packAlbum', 'seasonPass', 'stock', 'Koleksiyon ve Sezon']) expect(c).toContain(k);
    expect(rd('web-app/src/App.tsx')).toContain('packHist: PackHistScreen');
    for (const l of ['tr', 'en']) { const j = JSON.parse(rd(`localization/${l}.json`)); expect(j['menu.packHist']).toBeTruthy(); expect(j['menu.packAlbum']).toBeTruthy(); }
  });
  it('12 paket görseli < 40 KB', () => {
    for (const t of ['bronze', 'silver', 'gold', 'premium', 'gk', 'def', 'mid', 'fwd', 'wing', 'youth', 'veteran', 'adfree']) expect(statSync(new URL(`../web-app/public/assets/packs/${t}.webp`, import.meta.url)).size).toBeLessThan(40000);
  });
});
