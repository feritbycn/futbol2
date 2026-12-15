import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const m = readFileSync('web-app/src/screens/match.tsx', 'utf8'); const css = readFileSync('web-app/src/styles.css', 'utf8');
const live = m.slice(m.indexOf('function LiveView'), m.indexOf('export function Report'));
describe('V3.1/10-12 canlı maç ekranı', () => {
  it('düzen: üst çubuk (Çık/organizasyon+skor/canlı), orta saha+sağ panel, altta tek satır kontrol çubuğu; sahanın üstünde kalıcı kontrol yok', () => {
    for (const c of ['lv-top', 'lv-main', 'lv-pitch', 'lv-side', 'lv-bar']) expect(live).toContain(c);
    expect(live).not.toContain('className="mctl"'); expect(css).toContain('grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)');
    expect(live.indexOf('lv-pitch')).toBeLessThan(live.indexOf('lv-bar')); expect(live).not.toMatch(/<canvas[^>]*position: 'absolute'/);
  });
  it('saha canvas ölçüsü genişlik VE yükseklikle hesaplanır (clientHeight / 0.64)', () => { expect(live + readFileSync(new URL('../web-app/src/game/liveRender.ts', import.meta.url), 'utf8')).toContain('w.clientHeight / 0.64'); /* çizim V4.0.7'de liveRender.ts'e taşındı */ });
  it('sağ panel iki sekme: İstatistikler + Olay Akışı; sekme değişimi sahayı yeniden kurmaz (canvas sekmeye bağlı değil)', () => {
    expect(live).toContain("rtab === 'stats'"); expect(live).toContain('Olay Akışı'); expect(live.indexOf('<canvas')).toBeLessThan(live.indexOf('lv-tabs'));
  });
  it('istatistik yüzdesi sıfır toplamda NaN üretmez', () => { expect(live).toContain('h + a2 > 0 ?'); });
  it('kontroller: duraklat, hız, Taktikler, Oyuncu Değiştir (kalan), Hakem/VAR, Maç Raporu, Sona Atla (onaylı); dar ekranda ⋯ menüsü', () => {
    for (const x of ['Taktikler', 'Oyuncu Değiştir', 'Hakem/VAR', 'Maç Raporu', 'setConfirmSkip(true)', 'lv-more']) expect(live).toContain(x); expect(css).toContain('@media (max-width:760px){.lv-opt{display:none}');
  });
  it('Çık: arka planda devam seçeneği ve aynı maç kimliği korunur (MS.background)', () => { expect(live).toContain('MS.background()'); });
  it('olay akışı gerçek olay kaynağından (sv.events) ve eski VAR kartı sürekli sahayı kaplamaz (yalnız modal)', () => { expect(live).toContain('sv.events.filter'); expect(live.match(/<VarCard/g)!.length).toBe(1); expect(live.indexOf('<VarCard')).toBeGreaterThan(live.indexOf("panel === 'var'")); });
});
