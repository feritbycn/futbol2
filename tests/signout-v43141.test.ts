import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
(globalThis as any).window ??= { addEventListener() {} }; (globalThis as any).document ??= { addEventListener() {}, visibilityState: 'visible', documentElement: {} };
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
let cloud: any = null; let mode: 'ok' | 'offline' | 'conflict' | 'stale' = 'ok';
const fakeFetch = async (u: string, init: any) => {
  if (mode === 'offline') throw new Error('net');
  const j = (status: number, d: any) => ({ ok: status < 300, status, json: async () => d });
  if (u.endsWith('/api/cloudsave/meta')) return j(200, { meta: cloud ? cloud.meta : null });
  if (u.endsWith('/api/cloudsave') && init.method === 'PUT') {
    if (mode === 'conflict') return j(409, { error: 'conflict', remote: { rev: 9, sum: 'x' } });
    const b = JSON.parse(init.body); cloud = { meta: { rev: (cloud?.meta.rev || 0) + 1, sum: mode === 'stale' ? 'old' : b.env.sum, ts: 1, device: 'd', size: 1, savedAt: 1 } }; return j(200, { meta: cloud.meta });
  }
  return j(404, {});
};
beforeEach(() => { mem.clear(); cloud = null; mode = 'ok'; vi.stubGlobal('fetch', fakeFetch); });
const setup = async () => {
  const SG = await import('../web-app/src/game/saveguard'); const online = await import('../web-app/src/game/online');
  SG.write(JSON.stringify({ username: 'Kulup', money: 5 }), { force: true }); online.setSess({ url: 'https://s.test', token: 'T', username: 'Ali', id: 7 });
  return { SG, online };
};
describe('V4.3.141: çıkış (oturum) ile bağlantı kaldırma ayrı; çıkış doğrulanmış yedekle', () => {
  it('başarılı çıkış: yedek doğrulanır, oturum kapanır, yerel kulüp ve arşiv kalır', async () => {
    const { SG, online } = await setup(); const { signOutSafely } = await import('../web-app/src/game/accountOps');
    const before = SG.localMeta()!.sum; const r = await signOutSafely();
    expect(r).toEqual({ ok: true }); expect(online.getSess()).toBeNull(); expect(SG.localMeta()!.sum).toBe(before); expect(mem.get('fi-signout-archive:7')).toBeTruthy(); expect(cloud.meta.sum).toBe(before);
  });
  it('yedek alınamazsa / doğrulanamazsa / çakışırsa oturum KAPANMAZ', async () => {
    const { online } = await setup(); const { signOutSafely } = await import('../web-app/src/game/accountOps');
    mode = 'offline'; expect(await signOutSafely()).toMatchObject({ ok: false, reason: 'offline' }); expect(online.getSess()).not.toBeNull();
    mode = 'stale'; expect(await signOutSafely()).toMatchObject({ ok: false, reason: 'unverified' }); expect(online.getSess()).not.toBeNull();
    mode = 'conflict'; expect(await signOutSafely()).toMatchObject({ ok: false, reason: 'conflict' }); expect(online.getSess()).not.toBeNull(); expect(mem.get('fi-signout-archive:7')).toBeUndefined();
  });
  it('hesap değişimi sırasında eski hesabın otomatik kaydı buluta yazılmaz (kilit)', async () => {
    await setup(); const CS = await import('../web-app/src/game/cloudsave'); CS.lockSync(true); expect(await CS.cloudPush(0, false)).toMatchObject({ ok: false, error: 'locked' }); CS.lockSync(false);
  });
  it('arayüz: çıkış penceresi örnek tasarıma uygun; bağlantı kaldırma ayrı düğme ve metin', () => {
    const d = rd('web-app/src/ui/SignOutDialog.tsx'); expect(d).toContain('Hesabından çıkış yapılsın mı?'); expect(d).toContain('Vazgeç'); expect(d).toContain('Çıkış Yap'); expect(d).toContain('Kulüp ilerlemen korunur.');
    const a = rd('web-app/src/screens/account.tsx'); expect(a).not.toContain('Bağlantıyı kaldır'); expect(a).toContain('SignOutDialog'); expect(a).not.toMatch(/window\.confirm|confirm\(/);
    expect(rd('web-app/src/screens/profile.tsx')).toContain('SignOutDialog');
  });
});
describe('V4.3.142: bildirim satırı sınıfı sonuç penceresiyle (.rd) çakışmaz; Google dönüşü', () => {
  it('bildirim "okundu" sınıfı nread; .rd yalnız ResultDialog', () => {
    expect(rd('web-app/src/screens/notifcenter.tsx')).not.toContain("' rd'"); expect(rd('web-app/src/screens/notifcenter.tsx')).toContain("' nread'"); expect(rd('web-app/src/styles.css')).toContain('.nrow.nread .nm b'); expect(rd('web-app/src/styles.css')).not.toContain('.nrow.rd');
  });
  it('tarayıcı sayfası uygulamaya geri döner (futbolimp://oauth); manifest bu adresi karşılar; başarı penceresi yeşil', () => {
    expect(rd('server/src/oauth.ts')).toContain('intent://oauth#Intent;scheme=futbolimp'); expect(rd('web-app/android/app/src/main/AndroidManifest.xml')).toContain('android:host="oauth"');
    const o = rd('web-app/src/game/oauthClient.ts'); expect(o).toContain("tone: 'success'"); expect(o).toContain('Giriş başarılı!'); expect(rd('web-app/src/screens/account.tsx')).toContain("announceAuth(p, 'link')"); expect(rd('web-app/src/screens/onboarding.tsx')).toContain("announceAuth(p, 'login')"); /* V4.3.148: başarı artık kompakt AuthToast */
  });
});
describe('V4.3.144: büyük kayıt sıkıştırılarak gider; hata ayrıntısı gösterilir; kullanıcı bağlantı kaldıramaz', () => {
  it('sunucu gzip gövdeyi açar (express.json inflate); istemci büyük gövdeyi sıkıştırır', async () => {
    const express = (await import('express')).default; const { gzipSync } = await import('node:zlib'); const app = express(); app.put('/x', express.json({ limit: '8mb' }), (q, r) => r.json({ n: JSON.stringify(q.body).length }));
    const srv = app.listen(0); const port = (srv.address() as any).port; const big = JSON.stringify({ a: 'x'.repeat(3_000_000) });
    const r = await (await import('node:http')).request; await new Promise<void>((res, rej) => { const q = r({ port, method: 'PUT', path: '/x', headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' } }, (s) => { let d = ''; s.on('data', (c) => (d += c)); s.on('end', () => { expect(JSON.parse(d).n).toBe(big.length); res(); }); }); q.on('error', rej); q.end(gzipSync(big)); }); srv.close();
    expect(rd('web-app/src/game/online.ts')).toContain("hd['content-encoding'] = 'gzip'"); expect(rd('web-app/src/game/cloudsave.ts')).toContain('gzipOver');
  });
  it('kullanıcı Google/Facebook bağlantısını kaldıramaz (arayüz ve sunucu yolu yok); nginx yapılandırması 12m', () => {
    expect(rd('web-app/src/screens/account.tsx')).not.toMatch(/askUnlink|doUnlink/); expect(rd('server/src/app.ts')).not.toContain('oauth/unlink'); expect(rd('deploy/nginx.turkuazads.conf')).toContain('client_max_body_size 12m');
  });
});
describe('V4.3.145: Ayarlar > Hesap ve Oturum paneli', () => {
  it('panel widget kartının yerinde; widget silinmeden altta; misafir/bağlı durumları; bağlantı kaldırma sunulmaz', () => {
    const m = rd('web-app/src/screens/more.tsx'); expect(m.indexOf('<AccountPanel />')).toBeGreaterThan(0); expect(m.indexOf('<AccountPanel />')).toBeLessThan(m.indexOf('<WidgetCard />')); expect(m).toContain('<WidgetCard />');
    const p = rd('web-app/src/screens/accountPanel.tsx'); for (const t of ['Misafir hesap', 'Google ile oturum aç', 'Hesap bağlı', 'Hesabımı Yönet', 'Hesap Değiştir', "go('account')", 'doğrulandı']) expect(p).toContain(t);
    expect(p).not.toMatch(/unlink|Bağlantıyı kaldır|window\.confirm/); expect(p).toContain('LoginConflict'); // V4.3.147: çakışmada pencere doğrudan açılır expect(rd('web-app/src/screens/account.tsx')).toContain('takePendingConflict');
    expect(rd('web-app/src/ui/SignOutDialog.tsx')).toContain('Hesap değiştirilsin mi?');
  });
});
