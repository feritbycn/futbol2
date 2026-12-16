import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.31 maç sonu şeridi ve bildirim boyutu', () => {
  it('maç sonu şeridi canlı şeritle aynı kompakt sınıfı kullanır; Sonucu Gör korunur', () => {
    const c = rd('web-app/src/ui/common.tsx'); expect(c).toContain('hlive hlive-sm hlive-end'); expect(c).toContain("'Sonucu Gör'"); expect(c).toContain('<Crest18 id={E.home.id} size={14} />');
    const s = rd('web-app/src/styles.css'); expect(s).toContain('.hlive-end .hl-center{font-size:10.5px'); expect(s).toContain('.hlive-end .hl-score{animation:none}');
  });
  it('bildirimler ~%25 küçük; süre/animasyon/konum kuralları değişmedi', () => {
    const s = rd('web-app/src/styles.css'); expect(s).toContain('.mt-layer .mt{zoom:.74}'); expect(s).toContain('.mt-layer{position:fixed;left:50%;transform:translateX(-50%);width:min(540px,calc(100vw - 16px))');
    expect(rd('web-app/src/ui/MatchToast.tsx')).not.toContain('zoom');
  });
});
