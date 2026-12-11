import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const css = readFileSync(new URL('../web-app/src/styles.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../web-app/src/screens/main.tsx', import.meta.url), 'utf8');
describe('V3 Aşama 08: Takımım', () => {
  it('ilk 11 kontrol satırı dar yatayda sarar, yönetim etiketleri kesilmez', () => { expect(css).toContain('.o-ctrl .tc-ctrl{flex-wrap:wrap!important'); expect(css).toContain('.o-mgr .mbox b{white-space:normal'); });
  it('Otomatik Kur / En İyi 11 gerçek işlev', () => { expect(main).toContain('G.autoSetup(x)'); expect(main).toContain('G.autoPick(x)'); });
});
