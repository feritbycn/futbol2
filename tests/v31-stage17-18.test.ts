import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
/** Saf Node PNG alfa okuyucu (RGBA 8-bit, tüm filtreler; Python/PIL gerektirmez) */
function alphaOf(path: string) {
  const b = readFileSync(path); let o = 8, w = 0, h = 0, ct = 0; const ch: Buffer[] = [];
  while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); ct = b[o + 17]; } if (t === 'IDAT') ch.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  if (ct !== 6) throw new Error('RGBA PNG bekleniyor'); const raw = inflateSync(Buffer.concat(ch)); const bpp = 4, st = w * bpp; const px = Buffer.alloc(h * st);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)]; for (let i = 0; i < st; i++) { const v = raw[y * (st + 1) + 1 + i]; const a = i >= bpp ? px[y * st + i - bpp] : 0, u = y ? px[(y - 1) * st + i] : 0, c = y && i >= bpp ? px[(y - 1) * st + i - bpp] : 0; let r = v; if (f === 1) r = v + a; else if (f === 2) r = v + u; else if (f === 3) r = v + ((a + u) >> 1); else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? u : c); } px[y * st + i] = r & 255; } }
  const al = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) al[i] = px[i * 4 + 3]; return { w, h, al };
}
const R = 'web-app/android/app/src/main/res';
describe('V3.1/17 yatay açılış görseli', () => {
  it('web ve native yatay splash varlıkları 2.4:1 yeni görselle değişti; kaynakta kullanılıyor', () => {
    for (const p of [`${R}/drawable-xxhdpi/splash.webp`, `${R}/drawable-mdpi/splash.webp`, `${R}/drawable/splash_window.xml`, 'web-app/public/assets/branding/launch-16x9.webp']) expect(existsSync(p)).toBe(true);
    const src = readFileSync('web-app/src/screens/onboarding.tsx', 'utf8'); expect(src).toContain('branding/launch-16x9.webp'); expect(src).toContain('runSplashSteps'); expect(src).not.toContain('setInterval'); // sahte sayaç yok
    const css = readFileSync('web-app/src/styles.css', 'utf8'); expect(css).toContain('background:#050b1c var(--sp) 50% 6%/cover no-repeat'); expect(css).not.toContain('background-size:auto 100%');
  });
  it('yükleme adımları gerçek: başarı sayar, kritik görsel hata verirse ok=false', async () => {
    const { runSplashSteps } = await import('../web-app/src/screens/onboarding');
    class Img { onload: any; onerror: any; set src(u: string) { setTimeout(() => (u.includes('bad') ? this.onerror?.() : this.onload?.()), 1); } } (globalThis as any).Image = Img;
    const steps: [string, boolean][] = []; const ok = await runSplashSteps((id, o) => steps.push([id, o]), { splash: 'a.webp', logo: 'b.webp', stadium: 'c.webp' }); expect(ok.ok).toBe(true); expect(steps.length).toBe(4);
    const bad = await runSplashSteps(() => undefined, { splash: 'bad.webp', logo: 'b.webp', stadium: 'bad2' }); expect(bad.ok).toBe(false); expect(bad.failed).toEqual(['splash']); // stadyum kritik değil
  });
});
describe('V3.1/18 launcher ikonu', () => {
  it('adaptive arka plan artık beyaz değil (beyaz kenar kök nedeni), opak lacivert; monochrome katmanı var', () => {
    expect(readFileSync(`${R}/values/ic_launcher_background.xml`, 'utf8')).toContain('#06152A'); expect(readFileSync(`${R}/values/ic_launcher_background.xml`, 'utf8')).not.toMatch(/#FFFFFF/i);
    for (const n of ['ic_launcher', 'ic_launcher_round']) { const x = readFileSync(`${R}/mipmap-anydpi-v26/${n}.xml`, 'utf8'); expect(x).toContain('monochrome'); expect(x).toContain('ic_launcher_foreground'); }
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) expect(existsSync(`${R}/mipmap-${d}/ic_launcher_monochrome.png`)).toBe(true);
  });
  it('foreground gerçekten alfa içerir ve güvenli merkez alanında (≥%66 içinde ≈%62) kalır', () => {
    const { w, h, al } = alphaOf(`${R}/mipmap-xxxhdpi/ic_launcher_foreground.png`);
    let mn = 255, mx = 0, soft = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = al[y * w + x]; if (v < mn) mn = v; if (v > mx) mx = v; if (v > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (v < 250) soft++; } }
    x0 /= 432; x1 /= 432; y0 /= 432; y1 /= 432;
    expect(mn).toBe(0); expect(mx).toBe(255); expect(x0).toBeGreaterThan(0.17); expect(x1).toBeLessThan(0.83); expect(y0).toBeGreaterThan(0.17); expect(y1).toBeLessThan(0.83); expect(soft).toBeGreaterThan(100); // yumuşak (antialias) kenar
  });
});
import { createHash } from 'node:crypto';
describe('V3.1/17 eski açılış görseli kalmadı', () => {
  it('V3.3: native splash tek 16:9 görsel (yoğunluk klasörleri), port/land ayrı eski görsel yok', () => {
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) { expect(existsSync(`${R}/drawable-${d}/splash.webp`)).toBe(true); expect(existsSync(`${R}/drawable-port-${d}`)).toBe(false); expect(existsSync(`${R}/drawable-land-${d}`)).toBe(false); }
  });
});
describe('V3.1 ek: hata kartı, dil/kayıt ortalama, sekmeli ayarlar', () => {
  const rd = (p: string) => readFileSync(p, 'utf8');
  it('ekran hatası uygulamayı boşaltmaz (ScreenBoundary), ayarlar sekmeli ve test modu bölümü her derlemede görünür', () => {
    const app = rd('web-app/src/App.tsx'); expect(app).toContain('class ScreenBoundary'); expect(app).toContain('<ScreenBoundary screenKey={screen}>');
    const m = rd('web-app/src/screens/more.tsx'); expect(m).toContain('set2-l'); expect(m).toContain("tab === 'game'"); expect(m).toContain('DEV_BUILD ? [['); expect(m).toContain('Cards.setTestMode');
    const o = rd('web-app/src/screens/onboarding.tsx'); expect(o).toContain('lg-wrap'); expect(o).toContain('onb-auth');
  });
});
