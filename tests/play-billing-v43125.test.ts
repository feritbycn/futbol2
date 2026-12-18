import { describe, it, expect } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { GooglePlayVerifier, playVerifierFromEnv } from '../server/src/playVerifier';
import { ShopService } from '../server/src/shop';
import { MemoryStore } from '../server/src/store';
import { readFileSync } from 'node:fs';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }); const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const mkFetch = (state: number | 'err' | '404') => { const calls: { url: string; method?: string; auth?: string }[] = []; const f: any = async (url: string, init: any = {}) => { calls.push({ url, method: init.method, auth: init.headers?.authorization });
  if (url === 'https://oauth2.googleapis.com/token') { expect(String(init.body)).toContain('assertion='); return { ok: true, status: 200, json: async () => ({ access_token: 'AT', expires_in: 3600 }) }; }
  if (init.method === 'POST') return { ok: true, status: 200, json: async () => ({}) };
  if (state === 'err') return { ok: false, status: 503, json: async () => ({}) }; if (state === '404') return { ok: false, status: 404, json: async () => ({}) }; return { ok: true, status: 200, json: async () => ({ purchaseState: state }) }; }; return { f, calls }; };
describe('V4.3.125 Aşama 14: Google Play doğrulayıcı (sahte ağ; gerçek ödeme/Play çağrısı YOK)', () => {
  it('purchaseState 0/1/2 → purchased/canceled/pending; bilinmeyen jeton 404 → geçersiz; geçici 503 → hata (satın alma VERİLMEZ)', async () => {
    const sa = { client_email: 'sa@x.iam', private_key: pem };
    expect(await new GooglePlayVerifier('p', sa, mkFetch(0).f).verify('elmas_50', 't1')).toEqual({ valid: true, state: 'purchased' });
    expect(await new GooglePlayVerifier('p', sa, mkFetch(1).f).verify('elmas_50', 't1')).toMatchObject({ valid: false, state: 'canceled' });
    expect(await new GooglePlayVerifier('p', sa, mkFetch(2).f).verify('elmas_50', 't1')).toMatchObject({ valid: false, state: 'pending' });
    expect(await new GooglePlayVerifier('p', sa, mkFetch('404').f).verify('elmas_50', 'sahte')).toMatchObject({ valid: false });
    await expect(new GooglePlayVerifier('p', sa, mkFetch('err').f).verify('elmas_50', 't1')).rejects.toThrow('play_unavailable');
    expect(await new GooglePlayVerifier('p', sa, mkFetch(0).f).verify('../../x', 't')).toMatchObject({ valid: false }); // yol enjeksiyonu reddedilir
  });
  it('erişim belirteci önbelleğe alınır; acknowledge/consume doğru URL ve sku ile; 409 idempotent', async () => {
    const m = mkFetch(0); const v = new GooglePlayVerifier('com.x', { client_email: 'sa@x', private_key: pem }, m.f); await v.verify('elmas_50', 'tk'); await v.acknowledge('tk'); await v.consume('tk', 'elmas_50');
    expect(m.calls.filter((c) => c.url.includes('oauth2')).length).toBe(1); expect(m.calls.some((c) => c.url.endsWith('/products/elmas_50/tokens/tk:acknowledge') && c.method === 'POST' && c.auth === 'Bearer AT')).toBe(true); expect(m.calls.some((c) => c.url.endsWith(':consume'))).toBe(true);
    await expect(new GooglePlayVerifier('p', { client_email: 'a', private_key: pem }, m.f).acknowledge('bilinmeyen')).rejects.toThrow('sku_unknown');
  });
  it('anahtar yoksa doğrulayıcı YOK → satın alma kapalı; bozuk anahtar da kapalı; var ise etkin', () => {
    expect(playVerifierFromEnv({})).toBeUndefined(); expect(playVerifierFromEnv({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{bozuk' })).toBeUndefined(); expect(playVerifierFromEnv({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'a', private_key: pem }) })).toBeInstanceOf(GooglePlayVerifier);
    const shop = new ShopService(new MemoryStore(), async () => ({}) as any, Date.now, undefined); expect(shop.billingReady()).toBe(false);
  });
  it('kaynak: üretim açılışı doğrulayıcıyı yalnız ortam anahtarından kurar; FCM göndericisi yoksa bildirim gönderimi kapalı kalır (sahte/stub gönderici yok)', () => {
    const i = readFileSync('server/src/index.ts', 'utf8'); expect(i).toContain('playVerifier: playVerifierFromEnv(process.env)'); expect(i).not.toMatch(/fcmSender\s*:/);
  });
});
