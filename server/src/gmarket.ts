// 17–20: Anonim global transfer pazarı (sunucu tarafı). Satıcı kimliği/klan/paylaşılabilir kod görünmez.
// Satın alma tek atomik adım: kilit + bakiye + komisyon + ledger + sahiplik + ilan kapanışı. Eşzamanlı isteklerden yalnız biri başarılı.
import type { Store } from './store';
import { spendableGold, adjustTrust, debitTrust } from './trust';
import * as V2 from './gmv2';
import * as S from '@fi/shared';
import { isValidPrice, GM, POOLS, poolFor, listingPool, refValue, priceBand, commissionOf, netOf, publishDelay, eligibility, type Snap, type AssetSource, type Pool } from '@fi/shared';
export type LStatus = 'checking' | 'waiting' | 'active' | 'sold' | 'expired' | 'cancelled' | 'review';
export interface Listing { id: string; assetId: string; sellerId: string; pool: Pool; price: number; ref: number; snap: Snap & { name: string; rarity?: string }; status: LStatus; kind?: V2.SaleKind; hours?: number; system?: boolean; pid?: string; startPrice?: number; buyNow?: number; top?: { uid: string; amount: number; at: number }; bids?: number; bidders?: number; card?: any; createdAt: number; publishAt: number; expiresAt: number; closedAt?: number; buyerId?: string; net?: number; commission?: number; fav?: number }
export interface Ledger { key: string; userId: string; kind: 'sale' | 'purchase' | 'commission' | 'earn' | 'refund' | 'hold' | 'release' | 'sellon' | 'instant' | 'bid' | 'sysbuy' | 'deposit' | 'withdraw'; amount: number; ref: string; at: number }
const LEGACY_CLAIMS_PER_DAY = 25, CARD_DEV_CAP = 25;
type Err = 'disabled' | 'not_eligible' | 'under_review' | 'price_out_of_band' | 'limit' | 'in_match' | 'locked' | 'not_found' | 'not_active' | 'own_listing' | 'no_funds' | 'wrong_pool' | 'risk' | 'bad_input' | 'rate_limited' | 'already' | 'window_closed' | 'price_step' | 'relation_block' | 'bad_card' | 'level_locked' | 'bad_duration' | 'bad_range' | 'is_auction' | 'not_auction' | 'bid_too_low' | 'self_top' | 'daily_cap' | 'dead_card' | 'bad_start' | 'bad_buynow' | 'not_owner' | 'claim_limit' | 'unverified_card';
export interface GmCfg { publishMin: number; durations: number[]; defaultHours: number; maxHours: number; minBidInc: number; sysTarget: number; sysEquiv: number; sysDist: { lo: number; hi: number; w: number }[]; instant: V2.InstantCfg; minLevel: number; bandEnabled: boolean; bandMinPct: number; bandMaxPct: number; commissionPct: number; hold24h: boolean; holdHours: number; delayMinMin: number; delayMaxMin: number; valueMinSample: number; valueWindowDays: number; valueRefreshMin: number; relationBlockDays: number; version: number; updatedAt: number; by: string }
/** Pazarda her an bulunması gereken en az farklı 90+ GEN sistem futbolcusu sayısı. */
export const SYS_POS_MIN = 8; export const SYS_TOP_FIXED = 24; export const SYS_TOP_AUCTION = 12; const SYS_SLOT_MAX = 160; const TOP_POS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST', 'CF'] as const; const TOP_OVR_W = [24, 18, 5, 15, 13, 7, 7, 4, 2, 1]; /* 90..99: 92 az, çeşit çok */
export const GM_CFG_DEFAULTS: GmCfg = { publishMin: 5, durations: [12, 24, 48, 72], defaultHours: 24, maxHours: 72, minBidInc: 1000, sysTarget: 240, sysEquiv: 4, sysDist: V2.SYS_DIST_DEFAULT, instant: V2.INSTANT_DEFAULT, minLevel: 5, bandEnabled: false, bandMinPct: 70, bandMaxPct: 130, commissionPct: 5, hold24h: false, holdHours: 24, delayMinMin: 5, delayMaxMin: 20, valueMinSample: 5, valueWindowDays: 7, valueRefreshMin: 30, relationBlockDays: 7, version: 1, updatedAt: 0, by: '' };
export function validateGmCfg(c: Partial<GmCfg>): string[] { const e: string[] = []; const num = (k: keyof GmCfg, lo: number, hi: number) => { const v = c[k] as any; if (v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi)) e.push(String(k)); }; num('minLevel', 1, 100); num('publishMin', 1, 60); num('maxHours', 1, 72); num('defaultHours', 1, 72); num('minBidInc', 1, 10_000_000); num('sysTarget', 0, 2000); num('sysEquiv', 1, 10); if (c.durations !== undefined && !(Array.isArray(c.durations) && c.durations.length > 0 && c.durations.length <= 8 && c.durations.every((h) => Number.isInteger(h) && h >= 1 && h <= (c.maxHours ?? 72)))) e.push('durations'); if (c.sysDist !== undefined && !V2.validDist(c.sysDist)) e.push('sysDist'); if (c.instant !== undefined) e.push(...V2.validInstantCfg(c.instant).map((k) => 'instant.' + k)); num('bandMinPct', 10, 100); num('bandMaxPct', 100, 500); num('commissionPct', 0, 20); num('holdHours', 1, 168); num('delayMinMin', 0, 60); num('delayMaxMin', 0, 120); num('valueMinSample', 1, 100); num('valueWindowDays', 1, 30); num('valueRefreshMin', 1, 1440); num('relationBlockDays', 0, 60); if (c.delayMinMin !== undefined && c.delayMaxMin !== undefined && c.delayMaxMin < c.delayMinMin) e.push('delayMaxMin'); for (const k of ['bandEnabled', 'hold24h'] as const) if (c[k] !== undefined && typeof c[k] !== 'boolean') e.push(k); return e; }
const BOT_UID = 'SYSTEM-BOT';
export class GlobalMarket {
  private chain: Promise<unknown> = Promise.resolve(); private seq = 0;
  /** Aşama 37: iki hesap arasında görünürlük/satın alma engeli (arkadaş, aynı klan, son N gün içinde biten bağ, bağlı hesap). Tek başına IP kanıt sayılmaz. app.ts bağlar. */
  blocked?: (a: string, b: string) => Promise<boolean>; blockedWhy?: (a: string, b: string) => Promise<string | null>; audit?: (e: any) => void;
  /** V4.3.47: yönetici seviyesi (sunucu otoritesi). Tanımlı değilse seviye kilidi uygulanmaz (testler). */
  levelOf?: (uid: string) => Promise<number>;
  /** Kart tutarlılık denetimi (GEN↔özellikler). Üretimde açık; eski testlerin sahte kartları için kapatılabilir. */
  strictCards = false;
  /** V4.3.125 kart sicili sınırları: kayıtsız (eski) kart beyanı günde en çok bu kadar; geliştirme sınırı: kayıtlı ilk GEN üstü en çok bu kadar. */
  /** Sistem ilanı üretimi (üretimde app.ts açar; testler gerektiğinde açar). */
  systemListings = false;
  /** Seviye kilidi: Global Pazar minLevel'e (varsayılan 5) kadar kapalıdır; hem liste/satın alma hem gezinme sunucuda reddeder. */
  async levelGate(uid: string): Promise<{ ok: true } | { ok: false; minLevel: number; level: number }> { const c = await this.cfg(); if (!this.levelOf) return { ok: true }; const lv = Number(await this.levelOf(uid)) || 1; return lv >= c.minLevel ? { ok: true } : { ok: false, minLevel: c.minLevel, level: lv }; }
  constructor(private store: Store, private now: () => number = Date.now, private rnd: () => number = Math.random, private enabled: () => Promise<boolean> = async () => true, private central?: import('./ledger').CentralLedger) {} // V4.3.125: Global Pazar 7/24 açık — transfer dönemi/takvim kısıtı yok (erişim yalnız hesap uygunluğu ve sahiplik denetimleriyle)
  async cfg(): Promise<GmCfg> { const c = ((await this.store.kvGet('gm:cfg')) as Partial<GmCfg> | undefined) || {}; return { ...GM_CFG_DEFAULTS, ...c } as GmCfg; }
  async setCfg(p: Partial<GmCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: GmCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: GmCfg = { ...b, ...(rest as any) }; const bad = validateGmCfg(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('gm:cfg', n); this.audit?.({ method: 'GAME', path: 'gm.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private comOf(price: number, c: GmCfg) { return Math.round((price * c.commissionPct) / 100); }
  /** Bekletme açıksa satıcı net tutarı yayın süresi dolunca bakiyeye geçer (kâra bağlı değil, tek ayar). */
  private async settle(uid: string) { const now = this.now(); for (const r of await this.store.kvList(`gm:pend:${uid}:`)) { const h = r.value as { amount: number; ref: string; at: number }; if (now >= h.at) { if (await this.store.kvPutIfAbsent(`gm:pend:done:${uid}:${h.ref}`, 1)) await this.post(uid, 'release', h.amount, h.ref); await this.store.kvDel(`gm:pend:${uid}:${h.ref}`); } } }
  async pending(uid: string): Promise<{ ref: string; amount: number; releaseAt: number }[]> { return (await this.store.kvList(`gm:pend:${uid}:`)).map((r) => ({ ref: (r.value as any).ref, amount: (r.value as any).amount, releaseAt: (r.value as any).at })); }
  private lock<T>(fn: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('gm', fn); const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; } /* V4.3.125: süreçler arası kilit */
  // ---- bakiye (yalnız sunucuda doğrulanmış, nakde çevrilemeyen oyun TL'si; doğrudan gönderim yok) ----
  async balance(uid: string): Promise<number> { return this.lock(async () => { await this.settle(uid); return (await this.store.kvGet(`gm:bal:${uid}`)) ?? 0; }); }
  private async post(uid: string, kind: Ledger['kind'], amount: number, ref: string) { await this.store.kvUpdate<number>(`gm:bal:${uid}`, (v) => (v ?? 0) + amount); const at = this.now(); await this.store.kvPut(`gm:led:${uid}:${at}:${ref}:${kind}`, { key: `${ref}:${kind}`, userId: uid, kind, amount, ref, at } as Ledger);
    if (this.central && Number.isSafeInteger(Math.round(amount)) && Math.round(amount) !== 0) await this.central.post({ opId: `gm:${uid}:${ref}:${kind}`, accountId: `u:${uid}`, currency: 'TL', amount: Math.round(amount), category: `gm.${kind}`, sourceType: 'gmarket', sourceId: ref }).catch(() => undefined); /* ayna: merkezi deftere yazılamazsa pazar işlemi bozulmaz; mutabakat farkı yakalar */ }
  /** Sunucu doğrulamalı kazanç (idempotent anahtar). İstemci "bakiye yükle" YOKTUR. */
  /** V4.3.56: Pazar ayrı bir cüzdan değil, oyuncunun üst çubuktaki Altın'ıdır. Yetersiz iç bakiye varsa fark, sunucuya eşitlenmiş Altın'dan alınır (istemciye negatif "gold" kaydı gider). Kilit İÇİNDE çağrılır. */
  private async topUp(uid: string, need: number): Promise<boolean> {
    const bal = await this.balance(uid); if (bal >= need) return true; const lack = Math.ceil(need - bal); if (!Number.isSafeInteger(lack) || lack <= 0) return false;
    if (!(await debitTrust(this.store, uid, lack))) return false;
    const id = `${this.now()}-${Math.random().toString(36).slice(2, 7)}`; await this.store.kvUpdate<any>(`prof:${uid}`, (cur) => ({ ...(cur || {}), money: Math.max(0, Math.floor(Number(cur?.money) || 0) - lack) }));
    await this.post(uid, 'deposit', lack, `dep:${id}`); await this.store.kvPut(`gm:inb:${uid}:gold-${id}`, { kind: 'gold', listingId: `gold-${id}`, amount: -lack, at: this.now() }); return true;
  }
  /** Serbest iç bakiye (satış neti, iade, hızlı satış) oyuncunun Altın'ına aktarılır: istemciye pozitif "gold" kaydı gider; ack gelene kadar kalıcıdır. */
  private async sweepGold(uid: string): Promise<void> {
    const amt = Math.floor(await this.balance(uid)); if (!(amt >= 1)) return; const id = `${this.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await this.post(uid, 'withdraw', -amt, `wd:${id}`); await this.store.kvUpdate<any>(`prof:${uid}`, (cur) => ({ ...(cur || {}), money: Math.floor(Number(cur?.money) || 0) + amt })); await adjustTrust(this.store, uid, amt); await this.store.kvPut(`gm:inb:${uid}:gold-${id}`, { kind: 'gold', listingId: `gold-${id}`, amount: amt, at: this.now() });
  }
  async earn(uid: string, amount: number, key: string): Promise<boolean> { return this.lock(async () => { if (!Number.isSafeInteger(amount) || !(amount > 0) || !(await this.store.kvPutIfAbsent(`gm:earn:${key}`, { uid, amount }))) return false; await this.post(uid, 'earn', amount, key); return true; }); }
  async ledger(uid: string): Promise<Ledger[]> { return (await this.store.kvList(`gm:led:${uid}:`)).map((r) => r.value as Ledger).sort((a, b) => b.at - a.at); }
  // ---- V4.3.125 Aşama 3: sunucu kart sicili (sahiplik) ----
  /** Kart sicili: her çevrimiçi kart için tek kayıt (sahip, kaynak, ilk GEN, geçmiş). İstemci beyanı, kayıtlı sahiple çelişirse REDDEDİLİR. */
  private snapFrom(c: any): Listing['snap'] { return { name: c.name, ovr: c.ovr, age: c.age, potential: c.potential, seasonsLeft: c.contract?.seasonsLeft || 1, position: c.position, nationality: c.nationality, gender: c.gender, stars: c.stars, ...(c.upg?.total ? { upg: { total: c.upg.total, pts: c.upg.pts || {} } } : {}) }; }
  private async verifiedCard(uid: string, id: string): Promise<any | undefined> {
    const k = `cardreg:${id}`; const reg = await this.store.kvGet(k);
    if (!reg || reg.owner !== uid || reg.legacy !== false) return undefined;
    if (reg.card && V2.cardPlausible(reg.card)) return reg.card;
    // Migration: only a real system-generated listing is proof; old self-claims never become verified by resale.
    for (const h of [...(reg.hist || [])].reverse()) {
      if (!h.ref) continue;
      const l: Listing | undefined = await this.store.kvGet(`gm:l:${h.ref}`);
      if (l?.system && l.status === 'sold' && l.assetId === id && l.card && V2.cardPlausible(l.card)) {
        await this.store.kvPut(k, { ...reg, card: l.card }); return l.card;
      }
    }
    return undefined;
  }
  private async cardClaim(uid: string, c: any, source: string): Promise<'ok' | 'not_owner' | 'bad_card' | 'claim_limit' | 'unverified_card'> {
    const id = String(c?.id || ''); if (!id) return 'bad_card'; const k = `cardreg:${id}`; const now = this.now();
    const reg = await this.store.kvGet(k);
    if (reg && reg.owner !== uid) return 'not_owner';
    if (this.strictCards) {
      const verified = await this.verifiedCard(uid, id);
      if (!verified) return 'unverified_card';
      if (String(verified.name) !== String(c.name) || String(verified.position) !== String(c.position) || V2.identityOf(verified) !== V2.identityOf(c)) return 'bad_card';
      return 'ok';
    }
    // Isolated legacy unit-test fixtures only; HTTP production always enables strictCards.
    if (reg) return reg.name === String(c.name) && reg.pos === String(c.position) && reg.pid === V2.identityOf(c) && Number(c.ovr) <= Number(reg.ovr0) + CARD_DEV_CAP ? 'ok' : 'bad_card';
    const rec = { owner: uid, src: String(source).slice(0,30), ovr0: Number(c.ovr), name: String(c.name), pos: String(c.position), pid: V2.identityOf(c), at: now, legacy: true, hist: [{ev:'claim',to:uid,at:now}] };
    return await this.store.kvPutIfAbsent(k, rec) ? 'ok' : 'not_owner';
  }
  /** A reviewed existing local card may be approved only by an authorized admin with evidence. */
  async approveCard(uid: string, card: any, reason: string, by: string) {
    return this.lock(async () => {
      if (!await this.store.byId(Number(uid)) || !card?.id || typeof card.id !== 'string' || card.id.length > 160 || !V2.cardPlausible(card) || JSON.stringify(card).length > 12000 || reason.trim().length < 8 || !card.contract) return {ok:false, err:'bad_input'};
      const id = card.id, old = await this.store.kvGet(`cardreg:${id}`);
      if ((old && old.owner !== uid) || await this.store.kvGet(`gm:dead:${id}`) || await this.store.kvGet(`gm:lock:${id}`)) return {ok:false, err:'locked'};
      await this.store.kvPut(`cardreg:${id}`, {owner:uid,src:'admin_review',ovr0:card.ovr,name:card.name,pos:card.position,pid:V2.identityOf(card),at:this.now(),legacy:false,card,hist:[...(old?.hist || []),{ev:'admin_review',to:uid,at:this.now(),by,reason}]});
      this.audit?.({method:'GAME',path:'gm.card.approve',admin:by,reason,before:old,after:{uid,id}}); return {ok:true};
    });
  }
  /** Sahiplik değişimi: gm:own + sicil (geçmişle). Sicil yoksa teslim edilen karttan doğrulanmış kayıt açılır (sunucu teslimi). */
  private async setOwner(assetId: string, owner: string, from: string, ref: string, card?: any): Promise<void> {
    await this.store.kvPut(`gm:own:${assetId}`, { owner, at: this.now(), from }); const k = `cardreg:${assetId}`; const now = this.now();
    await this.store.kvUpdate<any>(k, (c) => { if (c) return { ...c, owner, hist: [...(c.hist || []), { ev: from, to: owner, at: now, ref }].slice(-50) }; if (!card) return undefined; return { owner, src: from, ovr0: Number(card.ovr), name: String(card.name), pos: String(card.position), pid: V2.identityOf(card), at: now, legacy: false, card, hist: [{ ev: from, to: owner, at: now, ref }] }; });
  }
  /** V4.3.125 Aşama 6: hesap silinirken pazar temizliği — aktif ilanlar kapatılır (kilit açılır, en yüksek teklifçiye emanet iade), kullanıcının tuttuğu teklif emanetleri iade edilir (çift iade yok), kişisel pazar kayıtları silinir. */
  async purgeUser(uid: string): Promise<{ listings: number; holds: number }> {
    return this.lock(async () => { let nl = 0, nh = 0;
      for (const l of (await this.all()) as Listing[]) {
        if (l.sellerId === uid && ['checking', 'waiting', 'active', 'review'].includes(l.status)) { if (l.top && l.top.uid !== uid) { const ph = (await this.store.kvGet(`gm:bidhold:${l.top.uid}:${l.id}`)) as { amount: number; done?: string } | undefined; if (ph && !ph.done) { await this.post(l.top.uid, 'release', ph.amount, `acctdel:${l.id}`); await this.store.kvPut(`gm:bidhold:${l.top.uid}:${l.id}`, { amount: ph.amount, done: 'refunded' }); } } l.status = 'cancelled'; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${l.id}`, l); await this.store.kvDel(`gm:lock:${l.assetId}`); nl++; }
        else if (l.top?.uid === uid && l.status === 'active') { l.top = undefined; l.bids = Math.max(0, (l.bids || 1) - 1); await this.store.kvPut(`gm:l:${l.id}`, l); }
      }
      for (const h of await this.store.kvList(`gm:bidhold:${uid}:`)) { const v = h.value as { amount: number; done?: string }; if (v && !v.done) { await this.post(uid, 'release', v.amount, `acctdel:${h.key}`); nh++; } await this.store.kvDel(h.key); }
      for (const pre of [`gm:inb:${uid}:`, `gm:fav:${uid}:`, `gm:mybid:${uid}:`, `gm:led:${uid}:`, `gm:pend:${uid}:`, `gm:rate:${uid}:`, `gm:instday:${uid}:`, `gm:hold:${uid}:`, `gm:ext:${uid}:`]) for (const x of await this.store.kvList(pre)) await this.store.kvDel(x.key);
      await this.store.kvDel(`gm:bal:${uid}`); return { listings: nl, holds: nh }; });
  }
  async cardRecord(assetId: string): Promise<any | undefined> { return this.store.kvGet(`cardreg:${assetId}`); }
  // ---- ilan ----
  async list(uid: string, o: { assetId: string; source: AssetSource | string; snap: Listing['snap']; price: number; inMatch?: boolean; accountCreatedAt?: number; card?: any; kind?: V2.SaleKind; hours?: number; buyNow?: number }): Promise<{ ok: boolean; err?: Err; listing?: Listing }> {
    return this.lock(async () => {
      if (!(await this.levelGate(uid)).ok) return { ok: false, err: 'level_locked' };
      await this.sweep(); // süresi dolan ilanın kilidi açılmış olsun; aynı futbolcu yeni fiyatla yeniden satışa çıkabilsin
      { const c = o.card; if (!c || typeof c !== 'object' || String(c.id) !== o.assetId || String(c.name) !== String(o.snap?.name) || Number(c.ovr) !== Number(o.snap?.ovr) || String(c.position) !== String(o.snap?.position) || JSON.stringify(c).length > 12_000 || (this.strictCards && !V2.cardPlausible(c))) return { ok: false, err: 'bad_card' }; } // teslim edilecek kart ilan özetiyle tutarlı olmalı
      if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      if (!o.assetId || !(o.price > 0) || !Number.isFinite(o.price) || !o.snap) return { ok: false, err: 'bad_input' };
      if (!isValidPrice(o.price)) return { ok: false, err: 'price_step' }; const cf = await this.cfg(); // Aşama 36: serbest fiyat, yalnız geçerli basamak (ondalık/rastgele tutar reddedilir)
      const el = eligibility(o.source); if (el === 'career_bound') return { ok: false, err: 'not_eligible' };
      if (o.inMatch) return { ok: false, err: 'in_match' };
      const now = this.now(); const hk = `gm:rate:${uid}:${Math.floor(now / 3600_000)}`; const n = ((await this.store.kvGet(hk)) ?? 0) as number; if (n >= GM.hourlyListLimit) return { ok: false, err: 'rate_limited' };
      const mine = (await this.mine(uid)).filter((l) => ['checking', 'waiting', 'active'].includes(l.status)); if (mine.length >= GM.maxActivePerUser) return { ok: false, err: 'limit' };
      const kind: V2.SaleKind = o.kind === 'auction' ? 'auction' : 'fixed'; const hours = o.hours === undefined ? cf.defaultHours : Number(o.hours); if (!cf.durations.includes(hours) || hours > cf.maxHours) return { ok: false, err: 'bad_duration' };
      if (await this.store.kvGet(`gm:dead:${o.assetId}`)) return { ok: false, err: 'dead_card' }; { const ck = await this.cardClaim(uid, o.card, String(o.source)); if (ck !== 'ok') return { ok: false, err: ck }; } /* sahiplik: kayıtlı sahip değilse veya kart değerleri sicille çelişiyorsa red */
      if (this.strictCards) { const c = await this.verifiedCard(uid, o.assetId); if (!c) return { ok: false, err: 'unverified_card' }; o = { ...o, card: c, snap: this.snapFrom(c), source: 'normal_transfer' }; }
      let buyNow: number | undefined; if (kind === 'auction' && o.buyNow != null && Number(o.buyNow) !== 0) { buyNow = Number(o.buyNow); if (!Number.isFinite(buyNow) || !isValidPrice(buyNow) || buyNow <= o.price) return { ok: false, err: 'bad_buynow' }; } /* V4.3.68: açık artırmaya isteğe bağlı Hemen Al fiyatı (başlangıç fiyatından yüksek, geçerli basamak) */
      const ref = refValue(o.snap); const price = o.price; if (kind === 'fixed' && cf.bandEnabled && (price < Math.ceil((ref * cf.bandMinPct) / 100) || price > Math.floor((ref * cf.bandMaxPct) / 100))) return { ok: false, err: 'price_out_of_band' };
      if (o.accountCreatedAt && now - o.accountCreatedAt < GM.newAccountMs && price > GM.newAccountMaxPrice) return { ok: false, err: 'risk' };
      const id = `L${now.toString(36)}${Math.floor(this.rnd() * 1e9).toString(36)}${(++this.seq).toString(36)}`; // benzersiz ilan kimliği (aynı ms/aynı rastgele değer olsa bile)
      if (!(await this.store.kvPutIfAbsent(`gm:lock:${o.assetId}`, { listingId: id, uid, at: now }))) return { ok: false, err: 'locked' }; // merkezi sahiplik kilidi: tek satılabilir varlık
      const publishAt = V2.nextSlot(now, cf.publishMin); /* 5 dk yayın döngüsü: yeni ilan anında görünmez; süre yayınla başlar */ const l: Listing = { id, assetId: o.assetId, sellerId: uid, pool: listingPool(uid, id), price, ref, snap: o.snap, status: el === 'review' ? 'review' : 'waiting', kind, hours, pid: V2.identityOf(o.card), startPrice: kind === 'auction' ? price : undefined, buyNow, bids: 0, card: o.card, createdAt: now, publishAt, expiresAt: publishAt + hours * 3600_000 };
      await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(hk, n + 1); return { ok: el !== 'review', err: el === 'review' ? 'under_review' : undefined, listing: l };
    });
  }
  /** Hemen Al fiyatı: ilanda kayıtlıysa o; eski sistem açık artırmalarında başlangıç/0,7 (geçerli basamağa yuvarlı). */
  private buyNowOf(l: Listing): number | undefined { if (l.kind !== 'auction') return undefined; const b = l.buyNow ?? (l.system ? S.nearestValid(Math.round((l.startPrice ?? l.price) / 0.7)).up : undefined); return b && b > (l.startPrice ?? 0) ? b : undefined; }
  private async all(): Promise<Listing[]> { return (await this.store.kvList('gm:l:')).map((r) => r.value as Listing); }
  async mine(uid: string): Promise<any[]> { await this.sweep(); const cf = await this.cfg(); const rows = (await this.all()).filter((l) => l.sellerId === uid).sort((a, b) => b.createdAt - a.createdAt); const bl = new Map<string, any[]>(); for (const l of rows) if (l.kind === 'auction' && (l.bids || 0) > 0) { const lg = (await this.store.kvList(`gm:bidlog:${l.id}:`)).map((x: any) => x.value).filter(Boolean).sort((a: any, b: any) => b.n - a.n).slice(0, 20).map((x: any) => ({ n: x.n, amount: x.amount, at: x.at })); bl.set(l.id, lg); } /* V4.3.79: satıcı teklif geçmişini (kimliksiz) görür */ return rows.map((l) => ({ ...l, bidList: bl.get(l.id), minBid: l.kind === 'auction' && l.status === 'active' ? V2.minNextBid(l.startPrice ?? l.price, l.top?.amount, cf.minBidInc) : undefined, card: l.card ? { portrait: l.card.portrait, stars: l.card.stars, level: l.card.level, attrs: l.card.attrs, skills: l.card.skills, altPositions: l.card.altPositions, foot: l.card.foot, weakFoot: l.card.weakFoot, heightCm: l.card.heightCm, form: l.card.form } : undefined, top: l.top ? { amount: l.top.amount } : undefined })); }
  /** Zaman geçişleri: yayın, süre dolumu (kilit açılır). Yenileme 5 dk anlık görüntüsü dışında veri açmaz (browse snapshot slotuna bağlı). */
  /** V4.3.96: sistem açık artırmasında gerçek oyuncu teklif verince bot belirli aralıkla (20–90 sn) karşı teklif verir; fiyat bot sınırına (piyasa değerinin %90–97'si) gelince vazgeçer, böylece oyuncu piyasa değerinin biraz altında alabilir. Bot önde bitirirse kart sistemde kalır (satış yok, Altın hareketi yok). */
  static botCap(l: Listing): number { let h = 2166136261; for (const c of l.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return Math.round(l.ref * (0.90 + (h % 8) / 100)); }
  static botDelay(l: Listing, n: number): number { let h = 2166136261; for (const c of `${l.id}:${n}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return 20_000 + (h % 71) * 1000; }
  private async botCounter(l0: Listing, cf: GmCfg, now: number): Promise<void> {
    const top0 = l0.top!; if (now < top0.at + GlobalMarket.botDelay(l0, l0.bids || 0)) return;
    const l: Listing | undefined = await this.store.kvGet(`gm:l:${l0.id}`); if (!l || l.status !== 'active' || !l.top || l.top.uid === BOT_UID || l.top.at !== top0.at) return;
    const min = V2.minNextBid(l.startPrice ?? l.price, l.top.amount, cf.minBidInc); const cap = GlobalMarket.botCap(l); if (min > cap) return; /* vazgeçti */
    const extra = Math.floor(((l.bids || 0) * 7 + (l.top.amount % 5)) % 3) * cf.minBidInc; const amt = Math.min(cap, min + extra);
    const prev = l.top; const ph = (await this.store.kvGet(`gm:bidhold:${prev.uid}:${l.id}`)) as { amount: number; done?: string } | undefined;
    if (ph && !ph.done) { await this.post(prev.uid, 'release', ph.amount, `outbid:${l.id}`); await this.store.kvPut(`gm:bidhold:${prev.uid}:${l.id}`, { amount: ph.amount, done: 'refunded' }); }
    l.top = { uid: BOT_UID, amount: amt, at: now }; l.bids = (l.bids || 0) + 1; l.price = amt; await this.store.kvPut(`gm:l:${l.id}`, l); await this.store.kvPut(`gm:bidlog:${l.id}:${now}:${l.bids}`, { n: l.bids, amount: amt, at: now });
  }
  async sweep(): Promise<void> { return this.lock(() => this.sweepUnlocked()); }
  private async sweepUnlocked(): Promise<void> {
    const now = this.now(); const cf = await this.cfg();
    for (const l of await this.all()) {
      let ch = false;
      if (this.strictCards && !l.system && ['checking','waiting','active','review'].includes(l.status) && !(await this.verifiedCard(l.sellerId, l.assetId))) {
        if (l.top && l.top.uid !== BOT_UID) { const h = await this.store.kvGet(`gm:bidhold:${l.top.uid}:${l.id}`); if (h && !h.done) { await this.post(l.top.uid, 'release', h.amount, `verify-cancel:${l.id}`); await this.store.kvPut(`gm:bidhold:${l.top.uid}:${l.id}`, {...h,done:'refunded'}); } }
        l.status = 'cancelled'; l.closedAt = now; await this.store.kvDel(`gm:lock:${l.assetId}`); await this.store.kvPut(`gm:l:${l.id}`,l); continue;
      }
      if (this.strictCards && !l.system && ['checking','waiting','active','review'].includes(l.status)) {
        const card = await this.verifiedCard(l.sellerId, l.assetId);
        if (card) { const snap = this.snapFrom(card); if (JSON.stringify(l.card) !== JSON.stringify(card) || JSON.stringify(l.snap) !== JSON.stringify(snap)) { l.card = card; l.snap = snap; l.ref = refValue(snap); ch = true; } }
      }
      if (!l.card && ['checking', 'waiting', 'active', 'review'].includes(l.status)) { l.status = 'expired'; l.closedAt = now; await this.store.kvDel(`gm:lock:${l.assetId}`); await this.store.kvPut(`gm:l:${l.id}`, l); continue; } /* teslim edilebilir kartı olmayan eski ilan: futbolcu kaybolmasın diye kapanır */
      if (l.status === 'waiting' && now >= l.publishAt) { l.status = 'active'; ch = true; } // yayın slotu geldi: süre bu andan (publishAt) itibaren işler
      if (l.status === 'active' && l.system && l.kind === 'auction' && l.top && l.top.uid !== BOT_UID && now < l.expiresAt) { await this.botCounter(l, cf, now); continue; } /* V4.3.96 */
      if ((l.status === 'active' || l.status === 'waiting') && now >= l.expiresAt) { if (l.kind === 'auction' && l.top) { await this.settleAuction(l, cf); continue; } l.status = 'expired'; l.closedAt = now; await this.store.kvDel(`gm:lock:${l.assetId}`); ch = true; }
      if (ch) await this.store.kvPut(`gm:l:${l.id}`, l);
    }
    await this.publishSystem(cf);
  }
  // V4.3.44: ilan iptali ve fiyat düzenleme YOKTUR. İlan yalnız satılır ya da süresi dolar (sweep kilidi açar).
  // ---- gezinme (alıcı havuzu sunucudan; satıcı kimliği asla dönmez) ----
  /** V4.3.80 (yalnız admin): bir hesabın belirli bir ilanı neden göremediğini açıklar (havuz, arkadaş/klan/aynı cihaz, seviye, durum). */
  async explain(viewer: string, q: string): Promise<{ viewer: string; pool: string; level: unknown; matches: { id: string; name: string; kind: string; status: string; seller: string; sellerPool: string; visible: boolean; reasons: string[] }[] }> {
    await this.sweep(); const cf = await this.cfg(); const now = this.now(); const pool = poolFor(viewer); const lg = await this.levelGate(viewer); const needle = q.trim().toLowerCase();
    const rows = needle ? (await this.all()).filter((l) => l.id === q.trim() || String(l.snap?.name || '').toLowerCase().includes(needle)).slice(0, 8) : [];
    const matches = []; for (const l of rows) { const reasons: string[] = []; if (!lg.ok) reasons.push('level_locked(min ' + (lg as any).minLevel + ')'); if (l.status !== 'active') reasons.push('status=' + l.status + (l.status === 'waiting' ? ' (yayın bekliyor)' : '')); if (l.expiresAt && l.expiresAt <= now) reasons.push('expired'); if (l.publishAt && l.publishAt > now) reasons.push('not_published_yet'); if (String(l.sellerId) === String(viewer)) reasons.push('own_listing'); if (!l.system && poolFor(l.sellerId) === pool) reasons.push('same_pool(' + pool + ')');
      if (!l.system && this.blockedWhy) { const w = await this.blockedWhy(viewer, l.sellerId); if (w) reasons.push(w); } matches.push({ id: l.id, name: String(l.snap?.name || ''), kind: l.kind || 'fixed', status: l.status, seller: l.sellerId, sellerPool: poolFor(l.sellerId), visible: reasons.length === 0, reasons }); }
    void cf; return { viewer, pool, level: lg.ok ? 'ok' : lg, matches }; }
  /** V4.3.84 (yalnız admin): bir kullanıcının koyduğu tüm ilanlar (kart incelemesi). Kimlik/alıcı bilgisi yalnız yönetim panelinde döner. */
  async adminListings(uid: string) { await this.sweep(); const rows = (await this.all()).filter((l) => !l.system && String(l.sellerId) === String(uid)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 100);
    return { user: String(uid), pool: poolFor(uid), total: rows.length, items: rows.map((l) => ({ id: l.id, assetId: l.assetId, status: l.status, kind: l.kind || 'fixed', snap: l.snap, price: l.price, startPrice: l.startPrice, buyNow: l.buyNow, top: l.top?.amount, bids: l.bids || 0, bidders: l.bidders, hours: l.hours, createdAt: l.createdAt, publishAt: l.publishAt, expiresAt: l.expiresAt, closedAt: l.closedAt, buyer: l.buyerId, net: l.net, commission: l.commission })) }; }
  async browse(uid: string, q: V2.BrowseQ & { page?: number; size?: number; tab?: string }) {
    { const g = await this.levelGate(uid); if (!g.ok) return { pool: poolFor(uid), snapshot: 0, total: 0, page: 0, items: [] as any[], locked: true as const, minLevel: g.minLevel, level: g.level }; }
    const v = V2.validateQuery(q); if (!v.ok) return { pool: poolFor(uid), snapshot: 0, total: 0, page: 0, items: [] as any[], invalid: v };
    await this.sweep(); const cf = await this.cfg(); const now = this.now(); const pool = poolFor(uid); const step = cf.publishMin * 60_000; const slot = Math.floor(now / step) * step;
    // V4.3.47: yayın slot sınırında yapılır (sweep waiting→active). Satıcı kendi havuzundaki alıcılara kapalıdır; sistem ilanları herkese açıktır. Kimlik/klan/kod dönmez.
    let rows = (await this.all()).filter((l) => l.status === 'active' && l.sellerId !== uid && (l.system || poolFor(l.sellerId) !== pool));
    if (q.tab === 'auction') rows = rows.filter((l) => l.kind === 'auction'); else if (q.tab === 'sale') rows = rows.filter((l) => (l.kind || 'fixed') === 'fixed');
    if (this.blocked) { const keep: Listing[] = []; for (const l of rows) if (l.system || !(await this.blocked(uid, l.sellerId))) keep.push(l); rows = keep; } /* arkadaş/klan/bağlı hesap ilanını görmez */
    rows = rows.filter((l) => V2.matches(l as any, q, now));
    const hasFilter = !!(q.name || q.minOvr != null || q.maxOvr != null || q.minPrice != null || q.maxPrice != null || q.minAge != null || q.maxAge != null || q.minPot != null || q.maxPot != null || q.pos || q.country || q.minLevel != null || q.maxLevel != null || q.stars != null || q.skill || q.kind || q.maxLeftH != null);
    rows = V2.sortRows(rows as any, q.sort || V2.defaultSort(q.tab, hasFilter)) as Listing[];
    const size = Math.min(50, Math.max(1, q.size || 20)), page = Math.max(0, q.page || 0); const favs = new Set((await this.store.kvList(`gm:fav:${uid}:`)).filter((r) => r.value).map((r) => r.key.split(':').slice(-1)[0]));
    return { pool, snapshot: slot, nextPublishAt: slot + step, minBidInc: cf.minBidInc, total: rows.length, page, items: rows.slice(page * size, page * size + size).map((l) => ({ id: l.id, kind: l.system ? ('system' as const) : ('user' as const), sale: l.kind || 'fixed', price: l.price, ref: l.ref, snap: l.snap, view: this.viewOf(l.card), expiresAt: l.expiresAt, system: !!l.system, bids: l.bids || 0, top: l.top?.amount, buyNow: (() => { const b = this.buyNowOf(l); return b && (!l.top || l.top.amount < b) ? b : undefined; })(), minBid: l.kind === 'auction' ? V2.minNextBid(l.startPrice ?? l.price, l.top?.amount, cf.minBidInc) : undefined, mineTop: l.top?.uid === uid, fav: favs.has(l.id) })) }; // satıcı/klan/kod YOK
  }
  // ---- satın alma: tek atomik adım ----
  async buy(uid: string, id: string, quoted?: number): Promise<{ ok: boolean; err?: Err; assetId?: string; paid?: number }> {
    return this.lock(async () => {
      if (!(await this.levelGate(uid)).ok) return { ok: false, err: 'level_locked' };
      if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      await this.sweep(); const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (!l) return { ok: false, err: 'not_found' }; if (l.status !== 'active') return { ok: false, err: 'not_active' };
      const bnv = this.buyNowOf(l); const bn = bnv && (!l.top || l.top.amount < bnv) ? bnv : 0; if (l.kind === 'auction' && !bn) return { ok: false, err: 'is_auction' }; const P = bn || l.price; /* V4.3.68: açık artırmada Hemen Al */ if (l.sellerId === uid) return { ok: false, err: 'own_listing' }; if (!l.system && poolFor(uid) === poolFor(l.sellerId)) return { ok: false, err: 'wrong_pool' }; if (quoted != null && quoted !== P) return { ok: false, err: 'bad_input' };
      if (!l.system && (await this.related(uid, l.sellerId))) return { ok: false, err: 'risk' }; if (!l.system && this.blocked && (await this.blocked(uid, l.sellerId))) return { ok: false, err: 'relation_block' }; const cf = await this.cfg();
      const selfHold = bn && l.top?.uid === uid ? (((await this.store.kvGet(`gm:bidhold:${uid}:${id}`)) as { amount: number; done?: string } | undefined) ?? { amount: 0, done: 'x' }) : { amount: 0, done: 'x' }; const selfAmt = selfHold.done ? 0 : selfHold.amount;
      if (!(await this.topUp(uid, P - selfAmt))) return { ok: false, err: 'no_funds', have: await spendableGold(this.store, uid), need: P - selfAmt };
      if (!(await this.store.kvPutIfAbsent(`gm:sold:${id}`, { buyer: uid, at: this.now() }))) return { ok: false, err: 'already' };
      if (bn && l.top) { const ph = (await this.store.kvGet(`gm:bidhold:${l.top.uid}:${id}`)) as { amount: number; done?: string } | undefined; if (ph && !ph.done) { await this.post(l.top.uid, 'release', ph.amount, `buynow:${id}`); await this.store.kvPut(`gm:bidhold:${l.top.uid}:${id}`, { amount: ph.amount, done: 'refunded' }); } } /* mevcut en yüksek teklif sahibine emanet tam iade */
      l.price = P; const com = this.comOf(P, cf), net = P - com; await this.post(uid, 'purchase', -P, id); if (l.system) { /* sistem satıcısı: bedel ekonomiden çıkar (Altın gideri), satıcıya ödeme/komisyon yok */ } else if (cf.hold24h) { await this.store.kvPut(`gm:pend:${l.sellerId}:${id}`, { amount: net, ref: id, at: this.now() + cf.holdHours * 3600_000 }); } else await this.post(l.sellerId, 'sale', net, id); if (!l.system) await this.store.kvPut(`gm:com:${id}`, { amount: com, at: this.now() });
      l.status = 'sold'; l.buyerId = uid; l.net = net; l.commission = com; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.setOwner(l.assetId, uid, 'global', id, l.card); await this.deliver(l, uid); await this.store.kvDel(`gm:lock:${l.assetId}`);
      await this.store.kvPut(`gm:hist:${this.now()}:${id}`, { pos: l.snap.position, ovr: l.snap.ovr, age: l.snap.age, price: P, at: this.now(), flagged: false }); // fiyat modeli için doğrulanmış satış
      if (!l.system) await this.store.kvPut(`gm:rel:${[uid, l.sellerId].sort().join('|')}:${this.now()}`, { at: this.now() }); return { ok: true, assetId: l.assetId, paid: P, left: await spendableGold(this.store, uid) };
    });
  }
  // ---- V4.0.3: teklif/açık artırma/ön anlaşma için rezerv ve dış satış (TransferDeals kullanır) ----
  /** Rezerv: bakiyeden düşer (yetersizse yazılmaz). Aynı ref ikinci kez düşmez. */
  async holdFunds(uid: string, amount: number, ref: string): Promise<boolean> { return this.lock(async () => { if (!(amount > 0) || !Number.isSafeInteger(Math.round(amount))) return false; const old = await this.store.kvGet(`gm:hold:${uid}:${ref}`); if (old && old.done !== 'released') return !old.done && old.amount === amount; /* iade edilmiş rezerv aynı anahtarla yeniden kurulabilir (teklif değişikliği); harcanmış rezerv kurulamaz */ if (old) await this.store.kvPut(`gm:hold:${uid}:${ref}`, { amount, at: this.now() }); else if (!(await this.store.kvPutIfAbsent(`gm:hold:${uid}:${ref}`, { amount, at: this.now() }))) return false; if (!(await this.topUp(uid, amount))) { await this.store.kvDel(`gm:hold:${uid}:${ref}`); return false; } await this.post(uid, 'hold', -amount, ref); return true; }); }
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
      if (this.strictCards) {
        if (l.system || l.kind === 'auction' || l.expiresAt <= this.now() || !(await this.verifiedCard(l.sellerId, l.assetId))) return {ok:false,err:'not_active'};
        if (!Number.isSafeInteger(price) || price <= 0 || !/^\d+$/.test(buyer) || poolFor(buyer) === poolFor(l.sellerId) || (await this.related(buyer,l.sellerId)) || (this.blocked && await this.blocked(buyer,l.sellerId))) return {ok:false,err:'risk'};
      }
      if (!(await this.store.kvPutIfAbsent(`gm:sold:${id}`, { buyer, at: this.now() }))) return { ok: false, err: 'already' };
      const cf2 = await this.cfg(); const com = this.comOf(price, cf2), net = price - com; l.status = 'sold'; l.buyerId = buyer; l.net = net; l.commission = com; l.price = price; l.closedAt = this.now(); await this.store.kvPut(`gm:l:${id}`, l); await this.store.kvPut(`gm:com:${id}`, { amount: com, at: this.now() });
      await this.setOwner(l.assetId, buyer, 'deal', id, l.card); await this.deliver(l, buyer); await this.store.kvDel(`gm:lock:${l.assetId}`); await this.store.kvPut(`gm:hist:${this.now()}:${id}`, { pos: l.snap.position, ovr: l.snap.ovr, age: l.snap.age, price, at: this.now(), flagged: false }); return { ok: true, listing: l, net, commission: com };
    });
  }
  /** Satış tamamlanınca TEK kayıtla: alıcıya kart teslimi + satıcıdan kaldırma emri (istemci kayıtları bu kutudan uygular; ack ile kapanır). */
  private async deliver(l: Listing, buyer: string) { const at = this.now(); await this.store.kvPut(`gm:inb:${buyer}:${l.id}`, { kind: 'receive', listingId: l.id, assetId: l.assetId, card: l.card, price: l.price, at }); await this.store.kvPut(`gm:inb:${l.sellerId}:${l.id}`, { kind: 'remove', listingId: l.id, assetId: l.assetId, at }); }
  async inbox(uid: string): Promise<{ receive: { id: string; assetId: string; card: any; price?: number; at?: number }[]; remove: { id: string; assetId: string }[]; gold: { id: string; amount: number }[] }> { await this.lock(() => this.sweepGold(uid)); const rows = (await this.store.kvList(`gm:inb:${uid}:`)).map((r) => r.value as any); return { receive: rows.filter((x) => x.kind === 'receive').map((x) => ({ id: x.listingId, assetId: x.assetId, card: x.card, price: x.price, at: x.at })), /* V4.3.85: alış fiyatı istemcide gösterilir */ remove: rows.filter((x) => x.kind === 'remove').map((x) => ({ id: x.listingId, assetId: x.assetId })), gold: rows.filter((x) => x.kind === 'gold').map((x) => ({ id: x.listingId, amount: x.amount })) }; }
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
  // ---------------------------------------------------------------- V4.3.47: sistem ilanları (açıkça "Sistem" etiketli, sahte teklif yok)
  /** Her yayın slotunda hedef sayıya tamamlar. Slot başına bir kez (idempotent). Satış bedeli ekonomiden çıkar (Altın gideri). */
  private async publishSystem(cf: GmCfg): Promise<void> {
    if (!this.systemListings || cf.sysTarget <= 0 || !(await this.enabled())) return; const now = this.now(); const slot = Math.floor(now / (cf.publishMin * 60_000)); if (!(await this.store.kvPutIfAbsent(`gm:sys:slot:${slot}`, { at: now }))) return;
    const live = (await this.all()).filter((l) => l.system && (l.status === 'active' || l.status === 'waiting')); let need = cf.sysTarget - live.length; const liveTop = live.filter((l) => Number(l.snap?.ovr) >= 90); const dist = (au: boolean) => new Set(liveTop.filter((l) => (l.kind === 'auction') === au).map((l) => l.pid || l.assetId)).size; const topQ: boolean[] = [...Array(Math.max(0, SYS_TOP_FIXED - dist(false))).fill(false), ...Array(Math.max(0, SYS_TOP_AUCTION - dist(true))).fill(true)]; const topNeed = topQ.length; /* hem Satılık hem Açık Artırma sekmesinde 90+ bulunur */ const posCnt = (x: string) => new Set(live.filter((l) => l.snap?.position === x).map((l) => l.pid || l.assetId)).size; const posQ: string[] = []; for (const x of TOP_POS) for (let i = posCnt(x); i < SYS_POS_MIN; i++) posQ.push(x); /* V4.3.73: her mevkide en az SYS_POS_MIN farklı sistem futbolcusu (mevki filtresi boş kalmaz) */ if (need <= 0 && topNeed <= 0 && posQ.length <= 0) return; if (need < topNeed + posQ.length) need = topNeed + posQ.length;
    const rng = S.createRng(`gmsys:${slot}`); const slotAt = slot * cf.publishMin * 60_000; let made = 0; const topUsed: string[] = [];
    while (need > 0 && made < SYS_SLOT_MAX) {
      const forceTop = topQ.length > 0; const topAuc = forceTop ? topQ.shift() : undefined; /* V4.3.62: pazarda her zaman en az SYS_TOP_MIN farklı 90-99 GEN futbolcu bulunur */ const ovr = forceTop ? (() => { const tot = TOP_OVR_W.reduce((a, b) => a + b, 0); let a = rng.next() * tot, i = 0; while (i < 9 && a >= TOP_OVR_W[i]) { a -= TOP_OVR_W[i]; i++; } return 90 + i; })() : V2.pickOvr(cf.sysDist, rng.next(), rng.next()); const gender = rng.next() < 0.5 ? 'M' : 'F'; const topPos = forceTop ? (() => { const cnt = (x: string) => liveTop.filter((l) => l.snap?.position === x).length + topUsed.filter((y) => y === x).length; const m = Math.min(...TOP_POS.map(cnt)); const c = TOP_POS.filter((x) => cnt(x) === m); const pick = c[Math.floor(rng.next() * c.length)]; topUsed.push(pick); return pick; })() : (!forceTop && posQ.length > 0 ? posQ.shift() : undefined); const base: any = S.generatePlayer(rng.fork(`p${made}`), { gender: gender as any, ...(topPos ? { position: topPos as any } : {}), ovr, index: 800000 + slot * 100 + made }); const copies = 1; /* V4.3.65: her ilan ayrı futbolcu (aynı kişi arka arkaya görünmez) */
      for (let k = 0; k < copies; k++) {
        const cid = `SYS-${slot.toString(36)}-${made}-${k}`; const card = { ...base, id: cid, _src: 'normal_transfer' }; delete (card as any).pid; (card as any).pid = V2.identityOf(base);
        const snap = { name: card.name, ovr: card.ovr, age: card.age, potential: card.potential, seasonsLeft: card.contract?.seasonsLeft ?? 2, position: card.position, nationality: card.nationality, gender: card.gender, stars: card.stars } as any; const ref = refValue(snap); const price = V2.sysPrice(ref, rng.next());
        const id = `LS${slot.toString(36)}${made}${k}`; const hours = cf.durations[Math.floor(rng.next() * cf.durations.length)] || cf.defaultHours; const auc = topAuc !== undefined ? topAuc : made % 3 === 2; /* her üçüncü sistem futbolcusu açık artırmaya çıkar (sahte teklif yok) */ const l: Listing = { id, assetId: cid, sellerId: V2.SYSTEM_SELLER, pool: 'A', price: auc ? Math.max(1000, Math.round(price * 0.7 / 1000) * 1000) : price, ref, snap, status: 'active', kind: auc ? 'auction' : 'fixed', startPrice: auc ? Math.max(1000, Math.round(price * 0.7 / 1000) * 1000) : undefined, buyNow: auc && price > Math.max(1000, Math.round(price * 0.7 / 1000) * 1000) ? price : undefined, hours, system: true, pid: card.pid, bids: 0, card, createdAt: slotAt, publishAt: slotAt, expiresAt: slotAt + hours * 3600_000 };
        if (!(await this.store.kvPutIfAbsent(`gm:l:${id}`, l))) continue; await this.store.kvPut(`gm:lock:${cid}`, { listingId: id, uid: V2.SYSTEM_SELLER, at: now }); need--; }
      made++; }
  }
  /** Süresi dolan müzayede: en yüksek geçerli teklif sahibi kartı alır, satıcı komisyon sonrası net kazanır; tek atomik adım; geçmişe yazılır. Teklif yoksa kilit açılır. */
  private async settleAuction(l: Listing, cf: GmCfg): Promise<void> {
    const now = this.now(); const top = l.top!; if (top.uid === BOT_UID) { l.status = 'expired'; l.closedAt = now; await this.store.kvPut(`gm:l:${l.id}`, l); await this.store.kvDel(`gm:lock:${l.assetId}`); return; } /* bot önde bitirdi: sistem kazandı, kart satılmadı */
    if (!(await this.store.kvPutIfAbsent(`gm:sold:${l.id}`, { buyer: top.uid, at: now }))) return;
    const com = this.comOf(top.amount, cf), net = top.amount - com; if (!l.system) { if (cf.hold24h) await this.store.kvPut(`gm:pend:${l.sellerId}:${l.id}`, { amount: net, ref: l.id, at: now + cf.holdHours * 3600_000 }); else await this.post(l.sellerId, 'sale', net, l.id); }
    await this.store.kvPut(`gm:bidhold:${top.uid}:${l.id}`, { amount: top.amount, done: 'captured' }); await this.store.kvPut(`gm:com:${l.id}`, { amount: com, at: now });
    l.status = 'sold'; l.buyerId = top.uid; l.price = top.amount; l.net = net; l.commission = com; l.closedAt = now; await this.store.kvPut(`gm:l:${l.id}`, l); await this.setOwner(l.assetId, top.uid, 'auction', l.id, l.card); await this.deliver(l, top.uid); await this.store.kvDel(`gm:lock:${l.assetId}`);
    await this.store.kvPut(`gm:hist:${now}:${l.id}`, { pos: l.snap.position, ovr: l.snap.ovr, age: l.snap.age, price: top.amount, at: now, flagged: false }); await this.store.kvPut(`gm:rel:${[top.uid, l.sellerId].sort().join('|')}:${now}`, { at: now });
  }
  /** Açık artırma teklifi. Alıcının Altın'ı emanete alınır; geçilen önceki en yüksek teklif sahibine tamamı anında iade edilir. Teklif otomatik gönderilmez: yalnız bu çağrı açık onaydır. */
  async bid(uid: string, id: string, amount: number): Promise<{ ok: boolean; err?: Err; min?: number; top?: number; reserved?: number }> {
    return this.lock(async () => {
      if (!(await this.levelGate(uid)).ok) return { ok: false, err: 'level_locked' }; if (!(await this.enabled())) return { ok: false, err: 'disabled' };
      await this.sweep(); const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (!l) return { ok: false, err: 'not_found' }; if (l.kind !== 'auction') return { ok: false, err: 'not_auction' }; if (l.status !== 'active') return { ok: false, err: 'not_active' };
      if (l.sellerId === uid) return { ok: false, err: 'own_listing' }; if (poolFor(uid) === poolFor(l.sellerId) && !l.system) return { ok: false, err: 'wrong_pool' }; if (!l.system && ((await this.related(uid, l.sellerId)) || (this.blocked && (await this.blocked(uid, l.sellerId))))) return { ok: false, err: 'relation_block' };
      const cf = await this.cfg(); const chk = V2.bidCheck({ start: l.startPrice ?? l.price, top: l.top?.amount, inc: cf.minBidInc, amount: Math.round(amount), selfTop: l.top?.uid === uid }); if (!chk.ok) return { ok: false, err: chk.err, min: chk.min, top: l.top?.amount };
      const amt = Math.round(amount); const hk = `gm:bidhold:${uid}:${id}`; const held = ((await this.store.kvGet(hk)) as { amount: number; done?: string } | undefined); const heldAmt = held && !held.done ? held.amount : 0; const need = amt - heldAmt;
      if (l.top?.uid === uid && amt <= l.top.amount) return { ok: false, err: 'self_top', min: V2.minNextBid(l.startPrice ?? l.price, l.top?.amount, cf.minBidInc) };
      if (need > 0 && !(await this.topUp(uid, need))) return { ok: false, err: 'no_funds', have: await spendableGold(this.store, uid), need };
      if (need > 0) await this.post(uid, 'bid', -need, `bid:${id}`); await this.store.kvPut(hk, { amount: amt, at: this.now() });
      const prev = l.top; if (prev && prev.uid !== uid) { const ph = (await this.store.kvGet(`gm:bidhold:${prev.uid}:${id}`)) as { amount: number; done?: string } | undefined; if (ph && !ph.done) { await this.post(prev.uid, 'release', ph.amount, `outbid:${id}`); await this.store.kvPut(`gm:bidhold:${prev.uid}:${id}`, { amount: ph.amount, done: 'refunded' }); } } // geçilen teklif sahibine anında tam iade
      if (!held) l.bidders = (l.bidders || 0) + 1; /* V4.3.79: farklı teklif veren sayısı (kimlik yok) */ l.top = { uid, amount: amt, at: this.now() }; l.bids = (l.bids || 0) + 1; l.price = amt; await this.store.kvPut(`gm:l:${id}`, l);
      await this.store.kvPut(`gm:mybid:${uid}:${id}`, { id, last: amt, at: this.now() }); await this.store.kvPut(`gm:bidlog:${id}:${this.now()}:${l.bids}`, { n: l.bids, amount: amt, at: this.now() }); // geçmişte kimlik yok
      return { ok: true, top: amt, min: V2.minNextBid(l.startPrice ?? l.price, amt, cf.minBidInc), reserved: amt, left: await spendableGold(this.store, uid) };
    });
  }
  /** Tekliflerim: kullanıcının girdiği müzayedeler; durum sunucudan hesaplanır. */
  async myBids(uid: string) {
    await this.sweep(); const cf = await this.cfg(); const out: any[] = [];
    for (const r of await this.store.kvList(`gm:mybid:${uid}:`)) { const m = r.value as { id: string; last: number }; const l: Listing | undefined = await this.store.kvGet(`gm:l:${m.id}`); if (!l) continue;
      const h = (await this.store.kvGet(`gm:bidhold:${uid}:${m.id}`)) as { amount: number; done?: string } | undefined; const lead = l.top?.uid === uid; const st = l.status === 'active' ? (lead ? 'leading' : 'outbid') : l.status === 'sold' ? (l.buyerId === uid ? 'won' : 'lost') : l.status === 'expired' ? 'expired' : 'lost';
      out.push({ id: l.id, buyNow: l.status === 'active' ? (() => { const b = this.buyNowOf(l); return b && (!l.top || l.top.amount < b) ? b : undefined; })() : undefined, status: st, last: m.last, top: l.top?.amount ?? l.price, bids: l.bids || 0, expiresAt: l.expiresAt, reserved: h && !h.done ? h.amount : 0, minNext: V2.minNextBid(l.startPrice ?? l.price, l.top?.amount, cf.minBidInc), snap: l.snap, view: this.viewOf(l.card) }); }
    return out.sort((a, b) => a.expiresAt - b.expiresAt);
  }
  /** Rakibe yansıyan kart görünümü: kimlik/satıcı yok; kartın ön/arka yüzü için gerçek mevcut veriler. */
  viewOf(c: any) { return c ? { portrait: c.portrait, stars: c.stars, level: c.level, attrs: c.attrs, skills: c.skills, altPositions: c.altPositions, foot: c.foot, weakFoot: c.weakFoot, heightCm: c.heightCm, form: c.form } : undefined; }
  // ---------------------------------------------------------------- Hemen Sat
  private async dayCapUsed(uid: string): Promise<number> { return ((await this.store.kvGet(`gm:instday:${uid}:${Math.floor(this.now() / 86400_000)}`)) as number | undefined) ?? 0; }
  async instantQuote(uid: string, o: { assetId: string; source: AssetSource | string; snap: Listing['snap']; card?: any; inMatch?: boolean }): Promise<{ ok: boolean; err?: Err; value?: number; ref?: number; capLeft?: number }> {
    if (!(await this.levelGate(uid)).ok) return { ok: false, err: 'level_locked' }; const c = o.card; if (!c || typeof c !== 'object' || String(c.id) !== o.assetId || String(c.name) !== String(o.snap?.name) || Number(c.ovr) !== Number(o.snap?.ovr) || JSON.stringify(c).length > 12_000 || (this.strictCards && !V2.cardPlausible(c))) return { ok: false, err: 'bad_card' };
    if (eligibility(o.source) === 'career_bound' || eligibility(o.source) === 'review') return { ok: false, err: 'not_eligible' }; if (o.inMatch) return { ok: false, err: 'in_match' };
    await this.sweep(); if (await this.store.kvGet(`gm:lock:${o.assetId}`)) return { ok: false, err: 'locked' }; if (await this.store.kvGet(`gm:dead:${o.assetId}`)) return { ok: false, err: 'dead_card' };
    if (this.strictCards) { const ck = await this.cardClaim(uid, c, String(o.source)); if (ck !== 'ok') return {ok:false,err:ck}; const v = await this.verifiedCard(uid, o.assetId); if (!v) return {ok:false,err:'unverified_card'}; o = {...o,card:v,snap:this.snapFrom(v)}; } const cf = await this.cfg(); const st = await this.valueAnalysis({ pos: o.snap.position, ovr: o.snap.ovr, age: o.snap.age }); /* V4.3.87: yalnız benzer (aynı mevki, GEN ±3, yaş ±4) satışların medyanı; önceden mevkideki TÜM satışların ortalaması 79 GEN'i 90+ satışlarla şişiriyordu */ const v = V2.instantValue(o.snap, o.card, st.enough && st.value ? st.value : null, cf.instant); const used = await this.dayCapUsed(uid); return { ok: true, value: v.value, ref: v.ref, capLeft: Math.max(0, cf.instant.dailyCap - used) };
  }
  /** Kart sahipliği sunucuda kapanır (gm:dead): aynı kart ikinci kez satılamaz/listelenemez → Altın kopyalanamaz. Günlük sistem alım sınırı vardır. */
  async instantSell(uid: string, o: { assetId: string; source: AssetSource | string; snap: Listing['snap']; card?: any; inMatch?: boolean; quoted?: number }): Promise<{ ok: boolean; err?: Err; paid?: number }> {
    return this.lock(async () => {
      const q = await this.instantQuote(uid, o); if (!q.ok) return { ok: false, err: q.err }; if (o.quoted != null && o.quoted !== q.value) return { ok: false, err: 'bad_input' };
      { const ck = await this.cardClaim(uid, o.card, String(o.source)); if (ck !== 'ok') return { ok: false, err: ck }; } /* hızlı satış da sahiplik denetimli */
      const cf = await this.cfg(); const used = await this.dayCapUsed(uid); if (used + q.value! > cf.instant.dailyCap) return { ok: false, err: 'daily_cap' };
      if (!(await this.store.kvPutIfAbsent(`gm:dead:${o.assetId}`, { uid, at: this.now(), value: q.value }))) return { ok: false, err: 'dead_card' };
      await this.store.kvPut(`gm:instday:${uid}:${Math.floor(this.now() / 86400_000)}`, used + q.value!); await this.post(uid, 'instant', q.value!, `inst:${o.assetId}`);
      await this.setOwner(o.assetId, V2.SYSTEM_SELLER, 'instant', `inst-${o.assetId}`, o.card); await this.store.kvPut(`gm:inb:${uid}:inst-${o.assetId}`, { kind: 'remove', listingId: `inst-${o.assetId}`, assetId: o.assetId, at: this.now() });
      return { ok: true, paid: q.value };
    });
  }
  /** V4.3.47: favori ilanlar (yalnız hâlâ yayında olanlar; satıcı bilgisi dönmez). */
  async favItems(uid: string) { await this.sweep(); const ids = (await this.store.kvList(`gm:fav:${uid}:`)).filter((r) => r.value).map((r) => r.key.split(':').slice(-1)[0]); const out: any[] = []; for (const id of ids) { const l: Listing | undefined = await this.store.kvGet(`gm:l:${id}`); if (l && l.status === 'active' && l.sellerId !== uid) out.push({ id: l.id, price: l.price, ref: l.ref, snap: l.snap, view: l.card ? { portrait: l.card.portrait, stars: l.card.stars, level: l.card.level } : undefined, expiresAt: l.expiresAt, kind: 'user' as const }); } return { items: out, ids }; }
  async fav(uid: string, id: string, on: boolean) { await this.store.kvPut(`gm:fav:${uid}:${id}`, on ? { at: this.now() } : null); }
}
export { POOLS };
