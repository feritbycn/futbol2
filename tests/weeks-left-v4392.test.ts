import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('ana sayfa Lig sekmesi kalan hafta sayısını yazar', () => { const s = readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(s).toContain('Lig bitimine ${leftW} hafta kaldı'); expect(s).toContain('Lig bitimine son hafta kaldı'); expect(s).toContain("const leftW = myFx.filter((f) => !f.played).length"); });
it('oynanan maç / toplam maç yazılır (V4.3.106)', () => { const s = readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(s).toContain('Oynanan maç'); expect(s).toContain('{myFx.length - leftW}/{myFx.length}'); expect(s).not.toContain('Kalan maç'); });
