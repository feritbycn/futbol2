import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { appealEffect } from '../web-app/src/ui/AppealResult';
const src = readFileSync('web-app/src/ui/AppealResult.tsx', 'utf8'), css = readFileSync('web-app/src/styles.css', 'utf8'), disc = readFileSync('web-app/src/screens/discipline.tsx', 'utf8');
describe('V4.3.129 itiraz sonuç penceresi', () => {
  it('etki: kaldırıldı / azaltıldı / değişmedi', () => { expect(appealEffect(1, 0)).toBe('lifted'); expect(appealEffect(3, 0)).toBe('lifted'); expect(appealEffect(3, 2)).toBe('reduced'); expect(appealEffect(2, 2)).toBe('same'); expect(appealEffect(0, 0)).toBe('same'); });
  it('üç sonuç başlığı ve renk; etkenler ve gerekçeler gerçek veriden', () => { for (const k of ['İtiraz kabul edildi', 'İtiraz kısmen kabul edildi', 'İtiraz reddedildi', 'Ceza kaldırıldı', 'Ceza süresi azaltıldı', 'Ceza süresi değişmedi']) expect(src).toContain(k); expect(src).toContain('info.factors'); expect(src).not.toMatch(/-4|\+6/); });
  it('discipline ekranı yeni pencereyi kullanır; kapatmak kararı yeniden uygulamaz', () => { expect(disc).toContain('<AppealResult info={res}'); expect(disc).not.toMatch(/res\.factors/); expect(src).not.toMatch(/appealPenalty/); });
  it('CSS: ortalı, dvh sınırı, yalnız gövde kayar, Tamam sabit', () => { expect(css).toMatch(/\.rd-ov\{[^}]*align-items:center;justify-content:center/); expect(css).toMatch(/\.rd\{[^}]*max-height:calc\(100dvh - 16px\)/); expect(css).toMatch(/\.rd-body\{[^}]*overflow-y:auto/); expect(css).toMatch(/\.rd-ok\{flex:none/); expect(css).not.toMatch(/\.rd[^{]*\{[^}]*safe-area-inset-(left|right)/); });
});
