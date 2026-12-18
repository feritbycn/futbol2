import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as SFX from '../web-app/src/game/packSfx';
import * as FX from '../web-app/src/game/packFx';
import { adLight } from '../web-app/src/screens/packOpen';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('V4.3.122 paket açılış animasyonu', () => {
  const src = rd('web-app/src/screens/packOpen.tsx'), css = rd('web-app/src/styles.css'), pk = rd('web-app/src/screens/packs.tsx');
  it('üç açma yolu aynı tetikleyiciyi kullanır: dokun, yatay kaydır, otomatik (1 sn); tek sefer çalışır', () => {
    expect(src).toContain('onClick={trigger}'); expect(src).toContain('onPointerMove={onMove}'); expect(src).toContain('T(1100, trigger)'); expect(src).toMatch(/if \(started\.current \|\| done\.current\) return; started\.current = true/);
  });
  it('Animasyonu Atla sağ üstte, Devam Et son aşamada; atlama yalnız görseli geçer (onDone), yeni oyuncu üretmez', () => {
    expect(src).toContain('Animasyonu Atla'); expect(src).toContain('Devam Et'); expect(css).toMatch(/\.pkc-skip\{position:absolute;right:12px;top:12px/);
    expect(src).not.toMatch(/P\.open|grantAdPack|Math\.random\(\).*player/); expect(pk).toContain('P.open(x, id)'); expect((pk.match(/P\.open\(/g) || []).length).toBe(1);
  });
  it('folyo yırtılması soldan sağa (clip-path), ayrılan şerit ve iç ışık var; paket görseli solmakla yetinmez', () => {
    expect(css).toContain('@keyframes pkcFoil{0%{clip-path:inset(0 100% 0 0)'); expect(css).toContain('.pkc-beam'); expect(css).toContain('.pkc-pack.arm{animation:pkcShake');
  });
  it('reklam paketi kendi görselini ve GEN bandına göre ışığı kullanır: 50–59 bronz, 60–65 gümüş, 66–70 altın', () => {
    expect(src).toContain('packs/adfree.webp'); expect(adLight(50)).toBe('#cd7f32'); expect(adLight(59)).toBe('#cd7f32'); expect(adLight(60)).toBe('#c9d3e0'); expect(adLight(65)).toBe('#c9d3e0'); expect(adLight(66)).toBe('#f5c542'); expect(adLight(70)).toBe('#f5c542');
  });
  it('sonuç/bilgi paket yırtılmadan gösterilmez (ph>=4); sonuç kartı gerçek oyuncudur', () => { expect(src).toMatch(/\{ph >= 4 && ph < 8 && <div className="pkc-info"/); expect(src).toMatch(/\{ph >= 3 && <div className=\{`pkc-card/); });
  it('ses: açılış/yırtılma/metal/çıkış/nadirlik sesleri programlanır; ses kapalıysa 0; müzik kısılır ve geri yüklenir', () => {
    const k = SFX.scheduleFor(5, true).map((x) => x.kind); for (const e of ['appear', 'tear', 'metal', 'rise', 'reveal', 'legend']) expect(k).toContain(e);
    expect(SFX.volumeOf({ sound: false })).toBe(0); expect(SFX.volumeOf({ sound: true, vol: { master: 0.5, fx: 0.5 } })).toBeCloseTo(0.25); expect(src).toContain('SFX.duck(true)'); expect(src).toContain('SFX.duck(false)');
    expect(() => { SFX.duck(true); SFX.duck(true); SFX.duck(false); SFX.duck(false); }).not.toThrow();
  });
  it('zaman çizelgesi: hiç etkileşim olmasa bile otomatik açılır; azaltılmış hareket kısa kalır; mobil: yatay ekran ve güvenli alan CSS\'i var', () => {
    expect(FX.planFor(55).secs).toBeLessThanOrEqual(3); expect(FX.planFor(95, { reduceMotion: true }).secs).toBeLessThanOrEqual(2); expect(css).toContain('@media (orientation:landscape) and (max-height:520px){.pkc-stage'); expect(css).toContain('touch-action:pan-y');
  });
});
