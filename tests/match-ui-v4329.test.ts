import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.29 maç ekranı, üst menü, hızlı erişim', () => {
  it('duraklatınca saha yerleşimi değişmez: yazı yok; bekleme bilgisi mutlak konumlu; logolar %15', () => {
    const m = rd('web-app/src/screens/match.tsx'); expect(m).not.toContain('devam etmek için oynat düğmesine basın'); expect(m).toContain('mb mb-pp'); expect(m).toContain('setPitchLogos');
    const c = rd('web-app/src/styles.css'); expect(rd('web-app/src/screens/match.tsx')).not.toMatch(/otomatik devam|Gol sevinci|lv-wait/); const l = rd('web-app/src/game/liveRender.ts'); expect(l).toContain('PITCH_LOGO_ALPHA = 0.15'); expect(l).toContain('W * 0.25'); expect(l).toContain('W * 0.75');
  });
  it('kontrol çubuğu ikonlu modern düğmeler ve erişilebilir adlar', () => { const m = rd('web-app/src/screens/match.tsx'); for (const k of ['aria-pressed={paused}', 'mb-gold', 'mb-sp', 'mb-skip', 'mb-n']) expect(m).toContain(k); });
  it('üst menü küçültme ve hızlı erişim otomatik boyutlandırma', () => { const c = rd('web-app/src/styles.css'); for (const k of ['clamp(10px,2.7vw,12px)', '.hc-xp{height:3px}', 'container-type:inline-size', 'cqi', 'overflow-wrap:anywhere']) expect(c).toContain(k); expect(rd('web-app/src/screens/main.tsx')).toContain('q-t'); });
});
