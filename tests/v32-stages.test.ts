import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
const rd = (p: string) => readFileSync(p, 'utf8');
const main = rd('web-app/src/screens/main.tsx'), more = rd('web-app/src/screens/more.tsx'), center = rd('web-app/src/screens/center.tsx'), css = rd('web-app/src/styles.css'), match = rd('web-app/src/screens/match.tsx'), sub = rd('web-app/src/ui/SubView.tsx');

describe('V3.2 A2 kaydırma çubuğu', () => {
  it('koyu ince kaydırma çubuğu ve modal gövde kaydırması', () => { expect(css).toContain('scrollbar-width:thin'); expect(css).toContain('::-webkit-scrollbar'); expect(css).toContain('.sheet{max-height:92vh'); });
});
describe('V3.2 A4 Transfer', () => {
  it('tek sekme satırı + kompakt kontrol + 2 sütun liste', () => { for (const k of ['tp-tabs', 'tp-ctl', 'tgrid', 'nFlt', 'Filtreleri temizle']) expect(main).toContain(k); expect(css).toContain('.tgrid'); });
  it('Online/Kariyer pazar seçici korunur', () => { expect(rd('web-app/src/App.tsx')).toContain('MarketPicker'); });
});
describe('V3.2 A5 Ayarlar', () => { it('iki panel', () => { expect(more).toContain('set2-l'); expect(css).toContain('.set2-r'); }); });
describe('V3.2 A6-7 Kulüp Merkezi + SkorX', () => {
  it('SkorX görsel butonu, erişilebilir ad, büyük banner yok', () => { expect(center).toContain('skx-btn'); expect(center).toContain('Kariyer Takvimi'); expect(center).not.toContain('skx-hero'); /* V4.3.167: SkorX yerine Kariyer Takvimi */ });
  it('varlıklar mevcut', () => { for (const f of ['skorx-buton.png', 'skorx-buton-192.webp', 'stadyum-son-seviye-532.png', 'stadyum-son-seviye-532.webp']) { expect(existsSync('assets/branding/' + f)).toBe(true); expect(existsSync('web-app/public/assets/branding/' + f)).toBe(true); } });
});
describe('V3.2 A8-9 Ana Sayfa', () => {
  it('stadyum arka planı dekoratif', () => { expect(rd('web-app/src/ui/HomeMatchCard.tsx')).toContain('stadyum-son-seviye-532.webp'); });
  it('Türkçe aşama adları', () => { const c = rd('web-app/src/game/nextMatchCard.ts'); expect(c).toContain('Son 32'); expect(c).toContain('Çeyrek final'); });
  it('küçük sekmeli panel', () => { expect(main).toContain('HomePanels'); });
});
describe('V3.2 A10 Takımım', () => { it('Sözleşmeler/Sağlık/Teknik Ekip', () => { for (const k of ["'contracts'", "'health'", "'autotd'"]) expect(main).toContain(k); }); });
describe('V3.2 A12 Maçı Başlat', () => { it('tek görünüm: XI önizleme + sabit CTA', () => { expect(match).toContain('pm2-xl'); expect(match).toContain('pm2-bar'); expect(css).toContain('.pm2-bar'); }); });
describe('V3.2 A13 oyuncu değişikliği', () => {
  it('gerçek kartlar, pointer sürükle-bırak, eşik, klavye, onay çubuğu', () => { expect(sub).toContain('PlayerCard'); expect(sub).toContain('onPointerDown'); expect(sub).toContain('< 8'); expect(sub).toContain("e.key === 'Enter'"); expect(sub).toContain('Değişikliği Onayla'); });
  it('doğrulamalar: maç aktif/bitti, hak, sakat, cezalı, kaleci, çift istek', () => { for (const k of ['getActiveMatchId', 'P.finished', 'subsLeft <= 0', 'suspension', 'keeperErr', 'busy']) expect(sub).toContain(k); });
  it('uygulama motor komutuyla yapılır (ikinci zamanlayıcı yok)', () => { expect(match).toContain("type: 'sub', outId: o, inId: i"); expect(match).not.toMatch(/setInterval\([^)]*sub/); });
});

describe('V3.3 kaynak düzeltmeleri', () => {
  it('eski .app max-width:560/margin:0 auto ve global zoom kuralları kalıcı kaldırıldı', () => {
    expect(css).not.toMatch(/\.app\{[^}]*max-width:560px/); expect(css).not.toMatch(/\.app\{[^}]*margin:0 auto/); expect(css).not.toContain('zoom:var(--ts'); expect(css).not.toMatch(/\.app\{max-width:none/);
  });
  it('kök sabit (kayma yok), 100vw kullanılmaz', () => { expect(css).toContain('body{position:fixed;inset:0;width:100%}'); expect(css).not.toContain('max-width:100vw'); });
  it('temiz açılış görseli, yan şerit yok', () => { expect(existsSync('web-app/public/assets/branding/launch-16x9.webp')).toBe(true); expect(css).not.toContain('background-size:auto 100%'); });
  it('canlı kart dakikası aynı satırda (nowrap)', () => { expect(css).toMatch(/\.hl-top\{[^}]*flex-wrap:nowrap/); });
  it('maç kurtarmada yapay zaman yok', () => { const ms = rd('web-app/src/game/matchservice.ts'); expect(ms).not.toContain('now - 3600_000'); expect(ms).not.toMatch(/for \(let i = 0; i < 12/); });
  it('Android: dönüşte WebView ofset sıfırlama', () => { expect(rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java')).toContain('wv.scrollTo(0, 0)'); });
});
