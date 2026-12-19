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
  it('V4.3.131: yeni hesap yalnız başlangıç bütçesi kadar güvenilir; kazanç bildirimi OLMADAN artış tamamen karantinaya girer', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 1_000_000); expect(await spendableGold(st, u)).toBe(250_000);
    await sync(ops, u, 3_000_000); expect(await spendableGold(st, u)).toBe(250_000); // doğrulanmamış artış: 0 kabul
    await sync(ops, u, 9_000_000_000_000); const tr = await getTrust(st, u); expect(tr!.money).toBe(250_000); expect(tr!.quar).toBeGreaterThan(8_000_000_000_000);
    const sus = (await st.kvList('susp:')).map((x: any) => x.value.kind); expect(sus).toContain('gold_quarantine');
  });
  it('V4.3.131: tanınan kategoride, sunucu sınırı içindeki kazanç doğrulanır ve harcanabilir olur; sınır üstü kısım karantinaya girer ve gerekçeyle kaydedilir', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 250_000);
    await ops.sync(u, '1.2.3.4', { deviceId: 'dev-12345678', money: 250_000 + 400_000, earn: { match: 400_000 }, level: 6 } as any); expect(await spendableGold(st, u)).toBe(650_000);
    await ops.sync(u, '1.2.3.4', { deviceId: 'dev-12345678', money: 650_000 + 90_000_000, earn: { match: 90_000_000 }, level: 6 } as any); // aşırı iddia
    expect(await spendableGold(st, u)).toBeLessThanOrEqual(650_000 + 1_100_000); const kinds = (await st.kvList('susp:')).map((x: any) => x.value.kind); expect(kinds).toContain('earn_unverified');
    await ops.sync(u, '1.2.3.4', { deviceId: 'dev-12345678', money: 650_000 + 90_000_000 + 5_000_000, earn: { admin: 5_000_000, hack: 5_000_000 }, level: 6 } as any); // tanınmayan kaynak
    expect(await spendableGold(st, u)).toBeLessThanOrEqual(650_000 + 1_100_000);
  });
  it('V4.3.131: telefon saati sunucu günlük sınırını etkilemez (gün sunucu saatinden); aynı gün tekrarı sınırı aşamaz', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 0); let m = 0; for (let i = 0; i < 20; i++) { m += 600_000; await ops.sync(u, '1.2.3.4', { deviceId: 'dev-12345678', money: m, earn: { match: 600_000 }, skewMs: 86_400_000 * 3, level: 6 } as any); }
    expect((await getTrust(st, u))!.money).toBeLessThanOrEqual(250_000 + 1_500_000);
  });
  it('karantinadaki Altın Global Pazar alımında KABUL EDİLMEZ (eski açık: işaretlendi ama harcanabiliyordu)', async () => {
    const { st, ops, gm, adv } = mk(); const u = buyerUid(); const p = rngp(80, 1); const lr: any = await gm.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000_000, card: p, kind: 'fixed', hours: 24 } as any); expect(lr.ok).toBe(true); adv(310_000);
    await sync(ops, u, 50_000); await sync(ops, u, 9_000_000_000_000); const it: any = ((await gm.browse(String(u), { tab: 'fixed' } as any)) as any).items[0]; const r: any = await gm.buy(String(u), it.id, it.price);
    expect(r.ok).toBe(false); expect(['no_funds', 'level_locked']).toContain(r.err); expect(await spendableGold(st, u)).toBeLessThan(10_000_000);
  });
  it('tekrar eden sahte eşitlemeler hiçbir şey kazandırmaz; düşüş (harcama) her zaman kabul', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 100_000); let m = 100_000; for (let i = 0; i < 60; i++) { m += 5_000_000; await sync(ops, u, m); } expect((await getTrust(st, u))!.money).toBeLessThanOrEqual(100_000);
    await sync(ops, u, 1_000); expect(await spendableGold(st, u)).toBe(1_000);
  });
  it('geçersiz sayılar (NaN, negatif, Infinity, aşırı) güveni değiştirmez', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 500_000); for (const bad of [NaN, -5, Infinity, 1e30]) await ops.sync(u, '1.2.3.4', { deviceId: 'dev-12345678', money: bad as any }); expect(await spendableGold(st, u)).toBe(250_000);
  });
  it('geçiş: kaydı olmayan eski hesap bakiyesi korunur; açık money_jump şüphesinin tutarı karantinaya ayrılır; yönetici "temiz" derse serbest kalır', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await st.kvPut(`prof:${u}`, { uid: u, money: 20_000_000, at: 1, firstSeen: 1 }); await st.kvPut('susp:000001', { id: '000001', uid: u, kind: 'money_jump', detail: 'x', delta: 15_000_000, at: 1, status: 'open' });
    await sync(ops, u, 20_000_000); expect(await spendableGold(st, u)).toBe(5_000_000); expect(await ops.setSuspect('000001', 'clean', 'incelendi: meşru', 'admin')).toBe(true); expect(await spendableGold(st, u)).toBe(20_000_000);
    const { st: s2, ops: o2 } = mk(); const v = buyerUid(); await s2.kvPut(`prof:${v}`, { uid: v, money: 7_000_000, at: 1, firstSeen: 1 }); await sync(o2, v, 7_000_000); expect(await spendableGold(s2, v)).toBe(7_000_000); // şüphesiz eski bakiye aynen korunur
  });
  it('satış geliri ve pazar borçları güveni sunucu tarafında günceller; yeni (kayıtsız) hesap yalnız başlangıç bütçesiyle başlar', async () => {
    const { st, ops } = mk(); const u = buyerUid(); await sync(ops, u, 9_000_000_000); expect(await spendableGold(st, u)).toBe(250_000);
  });
});
import { ClanService } from '../server/src/clan';
describe('V4.3.125 Aşama 5: klan bağışı — doğrulanmamış kazanç bağışlanamaz', () => {
  const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
  const world = async () => { const st = new MemoryStore(); const svc = new ClanService(st as any, () => T0); const u: any = await st.createUser({ username: 'dn1', passHash: 'x', guest: false } as any); await svc.createClan(u.id, 'dn1', { name: 'Bağış Klan', tag: 'BGX' } as any); return { st, svc, uid: u.id as number, ops: new PlayerOps(st as any, () => T0) }; };
  it('uydurma "kazanç" bildirimi: aşırı tutar bağış havuzuna girmez; aynı eşitlemenin tekrarı havuzu büyütmez', async () => {
    const { svc, uid, ops } = await world(); await ops.sync(uid, undefined, { money: 100_000, earn: { match: 1000 } } as any); expect((await svc.donBank(uid)).legit).toBe(1000);
    await ops.sync(uid, undefined, { money: 100_000, earn: { match: 900_000_000 } } as any); expect((await svc.donBank(uid)).legit).toBe(1000); // bakiye artmadı: kazanç doğrulanamaz
    await ops.sync(uid, undefined, { money: 100_000, earn: { match: 1000 } } as any); expect((await svc.donBank(uid)).legit).toBe(1000); // tekrar
    await ops.sync(uid, undefined, { money: 104_000, earn: { match: 4000 } } as any); expect((await svc.donBank(uid)).legit).toBe(5000); // gerçek artış kabul
  });
  it('bağış harcanabilir (doğrulanmış) bakiyeyi aşamaz ve güveni düşürür; çift istek anahtarı tek bağış sayılır', async () => {
    const { svc, st, uid, ops } = await world(); await ops.sync(uid, undefined, { money: 100_000, earn: { match: 20_000 } } as any); const before = await spendableGold(st as any, uid);
    const r1: any = await svc.donate(uid, 1000, 'key-bbbb-0001'); expect(r1).toMatchObject({ ok: true }); const r2: any = await svc.donate(uid, 1000, 'key-bbbb-0001'); expect(r2.replay).toBe(true); expect(await spendableGold(st as any, uid)).toBe(before - 1000);
  });
});
