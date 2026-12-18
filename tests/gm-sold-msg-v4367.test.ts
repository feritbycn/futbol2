import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.67 satıldı mesajı', () => {
  it('başkası aldıysa "satıldı" mesajı; 403/404/409/410 de kapsanır', () => {
    const s = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8');
    expect(s).toContain('az önce başkası tarafından satın alındı (satıldı)'); expect(s).toContain('SOLD_ST = [403, 404, 409, 410]'); expect(s).toContain('d?.err || d?.error');
  });
});
