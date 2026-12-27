import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank } from '../server/src/globalRank';
describe('V4.3.234 açılış sıralamasında kulüp adı', () => {
  it('iç hesap adı (Misafir…) yerine kulüp adı; kulüp adı yoksa hesap adı', async () => {
    const st = new MemoryStore() as any; const t = Date.UTC(2026, 0, 7, 12); const now = () => t; const svc = new ClanService(st, now), c = new ClanContrib(st, svc, now), g = new GlobalRank(st, svc, c, { seats: async () => 5 }, now, 0);
    const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false })).id as number; const a = await mk('Misafir5574'), b = await mk('Misafir1111'), z = await mk('Yalniz');
    (svc as any).names = { name: async (id: number, fb?: string) => (id === a ? 'TURKUAZ.FC' : id === b ? 'Deniz SK' : fb || '') }; await c.win(b, 'm1');
    const s = await g.splash(a); expect(s.me!.user.name).toBe('TURKUAZ.FC'); expect(s.users.map((u) => u.name)).toEqual(['Deniz SK']); expect((await g.splash(z)).me!.user.name).toBe('Yalniz');
  });
});
