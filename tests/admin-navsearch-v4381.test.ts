import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.81 admin menü araması', () => {
  for (const f of ['admin-panel/index.html', 'admin-panel/console.html']) it(f + ' menüde arama kutusu', () => { const s = readFileSync(f, 'utf8'); expect(s).toContain("id='navq'"); expect(s).toContain('Menüde ara'); if (f.endsWith('index.html')) expect(s).not.toMatch(/<textarea/); });
  it('teşhis: kullanıcı adıyla da sorgulanır', () => { expect(readFileSync('server/src/app.ts', 'utf8')).toContain('hesap ID ya da kullanıcı adı'); });
});
