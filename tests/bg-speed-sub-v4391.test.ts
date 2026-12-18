import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('arka planda hız 1x\'e döner; oyuncu değişikliği kartı daraldı', () => {
  const m = readFileSync('web-app/src/game/matchservice.ts', 'utf8');
  expect(m).toContain("s.speed !== 1 && useStore.getState().screen !== 'live'");
  expect(m).toMatch(/export const background = \(\) => \{ if \(svc && !svc\.finished\) \{ svc\.speed = 1;/);
  const c = readFileSync('web-app/src/styles.css', 'utf8');
  expect(c).toContain('.sb{width:min(196px,48vw);height:72px;'); expect(c).not.toContain('min(250px,58vw)');
});
