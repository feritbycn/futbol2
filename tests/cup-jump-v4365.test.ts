import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.65 kupa gününe atlama', () => {
  it('kupa çubuğunda hak/test ile atlama var; yerel demo yazısı kaldırıldı; window.confirm yok', () => {
    const c = readFileSync('web-app/src/ui/NextCupBar.tsx', 'utf8'); const m = readFileSync('web-app/src/screens/matchTimeCard.tsx', 'utf8');
    expect(c).toContain('Kupa Gününe Git'); expect(c).toContain('claimJump'); expect(c).toContain('test-access/use'); expect(c).toContain('goToDay'); expect(c).not.toMatch(/window\.confirm|[^a-zA-Z.]confirm\(/);
    expect(m).not.toContain('yerel demo');
  });
});
