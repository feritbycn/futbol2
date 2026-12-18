import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.78 Futbolcu sat listesi yalnız satılabilirleri gösterir', () => {
  it('SellList filtreli', () => { const s = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(s).toContain('M.canList(s, p).ok && !isListed(s, p.id)'); expect(s).toContain('satılabilir futbolcun yok'); expect(s).toContain('{sellable.map((p) =>'); });
});
