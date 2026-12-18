import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.74 ana sayfa lig sıralaması', () => {
  it("ana sayfa panelinde 'Lig' sekmesi (ilk 3 + kendi sıran ± 1, tümünü gör) var; YEREL DEMO rozeti kaldırıldı", () => {
    const m = readFileSync('web-app/src/screens/main.tsx', 'utf8');
    expect(m).toContain("['table', tr ? 'Lig' : 'League'"); expect(m).toContain("tab === 'table'"); expect(m).toContain('Math.abs(i + 1 - myRank) <= 1'); expect(m).toContain("go('league')"); expect(m).not.toContain("t('home.demoBadge')");
  });
});
