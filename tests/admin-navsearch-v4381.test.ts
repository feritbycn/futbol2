import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.81 admin menü araması', () => {
  for (const f of ['admin-panel/index.html', 'admin-panel/console.html']) it(f + ' menüde arama kutusu', () => { const s = readFileSync(f, 'utf8'); expect(s).toContain("id='navq'"); expect(s).toContain('Menüde ara'); if (f.endsWith('index.html')) expect(s).not.toMatch(/<textarea/); });
  it('teşhis: kullanıcı adıyla da sorgulanır', () => { expect(readFileSync('server/src/app.ts', 'utf8')).toContain('hesap ID ya da kullanıcı adı'); });
});
describe('V4.3.82 Görünürlük teşhisi ayrı menü maddesi', () => {
  it('console menüsünde kayıtlı ve klasik sayfada görünümü var', () => { const c = readFileSync('admin-panel/console.html', 'utf8'), i = readFileSync('admin-panel/index.html', 'utf8'); expect(c).toContain("gmwhy:['🔎','Pazar: Görünürlük teşhisi'"); expect(c).toContain("'c:gmwhy'"); expect(i).toContain('async gmwhy(el)'); expect(i).toContain("['gmwhy','config.read']"); });
});
