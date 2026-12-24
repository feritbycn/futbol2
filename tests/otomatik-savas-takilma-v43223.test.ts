import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { AutoWar } from '../server/src/autoWar';
const setup = async (diamonds = 1000) => {
  const store = new MemoryStore(); const clock = { t: 1_760_000_000_000 }; const clan: any = { id: 5, name: 'K', members: { 1: { userId: 1 } } }; const mk = () => { const a = new AutoWar(store, { can: () => true, getClan: async (id) => (id === 5 || id === 6 ? clan : undefined), clanOf: async () => clan }, () => clock.t); a.warOf = async (_c, id) => wars[id] || 'none'; return a; };
  const wars: Record<string, 'done' | 'live'> = {}; await store.kvPut('prof:1', { diamonds, at: 1 }); const aw = mk(); const b = await aw.buy(1, { packId: 'p1', opId: 'opopopop1', renew: true, maxRenew: 0 }); expect(b.ok).toBe(true); return { store, clock, wars, aw, mk };
};
describe('V4.3.223 otomatik yenileme takılması', () => {
  it('sunucu savaş biterken yeniden başladıysa (tamamlandı bildirimi kayıp) bakım savaşı sayar ve bir kez yeniler', async () => {
    const x = await setup(); await x.aw.consume(5, 'w1'); x.wars.w1 = 'live'; const a2 = x.mk(); await a2.tick(); let s = (await a2.state(5))!; expect(s.renewals).toBe(0); expect((await a2.whyOf(5))!.code).toBe('last_wars');
    x.wars.w1 = 'done'; await a2.tick(); s = (await a2.state(5))!; expect(s).toMatchObject({ renewals: 1, left: 1, completed: 1 }); await a2.complete(5, 'w1'); await a2.tick(); s = (await a2.state(5))!; expect(s).toMatchObject({ renewals: 1, left: 1, completed: 1 }); expect((await a2.available(1)).balance).toBe(1000 - 6);
  });
  it('20 ardışık yenileme, her savaşta yeniden başlatma: takılmaz, her paket bir kez düşer', async () => {
    const x = await setup(); for (let i = 0; i < 20; i++) { const a = x.mk(); await a.consume(5, 'n' + i); x.wars['n' + i] = 'done'; await x.mk().tick(); } const s = (await x.aw.state(5))!; expect(s).toMatchObject({ renewals: 20, left: 1, completed: 20 }); expect((await x.aw.available(1)).balance).toBe(1000 - 21 * 3);
  });
  it('yenileme yarıda kaldıysa tamamlanır; düşüm yazılmışsa ikinci kez düşmez', async () => {
    const x = await setup(); await x.aw.consume(5, 'w1'); x.wars.w1 = 'done'; await x.store.kvPut('awren:5:0', { at: 1, by: 1 }); await x.store.kvUpdate<any[]>('awdeb:1', (c) => [...(c || []), { id: 'renew:5:0', uid: 1, clanId: 5, amount: 3, kind: 'renew', at: 1 }]);
    await x.aw.tick(); await x.aw.tick(); expect((await x.aw.state(5))!).toMatchObject({ renewals: 1, left: 1 }); expect((await x.aw.available(1)).balance).toBe(994);
  });
  it('kaydı oluşmamış savaşın hakkı iade edilir; bir klanın hatası diğerini durdurmaz', async () => {
    const x = await setup(); await x.aw.consume(5, 'yok'); await x.store.kvPut('autowar:c:4', { clanId: 4, on: true }); await x.aw.tick(); expect((await x.aw.state(5))!).toMatchObject({ left: 1, renewals: 0, started: [] });
  });
});
