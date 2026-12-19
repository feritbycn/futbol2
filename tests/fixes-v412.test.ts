import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const f = (p: string) => readFileSync(p, 'utf8');
describe('V4.1.2 düzeltmeler', () => {
  it('paket görselleri göreli yol; satın al ve aç paketi açar', () => {
    const m = f('web-app/src/screens/market.tsx'); expect(m).not.toContain('`/assets/packs'); expect(m).toContain("go('packs', { open:");
    expect(f('web-app/src/screens/packs.tsx')).toContain('pOpen');
  });
  it('rol rozeti: kendi rolü me\'den, periyodik yenileme; rol geçmişi at alanı + zaman çizelgesi', () => {
    expect(f('web-app/src/ui/RoleTag.tsx')).toContain('mine');
    expect(f('web-app/src/App.tsx')).toContain('refreshMe');
    const c = f('admin-panel/console.html'); expect(c).toContain('class="rhi"'); expect(c).toContain('h.at||h.ts');
  });
  it('bildirim kartı biçimli toast', () => { expect(f('web-app/src/ui/Toast.tsx')).toContain('tst-ic'); expect(f('web-app/src/App.tsx')).toContain('<ToastHost />'); });
});
