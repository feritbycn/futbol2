import { describe, it, expect } from 'vitest';
import { Eco2 } from '../server/src/eco2';
import { MemoryStore } from '../server/src/store';
describe('Aşama 70: Eco2 servisi', () => {
  it('varsayılan KAPALI; onaysız canlıya alınamaz; sebep zorunlu; rapor idempotent', async () => {
    const s: any = new MemoryStore(); const e = new Eco2(s, () => 1); expect((await e.cfg()).live).toBe(false);
    expect((await e.setCfg({ live: true, reason: 'x' }, 'a')).ok).toBe(false); expect((await e.setCfg({ live: true, ack: true }, 'a') as any).err).toBe('reason_required');
    const rep = { before: { money: 10000, gold: 101, diamonds: 50 }, after: { money: 10000, diamonds: 76 }, rate: 4, at: 1 };
    expect(((await e.report(1, rep)) as any).err).toBe('not_live');
    expect((await e.setCfg({ live: true, ack: true, reason: 'kurucu onayı' }, 'founder')).ok).toBe(true);
    expect(await e.report(1, rep)).toEqual({ ok: true, dup: false }); expect(await e.report(1, rep)).toEqual({ ok: true, dup: true });
    expect((await e.report(2, { ...rep, after: { money: 10000, diamonds: 70 } }) as any).ok).toBe(true); const st = await e.status(); expect(st.users).toBe(2); expect(st.mismatches).toBe(1);
    expect(((await e.setCfg({ rate: 5, reason: 'deneme' }, 'a')) as any).err).toBe('rate_locked_when_live');
  });
});
