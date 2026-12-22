import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService, PAID_SEARCH_MIN_MS } from '../server/src/war';
import { AutoWar } from '../server/src/autoWar';
const MIN = 60_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000;
const SIMS = Array.from({ length: 6 }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 2, members: 12 }));
describe('V4.3.197 Otomatik Savaş: önce rakip arar, doğrudan savaş başlatmaz', () => {
  it('ücretli ekip kurulunca savaş HEMEN oluşmaz; arama süresi dolmadan eşleşme yok, sonra normal akışla eşleşir; hak yalnız savaş kurulunca düşer', async () => {
    const store = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(store, () => clock.t); const war = new WarService(svc, store, () => clock.t); war.sims = { list: async () => SIMS.slice() };
    const aw = new AutoWar(store, svc as any, () => clock.t); war.paidHook = { active: () => aw.activeClans(), consume: (c, w) => aw.consume(c, w), rights: (c) => aw.rights(c), status: (c, k, e) => aw.setWhy(c, k, e) };
    const us: number[] = []; for (let i = 0; i < 12; i++) us.push(((await store.createUser({ username: `ar${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(us[0], 'ar0', { name: 'Arama Klan', tag: 'ARM', joinMode: 'open' }); for (const u of us.slice(1)) await svc.join(u, `ar${us.indexOf(u)}`, c.id);
    await store.kvPut(`prof:${us[0]}`, { uid: us[0], at: clock.t, diamonds: 100 }); 
    // satın alma sonrası hazır ekip tur beklemeden (kick) arama kuyruğuna girer
    aw.kick = () => war.paidTick(); await aw.buy(us[0], { packId: 'p1', opId: 'op' + Math.random().toString(36).slice(2, 12), renew: false, maxRenew: 0 }); await new Promise((r) => setTimeout(r, 600));
    expect((await war.wc(c.id)).queues?.length ?? 0).toBe(1); expect(await war.paidTick()).toHaveLength(0);
    // kuyruk var ama savaş yok: "Rakip aranıyor" aşaması
    await war.matchmake(); expect((await war.log.active(c.id)).length).toBe(0); expect((await aw.state(c.id))!.left).toBe(1);
    clock.t += PAID_SEARCH_MIN_MS - 5_000; await war.matchmake(); expect((await war.log.active(c.id)).length).toBe(0);
    let wid = ''; for (let i = 0; i < 40 && !wid; i++) { clock.t += MIN; await war.matchmake(); const a = await war.log.active(c.id); if (a.length) wid = a[0].id; }
    expect(wid).not.toBe(''); expect((await aw.state(c.id))!.left).toBe(0); expect((await war.getWar(wid))!.aw?.a).toBe(true);
  }, 60_000);
});
