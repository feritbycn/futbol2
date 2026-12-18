import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { PlayerOps } from '../server/src/adminOps';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { spendableGold, getTrust } from '../server/src/trust';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const buyerUid = () => { for (let i = 1; i < 500; i++) if (S.poolFor(String(i)) !== S.poolFor('s1')) return i; return 1; };
const mk = () => { let t = 1_700_000_040_000; const st = new MemoryStore() as any; return { st, ops: new PlayerOps(st, () => t), gm: new GlobalMarket(st, () => t, () => 0.5), adv: (ms: number) => { t += ms; } }; };
const sync = (ops: PlayerOps, uid: number, money: number) => ops.sync(uid, '1.2.3.4', { deviceId: 'dev-12345678', money, level: 6 });
describe('V4.3.125 Aşama 2: doğrulanmamış istemci Altın\'ı harcanamaz (karantina)', () => {
  it('olağan artış kabul edilir; abartılı artışın fazlası karantinaya girer ve güvenlik kaydı düşer', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 1_000_000); expect(await spendableGold(st, u)).toBe(1_000_000);
    await sync(ops, u, 1_000_000 + 2_000_000); expect(await spendableGold(st, u)).toBe(3_000_000); // meşru artış (≤ eşitleme sınırı)
    await sync(ops, u, 9_000_000_000_000); const tr = await getTrust(st, u); expect(tr!.money).toBe(3_000_000 + 5_000_000); expect(tr!.quar).toBeGreaterThan(8_000_000_000_000); expect(await spendableGold(st, u)).toBe(8_000_000);
    const sus = (await st.kvList('susp:')).map((x: any) => x.value.kind); expect(sus).toContain('gold_quarantine'); expect(sus).toContain('money_jump');
  });
  it('karantinadaki Altın Global Pazar alımında KABUL EDİLMEZ (eski açık: işaretlendi ama harcanabiliyordu)', async () => {
    const { st, ops, gm, adv } = mk(); const u = buyerUid(); const p = rngp(80, 1); const lr: any = await gm.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000_000, card: p, kind: 'fixed', hours: 24 } as any); expect(lr.ok).toBe(true); adv(310_000);
    await sync(ops, u, 50_000); await sync(ops, u, 9_000_000_000_000); const it: any = ((await gm.browse(String(u), { tab: 'fixed' } as any)) as any).items[0]; const r: any = await gm.buy(String(u), it.id, it.price);
    expect(r.ok).toBe(false); expect(['no_funds', 'level_locked']).toContain(r.err); expect(await spendableGold(st, u)).toBeLessThan(10_000_000);
  });
  it('tekrar eden sahte eşitlemeler günlük sınırı aşamaz; düşüş (harcama) her zaman kabul', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 100_000); let m = 100_000; for (let i = 0; i < 60; i++) { m += 5_000_000; await sync(ops, u, m); } expect((await getTrust(st, u))!.money).toBeLessThanOrEqual(100_000 + 100_000_000);
    await sync(ops, u, 1_000); expect(await spendableGold(st, u)).toBe(1_000);
  });
  it('geçersiz sayılar (NaN, negatif, Infinity, aşırı) güveni değiştirmez', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 500_000); for (const bad of [NaN, -5, Infinity, 1e30]) await ops.sync(u, '1.2.3.4', { deviceId: 'dev-12345678', money: bad as any }); expect(await spendableGold(st, u)).toBe(500_000);
  });
  it('geçiş: kaydı olmayan eski hesap bakiyesi korunur; açık money_jump şüphesinin tutarı karantinaya ayrılır; yönetici "temiz" derse serbest kalır', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await st.kvPut(`prof:${u}`, { uid: u, money: 20_000_000, at: 1, firstSeen: 1 }); await st.kvPut('susp:000001', { id: '000001', uid: u, kind: 'money_jump', detail: 'x', delta: 15_000_000, at: 1, status: 'open' });
    await sync(ops, u, 20_000_000); expect(await spendableGold(st, u)).toBe(5_000_000); expect(await ops.setSuspect('000001', 'clean', 'incelendi: meşru', 'admin')).toBe(true); expect(await spendableGold(st, u)).toBe(20_000_000);
    const { st: s2, ops: o2 } = mk(); const v = buyerUid(); await s2.kvPut(`prof:${v}`, { uid: v, money: 7_000_000, at: 1, firstSeen: 1 }); await sync(o2, v, 7_000_000); expect(await spendableGold(s2, v)).toBe(7_000_000); // şüphesiz eski bakiye aynen korunur
  });
  it('satış geliri ve pazar borçları güveni sunucu tarafında günceller; yeni (kayıtsız) hesap en çok bir eşitleme izni kadar başlar', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 9_000_000_000); expect(await spendableGold(st, u)).toBe(5_000_000);
  });
});
