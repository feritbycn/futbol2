// V4.3.125 Aşama 14: Google Play Developer API ile gerçek satın alma doğrulayıcı (androidpublisher v3). YALNIZ servis hesabı anahtarı VARSA etkinleşir
// (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON / _B64 + PLAY_PACKAGE_NAME). Yoksa satın alma kapalı kalır (billing_not_configured). Testlerde gerçek ağ/ödeme YOK (sahte fetch).
import { createSign } from 'node:crypto';
import type { PlayVerdict, PlayVerifier } from './shop';
import { certB64, type IntegCfg } from './playIntegrity';
export interface SaKey { client_email: string; private_key: string }
type F = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
export class GooglePlayVerifier implements PlayVerifier {
  private toks = new Map<string, { v: string; exp: number }>(); private skuOf = new Map<string, string>();
  constructor(private pkg: string, private sa: SaKey, private fetchFn: F = fetch as any, private now: () => number = Date.now) {}
  async token(scope = 'androidpublisher'): Promise<string> {
    const c = this.toks.get(scope); if (c && c.exp - 60_000 > this.now()) return c.v;
    const iat = Math.floor(this.now() / 1000); const claim = { iss: this.sa.client_email, scope: `https://www.googleapis.com/auth/${scope}`, aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 };
    const unsigned = `${b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64u(JSON.stringify(claim))}`; const sig = b64u(createSign('RSA-SHA256').update(unsigned).sign(this.sa.private_key));
    const r = await this.fetchFn('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${unsigned}.${sig}` });
    const j = await r.json(); if (!r.ok || !j?.access_token) throw new Error('play_auth_failed'); const n = { v: String(j.access_token), exp: this.now() + Number(j.expires_in || 3600) * 1000 }; this.toks.set(scope, n); return n.v;
  }
  private url(sku: string, token: string, suffix = '') { return `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(this.pkg)}/purchases/products/${encodeURIComponent(sku)}/tokens/${encodeURIComponent(token)}${suffix}`; }
  async verify(sku: string, token: string): Promise<PlayVerdict> {
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(sku) || !token || token.length > 2000) return { valid: false, state: 'canceled' };
    const r = await this.fetchFn(this.url(sku, token), { headers: { authorization: `Bearer ${await this.token()}` } });
    if (r.status === 404 || r.status === 400 || r.status === 410) return { valid: false, state: 'canceled' }; if (!r.ok) throw new Error('play_unavailable'); // geçici hata: SATIN ALMA VERİLMEZ, istemci tekrar dener
    const j = await r.json(); this.skuOf.set(token, sku); if (this.skuOf.size > 5000) this.skuOf.delete(this.skuOf.keys().next().value as string);
    const x: Partial<PlayVerdict> = { acct: j?.obfuscatedExternalAccountId ? String(j.obfuscatedExternalAccountId) : undefined, test: j?.purchaseType === 0 ? true : undefined, qty: Number(j?.quantity) > 1 ? Number(j.quantity) : undefined, orderId: j?.orderId ? String(j.orderId).slice(0, 80) : undefined, sku: j?.productId ? String(j.productId) : undefined, consumed: j?.consumptionState === 1 ? true : undefined };
    const st = j?.purchaseState === undefined || j?.purchaseState === null ? NaN : Number(j.purchaseState); return st === 0 ? { valid: true, state: 'purchased', ...x } : st === 2 ? { valid: false, state: 'pending' } : { valid: false, state: 'canceled' };
  }
  private async post(token: string, sku: string | undefined, suffix: string, body?: unknown) {
    const s = sku || this.skuOf.get(token); if (!s) throw new Error('sku_unknown'); const r = await this.fetchFn(this.url(s, token, suffix), { method: 'POST', headers: { authorization: `Bearer ${await this.token()}`, 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    if (!r.ok && r.status !== 409) throw new Error(`play_${suffix.slice(1)}_failed`); // 409 = zaten onaylı/tüketilmiş: idempotent kabul
  }
  /** İade/iptal/ters ibraz edilen satın almalar (Voided Purchases API; Google en çok 30 günü verir). */
  async voided(since: number): Promise<string[]> {
    const out: string[] = []; let page = ''; for (let i = 0; i < 20; i++) { const r = await this.fetchFn(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(this.pkg)}/purchases/voidedpurchases?startTime=${Math.floor(since)}&maxResults=1000${page ? `&token=${encodeURIComponent(page)}` : ''}`, { headers: { authorization: `Bearer ${await this.token()}` } }); if (!r.ok) throw new Error('play_unavailable'); const j = await r.json(); for (const v of j?.voidedPurchases || []) if (v?.purchaseToken) out.push(String(v.purchaseToken)); page = String(j?.tokenPagination?.nextPageToken || ''); if (!page) break; } return out;
  }
  async acknowledge(token: string, sku?: string) { await this.post(token, sku, ':acknowledge'); }
  async consume(token: string, sku?: string) { await this.post(token, sku, ':consume'); }
}
export function playVerifierFromEnv(env: Record<string, string | undefined>, fetchFn?: F): GooglePlayVerifier | undefined {
  const raw = env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || (env.GOOGLE_PLAY_SERVICE_ACCOUNT_B64 ? Buffer.from(env.GOOGLE_PLAY_SERVICE_ACCOUNT_B64, 'base64').toString('utf8') : ''); if (!raw) return undefined;
  try { const k = JSON.parse(raw) as SaKey; if (!k.client_email || !k.private_key) return undefined; return new GooglePlayVerifier(env.PLAY_PACKAGE_NAME || 'com.futbolimparatorlugu.app', k, fetchFn); } catch { return undefined; }
}
/** Play Integrity: aynı servis hesabı kullanılır; PLAY_INTEGRITY=1 değilse kapalıdır. */
export function integrityFromEnv(env: Record<string, string | undefined>, fetchFn?: F): IntegCfg | undefined {
  if (env.PLAY_INTEGRITY !== '1') return undefined; const v = playVerifierFromEnv(env, fetchFn); if (!v) return undefined;
  return { pkg: env.PLAY_PACKAGE_NAME || 'com.futbolimparatorlugu.app', project: /^\d{4,20}$/.test(env.PLAY_INTEGRITY_PROJECT || '') ? env.PLAY_INTEGRITY_PROJECT : undefined, certs: (env.ANDROID_SHA256 || '').split(',').map((x) => x.trim()).filter(Boolean).map(certB64), token: () => v.token('playintegrity'), fetchFn };
}
