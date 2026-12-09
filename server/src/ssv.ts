import { createVerify, createPublicKey, KeyObject } from 'node:crypto';
/** AdMob ödüllü reklam SSV doğrulaması. İmzalı içerik: sorgu dizesinin "&signature=" öncesi ham hâli (Google belgesindeki gibi). */
export interface KeyProvider { get(keyId: string): Promise<KeyObject | undefined> }
export class StaticKeys implements KeyProvider { constructor(private m: Record<string, string>) {} async get(id: string) { const p = this.m[id]; return p ? createPublicKey(p) : undefined; } }
export class GoogleKeys implements KeyProvider {
  private cache: Record<string, KeyObject> = {}; private at = 0;
  constructor(private url = 'https://www.gstatic.com/admob/reward/verifier-keys.json', private ttl = 24 * 3600_000) {}
  async get(id: string) {
    if (!this.cache[id] || Date.now() - this.at > this.ttl) {
      try { const j: any = await (await fetch(this.url)).json(); const c: Record<string, KeyObject> = {}; for (const k of j.keys || []) c[String(k.keyId)] = createPublicKey(k.pem); this.cache = c; this.at = Date.now(); } catch { /* ağ yok → doğrulama başarısız (reddedilir) */ }
    }
    return this.cache[id];
  }
}
export interface SsvParams { transaction_id: string; user_id: string; custom_data: string; ad_unit: string; reward_amount?: string; reward_item?: string; timestamp?: string; key_id: string; signature: string }
export async function verifySsv(rawQuery: string, keys: KeyProvider): Promise<{ ok: boolean; params?: SsvParams; reason?: string }> {
  const q = rawQuery.replace(/^\?/, ''); const i = q.indexOf('&signature='); if (i < 0) return { ok: false, reason: 'no_signature' };
  const content = q.slice(0, i); const rest = q.slice(i + 1); const sp = new URLSearchParams(rest); const sig = sp.get('signature'); const keyId = sp.get('key_id');
  if (!sig || !keyId) return { ok: false, reason: 'no_signature' };
  const key = await keys.get(keyId); if (!key) return { ok: false, reason: 'unknown_key' };
  let good = false; try { const v = createVerify('SHA256'); v.update(content); good = v.verify(key, Buffer.from(sig.replace(/-/g, '+').replace(/_/g, '/'), 'base64')); } catch { good = false; }
  if (!good) return { ok: false, reason: 'bad_signature' };
  const p = Object.fromEntries(new URLSearchParams(content)) as any; if (!p.transaction_id || !p.user_id || !p.custom_data || !p.ad_unit) return { ok: false, reason: 'missing_fields' };
  return { ok: true, params: { ...p, key_id: keyId, signature: sig } };
}
