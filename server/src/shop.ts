// 42/64 Mağaza servisi: ürün fiyatı/kullanımı sunucuda doğrulanır; her işlem benzersiz tx ID ile TEK KEZ uygulanır.
// Kullanım iki aşamalıdır (use → confirm | cancel): istemcide etki uygulanamazsa cancel ürünü geri verir ("başarısız kullanım tüketmez").
// Google Play Billing: gerçek anahtar yoksa doğrulayıcı YOKTUR → satın alma kapalı (billing_not_configured). Doğrulayıcı enjekte edilince
// doğrulama → elmas hakkı (grant) → onay (acknowledge) → tüketim (consume) → iade (revoke) → geri yükleme (restore) akışı çalışır.
import * as S from '@fi/shared';
import type { Store } from './store';

type Err = { error: string };
type Inv = Record<string, number>;
interface Tx { id: string; type: 'buy' | 'use' | 'pack'; product: string; price?: number; status: 'done' | 'pending' | 'cancelled'; t: number }
interface Shop { inv: Inv; tx: Record<string, Tx>; spent: number; order: string[]; seeded: boolean }
export interface PlayVerdict { valid: boolean; state: 'purchased' | 'pending' | 'canceled' | 'refunded' }
export interface PlayVerifier { verify(sku: string, token: string): Promise<PlayVerdict>; acknowledge(token: string): Promise<void>; consume(token: string): Promise<void> }
interface Purchase { token: string; uid: number; sku: string; orderId: string; diamonds: number; state: 'granted' | 'acknowledged' | 'consumed' | 'refunded'; grantId: string; t: number }
interface Grant { id: string; diamonds: number; claimed: boolean; reason: string; t: number }

