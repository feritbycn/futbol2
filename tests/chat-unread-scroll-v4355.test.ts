import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.55 sohbet sayaç ve kaydırma', () => {
  const app = readFileSync('server/src/app.ts', 'utf8'); const ui = readFileSync('web-app/src/screens/chat.tsx', 'utf8');
  it('gizlenen mesajlar okunmamış sayılmaz (global ve klan)', () => {
    expect(app).toContain("m.id > (rs.global || 0) && !m.sys && !m.hidden");
    expect(app).toContain("(m.ts || 0) > (rs.clan || 0) && !m.sys && !m.hidden");
  });
  it('okundu işareti listedeki en büyük id/ts ile gider; alta kayma son mesaja bağlı', () => {
    expect(ui).toContain('Math.max(...l.map((m) => Number(m.id) || 0))');
    expect(ui).toContain('msgs[msgs.length - 1]?.id');
  });
});
