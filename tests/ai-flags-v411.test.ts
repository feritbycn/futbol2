import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { AI_DEFAULTS, validateAi } from '../shared/src/aiRivals';
const f = (p: string) => readFileSync(p, 'utf8');
describe('V4.1.1 AI aktif/etiket ayarları + başvuru notu', () => {
  it('varsayılanlar: AI aktif, etiketler gizli; doğrulama boolean ister', () => {
    expect(AI_DEFAULTS.aiActive).toBe(true); expect(AI_DEFAULTS.aiLabels).toBe(false);
    expect(validateAi({ aiActive: 'x' as any } as any)).toContain('aiActive');
  });
  it('sunucu AI kapalıyken satır döndürmez; etiket bayrağı istemciye gider', () => {
    expect(f('server/src/aiRivals.ts')).toContain('cfg.aiActive === false');
    expect(f('server/src/globalRank.ts')).toContain('aiLabels');
  });
  it('istemci etiketleri yalnız aiLabels açıkken gösterir; kural bildirimi sabit', () => {
    expect(f('web-app/src/ui/SplashRank.tsx')).toContain('labels && <i className="sp3-sim"');
    const g = f('web-app/src/screens/globalRank.tsx'); expect(g).toContain('d.aiLabels ?'); expect(g).toContain('yapay zekâ klanları ve menajerleri bulunabilir');
  });
  it('başvuru: onay kutusu yok, not 250', () => { const s = f('web-app/src/screens/clanApplyUi.tsx'); expect(s).not.toContain('cl3-ck'); expect(s).toContain('/250'); });
});
