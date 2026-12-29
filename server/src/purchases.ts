// 16: Google Play satın alma — sunucu doğrulaması çerçevesi. Gerçek doğrulama (Play Developer API) anahtar gerektirir: yoksa 'not_configured'.
// Test modu AÇIKÇA ayrıdır (PLAY_TEST_MODE=1): test satın almaları 'test' işaretlenir ve gerçek bakiyeye değil test havuzuna yazılır.
import type { Store } from './store';
export const SKUS: Record<string, number> = { gold_100: 100, gold_300: 300, gold_750: 750, gold_1500: 1500, gold_3000: 3000 }; // fiyatı Play Console/ProductDetails belirler; uygulama fiyat uydurmaz
export type PState = 'pending' | 'granted' | 'cancelled' | 'refunded';
export interface Purchase { token: string; userId: string; sku: string; gold: number; state: PState; test: boolean; at: number; ack: boolean; consumed: boolean }
export interface Verdict { valid: boolean; state: 'purchased' | 'pending' | 'cancelled'; orderId?: string }
export type Verifier = (sku: string, token: string, userId?: string) => Promise<Verdict>;
export class PurchaseService {
  constructor(private store: Store, private env: NodeJS.ProcessEnv = process.env, private now: () => number = Date.now, private verifier?: Verifier) {}
  private get testMode() { return this.env.PLAY_TEST_MODE === '1' && this.env.NODE_ENV !== 'production'; } /* üretimde sahte test makbuzu asla kabul edilmez */
  private get configured() { return !!this.verifier || this.testMode; }
  /** Makbuz doğrula + altını TEK atomik adımda ver. Aynı token ikinci kez altın vermez. */
  async redeem(userId: string, sku: string, token: string): Promise<{ ok: boolean; err?: 'not_configured' | 'unknown_sku' | 'bad_token' | 'invalid' | 'already_used' | 'pending' | 'cancelled' | 'retry'; purchase?: Purchase; gold?: number }> {
    const gold = SKUS[sku]; if (!gold) return { ok: false, err: 'unknown_sku' }; if (!token || token.length < 8 || token.length > 2000) return { ok: false, err: 'bad_token' };
    if (!this.configured) return { ok: false, err: 'not_configured' };
    let v: Verdict; try { v = this.verifier ? await this.verifier(sku, token, userId) : { valid: token.startsWith('test_'), state: 'purchased' }; } catch { return { ok: false, err: 'retry' }; } // test doğrulayıcı yalnız test_ önekli jetonları kabul eder
    if (v.state === 'cancelled') return { ok: false, err: 'cancelled' }; if (!v.valid && v.state !== 'pending') return { ok: false, err: 'invalid' };
    const test = !this.verifier;
    const p: Purchase = { token, userId, sku, gold, state: v.state === 'pending' ? 'pending' : 'granted', test, at: this.now(), ack: false, consumed: false };
    const first = await this.store.kvPutIfAbsent(`pur:${token}`, p); if (!first) { const ex = await this.store.kvGet(`pur:${token}`); if (ex?.state === 'pending' && String(ex.userId) === String(userId) && ex.sku === sku && p.state === 'granted' && (await this.settlePending(token))) return { ok: true, purchase: await this.store.kvGet(`pur:${token}`), gold }; /* bekleyen ödeme onaylandı: bir kez teslim */ return { ok: false, err: 'already_used', purchase: ex }; }
    if (p.state === 'pending') return { ok: false, err: 'pending', purchase: p };
    await this.credit(p); return { ok: true, purchase: p, gold };
  }
  private async credit(p: Purchase) { const key = `gold:${p.userId}`; const b = (await this.store.kvGet(key)) || { real: 0, test: 0 }; if (p.test) b.test += p.gold; else b.real += p.gold; await this.store.kvPut(key, b); p.ack = true; p.consumed = true; await this.store.kvPut(`pur:${p.token}`, p); await this.audit(p.userId, 'grant', p); }
  /** Bekleyen satın alma onaylandı (ödeme tamamlandı): altın bir kez verilir. */
  async settlePending(token: string): Promise<boolean> { let p: Purchase | undefined; await this.store.kvUpdate<Purchase>(`pur:${token}`, (c) => { p = undefined; if (!c || c.state !== 'pending') return undefined; p = { ...c, state: 'granted' }; return p; }); if (!p) return false; await this.credit(p); return true; }
  /** İade/iptal: verilen altın geri alınır (bakiye yetmezse sıfıra iner, kayıt tutulur); yalnız bir kez. */
  async refund(token: string): Promise<boolean> { const p: Purchase | undefined = await this.store.kvGet(`pur:${token}`); if (!p || p.state === 'refunded' || p.state === 'cancelled') return false; if (p.state === 'granted') { const key = `gold:${p.userId}`; const b = (await this.store.kvGet(key)) || { real: 0, test: 0 }; if (p.test) b.test = Math.max(0, b.test - p.gold); else b.real = Math.max(0, b.real - p.gold); await this.store.kvPut(key, b); } p.state = 'refunded'; await this.store.kvPut(`pur:${token}`, p); await this.audit(p.userId, 'refund', p); return true; }
  async balance(userId: string): Promise<{ real: number; test: number }> { return (await this.store.kvGet(`gold:${userId}`)) || { real: 0, test: 0 }; }
  /** Restore: kullanıcının geçerli satın alımları (yeniden altın VERMEZ; yalnız listeler). */
  async restore(userId: string): Promise<Purchase[]> { const rows: { value: Purchase }[] = ((await (this.store as any).kvList?.('pur:')) || []) as any; return rows.map((r) => r.value ?? (r as any)).filter((p) => p.userId === userId); }
  private async audit(userId: string, kind: string, p: Purchase) { const k = `puraudit:${this.now()}:${p.token.slice(0, 12)}:${kind}`; await this.store.kvPut(k, { userId, kind, sku: p.sku, gold: p.gold, test: p.test, at: this.now() }); }
}
