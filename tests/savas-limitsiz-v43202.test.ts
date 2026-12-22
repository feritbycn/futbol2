import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000;
async function world(st = new MemoryStore()) {
  const { war, clans } = createApp(st, { jwtSecret: 'k', adminToken: 'adm', now: () => T0 });
  await new Promise((r) => setTimeout(r, 20)); war.realOk = undefined as any; /* hesap doğrulaması bu testin konusu değil */
  const us: number[] = []; for (let i = 0; i < 5; i++) us.push(((await st.createUser({ username: `lm${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await clans.createClan(us[0], 'lm0', { name: 'Limit Klan', tag: 'LMT', joinMode: 'open' }); for (let i = 1; i < 5; i++) await clans.join(us[i], `lm${i}`, c.id);
  await (war as any).wc(c.id); const k = `warclan:${c.id}`; const v: any = (await st.kvGet(k)) || (await (war as any).wc(c.id)); v.dayKey = S.istDay(T0); v.dayCount = 40; await st.kvPut(k, v);
  return { st, war, us };
}
describe('V4.3.202 günlük savaş sınırı kaldırıldı', () => {
  it('40 savaştan sonra da ekip kurulur ve aranır', async () => {
    const w = await world(); const me: any = await w.war.me(w.us[0]); expect(me.day).toEqual({ used: 40, max: 0 }); expect(me.find.teams).toBe(1);
    expect(await w.war.findWars(w.us[0])).toMatchObject({ ok: true });
  });
  it('kayıtlı eski sınır (10) bir kez kaldırılır; yönetici sonradan yeniden koyabilir', async () => {
    const st = new MemoryStore(); await st.kvPut('cfg:clan', { war: { perDay: 10, winReward: 250 } });
    const w = await world(st); expect((await st.kvGet('cfg:clan')).war).toEqual({ perDay: 0, winReward: 250 });
    await st.kvPut('cfg:clan', { war: { perDay: 3 } }); createApp(st, { jwtSecret: 'k', adminToken: 'adm' }); await new Promise((r) => setTimeout(r, 20));
    expect((await st.kvGet('cfg:clan')).war.perDay).toBe(3); expect(await w.war.findWars(w.us[0])).toMatchObject({ error: 'daily_limit' });
  });
});
