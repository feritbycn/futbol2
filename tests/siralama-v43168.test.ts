import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CALC_MS } from '../server/src/globalRank';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf-8');
describe('V4.3.168 haftalık sıralama', () => {
  it('hesaplama penceresi 3 saat; süre istemciye sızmaz', () => { expect(CALC_MS).toBe(180 * 60_000); expect(rd('server/src/globalRank.ts')).not.toMatch(/calcUntil/); expect(rd('web-app/src/screens/globalRank.tsx')).not.toMatch(/calcUntil|remainCalc/); });
  it('splash hesaplama bayrağı taşır, önbelleğe yazılmaz, geri sayım gizlenir', () => { expect(rd('server/src/globalRank.ts')).toMatch(/calculating: true/); expect(rd('web-app/src/game/splashRank.ts')).toMatch(/d\.calc/); expect(rd('web-app/src/ui/SplashRank.tsx')).toMatch(/!d\?\.calc && d\?\.weekEndsAt/); });
  it('kompakt panel ve CalcPanel var; geri sayım yok', () => { const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).toMatch(/className="rkp"/); expect(g).toMatch(/<CalcPanel/); const c = rd('web-app/src/ui/CalcArt.tsx'); expect(c).toMatch(/Puanlar hesaplanıyor/); expect(c).not.toMatch(/countdown|remain/i); });
  it('bağış sekmesi klan armasını nesne olarak Crest’e vermez', () => { const d = rd('web-app/src/screens/clanDonate.tsx'); expect(d).toMatch(/<TLogo cr=\{d\.club\.crest\}/); expect(d).not.toMatch(/Crest id=\{d\.club\.crest/); });
});
