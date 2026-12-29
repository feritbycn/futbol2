// V4.3.248 — Google Play Integrity API (klasik istek). Uygulama, sunucunun verdiği tek kullanımlık anahtarla belirteç ister; belirteci yalnız SUNUCU, Google üzerinden çözer.
// Sonuç bir SİNYALDİR: tek başına hile kanıtı sayılmaz, hiçbir oyuncuyu kendiliğinden engellemez; güvenlik kayıtlarına risk bilgisi olarak eklenir. Google'a ulaşılamazsa oyun etkilenmez.
import express from 'express';
import { randomBytes } from 'node:crypto';
import type { Store } from './store';
import type { SecFn } from './shop';
type F = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
export interface IntegCfg { pkg: string; project?: string; /** Play App Signing sertifikası SHA-256 (gizli değildir) */ certs: string[]; token: () => Promise<string>; fetchFn?: F }
export interface IntegRec { at: number; /** kısa Türkçe özet (yönetim paneli) */ v: string; app: string; dev: string[]; lic: string; ver?: string; ok: boolean }
const DEV: Record<string, string> = { MEETS_STRONG_INTEGRITY: 'güçlü', MEETS_DEVICE_INTEGRITY: 'onaylı cihaz', MEETS_BASIC_INTEGRITY: 'temel', MEETS_VIRTUAL_INTEGRITY: 'emülatör' };
export class PlayIntegrity {
  constructor(private store: Store, private now: () => number, private cfg: IntegCfg | undefined, private sec?: SecFn) {}
  ready() { return !!this.cfg; }
  async nonce(uid: number) { if (!this.cfg) return { enabled: false }; const n = randomBytes(24).toString('base64url'); await this.store.kvPut(`integn:${uid}`, { n, t: this.now() }); return { enabled: true, nonce: n, ...(this.cfg.project ? { project: this.cfg.project } : {}) }; }
  async check(uid: number, token: string): Promise<{ ok: boolean }> {
    const c = this.cfg; if (!c) return { ok: false }; let want = ''; await this.store.kvUpdate<{ n: string; t: number }>(`integn:${uid}`, (x) => { want = x && this.now() - x.t < 10 * 60_000 ? x.n : ''; return x?.n ? { n: '', t: 0 } : undefined; }); if (!want) return { ok: false };
    let p: any; try { const r = await (c.fetchFn || (fetch as any as F))(`https://playintegrity.googleapis.com/v1/${encodeURIComponent(c.pkg)}:decodeIntegrityToken`, { method: 'POST', headers: { authorization: `Bearer ${await c.token()}`, 'content-type': 'application/json' }, body: JSON.stringify({ integrity_token: token }) }); if (!r.ok) return { ok: false }; p = (await r.json())?.tokenPayloadExternal; } catch { return { ok: false }; } /* geçici hata: kayıt yok, ceza yok */
    if (!p?.requestDetails) return { ok: false }; const app = String(p.appIntegrity?.appRecognitionVerdict || 'UNEVALUATED'); const dev: string[] = (Array.isArray(p.deviceIntegrity?.deviceRecognitionVerdict) ? p.deviceIntegrity.deviceRecognitionVerdict : []).map(String).slice(0, 6); const lic = String(p.accountDetails?.appLicensingVerdict || 'UNEVALUATED'); const flat = (s: unknown) => String(s || '').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const same = flat(p.requestDetails.nonce) === flat(want) && p.requestDetails.requestPackageName === c.pkg && Math.abs(this.now() - Number(p.requestDetails.timestampMillis || 0)) < 15 * 60_000; const say = (reason: string, risk: 'low' | 'medium') => this.sec?.({ uid, kind: 'play_integrity', op: 'Uygulama bütünlüğü', server: 'Play sürümü', client: app, dk: reason.slice(0, 20), src: 'Play Integrity', reason, risk, result: 'review' });
    if (!same) { await say('Bütünlük belirteci bu istek için üretilmemiş (yeniden kullanım olabilir)', 'medium'); return { ok: false }; }
    const certs: string[] = (p.appIntegrity?.certificateSha256Digest || []).map(flat); const foreign = app === 'UNRECOGNIZED_VERSION' && c.certs.length > 0 && certs.length > 0 && !certs.some((x) => c.certs.includes(x));
    const v = `${app === 'PLAY_RECOGNIZED' ? 'Play sürümü' : app === 'UNRECOGNIZED_VERSION' ? 'Play dışı sürüm' : 'Uygulama değerlendirilmedi'} · ${dev.map((d) => DEV[d] || d).join(', ') || 'cihaz doğrulanmadı'}`; const rec: IntegRec = { at: this.now(), v, app, dev, lic, ver: p.appIntegrity?.versionCode ? String(p.appIntegrity.versionCode) : undefined, ok: app === 'PLAY_RECOGNIZED' && dev.length > 0 }; await this.store.kvPut(`integ:${uid}`, rec);
    if (foreign) await say('Uygulama, oyunun imzası dışında bir imzayla yüklenmiş (değiştirilmiş sürüm olabilir)', 'medium'); return { ok: true };
  }
}
/** Sertifika özeti: Play Console'daki "AA:BB:…" biçimi ya da base64url → base64url. */
export const certB64 = (s: string) => { const h = s.replace(/[^0-9a-f]/gi, ''); return h.length === 64 && /^[0-9a-f:\s]+$/i.test(s.trim()) ? Buffer.from(h, 'hex').toString('base64url') : s.trim().replace(/=+$/, ''); };
export function registerIntegrity(app: express.Express, p: PlayIntegrity, auth: express.RequestHandler) {
  app.get('/api/integrity/nonce', auth, async (q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json(await p.nonce((q as any).user.id)); });
  app.post('/api/integrity/check', auth, async (q, r) => { const t = q.body?.token; if (typeof t !== 'string' || t.length < 20 || t.length > 20_000) return r.status(400).json({ error: 'invalid' }); r.json(await p.check((q as any).user.id, t)); });
}
