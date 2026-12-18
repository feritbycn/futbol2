import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('ikinci yarıya başla devre arası bildirimini kapatır', () => { const s = readFileSync('web-app/src/game/matchservice.ts', 'utf8'); expect(s).toMatch(/svc\.holdUntil = now; \{ const c = MT\.current\(\); if \(c && c\.kind === 'halftime'\) MT\.dismissCurrent\(\); \}/); });
