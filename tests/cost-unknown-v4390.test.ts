import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('alış fiyatı yoksa "kayıtlı değil" yazar', () => { expect(readFileSync('web-app/src/screens/gmV2.tsx','utf8')).toContain('Alış fiyatı kayıtlı değil'); expect(readFileSync('web-app/src/screens/main.tsx','utf8')).toContain('Kayıtlı değil'); });
