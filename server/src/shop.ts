import { createHash } from 'node:crypto';
// 42/64 Mağaza servisi: ürün fiyatı/kullanımı sunucuda doğrulanır; her işlem benzersiz tx ID ile TEK KEZ uygulanır.
// Kullanım iki aşamalıdır (use → confirm | cancel): istemcide etki uygulanamazsa cancel ürünü geri verir ("başarısız kullanım tüketmez").
// Google Play Billing: gerçek anahtar yoksa doğrulayıcı YOKTUR → satın alma kapalı (billing_not_configured). Doğrulayıcı enjekte edilince
// doğrulama → elmas hakkı (grant) → onay (acknowledge) → tüketim (consume) → iade (revoke) → geri yükleme (restore) akışı çalışır.
import * as S from '@fi/shared';
import type { Store } from './store';

type Err = { error: string };
const mask = (t: string) => (t.length > 14 ? `${t.slice(0, 6)}…${t.slice(-4)}` : '••••');
type Inv = Record<string, number>;
interface Tx { id: string; type: 'buy' | 'use' | 'pack'; product: string; price?: number; status: 'done' | 'pending' | 'cancelled'; t: number }
interface Shop { inv: Inv; tx: Record<string, Tx>; spent: number; order: string[]; seeded: boolean; hn: number; off: { day: number; n: number } }
export interface HistEntry { n: number; t: number; tx?: string; ty: 'buy' | 'use' | 'pack' | 'cancel' | 'migrate' | 'offline'; product: string; price?: number; target?: string; before?: number; after?: number; effect?: string; verified: boolean }
const HPAGE = 50; const SEED_CAP = 20;
export interface PlayVerdict { valid: boolean; state: 'purchased' | 'pending' | 'canceled' | 'refunded'; /** Play kaydındaki ayrıntılar (varsa) */ acct?: string; test?: boolean; qty?: number; orderId?: string; sku?: string; consumed?: boolean }
/** Play satın almasını oyun hesabına bağlayan özet (Play'e hesap kimliği açık gönderilmez). */
export const acctHash = (uid: number) => createHash('sha256').update(`fi-acct:${uid}`).digest('hex');
export type SecFn = (e: import('./adminOps').SecIn) => Promise<unknown>;
/** Play'in geçerli dediği bir satın almada bile sunucunun aradığı eşleşmeler. Boş = sorun yok. */
export async function verdictIssue(v: PlayVerdict, uid: number, sku: string, testOk?: (uid: number) => Promise<boolean>): Promise<{ code: string; why: string; risk: 'medium' | 'high' } | null> {
  if (v.sku && v.sku !== sku) return { code: 'product_mismatch', why: 'Ödeme kaydındaki ürün, istenen üründen farklı', risk: 'high' };
  if (v.acct && v.acct !== acctHash(uid)) return { code: 'account_mismatch', why: 'Ödeme başka bir oyun hesabına ait', risk: 'medium' };
  if (v.consumed) return { code: 'already_consumed', why: 'Bu ödeme kaydı daha önce kullanılmış', risk: 'high' };
  if (v.test && !(await testOk?.(uid))) return { code: 'test_purchase', why: 'Google Play test ödemesi; hesabın test yetkisi yok', risk: 'medium' }; return null;
}
export interface PlayVerifier { verify(sku: string, token: string): Promise<PlayVerdict>; acknowledge(token: string, sku?: string): Promise<void>; consume(token: string, sku?: string): Promise<void>; /** iade/iptal edilen satın almaların jetonları */ voided?(since: number): Promise<string[]> }
interface Purchase { token: string; uid: number; sku: string; orderId: string; diamonds: number; state: 'granted' | 'acknowledged' | 'consumed' | 'refunded'; grantId: string; t: number }
interface Grant { id: string; diamonds: number; claimed: boolean; reason: string; t: number; claimedAt?: number }

