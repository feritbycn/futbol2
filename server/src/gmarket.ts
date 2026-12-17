// 17–20: Anonim global transfer pazarı (sunucu tarafı). Satıcı kimliği/klan/paylaşılabilir kod görünmez.
// Satın alma tek atomik adım: kilit + bakiye + komisyon + ledger + sahiplik + ilan kapanışı. Eşzamanlı isteklerden yalnız biri başarılı.
import type { Store } from './store';
import { isValidPrice, GM, POOLS, poolFor, listingPool, refValue, priceBand, commissionOf, netOf, publishDelay, eligibility, type Snap, type AssetSource, type Pool } from '@fi/shared';
export type LStatus = 'checking' | 'waiting' | 'active' | 'sold' | 'expired' | 'cancelled' | 'review';
export interface Listing { id: string; assetId: string; sellerId: string; pool: Pool; price: number; ref: number; snap: Snap & { name: string; rarity?: string }; status: LStatus; card?: any; createdAt: number; publishAt: number; expiresAt: number; closedAt?: number; buyerId?: string; net?: number; commission?: number; fav?: number }
export interface Ledger { key: string; userId: string; kind: 'sale' | 'purchase' | 'commission' | 'earn' | 'refund' | 'hold' | 'release' | 'sellon'; amount: number; ref: string; at: number }
type Err = 'disabled' | 'not_eligible' | 'under_review' | 'price_out_of_band' | 'limit' | 'in_match' | 'locked' | 'not_found' | 'not_active' | 'own_listing' | 'no_funds' | 'wrong_pool' | 'risk' | 'bad_input' | 'rate_limited' | 'already' | 'window_closed' | 'price_step' | 'relation_block' | 'bad_card' | 'level_locked';
export interface GmCfg { minLevel: number; bandEnabled: boolean; bandMinPct: number; bandMaxPct: number; commissionPct: number; hold24h: boolean; holdHours: number; delayMinMin: number; delayMaxMin: number; valueMinSample: number; valueWindowDays: number; valueRefreshMin: number; relationBlockDays: number; version: number; updatedAt: number; by: string }
export const GM_CFG_DEFAULTS: GmCfg = { minLevel: 5, bandEnabled: false, bandMinPct: 70, bandMaxPct: 130, commissionPct: 5, hold24h: false, holdHours: 24, delayMinMin: 5, delayMaxMin: 20, valueMinSample: 5, valueWindowDays: 7, valueRefreshMin: 30, relationBlockDays: 7, version: 1, updatedAt: 0, by: '' };
export function validateGmCfg(c: Partial<GmCfg>): string[] { const e: string[] = []; const num = (k: keyof GmCfg, lo: number, hi: number) => { const v = c[k] as any; if (v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi)) e.push(String(k)); }; num('minLevel', 1, 100); num('bandMinPct', 10, 100); num('bandMaxPct', 100, 500); num('commissionPct', 0, 20); num('holdHours', 1, 168); num('delayMinMin', 0, 60); num('delayMaxMin', 0, 120); num('valueMinSample', 1, 100); num('valueWindowDays', 1, 30); num('valueRefreshMin', 1, 1440); num('relationBlockDays', 0, 60); if (c.delayMinMin !== undefined && c.delayMaxMin !== undefined && c.delayMaxMin < c.delayMinMin) e.push('delayMaxMin'); for (const k of ['bandEnabled', 'hold24h'] as const) if (c[k] !== undefined && typeof c[k] !== 'boolean') e.push(k); return e; }
export class GlobalMarket {
  private chain: Promise<unknown> = Promise.resolve();
  /** Aşama 37: iki hesap arasında görünürlük/satın alma engeli (arkadaş, aynı klan, son N gün içinde biten bağ, bağlı hesap). Tek başına IP kanıt sayılmaz. app.ts bağlar. */
  blocked?: (a: string, b: string) => Promise<boolean>; audit?: (e: any) => void;
  /** V4.3.47: yönetici seviyesi (sunucu otoritesi). Tanımlı değilse seviye kilidi uygulanmaz (testler). */
  levelOf?: (uid: string) => Promise<number>;
  /** Seviye kilidi: Global Pazar minLevel'e (varsayılan 5) kadar kapalıdır; hem liste/satın alma hem gezinme sunucuda reddeder. */
  async levelGate(uid: string): Promise<{ ok: true } | { ok: false; minLevel: number; level: number }> { const c = await this.cfg(); if (!this.levelOf) return { ok: true }; const lv = Number(await this.levelOf(uid)) || 1; return lv >= c.minLevel ? { ok: true } : { ok: false, minLevel: c.minLevel, level: lv }; }
  constructor(private store: Store, private now: () => number = Date.now, private rnd: () => number = Math.random, private enabled: () => Promise<boolean> = async () => true, private central?: import('./ledger').CentralLedger, private windowOpen: () => Promise<boolean> = async () => true) {}
  async cfg(): Promise<GmCfg> { const c = ((await this.store.kvGet('gm:cfg')) as Partial<GmCfg> | undefined) || {}; return { ...GM_CFG_DEFAULTS, ...c } as GmCfg; }
  async setCfg(p: Partial<GmCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: GmCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: GmCfg = { ...b, ...(rest as any) }; const bad = validateGmCfg(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('gm:cfg', n); this.audit?.({ method: 'GAME', path: 'gm.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private comOf(price: number, c: GmCfg) { return Math.round((price * c.commissionPct) / 100); }
  /** Bekletme açıksa satıcı net tutarı yayın süresi dolunca bakiyeye geçer (kâra bağlı değil, tek ayar). */
  private async settle(uid: string) { const now = this.now(); for (const r of await this.store.kvList(`gm:pend:${uid}:`)) { const h = r.value as { amount: number; ref: string; at: number }; if (now >= h.at) { if (await this.store.kvPutIfAbsent(`gm:pend:done:${uid}:${h.ref}`, 1)) await this.post(uid, 'release', h.amount, h.ref); await this.store.kvDel(`gm:pend:${uid}:${h.ref}`); } } }
  async pending(uid: string): Promise<{ ref: string; amount: number; releaseAt: number }[]> { return (await this.store.kvList(`gm:pend:${uid}:`)).map((r) => ({ ref: (r.value as any).ref, amount: (r.value as any).amount, releaseAt: (r.value as any).at })); }
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  // ---- bakiye (yalnız sunucuda doğrulanmış, nakde çevrilemeyen oyun TL'si; doğrudan gönderim yok) ----
  async balance(uid: string): Promise<number> { await this.settle(uid); return (await this.store.kvGet(`gm:bal:${uid}`)) ?? 0; }
  private async post(uid: string, kind: Ledger['kind'], amount: number, ref: string) { await this.store.kvPut(`gm:bal:${uid}`, (await this.balance(uid)) + amount); const at = this.now(); await this.store.kvPut(`gm:led:${uid}:${at}:${ref}:${kind}`, { key: `${ref}:${kind}`, userId: uid, kind, amount, ref, at } as Ledger);
    if (this.central && Number.isSafeInteger(Math.round(amount)) && Math.round(amount) !== 0) await this.central.post({ opId: `gm:${uid}:${ref}:${kind}`, accountId: `u:${uid}`, currency: 'TL', amount: Math.round(amount), category: `gm.${kind}`, sourceType: 'gmarket', sourceId: ref }).catch(() => undefined); /* ayna: merkezi deftere yazılamazsa pazar işlemi bozulmaz; mutabakat farkı yakalar */ }
  /** Sunucu doğrulamalı kazanç (idempotent anahtar). İstemci "bakiye yükle" YOKTUR. */
  async earn(uid: string, amount: number, key: string): Promise<boolean> { if (!(amount > 0) || !(await this.store.kvPutIfAbsent(`gm:earn:${key}`, { uid, amount }))) return false; await this.post(uid, 'earn', amount, key); return true; }
  async ledger(uid: string): Promise<Ledger[]> { return (await this.store.kvList(`gm:led:${uid}:`)).map((r) => r.value as Ledger).sort((a, b) => b.at - a.at); }
  // ---- ilan ----
  async list(uid: string, o: { assetId: string; source: AssetSource | string; snap: Listing['snap']; price: number; inMatch?: boolean; accountCreatedAt?: number; card?: any }): Promise<{ ok: boolean; err?: Err; listing?: Listing }> {
    return this.lock(async () => {
      if (!(await this.levelGate(uid)).ok) return { ok: false, err: 'level_locked' };
      await this.sweep(); // süresi dolan ilanın kilidi açılmış olsun; aynı futbolcu yeni fiyatla yeniden satışa çıkabilsin
      { const c = o.card; if (!c || typeof c !== 'object' || String(c.id) !== o.assetId || String(c.name) !== String(o.snap?.name) || Number(c.ovr) !== Number(o.snap?.ovr) || String(c.position) !== String(o.snap?.position) || JSON.stringify(c).length > 12_000) return { ok: false, err: 'bad_card' }; } // teslim edilecek kart ilan özetiyle tutarlı olmalı
      if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      if (!(await this.windowOpen())) return { ok: false, err: 'window_closed' }; // V4.0.3: kapalı dönemde yeni ilan/satış yok (iptal ve görüntüleme açık)
      if (!o.assetId || !(o.price > 0) || !Number.isFinite(o.price) || !o.snap) return { ok: false, err: 'bad_input' };
      if (!isValidPrice(o.price)) return { ok: false, err: 'price_step' }; const cf = await this.cfg(); // Aşama 36: serbest fiyat, yalnız geçerli basamak (ondalık/rastgele tutar reddedilir)
      const el = eligibility(o.source); if (el === 'career_bound') return { ok: false, err: 'not_eligible' };
      if (o.inMatch) return { ok: false, err: 'in_match' };
      const now = this.now(); const hk = `gm:rate:${uid}:${Math.floor(now / 3600_000)}`; const n = ((await this.store.kvGet(hk)) ?? 0) as number; if (n >= GM.hourlyListLimit) return { ok: false, err: 'rate_limited' };
      const mine = (await this.mine(uid)).filter((l) => ['checking', 'waiting', 'active'].includes(l.status)); if (mine.length >= GM.maxActivePerUser) return { ok: false, err: 'limit' };
      const ref = refValue(o.snap); const price = o.price; if (cf.bandEnabled && (price < Math.ceil((ref * cf.bandMinPct) / 100) || price > Math.floor((ref * cf.bandMaxPct) / 100))) return { ok: false, err: 'price_out_of_band' };
      if (o.accountCreatedAt && now - o.accountCreatedAt < GM.newAccountMs && price > GM.newAccountMaxPrice) return { ok: false, err: 'risk' };
      const id = `L${now.toString(36)}${Math.floor(this.rnd() * 1e9).toString(36)}`;
      if (!(await this.store.kvPutIfAbsent(`gm:lock:${o.assetId}`, { listingId: id, uid, at: now }))) return { ok: false, err: 'locked' }; // merkezi sahiplik kilidi: tek satılabilir varlık
      const publishAt = now + Math.round((cf.delayMinMin + Math.min(0.999999, Math.max(0, this.rnd())) * (cf.delayMaxMin - cf.delayMinMin)) * 60_000); const l: Listing = { id, assetId: o.assetId, sellerId: uid, pool: listingPool(uid, id), price, ref, snap: o.snap, status: el === 'review' ? 'review' : 'waiting', card: o.card, createdAt: now, publishAt, expiresAt: publishAt + GM.listingMs };
      await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(hk, n + 1); return { ok: el !== 'review', err: el === 'review' ? 'under_review' : undefined, listing: l };
    });
  }
  private async all(): Promise<Listing[]> { return (await this.store.kvList('gm:l:')).map((r) => r.value as Listing); }
  async mine(uid: string): Promise<Listing[]> { await this.sweep(); return (await this.all()).filter((l) => l.sellerId === uid).sort((a, b) => b.createdAt - a.createdAt).map((l) => ({ ...l, card: l.card ? { portrait: l.card.portrait, stars: l.card.stars, level: l.card.level } : undefined })); }
  /** Zaman geçişleri: yayın, süre dolumu (kilit açılır). Yenileme 5 dk anlık görüntüsü dışında veri açmaz (browse snapshot slotuna bağlı). */
  async sweep(): Promise<void> { const now = this.now(); for (const l of await this.all()) { let ch = false; if (!l.card && ['checking', 'waiting', 'active', 'review'].includes(l.status)) { l.status = 'expired'; l.closedAt = now; await this.store.kvDel(`gm:lock:${l.assetId}`); await this.store.kvPut(`gm:l:${l.id}`, l); continue; } /* teslim edilebilir kartı olmayan eski ilan: futbolcu kaybolmasın diye kapanır */ if (l.status === 'waiting' && now >= l.publishAt) { l.status = 'active'; ch = true; } if ((l.status === 'active' || l.status === 'waiting') && now >= l.expiresAt) { l.status = 'expired'; l.closedAt = now; await this.store.kvDel(`gm:lock:${l.assetId}`); ch = true; } if (ch) await this.store.kvPut(`gm:l:${l.id}`, l); } }
  // V4.3.44: ilan iptali ve fiyat düzenleme YOKTUR. İlan yalnız satılır ya da süresi dolar (sweep kilidi açar).
  // ---- gezinme (alıcı havuzu sunucudan; satıcı kimliği asla dönmez) ----
  async browse(uid: string, q: { pos?: string; minOvr?: number; maxOvr?: number; minAge?: number; maxAge?: number; country?: string; gender?: string; minPrice?: number; maxPrice?: number; sort?: string; page?: number; size?: number }) {
    { const g = await this.levelGate(uid); if (!g.ok) return { pool: poolFor(uid), snapshot: 0, total: 0, page: 0, items: [] as any[], locked: true as const, minLevel: g.minLevel, level: g.level }; }
    await this.sweep(); const pool = poolFor(uid); const slot = Math.floor(this.now() / GM.refreshMs) * GM.refreshMs; // 5 dk snapshot: slot başından sonra yayınlananlar sonraki yenilemede görünür
    let rows = (await this.all()).filter((l) => l.status === 'active' && poolFor(l.sellerId) !== pool && l.sellerId !== uid && l.publishAt <= slot); // V4.3.44: ilan yalnız SATICININ kendi havuzundaki alıcılara kapalıdır (kendi/aynı havuz hesabı satın alamaz); diğer tüm uygun alıcılar görür
    if (this.blocked) { const keep: Listing[] = []; for (const l of rows) if (!(await this.blocked(uid, l.sellerId))) keep.push(l); rows = keep; } /* arkadaş/klan/bağlı hesap ilanını görmez */
    if (q.pos) rows = rows.filter((l) => l.snap.position === q.pos); if (q.minOvr != null) rows = rows.filter((l) => l.snap.ovr >= q.minOvr!); if (q.maxOvr != null) rows = rows.filter((l) => l.snap.ovr <= q.maxOvr!); if (q.minAge != null) rows = rows.filter((l) => l.snap.age >= q.minAge!); if (q.maxAge != null) rows = rows.filter((l) => l.snap.age <= q.maxAge!); if (q.country) rows = rows.filter((l) => l.snap.nationality === q.country); if (q.gender) rows = rows.filter((l) => l.snap.gender === q.gender); if (q.minPrice != null) rows = rows.filter((l) => l.price >= q.minPrice!); if (q.maxPrice != null) rows = rows.filter((l) => l.price <= q.maxPrice!);
    const S: Record<string, (a: Listing, b: Listing) => number> = { cheap: (a, b) => a.price - b.price, pricey: (a, b) => b.price - a.price, ovr: (a, b) => b.snap.ovr - a.snap.ovr, pot: (a, b) => b.snap.potential - a.snap.potential, young: (a, b) => a.snap.age - b.snap.age, new: (a, b) => b.publishAt - a.publishAt, value: (a, b) => b.snap.ovr / b.price - a.snap.ovr / a.price }; rows.sort(S[q.sort || 'new'] || S.new);
    const size = Math.min(50, Math.max(1, q.size || 20)), page = Math.max(0, q.page || 0);
    return { pool, snapshot: slot, total: rows.length, page, items: rows.slice(page * size, page * size + size).map((l) => ({ id: l.id, price: l.price, ref: l.ref, snap: l.snap, view: l.card ? { portrait: l.card.portrait, stars: l.card.stars, level: l.card.level } : undefined, expiresAt: l.expiresAt, kind: 'user' as const })) }; // satıcı/klan/kod YOK
  }
  // ---- satın alma: tek atomik adım ----
  async buy(uid: string, id: string, quoted?: number): Promise<{ ok: boolean; err?: Err; assetId?: string; paid?: number }> {
    return this.lock(async () => {
      if (!(await this.levelGate(uid)).ok) return { ok: false, err: 'level_locked' };
      if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      if (!(await this.windowOpen())) return { ok: false, err: 'window_closed' }; // V4.0.3: kapalı dönemde satın alma/tescil sunucuda reddedilir
      await this.sweep(); const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (!l) return { ok: false, err: 'not_found' }; if (l.status !== 'active') return { ok: false, err: 'not_active' };
      if (l.sellerId === uid) return { ok: false, err: 'own_listing' }; if (poolFor(uid) === poolFor(l.sellerId)) return { ok: false, err: 'wrong_pool' }; if (quoted != null && quoted !== l.price) return { ok: false, err: 'bad_input' };
      if (await this.related(uid, l.sellerId)) return { ok: false, err: 'risk' }; if (this.blocked && (await this.blocked(uid, l.sellerId))) return { ok: false, err: 'relation_block' }; const cf = await this.cfg();
      if ((await this.balance(uid)) < l.price) return { ok: false, err: 'no_funds' };
      if (!(await this.store.kvPutIfAbsent(`gm:sold:${id}`, { buyer: uid, at: this.now() }))) return { ok: false, err: 'already' };
      const com = this.comOf(l.price, cf), net = l.price - com; await this.post(uid, 'purchase', -l.price, id); if (cf.hold24h) { await this.store.kvPut(`gm:pend:${l.sellerId}:${id}`, { amount: net, ref: id, at: this.now() + cf.holdHours * 3600_000 }); } else await this.post(l.sellerId, 'sale', net, id); await this.store.kvPut(`gm:com:${id}`, { amount: com, at: this.now() });
      l.status = 'sold'; l.buyerId = uid; l.net = net; l.commission = com; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(`gm:own:${l.assetId}`, { owner: uid, at: this.now(), from: 'global' }); await this.deliver(l, uid); await this.store.kvDel(`gm:lock:${l.assetId}`);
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
      const cf2 = await this.cfg(); const com = this.comOf(price, cf2), net = price - com; l.status = 'sold'; l.buyerId = buyer; l.net = net; l.commission = com; l.price = price; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(`gm:com:${id}`, { amount: com, at: this.now() });
      await this.store.kvPut(`gm:own:${l.assetId}`, { owner: buyer, at: this.now(), from: 'deal' }); await this.deliver(l, buyer); await this.store.kvDel(`gm:lock:${l.assetId}`); await this.store.kvPut(`gm:hist:${this.now()}:${id}`, { pos: l.snap.position, ovr: l.snap.ovr, age: l.snap.age, price, at: this.now(), flagged: false }); return { ok: true, listing: l, net, commission: com };
    });
  }
  /** Satış tamamlanınca TEK kayıtla: alıcıya kart teslimi + satıcıdan kaldırma emri (istemci kayıtları bu kutudan uygular; ack ile kapanır). */
  private async deliver(l: Listing, buyer: string) { const at = this.now(); await this.store.kvPut(`gm:inb:${buyer}:${l.id}`, { kind: 'receive', listingId: l.id, assetId: l.assetId, card: l.card, price: l.price, at }); await this.store.kvPut(`gm:inb:${l.sellerId}:${l.id}`, { kind: 'remove', listingId: l.id, assetId: l.assetId, at }); }
  async inbox(uid: string): Promise<{ receive: { id: string; assetId: string; card: any }[]; remove: { id: string; assetId: string }[] }> { const rows = (await this.store.kvList(`gm:inb:${uid}:`)).map((r) => r.value as any); return { receive: rows.filter((x) => x.kind === 'receive').map((x) => ({ id: x.listingId, assetId: x.assetId, card: x.card })), remove: rows.filter((x) => x.kind === 'remove').map((x) => ({ id: x.listingId, assetId: x.assetId })) }; }
  async ack(uid: string, ids: string[]): Promise<number> { let n = 0; for (const id of ids.slice(0, 100)) { const k = `gm:inb:${uid}:${String(id)}`; if (await this.store.kvGet(k)) { await this.store.kvDel(k); n++; } } return n; }
  async isLocked(assetId: string): Promise<boolean> { await this.sweep(); return !!(await this.store.kvGet(`gm:lock:${assetId}`)); }
  async listing(id: string): Promise<Listing | undefined> { await this.sweep(); return this.store.kvGet(`gm:l:${id}`); }
  /** İlişki riski: aynı çift 24 saatte 2+ kez işlem yaptıysa engellenir (tek başına IP cezalandırılmaz). */
  private async related(a: string, b: string): Promise<boolean> { const rows = await this.store.kvList(`gm:rel:${[a, b].sort().join('|')}:`); const now = this.now(); return rows.filter((r) => now - (r.value as any).at < 24 * 3600_000).length >= 2; }
  /** 7/30 gün doğrulanmış ortalama; veri azsa null ("Yeterli piyasa verisi yok"). */
  async priceStats(pos: string, days: 7 | 30) { const now = this.now(); const rows = (await this.store.kvList('gm:hist:')).map((r) => r.value as any).filter((h) => h.pos === pos && !h.flagged && now - h.at < days * 86400_000); if (rows.length < 5) return { enough: false as const, n: rows.length }; const avg = Math.round(rows.reduce((t, h) => t + h.price, 0) / rows.length); return { enough: true as const, n: rows.length, avg }; }
  /** Aşama 36: benzer oyuncular için piyasa değeri analizi — SATILAN işlemlerden (ilan fiyatı değil), son N gün, aykırılar çıkarılmış ağırlıklı medyan; yeterli örnek yoksa değer yok. 30 dk önbellek. */
  async valueAnalysis(q: { pos: string; ovr: number; age: number }): Promise<{ enough: boolean; n: number; value?: number; low?: number; high?: number; series: { day: number; median: number | null; n: number }[]; refreshedAt: number; note?: string }> {
    const c = await this.cfg(); const key = `gm:val:${q.pos}:${Math.round(q.ovr)}:${Math.round(q.age)}`; const now = this.now(); const hit = (await this.store.kvGet(key)) as any; if (hit && now - hit.refreshedAt < c.valueRefreshMin * 60_000) return hit;
    const since = now - c.valueWindowDays * 86400_000; const all = (await this.store.kvList('gm:hist:')).map((r) => r.value as any).filter((h) => h && !h.flagged && h.at >= since);
    const sim = all.filter((h) => h.pos === q.pos && Math.abs(h.ovr - q.ovr) <= 3 && Math.abs(h.age - q.age) <= 4).map((h) => ({ ...h, w: 1 / (1 + Math.abs(h.ovr - q.ovr) + Math.abs(h.age - q.age) / 2) }));
    const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    const series = Array.from({ length: c.valueWindowDays }, (_, i) => { const d0 = since + i * 86400_000; const day = sim.filter((h) => h.at >= d0 && h.at < d0 + 86400_000).map((h) => h.price); return { day: d0, median: day.length ? Math.round(med(day)) : null, n: day.length }; });
    let out: any; if (sim.length < c.valueMinSample) out = { enough: false, n: sim.length, series, refreshedAt: now, note: 'Tahmini değer — yeterli piyasa verisi yok' };
    else { const m0 = med(sim.map((h) => h.price)); const mad = med(sim.map((h) => Math.abs(h.price - m0))) || m0 * 0.1; const kept = sim.filter((h) => Math.abs(h.price - m0) <= 3 * 1.4826 * mad); const use = kept.length >= c.valueMinSample ? kept : sim; const sw = use.reduce((t2, h) => t2 + h.w, 0); const sorted = [...use].sort((a, b) => a.price - b.price); let acc = 0, wm = sorted[0].price; for (const h of sorted) { acc += h.w; if (acc >= sw / 2) { wm = h.price; break; } }
      out = { enough: true, n: use.length, value: Math.round(wm), low: sorted[Math.floor(sorted.length * 0.1)].price, high: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)].price, series, refreshedAt: now, note: 'Satılan benzer oyunculardan tahmin; garanti değildir.' }; }
    await this.store.kvPut(key, out); return out;
  }
  /** V4.3.47: favori ilanlar (yalnız hâlâ yayında olanlar; satıcı bilgisi dönmez). */
  async favItems(uid: string) { await this.sweep(); const ids = (await this.store.kvList(`gm:fav:${uid}:`)).filter((r) => r.value).map((r) => r.key.split(':').slice(-1)[0]); const out: any[] = []; for (const id of ids) { const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (l && l.status === 'active' && l.sellerId !== uid) out.push({ id: l.id, price: l.price, ref: l.ref, snap: l.snap, view: l.card ? { portrait: l.card.portrait, stars: l.card.stars, level: l.card.level } : undefined, expiresAt: l.expiresAt, kind: 'user' as const }); } return { items: out, ids }; }
  async fav(uid: string, id: string, on: boolean) { await this.store.kvPut(`gm:fav:${uid}:${id}`, on ? { at: this.now() } : null); }
}
export { POOLS };
