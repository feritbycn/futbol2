import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as SFX from '../web-app/src/game/packSfx';
import * as FX from '../web-app/src/game/packFx';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('V4.3.122 paket açılış animasyonu', () => {
  const src = rd('web-app/src/screens/packOpen.tsx'), css = rd('web-app/src/styles.css'), pk = rd('web-app/src/screens/packs.tsx');
  it('üç açma yolu aynı tetikleyiciyi kullanır: dokun, yatay kaydır, 6 sn dokunulmazsa otomatik; tek sefer çalışır', () => {
    expect(src).toContain('onClick={trigger}'); expect(src).toContain('onPointerMove={onMove}'); expect(src).toContain('T(6000, trigger)'); expect(src).toMatch(/if \(started\.current \|\| done\.current\) return; started\.current = true/);
  });
  it('Animasyonu Atla sağ üstte, Devam Et son aşamada; atlama yalnız görseli geçer (onDone), yeni oyuncu üretmez', () => {
    expect(src).toContain('Animasyonu Atla'); expect(src).toContain('Devam Et'); expect(css).toMatch(/\.pkc-skip\{position:absolute;right:12px;top:12px/);
    expect(src).not.toMatch(/P\.open|grantAdPack|Math\.random\(\).*player/); expect(pk).toContain('P.open(x, id)'); expect((pk.match(/P\.open\(/g) || []).length).toBe(1);
  });
  it('folyo yırtılması soldan sağa (clip-path), ayrılan şerit ve iç ışık var; paket görseli solmakla yetinmez', () => {
    expect(css).toContain('@keyframes pkcTearTop'); expect(css).toContain('@keyframes pkcSlit'); expect(css).toContain('@keyframes pkcBodyOut{0%,72%{transform:none;opacity:1}'); expect(src).toContain('clipPath: TOP_CLIP'); expect(src).toContain('go ? BODY_CLIP');
  });
  it('reklam paketi kendi görselini kullanır; ışık (V4.3.214) kartın gerçek kalitesinden gelir', () => { expect(src).toContain('packs/adfree.webp'); expect(src).toContain("go ? cls.glow"); });
  it('ülke/mevki/GEN/kart paket yırtılmadan gösterilmez; sonuç kartı gerçek oyuncudur', () => { expect(src).toContain('(ph === 3 || ph === 4) && <div className="pkc-who"'); expect(src).toContain('ph === 5 && <div className="pkc-gen"'); expect(src).toContain('ph >= 6 && <div className="pkc-out"'); });
  it('ses: açılış/yırtılma/metal/çıkış/nadirlik sesleri programlanır; ses kapalıysa 0; müzik kısılır ve geri yüklenir', () => {
    const k = SFX.scheduleFor(5, true).map((x) => x.kind); for (const e of ['appear', 'tear', 'metal', 'rise', 'reveal', 'legend']) expect(k).toContain(e);
    expect(SFX.volumeOf({ sound: false })).toBe(0); expect(SFX.volumeOf({ sound: true, vol: { master: 0.5, fx: 0.5 } })).toBeCloseTo(0.25); expect(src).toContain('SFX.duck(true)'); expect(src).toContain('SFX.duck(false)');
    expect(() => { SFX.duck(true); SFX.duck(true); SFX.duck(false); SFX.duck(false); }).not.toThrow();
  });
  it('zaman çizelgesi: hiç etkileşim olmasa bile otomatik açılır; azaltılmış hareket kısa kalır; mobil: yatay ekran ve güvenli alan CSS\'i var', () => {
    expect(FX.planFor(55).secs).toBeLessThanOrEqual(3); expect(FX.planFor(95, { reduceMotion: true }).secs).toBeLessThanOrEqual(2); expect(src).toContain('window.innerHeight'); expect(css).toContain('.pkc-foot{position:relative;flex:none;height:62px'); expect(css).toContain('touch-action:pan-y');
  });
});
