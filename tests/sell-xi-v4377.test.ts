import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as M from '../web-app/src/game/gm';
describe('V4.3.77 ilk 11 ilana konmaz', () => {
  it('canList: ilk 11 -> in_xi; yedek -> engellenmez', () => {
    const mk = (id: string) => ({ id, _src: 'normal_transfer' } as any); const xi = Array.from({ length: 11 }, (_, i) => `p${i}`);
    const s: any = { lineupIds: xi, benchIds: ['b1'], players: [] };
    expect(M.canList(s, mk('p3')).err).toBe('in_xi'); expect(M.canList(s, mk('b1')).err).not.toBe('in_xi');
  });
  it('arayüzde açıklama mesajı var', () => {
    expect(readFileSync('web-app/src/screens/gmV2.tsx', 'utf8')).toContain('önce kadrodan çıkar'); expect(readFileSync('web-app/src/ui/OnlineSellBtn.tsx', 'utf8')).toContain("c.err === 'in_xi'");
  });
});
