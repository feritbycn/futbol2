import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('asistan önerileri ilgili sayfaya gider', () => { const s = readFileSync('web-app/src/screens/main.tsx', 'utf8'); for (const k of ["'health', 'Sakatlığı gider", "'discipline', 'Cezayı kaldır", "'fitness'", "'tactics'", "'transfer'", "'bank'", "onClick={() => go(m.to)}"]) expect(s).toContain(k); });
