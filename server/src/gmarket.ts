// 17–20: Anonim global transfer pazarı (sunucu tarafı). Satıcı kimliği/klan/paylaşılabilir kod görünmez.
// Satın alma tek atomik adım: kilit + bakiye + komisyon + ledger + sahiplik + ilan kapanışı. Eşzamanlı isteklerden yalnız biri başarılı.
import type { Store } from './store';
import { GM, POOLS, poolFor, listingPool, refValue, priceBand, commissionOf, netOf, publishDelay, eligibility, type Snap, type AssetSource, type Pool } from '@fi/shared';
export type LStatus = 'checking' | 'waiting' | 'active' | 'sold' | 'expired' | 'cancelled' | 'review';
export interface Listing { id: string; assetId: string; sellerId: string; pool: Pool; price: number; ref: number; snap: Snap & { name: string; rarity?: string }; status: LStatus; createdAt: number; publishAt: number; expiresAt: number; closedAt?: number; buyerId?: string; net?: number; commission?: number; fav?: number }
export interface Ledger { key: string; userId: string; kind: 'sale' | 'purchase' | 'commission' | 'earn' | 'refund' | 'hold' | 'release' | 'sellon'; amount: number; ref: string; at: number }
type Err = 'disabled' | 'not_eligible' | 'under_review' | 'price_out_of_band' | 'limit' | 'in_match' | 'locked' | 'not_found' | 'not_active' | 'own_listing' | 'no_funds' | 'wrong_pool' | 'risk' | 'bad_input' | 'rate_limited' | 'already' | 'window_closed';
export class GlobalMarket {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now, private rnd: () => number = Math.random, private enabled: () => Promise<boolean> = async () => true, private central?: import('./ledger').CentralLedger, private windowOpen: () => Promise<boolean> = async () => true) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  // ---- bakiye (yalnız sunucuda doğrulanmış, nakde çevrilemeyen oyun TL'si; doğrudan gönderim yok) ----
  async balance(uid: string): Promise<number> { return (await this.store.kvGet(`gm:bal:${uid}`)) ?? 0; }
  private async post(uid: string, kind: Ledger['kind'], amount: number, ref: string) { await this.store.kvPut(`gm:bal:${uid}`, (await this.balance(uid)) + amount); const at = this.now(); await this.store.kvPut(`gm:led:${uid}:${at}:${ref}:${kind}`, { key: `${ref}:${kind}`, userId: uid, kind, amount, ref, at } as Ledger);
    if (this.central && Number.isSafeInteger(Math.round(amount)) && Math.round(amount) !== 0) await this.central.post({ opId: `gm:${uid}:${ref}:${kind}`, accountId: `u:${uid}`, currency: 'TL', amount: Math.round(amount), category: `gm.${kind}`, sourceType: 'gmarket', sourceId: ref }).catch(() => undefined); /* ayna: merkezi deftere yazılamazsa pazar işlemi bozulmaz; mutabakat farkı yakalar */ }
  /** Sunucu doğrulamalı kazanç (idempotent anahtar). İstemci "bakiye yükle" YOKTUR. */
  async earn(uid: string, amount: number, key: string): Promise<boolean> { if (!(amount > 0) || !(await this.store.kvPutIfAbsent(`gm:earn:${key}`, { uid, amount }))) return false; await this.post(uid, 'earn', amount, key); return true; }
  async ledger(uid: string): Promise<Ledger[]> { return (await this.store.kvList(`gm:led:${uid}:`)).map((r) => r.value as Ledger).sort((a, b) => b.at - a.at); }
  // ---- ilan ----
  async list(uid: string, o: { assetId: string; source: AssetSource | string; snap: Listing['snap']; price: number; inMatch?: boolean; accountCreatedAt?: number }): Promise<{ ok: boolean; err?: Err; listing?: Listing }> {
    return this.lock(async () => {
      if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      if (!(await this.windowOpen())) return { ok: false, err: 'window_closed' }; // V4.0.3: kapalı dönemde yeni ilan/satış yok (iptal ve görüntüleme açık)
      if (!o.assetId || !(o.price > 0) || !Number.isFinite(o.price) || !o.snap) return { ok: false, err: 'bad_input' };
      const el = eligibility(o.source); if (el === 'career_bound') return { ok: false, err: 'not_eligible' };
      if (o.inMatch) return { ok: false, err: 'in_match' };
      const now = this.now(); const hk = `gm:rate:${uid}:${Math.floor(now / 3600_000)}`; const n = ((await this.store.kvGet(hk)) ?? 0) as number; if (n >= GM.hourlyListLimit) return { ok: false, err: 'rate_limited' };
      const mine = (await this.mine(uid)).filter((l) => ['checking', 'waiting', 'active'].includes(l.status)); if (mine.length >= GM.maxActivePerUser) return { ok: false, err: 'limit' };
      const ref = refValue(o.snap); const band = priceBand(ref); const price = Math.round(o.price); if (price < band.min || price > band.max) return { ok: false, err: 'price_out_of_band' };
      if (o.accountCreatedAt && now - o.accountCreatedAt < GM.newAccountMs && price > GM.newAccountMaxPrice) return { ok: false, err: 'risk' };
      const id = `L${now.toString(36)}${Math.floor(this.rnd() * 1e9).toString(36)}`;
      if (!(await this.store.kvPutIfAbsent(`gm:lock:${o.assetId}`, { listingId: id, uid, at: now }))) return { ok: false, err: 'locked' }; // merkezi sahiplik kilidi: tek satılabilir varlık
      const publishAt = now + publishDelay(this.rnd()); const l: Listing = { id, assetId: o.assetId, sellerId: uid, pool: listingPool(uid, id), price, ref, snap: o.snap, status: el === 'review' ? 'review' : 'waiting', createdAt: now, publishAt, expiresAt: publishAt + GM.listingMs };
      await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(hk, n + 1); return { ok: el !== 'review', err: el === 'review' ? 'under_review' : undefined, listing: l };
    });
  }
  private async all(): Promise<Listing[]> { return (await this.store.kvList('gm:l:')).map((r) => r.value as Listing); }
  async mine(uid: string): Promise<Listing[]> { await this.sweep(); return (await this.all()).filter((l) => l.sellerId === uid).sort((a, b) => b.createdAt - a.createdAt); }
  /** Zaman geçişleri: yayın, süre dolumu (kilit açılır). Yenileme 5 dk anlık görüntüsü dışında veri açmaz (browse snapshot slotuna bağlı). */
  async sweep(): Promise<void> { const now = this.now(); for (const l of await this.all()) { let ch = false; if (l.status === 'waiting' && now >= l.publishAt) { l.status = 'active'; ch = true; } if ((l.status === 'active' || l.status === 'waiting') && now >= l.expiresAt) { l.status = 'expired'; l.closedAt = now; await this.store.kvDel(`gm:lock:${l.assetId}`); ch = true; } if (ch) await this.store.kvPut(`gm:l:${l.id}`, l); } }
  async cancel(uid: string, id: string): Promise<{ ok: boolean; err?: Err }> { return this.lock(async () => { const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (!l || l.sellerId !== uid) return { ok: false, err: 'not_found' }; if (!['waiting', 'active', 'review'].includes(l.status)) return { ok: false, err: 'not_active' }; l.status = 'cancelled'; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvDel(`gm:lock:${l.assetId}`); return { ok: true }; }); }
  // ---- gezinme (alıcı havuzu sunucudan; satıcı kimliği asla dönmez) ----
  async browse(uid: string, q: { pos?: string; minOvr?: number; maxOvr?: number; minAge?: number; maxAge?: number; country?: string; gender?: string; minPrice?: number; maxPrice?: number; sort?: string; page?: number; size?: number }) {
    await this.sweep(); const pool = poolFor(uid); const slot = Math.floor(this.now() / GM.refreshMs) * GM.refreshMs; // 5 dk snapshot: slot başından sonra yayınlananlar sonraki yenilemede görünür
    let rows = (await this.all()).filter((l) => l.status === 'active' && l.pool === pool && l.sellerId !== uid && l.publishAt <= slot);
    if (q.pos) rows = rows.filter((l) => l.snap.position === q.pos); if (q.minOvr != null) rows = rows.filter((l) => l.snap.ovr >= q.minOvr!); if (q.maxOvr != null) rows = rows.filter((l) => l.snap.ovr <= q.maxOvr!); if (q.minAge != null) rows = rows.filter((l) => l.snap.age >= q.minAge!); if (q.maxAge != null) rows = rows.filter((l) => l.snap.age <= q.maxAge!); if (q.country) rows = rows.filter((l) => l.snap.nationality === q.country); if (q.gender) rows = rows.filter((l) => l.snap.gender === q.gender); if (q.minPrice != null) rows = rows.filter((l) => l.price >= q.minPrice!); if (q.maxPrice != null) rows = rows.filter((l) => l.price <= q.maxPrice!);
    const S: Record<string, (a: Listing, b: Listing) => number> = { cheap: (a, b) => a.price - b.price, pricey: (a, b) => b.price - a.price, ovr: (a, b) => b.snap.ovr - a.snap.ovr, pot: (a, b) => b.snap.potential - a.snap.potential, young: (a, b) => a.snap.age - b.snap.age, new: (a, b) => b.publishAt - a.publishAt, value: (a, b) => b.snap.ovr / b.price - a.snap.ovr / a.price }; rows.sort(S[q.sort || 'new'] || S.new);
    const size = Math.min(50, Math.max(1, q.size || 20)), page = Math.max(0, q.page || 0);
    return { pool, snapshot: slot, total: rows.length, page, items: rows.slice(page * size, page * size + size).map((l) => ({ id: l.id, price: l.price, ref: l.ref, snap: l.snap, expiresAt: l.expiresAt, kind: 'user' as const })) }; // satıcı/klan/kod YOK
  }
  // ---- satın alma: tek atomik adım ----
  async buy(uid: string, id: string, quoted?: number): Promise<{ ok: boolean; err?: Err; assetId?: string; paid?: number }> {
    return this.lock(async () => {
      if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      if (!(await this.windowOpen())) return { ok: false, err: 'window_closed' }; // V4.0.3: kapalı dönemde satın alma/tescil sunucuda reddedilir
      await this.sweep(); const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (!l) return { ok: false, err: 'not_found' }; if (l.status !== 'active') return { ok: false, err: 'not_active' };
      if (l.sellerId === uid) return { ok: false, err: 'own_listing' }; if (poolFor(uid) !== l.pool) return { ok: false, err: 'wrong_pool' }; if (quoted != null && quoted !== l.price) return { ok: false, err: 'bad_input' };
      if (await this.related(uid, l.sellerId)) return { ok: false, err: 'risk' };
      if ((await this.balance(uid)) < l.price) return { ok: false, err: 'no_funds' };
      if (!(await this.store.kvPutIfAbsent(`gm:sold:${id}`, { buyer: uid, at: this.now() }))) return { ok: false, err: 'already' };
      const com = commissionOf(l.price), net = netOf(l.price); await this.post(uid, 'purchase', -l.price, id); await this.post(l.sellerId, 'sale', net, id); await this.store.kvPut(`gm:com:${id}`, { amount: com, at: this.now() });
      l.status = 'sold'; l.buyerId = uid; l.net = net; l.commission = com; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(`gm:own:${l.assetId}`, { owner: uid, at: this.now(), from: 'global' }); await this.store.kvDel(`gm:lock:${l.assetId}`);
      await this.store.kvPut(`gm:hist:${this.now()}:${id}`, { pos: l.snap.position, ovr: l.snap.ovr, age: l.snap.age, price: l.price, at: this.now(), flagged: false }); // fiyat modeli için doğrulanmış satış
      await this.store.kvPut(`gm:rel:${[uid, l.sellerId].sort().join('|')}:${this.now()}`, { at: this.now() }); return { ok: true, assetId: l.assetId, paid: l.price };
    });
  }
  // ---- V4.0.3: teklif/açık artırma/ön anlaşma için rezerv ve dış satış (TransferDeals kullanır) ----
  /** Rezerv: bakiyeden düşer (yetersizse yazılmaz). Aynı ref ikinci kez düşmez. */
  async holdFunds(uid: string, amount: number, ref: string): Promise<boolean> { return this.lock(async () => { if (!(amount > 0) || !Number.isSafeInteger(Math.round(amount))) return false; if (!(await this.store.kvPutIfAbsent(`gm:hold:${uid}:${ref}`, { amount, at: this.now() }))) return true; if ((await this.balance(uid)) < amount) { await this.store.kvDel(`gm:hold:${uid}:${ref}`); return false; } await this.post(uid, 'hold', -amount, ref); return true; }); }
  /** Rezervi iade et (bir kez). */
  async releaseFunds(uid: string, ref: string): Promise<number> { return this.lock(async () => { const h = (await this.store.kvGet(`gm:hold:${uid}:${ref}`)) as { amount: number; done?: string } | undefined; if (!h || h.done) return 0; await this.store.kvPut(`gm:hold:${uid}:${ref}`, { ...h, done: 'released' }); await this.post(uid, 'release', h.amount, ref); return h.amount; }); }
  /** Rezervi harca (alıcıdan düşmüş para satıcıya gider; bir kez). */
  async captureHold(uid: string, ref: string): Promise<number> { return this.lock(async () => { const h = (await this.store.kvGet(`gm:hold:${uid}:${ref}`)) as { amount: number; done?: string } | undefined; if (!h || h.done) return 0; await this.store.kvPut(`gm:hold:${uid}:${ref}`, { ...h, done: 'captured' }); return h.amount; }); }
  async heldAmount(uid: string, ref: string): Promise<number> { const h = (await this.store.kvGet(`gm:hold:${uid}:${ref}`)) as { amount: number; done?: string } | undefined; return h && !h.done ? h.amount : 0; }
  /** Dış kazanç (satış neti, pay, iade): idempotent anahtar. */
  async creditExternal(uid: string, amount: number, ref: string, kind: 'sale' | 'sellon' | 'refund' = 'sale'): Promise<boolean> { return this.lock(async () => { if (!(amount > 0) || !(await this.store.kvPutIfAbsent(`gm:ext:${uid}:${ref}:${kind}`, { amount }))) return false; await this.post(uid, kind, amount, ref); return true; }); }
  /** Rezervle ödenmiş alımı tamamla: ilan kapanır, sahiplik alıcıya geçer (fiyat sözleşme fiyatıdır; komisyon satıcı netinden). */
  async externalSale(id: string, buyer: string, price: number): Promise<{ ok: boolean; err?: Err; listing?: Listing; net?: number; commission?: number }> {
    return this.lock(async () => {
      const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (!l) return { ok: false, err: 'not_found' }; if (l.status !== 'active') return { ok: false, err: 'not_active' }; if (l.sellerId === buyer) return { ok: false, err: 'own_listing' };
      if (!(await this.store.kvPutIfAbsent(`gm:sold:${id}`, { buyer, at: this.now() }))) return { ok: false, err: 'already' };
      const com = commissionOf(price), net = netOf(price); l.status = 'sold'; l.buyerId = buyer; l.net = net; l.commission = com; l.price = price; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(`gm:com:${id}`, { amount: com, at: this.now() });
      await this.store.kvPut(`gm:own:${l.assetId}`, { owner: buyer, at: this.now(), from: 'deal' }); await this.store.kvDel(`gm:lock:${l.assetId}`); await this.store.kvPut(`gm:hist:${this.now()}:${id}`, { pos: l.snap.position, ovr: l.snap.ovr, age: l.snap.age, price, at: this.now(), flagged: false }); return { ok: true, listing: l, net, commission: com };
    });
  }
  async listing(id: string): Promise<Listing | undefined> { await this.sweep(); return this.store.kvGet(`gm:l:${id}`); }
  /** İlişki riski: aynı çift 24 saatte 2+ kez işlem yaptıysa engellenir (tek başına IP cezalandırılmaz). */
  private async related(a: string, b: string): Promise<boolean> { const rows = await this.store.kvList(`gm:rel:${[a, b].sort().join('|')}:`); const now = this.now(); return rows.filter((r) => now - (r.value as any).at < 24 * 3600_000).length >= 2; }
  /** 7/30 gün doğrulanmış ortalama; veri azsa null ("Yeterli piyasa verisi yok"). */
  async priceStats(pos: string, days: 7 | 30) { const now = this.now(); const rows = (await this.store.kvList('gm:hist:')).map((r) => r.value as any).filter((h) => h.pos === pos && !h.flagged && now - h.at < days * 86400_000); if (rows.length < 5) return { enough: false as const, n: rows.length }; const avg = Math.round(rows.reduce((t, h) => t + h.price, 0) / rows.length); return { enough: true as const, n: rows.length, avg }; }
  async fav(uid: string, id: string, on: boolean) { await this.store.kvPut(`gm:fav:${uid}:${id}`, on ? { at: this.now() } : null); }
}
export { POOLS };
