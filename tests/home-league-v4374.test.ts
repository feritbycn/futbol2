import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.74 ana sayfa lig sıralaması', () => {
  it("ana sayfa panelinde 'Lig' sekmesi (tüm takımlar, kaydırılır) var; YEREL DEMO rozeti kaldırıldı", () => {
    const m = readFileSync('web-app/src/screens/main.tsx', 'utf8');
    expect(m).toContain("['table', tr ? 'Lig' : 'League'"); expect(m).toContain("tab === 'table'"); expect(m).toContain('lt-r'); /* V4.3.117: tüm takımlar kaydırılarak görünür */ expect(m).toContain("go('league')"); expect(m).not.toContain("t('home.demoBadge')");
  });
});
