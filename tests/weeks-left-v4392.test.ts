import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('ana sayfa Lig sekmesi kalan hafta sayısını yazar', () => { const s = readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(s).toContain('Lig bitimine ${leftW} hafta kaldı'); expect(s).toContain('Lig bitimine son hafta kaldı'); expect(s).toContain("!f.played && (f.home === G.MY_ID || f.away === G.MY_ID)"); });
it('kalan maç / toplam maç yazılır', () => { const s = readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(s).toContain('Kalan maç'); expect(s).toContain('{leftW}/{myFx.length}'); });
