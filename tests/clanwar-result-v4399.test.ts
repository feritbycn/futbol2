import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
it('klan savaşı satırı: G/Y/B (W/L/D), yenilgide kırmızı zemin', () => {
  const s = readFileSync('web-app/src/screens/clanWars.tsx', 'utf8'); expect(s).toContain("L('G', 'W')"); expect(s).toContain("L('Y', 'L')"); expect(s).toContain("L('B', 'D')"); expect(s).toContain("res-${res}"); expect(s).toContain("st[i] === 'done'");
  expect(s).toContain('const gm = m ? (flip ? m.gb : m.ga) : 0'); // benim klanım açısından
  const c = readFileSync('web-app/src/styles.css', 'utf8'); expect(c).toContain('.cw-mr.res-l{background:linear-gradient(90deg,rgba(220,38,38,.55)');
});
import { readFileSync as rfs } from 'node:fs';
import { it as it2, expect as ex2 } from 'vitest';
it2('V4.3.104: galibiyet satırı yeşil zeminli', () => { const css = rfs('web-app/src/styles.css', 'utf8'); ex2(css).toContain('.cw-mr.res-w{background:linear-gradient(90deg,rgba(22,163,74'); });
it2('V4.3.108: yenilgi satırı çerçevesi beyaz (kendi satırında da)', () => { const css = rfs('web-app/src/styles.css', 'utf8'); ex2(css).toContain('.cw-mr.res-l.me{outline:2px solid #fff}'); ex2(css).not.toContain('.cw-mr.res-l.me{outline:2px solid #fbbf24}'); });
