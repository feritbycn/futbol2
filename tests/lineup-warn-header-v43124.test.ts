import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('V4.3.124 sakat/cezalı kadro uyarısı başlıkta', () => {
  const m = rd('web-app/src/screens/main.tsx'), c = rd('web-app/src/styles.css');
  it('uyarı düğmesi disiplin düğmesiyle aynı yerde (başlık sağı) ve kısa yazılı', () => {
    const head = m.slice(m.indexOf("<Page title={t('team.title')}"), m.indexOf("<Page title={t('team.title')}") + 1400); expect(head).toContain('thead-warn'); expect(head).toContain('Sakat Oyuncu ('); expect(head).toContain('setFixOpen(true)');
    expect(m).not.toContain('Çöz: reklam/tedavi/otomatik'); expect(m).toContain("'Çöz'"); expect(m).toContain('{fixOpen && <LineupFix');
  });
  it('yatay telefonda gövdedeki uzun uyarı gizlenir, başlıktaki düğme kırmızı çerçevelidir', () => { expect(c).toContain('.o-warnp{display:none}.thead-warn{'); });
});
