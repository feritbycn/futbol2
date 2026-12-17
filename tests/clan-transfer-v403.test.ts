import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { TransferWindows } from '../server/src/transferWindows';
import { GlobalMarket } from '../server/src/gmarket';
import { TransferDeals, uKey, cKey } from '../server/src/transferDeals';
import { UserWallet, RoutedWallet } from '../server/src/transferWallets';
import { ClanTransfer } from '../server/src/clanTransfer';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const ist = (y: number, m: number, d: number, h = 0, mi = 0) => S.localToUtc(y, m - 1, d, h) + mi * 60_000;
const snap = (n = 'X', ovr = 75) => ({ name: n, ovr, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const });
const ref = S.refValue(snap() as any);
async function mk() {
  let t = ist(2026, 12, 21, 10); const st = new MemoryStore() as any; const svc = new ClanService(st, () => t); const ids: number[] = [];
  for (let i = 0; i < 4; i++) ids.push(((await st.createUser({ username: `u${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'u0', { name: 'Klan', tag: 'KL', joinMode: 'open' }); for (let i = 1; i < 4; i++) await svc.join(ids[i], `u${i}`, c.id);
  const cl = await st.kvGet(`clan:${c.id}`); cl.balance = 5_000_000; await st.kvPut(`clan:${c.id}`, cl);
  const tw = new TransferWindows(st, () => t); const gm = new GlobalMarket(st, () => t); const ct = new ClanTransfer(st, () => t, svc); const td = new TransferDeals(st, () => t, tw, new RoutedWallet(new UserWallet(gm), ct));
  for (const u of ids) await gm.earn(String(u), 10_000_000, 'seed' + u);
  return { st, svc, ids, cid: c.id as number, tw, gm, ct, td, set: (x: number) => { t = x; }, now: () => t };
}

describe('V4.0.3 klan transfer merkezi', () => {
  it('yetki: üye/yetkisiz işlem yapamaz; lider ve atanmış görevli yapabilir; görevli klan üyesi olmalı', async () => {
    const w = await mk(); const [L, A, M] = w.ids; expect(await w.ct.canAct(w.cid, L)).toBe('leader'); expect(await w.ct.canAct(w.cid, A)).toBeNull();
    expect((await w.ct.setAgents(w.cid, A, [A])).ok).toBe(false); expect((await w.ct.setAgents(w.cid, L, [A, 9999])).ok).toBe(false); expect((await w.ct.setAgents(w.cid, L, [A])).ok).toBe(true);
    expect(await w.ct.canAct(w.cid, A)).toBe('agent'); expect(await w.ct.canAct(w.cid, M)).toBeNull(); expect((await w.ct.logs(w.cid))[0]).toMatchObject({ type: 'agents', actor: L });
  });
  it('bütçe kasadan ayrı: yalnız lider aktarır; aktarım tek sefer (opKey); kasa rezerv tabanı korunur', async () => {
    const w = await mk(); const [L, A] = w.ids; expect((await w.ct.fund(w.cid, A, 100_000, 'k1')).ok).toBe(false); const f: any = await w.ct.fund(w.cid, L, 1_000_000, 'k1'); expect(f).toMatchObject({ ok: true, budget: 1_000_000 });
    expect(await w.ct.fund(w.cid, L, 1_000_000, 'k1')).toMatchObject({ ok: false, err: 'already' }); expect((await w.st.kvGet(`clan:${w.cid}`)).balance).toBe(4_000_000);
    expect((await w.ct.fund(w.cid, L, 4_800_000, 'k2')).ok).toBe(false); // rezerv tabanı
    expect((await w.ct.defund(w.cid, L, 400_000, 'd1')).ok).toBe(true); expect((await w.ct.cfg(w.cid)).budget).toBe(600_000);
  });
  it('klan, kullanıcıdan oyuncu satın alır: kişisel bakiye değişmez ALICI tarafında, klan bütçesi düşer; kadro klana yazılır', async () => {
    const w = await mk(); const [L, A, M, S2] = w.ids; await w.ct.setAgents(w.cid, L, [A]); await w.ct.fund(w.cid, L, 2_000_000, 'f'); const price = Math.round(ref);
    const o: any = await w.td.placeOffer('clan', cKey(w.cid), String(A), { listingId: 'L1', assetId: 'cp1', sellerParty: uKey(String(S2)), snap: snap(), listPrice: price, price }); expect(o.ok).toBe(true);
    expect(await w.gm.balance(String(A))).toBe(10_000_000); expect(await w.gm.balance(String(L))).toBe(10_000_000); expect((await w.ct.overview(w.cid, L)).free).toBe(2_000_000 - price);
    expect((await w.td.respondOffer(uKey(String(S2)), String(S2), o.deal.id, 'accept')).ok).toBe(true); expect((await w.td.squadOf(cKey(w.cid))).map((a) => a.id)).toEqual(['cp1']); expect((await w.ct.cfg(w.cid)).budget).toBe(2_000_000 - price);
    expect(await w.gm.balance(String(S2))).toBe(10_000_000 + S.netOf(price)); void M;
  });
  it('yetkisiz üye klan adına teklif veremez (unauthorized, rezerv oluşmaz)', async () => {
    const w = await mk(); const [L, , M, S2] = w.ids; await w.ct.fund(w.cid, L, 2_000_000, 'f');
    const o: any = await w.td.placeOffer('clan', cKey(w.cid), String(M), { listingId: 'L1', assetId: 'cp2', sellerParty: uKey(String(S2)), snap: snap('Y'), listPrice: ref, price: ref }); expect(o).toMatchObject({ ok: false, err: 'unauthorized' }); expect((await w.ct.overview(w.cid, L)).held).toBe(0);
  });
  it('lider onayı: görevli eşik üstünde harcayamaz → onay talebi → lider onaylar → tek kullanımlık izin; reddedilen/geçersiz izin kullanılamaz', async () => {
    const w = await mk(); const [L, A, , S2] = w.ids; await w.ct.setAgents(w.cid, L, [A]); await w.ct.setApprovalLimit(w.cid, L, 50_000); await w.ct.fund(w.cid, L, 3_000_000, 'f'); const price = Math.round(ref); expect(price).toBeGreaterThan(50_000);
    const args = (id: string) => ({ listingId: id, assetId: 'cap' + id, sellerParty: uKey(String(S2)), snap: snap('Z' + id), listPrice: price, price });
    expect(await w.td.placeOffer('clan', cKey(w.cid), String(A), args('1'))).toMatchObject({ ok: false, err: 'unauthorized' });
    const rq: any = await w.ct.requestApproval(w.cid, A, price); expect(rq.ok).toBe(true); expect((await w.ct.decide(w.cid, A, rq.approval.id, true)).ok).toBe(false); expect((await w.ct.decide(w.cid, L, rq.approval.id, true)).ok).toBe(true);
    expect((await w.td.placeOffer('clan', cKey(w.cid), String(A), args('2'))).ok).toBe(true); expect(await w.td.placeOffer('clan', cKey(w.cid), String(A), args('3'))).toMatchObject({ ok: false, err: 'unauthorized' }); // izin tek kullanımlık
    const rj: any = await w.ct.requestApproval(w.cid, A, price); await w.ct.decide(w.cid, L, rj.approval.id, false); expect(await w.td.placeOffer('clan', cKey(w.cid), String(A), args('4'))).toMatchObject({ ok: false });
    w.set(w.now() + 2 * 3600_000); const r3: any = await w.ct.requestApproval(w.cid, A, price); await w.ct.decide(w.cid, L, r3.approval.id, true); w.set(w.now() + 2 * 3600_000); expect(await w.td.placeOffer('clan', cKey(w.cid), String(A), args('5'))).toMatchObject({ ok: false }); // izin süresi doldu
    expect((await w.ct.logs(w.cid)).some((l: any) => l.type === 'approval_used')).toBe(true);
  });
  it('klan bütçesinden fazlası harcanamaz; üyelikten ayrılan görevli yetkisini kaybeder; ayrılan üye klan oyuncusu götürmez', async () => {
    const w = await mk(); const [L, A, , S2] = w.ids; await w.ct.setAgents(w.cid, L, [A]); await w.ct.fund(w.cid, L, 100_000, 'f');
    expect(await w.td.placeOffer('clan', cKey(w.cid), String(L), { listingId: 'x', assetId: 'cp9', sellerParty: uKey(String(S2)), snap: snap('Q'), listPrice: ref, price: ref })).toMatchObject({ ok: false, err: 'no_funds' });
    await w.ct.fund(w.cid, L, 2_000_000, 'f2'); const price = Math.round(ref); const o: any = await w.td.placeOffer('clan', cKey(w.cid), String(A), { listingId: 'y', assetId: 'cp10', sellerParty: uKey(String(S2)), snap: snap('R'), listPrice: price, price }); await w.td.respondOffer(uKey(String(S2)), String(S2), o.deal.id, 'accept');
    expect((await w.svc.leave(A) as any).ok).toBe(true); expect(await w.ct.canAct(w.cid, A)).toBeNull(); expect((await w.td.squadOf(uKey(String(A)))).length).toBe(0); expect((await w.td.squadOf(cKey(w.cid))).length).toBe(1);
    expect((await w.svc.join(A, 'u1', w.cid) as any).error).toBe('switch_cooldown'); // 24 saat bekleme
    w.set(w.now() + 25 * 3600_000); expect((await w.svc.join(A, 'u1', w.cid) as any).status).toBe('joined');
  });
  it('klan oyuncusunu kullanıcıya satar: gelir klan bütçesine yazılır, tek sahiplik korunur (çift kayıt yok)', async () => {
    const w = await mk(); const [L, , , S2] = w.ids; await w.ct.fund(w.cid, L, 2_000_000, 'f'); const price = Math.round(ref);
    const o: any = await w.td.placeOffer('clan', cKey(w.cid), String(L), { listingId: 'a', assetId: 'cp11', sellerParty: uKey(String(S2)), snap: snap('T'), listPrice: price, price }); await w.td.respondOffer(uKey(String(S2)), String(S2), o.deal.id, 'accept');
    const b0 = (await w.ct.cfg(w.cid)).budget; const o2: any = await w.td.placeOffer('clan', uKey(String(S2)), String(S2), { listingId: 'b', assetId: 'cp11', sellerParty: cKey(w.cid), snap: snap('T'), listPrice: price, price }); expect(o2.ok).toBe(true);
    expect((await w.td.respondOffer(cKey(w.cid), String(L), o2.deal.id, 'accept')).ok).toBe(true); expect((await w.ct.cfg(w.cid)).budget).toBe(b0 + S.netOf(price)); expect((await w.td.asset('cp11'))!.owner).toBe(uKey(String(S2)));
    expect((await w.td.squadOf(cKey(w.cid))).length).toBe(0); expect((await w.td.squadOf(uKey(String(S2)))).length).toBe(1);
  });
});
