import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.86 Hemen Sat günlük limit açıklaması', () => {
  it('limit aşılınca neden yazılır ve onay düğmesi hiç gösterilmez', () => { const s = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(s).toContain('Hemen Sat yapılamıyor: bu oyuncunun satış değeri'); expect(s).toContain('quote.value <= quote.capLeft && <button'); expect(s).not.toContain('disabled={busy || quote.value > quote.capLeft}'); });
});
