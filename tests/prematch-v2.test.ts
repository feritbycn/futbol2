import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const m = readFileSync('web-app/src/screens/match.tsx', 'utf8'), c = readFileSync('web-app/src/styles.css', 'utf8');
describe('Maça Hazırlan modern ekran (kaynak)', () => {
  it('iki sütun, sabit alt işlem çubuğu, tüm ilk 11, plan/hız aynı satırda, rakip analizi açılır kart', () => {
    for (const k of ['pm2-main', 'pm2-bar', 'pm2-xl', 'pm2-plan', 'pm2-opp', 'OppInline', 'Oyun Planı', 'Maç Türü / Hız', 'Maç Gününe Git', 'MD.view(s)']) expect(m).toContain(k);
    expect(m).toContain('xi.map((p) =>'); expect(m).toContain("(['auto', 'mixed', 'manual'] as const)"); expect(m).toContain('disabled={wait > 0 || !view.canStart}');
    expect(c).toMatch(/\.pm2-seg\{display:grid;grid-auto-flow:column/); expect(c).toMatch(/\.pm2-bar\{flex:none/); expect(c).not.toMatch(/\.pm2[^{]*\{[^}]*zoom:/);
  });
  it('hazırlık yüzdesi gerçek veriden (prepList), maddeler ilgili ekrana gider, maç başlatma kapısı korunur', () => {
    expect(m).toContain('V34.prepList(s, f.id, f)'); expect(m).toContain('go(i.go, i.params)'); expect(m).toContain('MD.gate('); expect(m).toContain('C.beginMatch');
  });
  it('geri sayım gerçek zaman (MD.view.waitMs) ile oyun içi gün ayrı gösterilir; arka plana dönünce yenilenir', () => {
    expect(m).toContain('fmtMs(view.waitMs)'); expect(m).toContain('gün kaldı'); expect(m).toContain("addEventListener('visibilitychange', v)");
  });
});
