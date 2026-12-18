import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = readFileSync('web-app/src/screens/packs.tsx', 'utf8');
describe('V4.3.64 paket sonucu butonları', () => {
  it('Kadroya Koy ve Sat var; Futbolcu Detayları/Mağazaya Dön yok', () => {
    expect(src).toContain("'Kadroya Koy'"); expect(src).toContain("L('Sat', 'Sell')");
    expect(src).not.toContain("'Mağazaya Dön'"); expect(src).not.toContain("L('Futbolcu Detayları'");
    expect(src).toContain('askConfirm'); expect(src).not.toMatch(/window\.confirm|[^a-zA-Z.]confirm\(/);
  });
});