export class ShopService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private cfg: () => Promise<S.DiscCfg>, private now: () => number = Date.now, private verifier?: PlayVerifier) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private async load(uid: number): Promise<Shop> {
    const cur = (await this.store.kvGet(`shop:${uid}`)) as Shop | undefined; if (cur) return cur;
    const bak = (await this.store.kvGet(`discbak:${uid}`)) as any; const inv: Inv = {}; for (const k of Object.keys(S.DISC_PRODUCTS)) { const v = bak?.inv?.[k]; if (Number.isInteger(v) && v > 0) inv[k] = Math.min(v, 999); } // yedekten tohum (doğrulanmamış başlangıç stoğu)
    return { inv, tx: {}, spent: 0, order: [], seeded: !!bak };
  }
  /** Ödül/çevrimdışı alımla gelen stok sunucu aynasında yoksa, istemcinin en son yedeğindeki (doğrulanmamış) stok benimsenir. */
  private async reconcile(uid: number, s: Shop, product: string) { if ((s.inv[product] || 0) > 0) return; const bak = (await this.store.kvGet(`discbak:${uid}`)) as any; const v = bak?.inv?.[product]; if (Number.isInteger(v) && v > 0) s.inv[product] = Math.min(v, 999); }
  private async save(uid: number, s: Shop) { while (s.order.length > 400) delete s.tx[s.order.shift()!]; await this.store.kvPut(`shop:${uid}`, s); }
  private known = (p: string): p is S.ProductId => Object.prototype.hasOwnProperty.call(S.DISC_PRODUCTS, p);
  async catalog() { const c = await this.cfg(); return { products: (Object.keys(S.DISC_PRODUCTS) as S.ProductId[]).map((id) => ({ id, price: c.prices[id], enabled: c.enabled[id], cat: S.DISC_PRODUCTS[id].cat, target: S.DISC_PRODUCTS[id].target })), skus: await this.skus() }; }
  async me(uid: number) { const s = await this.load(uid); return { inv: s.inv, spent: s.spent }; }
  private async replay(s: Shop, id: string, type: Tx['type'], product: string): Promise<{ ok: true; replay: true; tx: Tx } | Err | null> { const t = s.tx[id]; if (!t) return null; if (t.type !== type || t.product !== product) return { error: 'tx_conflict' }; return { ok: true, replay: true, tx: t }; }
  /** Satın alma: fiyatı SUNUCU belirler; istemcinin bildirdiği fiyat farklıysa reddedilir. Aynı tx ID ikinci kez stok/harcama eklemez. */
  async buy(uid: number, txId: string, product: string, claimedPrice?: number): Promise<{ ok: true; price: number; inv: Inv; replay?: boolean } | Err> {
    return this.lock(async () => {
      if (!this.known(product)) return { error: 'unknown_product' }; const c = await this.cfg(), s = await this.load(uid), r = await this.replay(s, txId, 'buy', product); if (r) return 'error' in r ? r : { ok: true, price: r.tx.price!, inv: s.inv, replay: true };
      if (!c.enabled[product]) return { error: 'disabled' }; const price = c.prices[product]; if (claimedPrice !== undefined && claimedPrice !== price) return { error: 'price_mismatch' };
      s.inv[product] = (s.inv[product] || 0) + 1; s.spent += price; s.tx[txId] = { id: txId, type: 'buy', product, price, status: 'done', t: this.now() }; s.order.push(txId); await this.save(uid, s); return { ok: true, price, inv: s.inv };
    });
  }
  /** Paket açma: Disiplin Paketi 1 adet düşer, içeriği eklenir (tek tx). */
  async openPack(uid: number, txId: string): Promise<{ ok: true; inv: Inv; replay?: boolean } | Err> {
    return this.lock(async () => {
      const s = await this.load(uid), r = await this.replay(s, txId, 'pack', 'disciplinePack'); if (r) return 'error' in r ? r : { ok: true, inv: s.inv, replay: true };
      await this.reconcile(uid, s, 'disciplinePack'); if ((s.inv.disciplinePack || 0) <= 0) return { error: 'none_owned' }; s.inv.disciplinePack--; for (const [k, n] of Object.entries(S.PACK_CONTENT)) s.inv[k] = (s.inv[k] || 0) + (n as number);
      s.tx[txId] = { id: txId, type: 'pack', product: 'disciplinePack', status: 'done', t: this.now() }; s.order.push(txId); await this.save(uid, s); return { ok: true, inv: s.inv };
    });
  }
  /** 1. aşama: ürün rezerve edilir (stoktan düşer). */
  async use(uid: number, txId: string, product: string): Promise<{ ok: true; inv: Inv; replay?: boolean } | Err> {
    return this.lock(async () => {
      if (!this.known(product)) return { error: 'unknown_product' }; const s = await this.load(uid), r = await this.replay(s, txId, 'use', product); if (r) return 'error' in r ? r : { ok: true, inv: s.inv, replay: true };
      await this.reconcile(uid, s, product); if ((s.inv[product] || 0) <= 0) return { error: 'none_owned' }; s.inv[product]--; s.tx[txId] = { id: txId, type: 'use', product, status: 'pending', t: this.now() }; s.order.push(txId); await this.save(uid, s); return { ok: true, inv: s.inv };
    });
  }
  async confirm(uid: number, txId: string): Promise<{ ok: true } | Err> { return this.lock(async () => { const s = await this.load(uid), t = s.tx[txId]; if (!t || t.type !== 'use') return { error: 'unknown_tx' }; if (t.status === 'cancelled') return { error: 'cancelled' }; t.status = 'done'; await this.save(uid, s); return { ok: true }; }); }
  /** Etki uygulanamadıysa ürün geri verilir; yalnız bekleyen (pending) kullanım iptal edilebilir, tekrar çağrı ikinci iade yapmaz. */
  async cancel(uid: number, txId: string): Promise<{ ok: true; inv: Inv } | Err> {
    return this.lock(async () => { const s = await this.load(uid), t = s.tx[txId]; if (!t || t.type !== 'use') return { error: 'unknown_tx' }; if (t.status === 'cancelled') return { ok: true, inv: s.inv }; if (t.status === 'done') return { error: 'already_done' }; s.inv[t.product] = (s.inv[t.product] || 0) + 1; t.status = 'cancelled'; await this.save(uid, s); return { ok: true, inv: s.inv }; });
  }
  // ---- Google Play Billing (gerçek anahtar gelene kadar kapalı)
  async skus(): Promise<Record<string, number>> { return ((await this.store.kvGet('shopskus')) || {}) as Record<string, number>; }
  async setSkus(o: Record<string, number>) { const c: Record<string, number> = {}; for (const [k, v] of Object.entries(o || {})) if (/^[a-z0-9_.]{3,60}$/.test(k) && Number.isInteger(v) && v > 0 && v <= 100000) c[k] = v; await this.store.kvPut('shopskus', c); return c; }
  billingReady() { return !!this.verifier; }
  async iapVerify(uid: number, o: { sku: string; token: string; orderId: string }): Promise<{ ok: true; diamonds: number; grantId: string; replay?: boolean } | Err> {
    if (!this.verifier) return { error: 'billing_not_configured' };
    return this.lock(async () => {
      const skus = await this.skus(); const dia = skus[o.sku]; if (!dia) return { error: 'unknown_sku' }; const key = `iap:${o.token}`; const ex = (await this.store.kvGet(key)) as Purchase | undefined;
      if (ex) return ex.uid === uid ? { ok: true as const, diamonds: ex.diamonds, grantId: ex.grantId, replay: true } : { error: 'token_owned_by_other' }; // aynı token başka hesapta kullanılamaz
      const v = await this.verifier!.verify(o.sku, o.token); if (!v.valid || v.state !== 'purchased') return { error: v.state === 'pending' ? 'pending' : 'invalid_purchase' };
      const grantId = `g:${o.token.slice(0, 24)}`; const p: Purchase = { token: o.token, uid, sku: o.sku, orderId: o.orderId, diamonds: dia, state: 'granted', grantId, t: this.now() };
      await this.store.kvPut(key, p); await this.addGrant(uid, { id: grantId, diamonds: dia, claimed: false, reason: `iap:${o.sku}`, t: this.now() }); return { ok: true, diamonds: dia, grantId };
    });
  }
  private async addGrant(uid: number, g: Grant) { const l = ((await this.store.kvGet(`grants:${uid}`)) || []) as Grant[]; if (!l.some((x) => x.id === g.id)) l.push(g); await this.store.kvPut(`grants:${uid}`, l.slice(-200)); }
  async grants(uid: number) { return ((await this.store.kvGet(`grants:${uid}`)) || []) as Grant[]; }
  /** İstemci elması cüzdanına yazdıktan sonra çağırır; aynı hak ikinci kez verilmez. Başarılıysa Play'e onay ve tüketim gider. */
  async claim(uid: number, grantId: string): Promise<{ ok: true; diamonds: number; replay?: boolean } | Err> {
    return this.lock(async () => {
      const l = await this.grants(uid), g = l.find((x) => x.id === grantId); if (!g) return { error: 'unknown_grant' }; if (g.claimed) return { ok: true, diamonds: g.diamonds, replay: true };
      g.claimed = true; await this.store.kvPut(`grants:${uid}`, l);
      if (g.diamonds > 0) { const pu = (await this.store.kvList('iap:')).map((x) => x.value as Purchase).find((p) => p.uid === uid && p.grantId === grantId); if (pu && pu.state === 'granted') { await this.verifier?.acknowledge(pu.token); pu.state = 'acknowledged'; await this.verifier?.consume(pu.token); pu.state = 'consumed'; await this.store.kvPut(`iap:${pu.token}`, pu); } }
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
  async restore(uid: number) { const pend = (await this.grants(uid)).filter((g) => !g.claimed); const open = (await this.store.kvList('iap:')).map((x) => x.value as Purchase).filter((p) => p.uid === uid && p.state === 'granted').map((p) => ({ sku: p.sku, grantId: p.grantId })); return { pending: pend, open }; }
}
