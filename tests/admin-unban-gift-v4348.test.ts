import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.48 yasak kaldırma ve hediye uyarısı', () => {
  it('yasağı kaldırmak vaka istemez, yasaklamak ister', () => {
    const s = readFileSync('server/src/adminOpsRoutes.ts', 'utf8'); expect(s).toContain("if (!deps.directBan && !!q.body?.banned) return r.status(409)");
  });
  it('istemci: alınmamış hediye için kalıcı uyarı ve hediye ekranına yönlendirme', () => {
    const a = readFileSync('web-app/src/ui/AlertHost.tsx', 'utf8'); expect(a).toContain("'/api/promo/history?v=2'"); expect(a).toContain("key: `gift:${e.id}`"); expect(a).toContain("go: 'giftCode'");
  });
});
