import { createHash } from 'node:crypto';
// 42/64 Mağaza servisi: ürün fiyatı/kullanımı sunucuda doğrulanır; her işlem benzersiz tx ID ile TEK KEZ uygulanır.
// Kullanım iki aşamalıdır (use → confirm | cancel): istemcide etki uygulanamazsa cancel ürünü geri verir ("başarısız kullanım tüketmez").
// Google Play Billing: gerçek anahtar yoksa doğrulayıcı YOKTUR → satın alma kapalı (billing_not_configured). Doğrulayıcı enjekte edilince
// doğrulama → elmas hakkı (grant) → onay (acknowledge) → tüketim (consume) → iade (revoke) → geri yükleme (restore) akışı çalışır.
import * as S from '@fi/shared';
import type { Store } from './store';

type Err = { error: string };
type Inv = Record<string, number>;
interface Tx { id: string; type: 'buy' | 'use' | 'pack'; product: string; price?: number; status: 'done' | 'pending' | 'cancelled'; t: number }
interface Shop { inv: Inv; tx: Record<string, Tx>; spent: number; order: string[]; seeded: boolean; hn: number; off: { day: number; n: number } }
export interface HistEntry { n: number; t: number; tx?: string; ty: 'buy' | 'use' | 'pack' | 'cancel' | 'migrate' | 'offline'; product: string; price?: number; target?: string; before?: number; after?: number; effect?: string; verified: boolean }
const HPAGE = 50; const SEED_CAP = 20;
export interface PlayVerdict { valid: boolean; state: 'purchased' | 'pending' | 'canceled' | 'refunded' }
export interface PlayVerifier { verify(sku: string, token: string): Promise<PlayVerdict>; acknowledge(token: string, sku?: string): Promise<void>; consume(token: string, sku?: string): Promise<void> }
interface Purchase { token: string; uid: number; sku: string; orderId: string; diamonds: number; state: 'granted' | 'acknowledged' | 'consumed' | 'refunded'; grantId: string; t: number }
interface Grant { id: string; diamonds: number; claimed: boolean; reason: string; t: number }

