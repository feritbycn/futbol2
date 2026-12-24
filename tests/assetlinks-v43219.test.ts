import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import express from 'express';
import { certList, registerClanApply } from '../server/src/clanApplyRoutes';
const fp = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':');
describe('V4.3.219 Android App Links', () => {
  it('compose parmak izini sunucuya iletir', () => { const c = readFileSync('docker-compose.yml', 'utf8'); expect(c).toContain('ANDROID_SHA256: "${ANDROID_SHA256:-}"'); });
  it('parmak izi düzeltilir; geçersiz ve boş değer yayınlanmaz', () => { expect(certList(` "SHA256: ${fp}" , bozuk, ${fp.toUpperCase()}`)).toEqual([fp.toUpperCase()]); expect(certList('')).toEqual([]); expect(certList(undefined)).toEqual([]); });
  it('dosya herkese açık, JSON ve yönlendirmesiz yayınlanır', async () => {
    const app = express(); registerClanApply(app, {} as any, {} as any, ((_q: any, _r: any, n: any) => n()) as any, { publicUrl: 'https://x', androidPkg: 'com.futbolimparatorlugu.app', sha256: certList(fp) }); const s = app.listen(0); const r = await fetch(`http://127.0.0.1:${(s.address() as any).port}/.well-known/assetlinks.json`, { redirect: 'manual' });
    expect(r.status).toBe(200); expect(r.headers.get('content-type')).toContain('application/json'); expect(await r.json()).toEqual([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.futbolimparatorlugu.app', sha256_cert_fingerprints: [fp.toUpperCase()] } }]); s.close();
  });
});