export class ShopService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private cfg: () => Promise<S.DiscCfg>, private now: () => number = Date.now, private verifier?: PlayVerifier) {}
  /** app.ts bağlar: güvenlik kaydı, sunucu elmas bakiyesi, test yetkisi. */
  sec?: SecFn; credited?: (uid: number, key: string, amount: number) => Promise<void>; testOk?: (uid: number) => Promise<boolean>;
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('shop', f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; } /* V4.3.125: süreçler arası kilit */
  private async load(uid: number): Promise<Shop> {
    const cur = (await this.store.kvGet(`shop:${uid}`)) as Shop | undefined; if (cur) return cur;
    // Tek seferlik güvenli migration: sunucuda hesap envanteri yokken eski (doğrulanmamış) istemci yedeği ürün başına SEED_CAP ile alınır ve
    // 'migrate' kaydıyla işaretlenir. Sonraki yedekler envanteri ARTIRMAZ (sahte/şişirilmiş eski ürün hesaba taşınamaz).
    const bak = (await this.store.kvGet(`discbak:${uid}`)) as any; const inv: Inv = {}; const s: Shop = { inv, tx: {}, spent: 0, order: [], seeded: !!bak, hn: 0, off: { day: 0, n: 0 } };
    for (const k of Object.keys(S.DISC_PRODUCTS)) { const v = bak?.inv?.[k]; if (Number.isInteger(v) && v > 0) { inv[k] = Math.min(v, SEED_CAP); await this.hist(uid, s, { ty: 'migrate', product: k, after: inv[k], effect: 'seed', verified: false }); } }
    return s;
  }
  /** Kalıcı, sayfalı işlem geçmişi (80 kayıt sınırı yok): 50'lik sayfalar halinde saklanır. */
  private async hist(uid: number, s: Shop, e: Omit<HistEntry, 'n' | 't'>) { const n = ++s.hn, key = `shophist:${uid}:${Math.floor((n - 1) / HPAGE)}`; const pg = ((await this.store.kvGet(key)) || []) as HistEntry[]; pg.push({ n, t: this.now(), ...e }); await this.store.kvPut(key, pg); }
  async history(uid: number, o: { before?: number; limit?: number } = {}): Promise<{ items: HistEntry[]; next: number | null; total: number }> {
    const s = await this.load(uid), lim = Math.max(1, Math.min(100, o.limit || 30)); let top = Math.min(o.before ? o.before - 1 : s.hn, s.hn); const items: HistEntry[] = [];
    while (top >= 1 && items.length < lim) { const pg = ((await this.store.kvGet(`shophist:${uid}:${Math.floor((top - 1) / HPAGE)}`)) || []) as HistEntry[]; const e = pg.find((x) => x.n === top); if (e) items.push(e); top--; }
    return { items, next: top >= 1 ? top + 1 : null, total: s.hn };
  }
  async adLog(uid: number) { return (((await this.store.kvGet(`disc:${uid}`)) as any)?.log || []) as any[]; }
  /** Çevrimdışı alımlar bağlanınca kendi ID'leriyle (tek kez) sunucuya işlenir; günlük üst sınır, geçmişte doğrulanmamış etiketi. Elmas yerel olduğundan doğrulanamaz. */
  async syncOffline(uid: number, list: { tx: string; product: string; price?: number }[]): Promise<{ ok: true; applied: number; skipped: number } | Err> {
    return this.lock(async () => {
      const s = await this.load(uid), day = S.istDay(this.now()); if (s.off.day !== day) s.off = { day, n: 0 }; let applied = 0, skipped = 0;
      for (const o of list.slice(0, 40)) { if (!this.known(o.product) || s.tx[o.tx] || s.off.n >= 40) { skipped++; continue; } const unit = (await this.cfg()).prices[o.product]; await this.notePrice(o.product, unit); if (o.price !== undefined && o.price !== unit && !(await this.oldPrice(o.product, o.price))) { await this.sec?.({ uid, kind: 'price_manip', op: 'Çevrimdışı mağaza alımı', product: o.product, server: unit, client: o.price, diff: o.price - unit, tx: o.tx, dk: String(o.price), src: 'Mağaza (çevrimdışı)', reason: 'Çevrimdışı alım, sunucunun hiç uygulamadığı bir fiyatla bildirildi', risk: o.price < unit ? 'high' : 'low', result: 'blocked' }); skipped++; continue; } s.off.n++; s.inv[o.product] = (s.inv[o.product] || 0) + 1; s.tx[o.tx] = { id: o.tx, type: 'buy', product: o.product, price: o.price || 0, status: 'done', t: this.now() }; s.order.push(o.tx); await this.hist(uid, s, { ty: 'offline', tx: o.tx, product: o.product, price: o.price, verified: false }); applied++; }
      await this.save(uid, s); return { ok: true, applied, skipped };
    });
  }
  private async save(uid: number, s: Shop) { while (s.order.length > 400) delete s.tx[s.order.shift()!]; await this.store.kvPut(`shop:${uid}`, s); }
  private known = (p: string): p is S.ProductId => Object.prototype.hasOwnProperty.call(S.DISC_PRODUCTS, p);
  async catalog() { const c = await this.cfg(); return { products: (Object.keys(S.DISC_PRODUCTS) as S.ProductId[]).map((id) => ({ id, price: c.prices[id], enabled: c.enabled[id], cat: S.DISC_PRODUCTS[id].cat, target: S.DISC_PRODUCTS[id].target })), skus: await this.skus() }; }
  async me(uid: number) { const s = await this.load(uid); return { inv: s.inv, spent: s.spent }; }
  private async replay(s: Shop, id: string, type: Tx['type'], product: string): Promise<{ ok: true; replay: true; tx: Tx } | Err | null> { const t = s.tx[id]; if (!t) return null; if (t.type !== type || t.product !== product) return { error: 'tx_conflict' }; return { ok: true, replay: true, tx: t }; }
  /** Satın alma: fiyatı SUNUCU belirler; istemcinin bildirdiği fiyat farklıysa reddedilir. Aynı tx ID ikinci kez stok/harcama eklemez. */
  async buy(uid: number, txId: string, product: string, claimedPrice?: number, qty = 1): Promise<{ ok: true; price: number; inv: Inv; replay?: boolean } | (Err & { price?: number; total?: number })> {
    return this.lock(async () => {
      if (!this.known(product)) return { error: 'unknown_product' }; const c = await this.cfg(), s = await this.load(uid), r = await this.replay(s, txId, 'buy', product); if (r) return 'error' in r ? r : { ok: true, price: r.tx.price!, inv: s.inv, replay: true };
      if (!c.enabled[product]) return { error: 'disabled' }; const unit = c.prices[product]; const n = Math.min(99, Math.max(1, Math.floor(Number(qty) || 1))); await this.notePrice(product, unit);
      if (claimedPrice !== undefined && claimedPrice !== unit) { const was = await this.oldPrice(product, claimedPrice); await this.sec?.({ uid, kind: was ? 'price_stale' : 'price_manip', op: 'Mağaza satın alma', product, server: unit, client: claimedPrice, diff: claimedPrice - unit, tx: txId, dk: String(claimedPrice), src: 'Mağaza', reason: was ? 'Cihaz eski fiyatı gösteriyordu (sürüm/eşitleme); güncel fiyat gönderildi' : 'Cihazın bildirdiği fiyat sunucudaki fiyattan farklı', risk: was ? 'low' : claimedPrice < unit ? 'high' : 'low', result: was ? 'safe' : 'blocked' }); return { error: 'price_mismatch', price: unit, total: unit * n }; } /* işlem yapılmaz; güncel fiyat gösterilip yeniden onay istenir */
      { const pr = (await this.store.kvGet(`prof:${uid}`)) as { diamonds?: number; at?: number } | undefined; if (typeof pr?.diamonds === 'number') { const held = Number(((await this.store.kvGet(`diaudit:${uid}`)) as any)?.quar) || 0; const pend = Object.values(s.tx).filter((t) => t.type === 'buy' && t.t > (pr.at || 0)).reduce((a, t) => a + (t.price || 0), 0); if (pr.diamonds - held - pend < unit * n) return { error: 'insufficient' }; } } /* V4.3.248: sunucunun bildiği bakiye yetmiyorsa ürün verilmez (önceden bakiye hiç denetlenmiyordu) */ const price = unit * n; /* V4.3.71: adet seçimi (1–99); fiyat = birim × adet */
      s.inv[product] = (s.inv[product] || 0) + n; s.spent += price; s.tx[txId] = { id: txId, type: 'buy', product, price, status: 'done', t: this.now() }; s.order.push(txId); await this.hist(uid, s, { ty: 'buy', tx: txId, product, price, after: s.inv[product], verified: true }); await this.save(uid, s); return { ok: true, price, inv: s.inv };
    });
  }
  /** Sunucunun daha önce uyguladığı fiyatlar: eski sürüm/eşitleme farkı, fiyat hilesinden ayrılır. */
  private async notePrice(p: string, unit: number) { const l = ((await this.store.kvGet(`shop:price:${p}`)) as { p: number; t: number }[] | undefined) || []; if (l[l.length - 1]?.p !== unit) await this.store.kvPut(`shop:price:${p}`, [...l, { p: unit, t: this.now() }].slice(-20)); }
  private async oldPrice(p: string, v: number) { return S.DEFAULT_DISC_CFG.prices[p as S.ProductId] === v || (((await this.store.kvGet(`shop:price:${p}`)) as { p: number }[] | undefined) || []).some((x) => x.p === v); }
  /** Paket açma: Disiplin Paketi 1 adet düşer, içeriği eklenir (tek tx). */
  async openPack(uid: number, txId: string): Promise<{ ok: true; inv: Inv; replay?: boolean } | Err> {
    return this.lock(async () => {
      const s = await this.load(uid), r = await this.replay(s, txId, 'pack', 'disciplinePack'); if (r) return 'error' in r ? r : { ok: true, inv: s.inv, replay: true };
      if ((s.inv.disciplinePack || 0) <= 0) return { error: 'none_owned' }; s.inv.disciplinePack--; for (const [k, n] of Object.entries(S.PACK_CONTENT)) s.inv[k] = (s.inv[k] || 0) + (n as number);
      s.tx[txId] = { id: txId, type: 'pack', product: 'disciplinePack', status: 'done', t: this.now() }; s.order.push(txId); await this.hist(uid, s, { ty: 'pack', tx: txId, product: 'disciplinePack', effect: 'open', verified: true }); await this.save(uid, s); return { ok: true, inv: s.inv };
    });
  }
  /** 1. aşama: ürün rezerve edilir (stoktan düşer). */
  async use(uid: number, txId: string, product: string): Promise<{ ok: true; inv: Inv; replay?: boolean } | Err> {
    return this.lock(async () => {
      if (!this.known(product)) return { error: 'unknown_product' }; const s = await this.load(uid), r = await this.replay(s, txId, 'use', product); if (r) return 'error' in r ? r : { ok: true, inv: s.inv, replay: true };
      if ((s.inv[product] || 0) <= 0) return { error: 'none_owned' }; s.inv[product]--; s.tx[txId] = { id: txId, type: 'use', product, status: 'pending', t: this.now() }; s.order.push(txId); await this.save(uid, s); return { ok: true, inv: s.inv };
    });
  }
  async confirm(uid: number, txId: string, meta: { target?: string; before?: number; after?: number; effect?: string } = {}): Promise<{ ok: true; replay?: boolean } | Err> { return this.lock(async () => { const s = await this.load(uid), t = s.tx[txId]; if (!t || t.type !== 'use') return { error: 'unknown_tx' }; if (t.status === 'cancelled') return { error: 'cancelled' }; if (t.status === 'done') return { ok: true, replay: true }; t.status = 'done'; const num = (v: any) => (typeof v === 'number' && isFinite(v) ? Math.round(v) : undefined); await this.hist(uid, s, { ty: 'use', tx: txId, product: t.product, target: String(meta?.target || '').slice(0, 40) || undefined, before: num(meta?.before), after: num(meta?.after), effect: String(meta?.effect || '').slice(0, 40) || undefined, verified: true }); await this.save(uid, s); return { ok: true }; }); }
  /** Etki uygulanamadıysa ürün geri verilir; yalnız bekleyen (pending) kullanım iptal edilebilir, tekrar çağrı ikinci iade yapmaz. */
  async cancel(uid: number, txId: string): Promise<{ ok: true; inv: Inv } | Err> {
    return this.lock(async () => { const s = await this.load(uid), t = s.tx[txId]; if (!t || t.type !== 'use') return { error: 'unknown_tx' }; if (t.status === 'cancelled') return { ok: true, inv: s.inv }; if (t.status === 'done') return { error: 'already_done' }; s.inv[t.product] = (s.inv[t.product] || 0) + 1; t.status = 'cancelled'; await this.hist(uid, s, { ty: 'cancel', tx: txId, product: t.product, verified: true }); await this.save(uid, s); return { ok: true, inv: s.inv }; });
  }
  // ---- Google Play Billing (gerçek anahtar gelene kadar kapalı)
  async skus(): Promise<Record<string, number>> { const v = (await this.store.kvGet('shopskus')) as Record<string, number> | undefined; return v && Object.keys(v).length ? v : Object.fromEntries(S.DIAMOND_IAP.map((p) => [p.id, p.amount + p.bonus])); /* varsayılan: Elmas ürün kimlikleri */ }
  async setSkus(o: Record<string, number>) { const c: Record<string, number> = {}; for (const [k, v] of Object.entries(o || {})) if (/^[a-z0-9_.]{3,60}$/.test(k) && Number.isInteger(v) && v > 0 && v <= 100000) c[k] = v; await this.store.kvPut('shopskus', c); return c; }
  billingReady() { return !!this.verifier; }
  /** V4.3.120 — Başlangıç hediyesi: etkin her takviye çeşidinden 7 adet, hesap başına BİR KEZ. Kalıcı talep kaydı `starter:{uid}`; tek kilit altında
   *  envanter + kayıt birlikte yazılır (atomik). Yalnız "starterSince" (sunucunun bu özelliği ilk açtığı an) sonrasında açılan hesaplar uygun; eski hesaplara geriye dönük verilmez. */
  static readonly STARTER_QTY = 7;
  private sinceP?: Promise<number>;
  private since(): Promise<number> { return (this.sinceP ||= (async () => { const v = (await this.store.kvGet('shop:starterSince')) as number | undefined; if (typeof v === 'number') return v; const n = this.now(); await this.store.kvPut('shop:starterSince', n); return n; })()); }
  userOf(uid: number) { return this.store.byId(uid); }
  async starterState(uid: number) { return ((await this.store.kvGet(`starter:${uid}`)) as { at: number; items: Record<string, number> } | undefined) || null; }
  async claimStarter(uid: number, createdAt: number, guest = false): Promise<{ ok: true; granted: boolean; eligible: boolean; items?: Record<string, number>; inv?: Inv } | Err> {
    const since = await this.since();
    return this.lock(async () => {
      const rec = await this.starterState(uid); if (rec) return { ok: true, granted: false, eligible: true, items: rec.items };
      if (guest || !(createdAt >= since)) return { ok: true, granted: false, eligible: false };
      const c = await this.cfg(), s = await this.load(uid), items: Record<string, number> = {};
      for (const id of Object.keys(S.DISC_PRODUCTS) as S.ProductId[]) { if (c.enabled[id] === false) continue; items[id] = ShopService.STARTER_QTY; s.inv[id] = (s.inv[id] || 0) + ShopService.STARTER_QTY; }
      await this.store.kvPut(`starter:${uid}`, { at: this.now(), items });
      for (const [k, n] of Object.entries(items)) await this.hist(uid, s, { ty: 'migrate', product: k, after: s.inv[k], effect: `starter+${n}`, verified: true });
      await this.save(uid, s); return { ok: true, granted: true, eligible: true, items, inv: s.inv };
    });
  }
  /** Sunucunun verdiği takviyeler (günlük hediye): aynı işlem kimliği ikinci kez eklenmez. Fiyat, stok ve satın alma kuralları değişmez. */
  async grantItems(uid: number, rid: string, items: Record<string, number>, note: string): Promise<{ ok: true; inv: Inv; replay?: boolean }> {
    return this.lock(async () => {
      const s = await this.load(uid); if (s.tx[rid]) return { ok: true as const, inv: s.inv, replay: true }; const l = Object.entries(items).filter(([k, n]) => this.known(k) && Number.isInteger(n) && n > 0);
      for (const [k, n] of l) { s.inv[k] = (s.inv[k] || 0) + n; await this.hist(uid, s, { ty: 'migrate', tx: rid, product: k, after: s.inv[k], effect: `${note} +${n}`.slice(0, 40), verified: true }); }
      s.tx[rid] = { id: rid, type: 'pack', product: l[0]?.[0] || '', status: 'done', t: this.now() }; s.order.push(rid); await this.save(uid, s); return { ok: true as const, inv: s.inv };
    });
  }
  private async iapSec(uid: number, o: { sku: string; token: string; orderId?: string }, code: string, why: string, risk: 'low' | 'medium' | 'high', play: string) { await this.sec?.({ uid, kind: 'fake_purchase', op: 'Google Play satın alma', product: o.sku, tx: String(o.orderId || '').slice(0, 60) || undefined, dk: `${code}:${createHash('sha256').update(o.token).digest('hex').slice(0, 16)}`, src: 'Google Play', reason: why, risk, result: 'blocked', play, token: mask(o.token) }); }
  /** Google Play doğrulaması. Ağ çağrısı kilit DIŞINDADIR; kayıt kilit altında yeniden denetlenir. Ödül yalnız Play "satın alındı" derse hak olarak yazılır. */
  async iapVerify(uid: number, o: { sku: string; token: string; orderId: string }): Promise<{ ok: true; diamonds: number; grantId: string; replay?: boolean; claimed?: boolean } | Err> {
    if (!this.verifier) return { error: 'billing_not_configured' }; const skus = await this.skus(); const dia = Object.prototype.hasOwnProperty.call(skus, o.sku) ? skus[o.sku] : 0; if (!dia) return { error: 'unknown_sku' }; const key = `iap:${o.token}`;
    const known = async (): Promise<{ ok: true; diamonds: number; grantId: string; replay: true; claimed: boolean } | Err | null> => { const ex = (await this.store.kvGet(key)) as Purchase | undefined; if (!ex) return null; if (ex.uid !== uid) { await this.iapSec(uid, o, 'other', `Ödeme belirteci başka hesapta kullanılmış (#${ex.uid})`, 'high', 'Kayıtlı satın alma'); return { error: 'token_owned_by_other' }; } const g = (await this.grants(uid)).find((x) => x.id === ex.grantId); return { ok: true, diamonds: ex.diamonds, grantId: ex.grantId, replay: true, claimed: ex.state === 'refunded' || !g || g.claimed }; };
    const k0 = await known(); if (k0) return k0;
    let v: PlayVerdict; try { v = await this.verifier.verify(o.sku, o.token); } catch { return { error: 'billing_retry' }; } /* Google'a geçici olarak ulaşılamadı: ödül yok, hile kaydı da yok; istemci yeniden dener */
    if (v.state === 'pending') return { error: 'pending' }; if (!v.valid || v.state !== 'purchased') { await this.iapSec(uid, o, 'invalid', 'Google Play bu ödeme kaydını doğrulamadı (sahte, iptal veya iade)', 'high', v.state === 'refunded' ? 'İade edilmiş' : 'Geçersiz / iptal'); return { error: 'invalid_purchase' }; }
    const bad = await verdictIssue(v, uid, o.sku, this.testOk); if (bad) { await this.iapSec(uid, { ...o, orderId: v.orderId || o.orderId }, bad.code, bad.why, bad.risk, 'Satın alındı'); return { error: bad.code === 'account_mismatch' ? 'token_owned_by_other' : 'invalid_purchase' }; }
    return this.lock(async () => {
      const k1 = await known(); if (k1) return k1; const n = dia * Math.min(100, Math.max(1, Math.floor(v.qty || 1))); const grantId = `g:${createHash('sha256').update(o.token).digest('hex')}`; const p: Purchase = { token: o.token, uid, sku: o.sku, orderId: v.orderId || o.orderId, diamonds: n, state: 'granted', grantId, t: this.now() };
      await this.store.kvPut(key, p); await this.addGrant(uid, { id: grantId, diamonds: n, claimed: false, reason: `iap:${o.sku}`, t: this.now() }); return { ok: true as const, diamonds: n, grantId };
    });
  }
  private async addGrant(uid: number, g: Grant) { const l = ((await this.store.kvGet(`grants:${uid}`)) || []) as Grant[]; if (!l.some((x) => x.id === g.id)) l.push(g); let drop = Math.max(0, l.length - 200); await this.store.kvPut(`grants:${uid}`, l.filter((x) => !(x.claimed && drop > 0 && drop--))); } /* teslim edilmemiş hak hiçbir zaman silinmez */
  async grants(uid: number) { return ((await this.store.kvGet(`grants:${uid}`)) || []) as Grant[]; }
  /** Teslim: hak TEK KEZ kapanır ve sunucudaki elmas kaydına eklenir. Tekrar çağrıda `diamonds: 0` döner (eski sürümler dönen miktarı ekler; ikinci ödül oluşamaz). Play'e onay ve tüketim burada gider. */
  async claim(uid: number, grantId: string): Promise<{ ok: true; diamonds: number; replay?: boolean } | Err> {
    return this.lock(async () => {
      const l = await this.grants(uid), g = l.find((x) => x.id === grantId); if (!g) return { error: 'unknown_grant' }; if (g.claimed) return { ok: true, diamonds: 0, replay: true };
      if (g.diamonds > 0) {
        const pu = (await this.store.kvList('iap:')).map((x) => x.value as Purchase).find((p) => p.uid === uid && p.grantId === grantId);
        if (pu && (pu.state === 'granted' || pu.state === 'acknowledged')) {
          if (!this.verifier) return { error: 'billing_unavailable' };
          try {
            if (pu.state === 'granted') { await this.verifier.acknowledge(pu.token, pu.sku); pu.state = 'acknowledged'; await this.store.kvPut(`iap:${pu.token}`, pu); }
            await this.verifier.consume(pu.token, pu.sku); pu.state = 'consumed'; await this.store.kvPut(`iap:${pu.token}`, pu);
          } catch { return { error: 'billing_retry' }; } // pending grant remains retryable; acknowledged checkpoint survives.
        }
      }
      g.claimed = true; g.claimedAt = this.now(); await this.store.kvPut(`grants:${uid}`, l); if (g.diamonds > 0) await this.credited?.(uid, `g:${g.id}`, g.diamonds);
      return { ok: true, diamonds: g.diamonds };
    });
  }
  /** İade (Play bildirimi / yönetim): hak henüz alınmadıysa iptal; alındıysa negatif hak (istemci elması 0'ın altına indirmez). Tek kez. */
  async iapRefund(token: string): Promise<{ ok: true; revoked: number } | Err> {
    return this.lock(async () => {
      const p = (await this.store.kvGet(`iap:${token}`)) as Purchase | undefined; if (!p) return { error: 'unknown_purchase' }; if (p.state === 'refunded') return { ok: true, revoked: 0 };
      const l = await this.grants(p.uid), g = l.find((x) => x.id === p.grantId); p.state = 'refunded'; await this.store.kvPut(`iap:${token}`, p);
      if (g && !g.claimed) { g.claimed = true; g.diamonds = 0; await this.store.kvPut(`grants:${p.uid}`, l); return { ok: true, revoked: p.diamonds }; }
      await this.addGrant(p.uid, { id: `r:${p.grantId}`, diamonds: -p.diamonds, claimed: false, reason: 'refund', t: this.now() }); return { ok: true, revoked: p.diamonds };
    });
  }
  /** Geri yükleme: hesabın bekleyen (alınmamış) hakları ve onaylanmamış alımları yeniden listelenir; verilmiş elmas tekrar verilmez. */
  async voidedSync(): Promise<{ checked: number; revoked: number; tokens: string[] }> {
    if (!this.verifier?.voided) return { checked: 0, revoked: 0, tokens: [] }; const l = await this.verifier.voided(this.now() - 29 * 86_400_000); let revoked = 0;
    for (const t of l) { const p = (await this.store.kvGet(`iap:${t}`)) as Purchase | undefined; if (!p || p.state === 'refunded') continue; const r: any = await this.iapRefund(t); if (r.ok && r.revoked > 0) { revoked++; await this.sec?.({ uid: p.uid, kind: 'refund', op: 'Google Play iadesi', product: p.sku, server: p.diamonds, diff: -p.diamonds, tx: p.orderId || p.grantId, src: 'Google Play', reason: 'Google Play iade/iptal bildirdi; verilen elmas geri alınacak (hile kaydı değildir)', risk: 'low', result: 'safe', play: 'İade edildi', token: mask(p.token) }); } } return { checked: l.length, revoked, tokens: l };
  }
  async restore(uid: number) { const pend = (await this.grants(uid)).filter((g) => !g.claimed); const open = (await this.store.kvList('iap:')).map((x) => x.value as Purchase).filter((p) => p.uid === uid && p.state === 'granted').map((p) => ({ sku: p.sku, grantId: p.grantId })); return { pending: pend, open }; }
}