export class ShopService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private cfg: () => Promise<S.DiscCfg>, private now: () => number = Date.now, private verifier?: PlayVerifier) {}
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
      for (const o of list.slice(0, 40)) { if (!this.known(o.product) || s.tx[o.tx] || s.off.n >= 40) { skipped++; continue; } s.off.n++; s.inv[o.product] = (s.inv[o.product] || 0) + 1; s.tx[o.tx] = { id: o.tx, type: 'buy', product: o.product, price: o.price || 0, status: 'done', t: this.now() }; s.order.push(o.tx); await this.hist(uid, s, { ty: 'offline', tx: o.tx, product: o.product, price: o.price, verified: false }); applied++; }
      await this.save(uid, s); return { ok: true, applied, skipped };
    });
  }
  private async save(uid: number, s: Shop) { while (s.order.length > 400) delete s.tx[s.order.shift()!]; await this.store.kvPut(`shop:${uid}`, s); }
  private known = (p: string): p is S.ProductId => Object.prototype.hasOwnProperty.call(S.DISC_PRODUCTS, p);
  async catalog() { const c = await this.cfg(); return { products: (Object.keys(S.DISC_PRODUCTS) as S.ProductId[]).map((id) => ({ id, price: c.prices[id], enabled: c.enabled[id], cat: S.DISC_PRODUCTS[id].cat, target: S.DISC_PRODUCTS[id].target })), skus: await this.skus() }; }
  async me(uid: number) { const s = await this.load(uid); return { inv: s.inv, spent: s.spent }; }
  private async replay(s: Shop, id: string, type: Tx['type'], product: string): Promise<{ ok: true; replay: true; tx: Tx } | Err | null> { const t = s.tx[id]; if (!t) return null; if (t.type !== type || t.product !== product) return { error: 'tx_conflict' }; return { ok: true, replay: true, tx: t }; }
  /** Satın alma: fiyatı SUNUCU belirler; istemcinin bildirdiği fiyat farklıysa reddedilir. Aynı tx ID ikinci kez stok/harcama eklemez. */
  async buy(uid: number, txId: string, product: string, claimedPrice?: number, qty = 1): Promise<{ ok: true; price: number; inv: Inv; replay?: boolean } | Err> {
    return this.lock(async () => {
      if (!this.known(product)) return { error: 'unknown_product' }; const c = await this.cfg(), s = await this.load(uid), r = await this.replay(s, txId, 'buy', product); if (r) return 'error' in r ? r : { ok: true, price: r.tx.price!, inv: s.inv, replay: true };
      if (!c.enabled[product]) return { error: 'disabled' }; const unit = c.prices[product]; if (claimedPrice !== undefined && claimedPrice !== unit) return { error: 'price_mismatch' }; const n = Math.min(99, Math.max(1, Math.floor(Number(qty) || 1))); const price = unit * n; /* V4.3.71: adet seçimi (1–99); fiyat = birim × adet */
      s.inv[product] = (s.inv[product] || 0) + n; s.spent += price; s.tx[txId] = { id: txId, type: 'buy', product, price, status: 'done', t: this.now() }; s.order.push(txId); await this.hist(uid, s, { ty: 'buy', tx: txId, product, price, after: s.inv[product], verified: true }); await this.save(uid, s); return { ok: true, price, inv: s.inv };
    });
  }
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
  async iapVerify(uid: number, o: { sku: string; token: string; orderId: string }): Promise<{ ok: true; diamonds: number; grantId: string; replay?: boolean } | Err> {
    if (!this.verifier) return { error: 'billing_not_configured' };
    return this.lock(async () => {
      const skus = await this.skus(); const dia = skus[o.sku]; if (!dia) return { error: 'unknown_sku' }; const key = `iap:${o.token}`; const ex = (await this.store.kvGet(key)) as Purchase | undefined;
      if (ex) return ex.uid === uid ? { ok: true as const, diamonds: ex.diamonds, grantId: ex.grantId, replay: true } : { error: 'token_owned_by_other' }; // aynı token başka hesapta kullanılamaz
      const v = await this.verifier!.verify(o.sku, o.token); if (!v.valid || v.state !== 'purchased') return { error: v.state === 'pending' ? 'pending' : 'invalid_purchase' };
      const grantId = `g:${createHash('sha256').update(o.token).digest('hex')}`; const p: Purchase = { token: o.token, uid, sku: o.sku, orderId: o.orderId, diamonds: dia, state: 'granted', grantId, t: this.now() };
      await this.store.kvPut(key, p); await this.addGrant(uid, { id: grantId, diamonds: dia, claimed: false, reason: `iap:${o.sku}`, t: this.now() }); return { ok: true, diamonds: dia, grantId };
    });
  }
  private async addGrant(uid: number, g: Grant) { const l = ((await this.store.kvGet(`grants:${uid}`)) || []) as Grant[]; if (!l.some((x) => x.id === g.id)) l.push(g); await this.store.kvPut(`grants:${uid}`, l.slice(-200)); }
  async grants(uid: number) { return ((await this.store.kvGet(`grants:${uid}`)) || []) as Grant[]; }
  /** İstemci elması cüzdanına yazdıktan sonra çağırır; aynı hak ikinci kez verilmez. Başarılıysa Play'e onay ve tüketim gider. */
  async claim(uid: number, grantId: string): Promise<{ ok: true; diamonds: number; replay?: boolean } | Err> {
    return this.lock(async () => {
      const l = await this.grants(uid), g = l.find((x) => x.id === grantId); if (!g) return { error: 'unknown_grant' }; if (g.claimed) return { ok: true, diamonds: g.diamonds, replay: true };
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
      g.claimed = true; await this.store.kvPut(`grants:${uid}`, l);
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
