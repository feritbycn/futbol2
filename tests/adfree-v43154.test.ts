// V4.3.154: geçiş reklamı + reklam kaldırma. Sunucu: hak hesabı (sunucu saati), Play doğrulama, tek kullanım, iade, geri yükleme, yönetim + denetim.
// İstemci: maç sayacı kuralları, sonuç ekranı çıkışı akışı. Gerçek Google Play / gerçek cihaz YOK: sahte doğrulayıcı ve sahte eklenti kullanılır.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';

const DAY = 86_400_000; const realFetch = globalThis.fetch;
const mkV = () => { const st: Record<string, string> = {}; const calls: string[] = []; return { st, calls, v: { verify: async (_sku: string, token: string) => { if (token.startsWith('boom')) throw new Error('net'); const s = st[token] ?? 'purchased'; return { valid: s === 'purchased', state: s as any }; }, acknowledge: async (t: string) => { calls.push('ack:' + t); }, consume: async (t: string) => { calls.push('con:' + t); } } }; };
const boot = async (withBilling = true) => {
  let t = Date.UTC(2026, 0, 10, 12); const V = mkV();
  const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', now: () => t, playVerifier: withBilling ? (V.v as any) : undefined }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (p: string, b?: any, h: any = {}, m?: string) => realFetch(base + p, { method: m || (b ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
  const adm = { 'x-admin-token': 'adm' }; const body = async (r: Response) => (await r.json()) as any;
  return { j, reg, adm, body, V, tick: (ms: number) => { t += ms; }, now: () => t, close: () => server.close() };
};

describe('V4.3.154 sunucu: reklam kaldırma hakkı', () => {
  it('varsayılan ayar; herkese açık ayar uçları; paket süreleri; sunucu saatiyle süre ve bitiş', async () => {
    const w = await boot(); const c = await w.body(await w.j('/api/adfree/cfg')); expect(c).toMatchObject({ enabled: true, startLevel: 6, every: 7, billing: true }); expect(c.sale).toEqual({ adfree_30d: true, adfree_90d: true, adfree_permanent: true });
    const a = await w.reg('ada'); const me0 = await w.body(await w.j('/api/adfree/me', undefined, a.h)); expect(me0.ent.active).toBe(false);
    const v = await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-aaaaaaaa', orderId: 'GPA.1' }, a.h)); expect(v.ok).toBe(true); expect(v.ent.active).toBe(true); expect(v.ent.until).toBe(w.now() + 30 * DAY);
    w.tick(10 * DAY); const me1 = await w.body(await w.j('/api/adfree/me', undefined, a.h)); expect(me1.ent.remainingMs).toBe(20 * DAY); expect(me1.serverNow).toBe(w.now());
    w.tick(21 * DAY); expect((await w.body(await w.j('/api/adfree/me', undefined, a.h))).ent.active).toBe(false); // süre bitti → hak yok
    w.close();
  });
  it('aynı satın alma bir kez uygulanır; başka hesap jetonu kullanamaz; onay + süreli üründe tüketim, kalıcıda yalnız onay', async () => {
    const w = await boot(); const a = await w.reg('ada'), b = await w.reg('bob');
    const r1 = await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-bbbbbbbb' }, a.h)); const until = r1.ent.until; expect(w.V.calls).toEqual(['ack:tok-30-bbbbbbbb', 'con:tok-30-bbbbbbbb']);
    const r2 = await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-bbbbbbbb' }, a.h)); expect(r2.replay).toBe(true); expect(r2.ent.until).toBe(until); // ikinci kez süre eklenmez
    const r3 = await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-bbbbbbbb' }, b.h); expect(r3.status).toBe(409); expect((await w.body(r3)).error).toBe('token_owned_by_other');
    const bp = await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_permanent', token: 'tok-perm-cccccc' }, b.h)); expect(bp.ent.permanent).toBe(true); expect(w.V.calls.filter((x) => x.includes('tok-perm'))).toEqual(['ack:tok-perm-cccccc']); // kalıcı: tüketilmez
    w.close();
  });
  it('süreli paketler üst üste biner (yeni süre mevcut bitişe eklenir); iade tek kaydı düşürür ve süre yeniden hesaplanır', async () => {
    const w = await boot(); const a = await w.reg('ada'); const t0 = w.now();
    await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-dddddddd' }, a.h); w.tick(5 * DAY);
    const r = await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_90d', token: 'tok-90-eeeeeeee' }, a.h)); expect(r.ent.until).toBe(t0 + 30 * DAY + 90 * DAY);
    const rf = await w.body(await w.j('/admin/adfree/refund', { token: 'tok-90-eeeeeeee', reason: 'Play iadesi' }, w.adm)); expect(rf.ok).toBe(true); expect(rf.ent.until).toBe(t0 + 30 * DAY); // yalnız 30 günlük kaldı
    expect((await w.body(await w.j('/admin/adfree/refund', { token: 'tok-90-eeeeeeee', reason: 'Play iadesi' }, w.adm))).ok).toBe(true); expect((await w.body(await w.j('/api/adfree/me', undefined, a.h))).ent.until).toBe(t0 + 30 * DAY); // tekrar iade ikinci kez düşürmez
    w.close();
  });
  it('kalıcı sahibine yeni paket uygulanmaz/onaylanmaz; geçersiz, bekleyen ve geçici hata: hak verilmez', async () => {
    const w = await boot(); const a = await w.reg('ada');
    expect((await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_permanent', token: 'tok-perm-ffffff' }, a.h))).ok).toBe(true);
    const x = await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-gggggggg' }, a.h); expect(x.status).toBe(409); expect((await w.body(x)).error).toBe('already_permanent'); expect(w.V.calls.some((c) => c.includes('tok-30-gggggggg'))).toBe(false);
    const b = await w.reg('bob'); w.V.st['tok-30-pending1'] = 'pending'; w.V.st['tok-30-cancel01'] = 'canceled';
    expect((await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-pending1' }, b.h))).error).toBe('pending'); expect((await w.body(await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-cancel01' }, b.h))).error).toBe('invalid_purchase');
    const t = await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'boom-12345678' }, b.h); expect(t.status).toBe(503); expect((await w.body(t)).error).toBe('billing_retry'); expect((await w.body(await w.j('/api/adfree/me', undefined, b.h))).ent.active).toBe(false);
    expect((await w.body(await w.j('/api/adfree/verify', { sku: 'bilinmeyen_sku', token: 'tok-xxxxxxxx' }, b.h))).error).toBe('unknown_sku');
    w.close();
  });
  it('geri yükleme: yeniden kurulum/başka cihazda hak hesaptan gelir; cihazdaki alımlar yeniden uygulanmaz; faturalandırma yoksa satın alma kapalı', async () => {
    const w = await boot(); const a = await w.reg('ada'); await w.j('/api/adfree/verify', { sku: 'adfree_90d', token: 'tok-90-hhhhhhhh' }, a.h);
    const rs = await w.body(await w.j('/api/adfree/restore', { items: [{ sku: 'adfree_90d', token: 'tok-90-hhhhhhhh' }] }, a.h)); expect(rs.ok).toBe(true); expect(rs.applied).toBe(0); expect(rs.ent.active).toBe(true); // yeni cihaz = aynı hesap → hak korunur
    const rs2 = await w.body(await w.j('/api/adfree/restore', { items: [{ sku: 'adfree_30d', token: 'tok-30-iiiiiiii' }] }, a.h)); expect(rs2.applied).toBe(1);
    w.close(); const n = await boot(false); const u = await n.reg('nob'); const nv = await n.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-jjjjjjjj' }, u.h); expect(nv.status).toBe(503); expect((await n.body(nv)).error).toBe('billing_not_configured'); n.close();
  });
});

describe('V4.3.154 sunucu: yönetim ve denetim', () => {
  it('ayarlar doğrulanır (seviye 1–200, aralık 1–100, birim kimliği biçimi, gerekçe zorunlu) ve her değişiklik denetim kaydına yazılır', async () => {
    const w = await boot(); const put = (cfg: any, reason = 'deneme') => w.j('/admin/adfree/cfg', { cfg, reason }, w.adm, 'PUT');
    expect((await put({ startLevel: 0 })).status).toBe(400); expect((await put({ every: 101 })).status).toBe(400); expect((await put({ unitId: 'abc' })).status).toBe(400); expect((await put({ every: 5 }, '')).status).toBe(400);
    const ok = await w.body(await put({ enabled: false, startLevel: 10, every: 3, unitId: 'ca-app-pub-4446596500153010/1234567890', sale: { adfree_90d: false } })); expect(ok.ok).toBe(true);
    const c = await w.body(await w.j('/api/adfree/cfg')); expect(c).toMatchObject({ enabled: false, startLevel: 10, every: 3, unitId: 'ca-app-pub-4446596500153010/1234567890' }); expect(c.sale.adfree_90d).toBe(false); expect(c.sale.adfree_30d).toBe(true);
    const au = await w.body(await w.j('/admin/admin-audit?limit=50', undefined, w.adm)); expect(au.items.some((x: any) => x.path === '/admin/adfree/cfg' && x.before && x.after && x.reason === 'deneme')).toBe(true);
    w.close();
  });
  it('test hesabına yönetici hakkı verilir/geri alınır, oyuncu sorgusu ve geçmiş çalışır; her işlem denetim kaydında; yetkisiz erişim reddedilir', async () => {
    const w = await boot(); const a = await w.reg('tester');
    expect((await w.j('/admin/adfree', undefined, {})).status).toBeGreaterThanOrEqual(401); expect((await w.j(`/admin/adfree/grant/${a.id}`, { days: 5, reason: 'x' }, a.h)).status).toBeGreaterThanOrEqual(401);
    expect((await w.j(`/admin/adfree/grant/${a.id}`, { days: 0, reason: 'test hesabı' }, w.adm)).status).toBe(400);
    const g = await w.body(await w.j(`/admin/adfree/grant/${a.id}`, { days: 7, reason: 'test hesabı' }, w.adm)); expect(g.ent.until).toBe(w.now() + 7 * DAY);
    const u = await w.body(await w.j(`/admin/adfree/user/${a.id}`, undefined, w.adm)); expect(u.ent.active).toBe(true); expect(u.records[0]).toMatchObject({ kind: 'admin', state: 'granted' });
    const e = await w.body(await w.j(`/admin/adfree/end/${a.id}`, { id: u.records[0].id, reason: 'bitti' }, w.adm)); expect(e.ent.active).toBe(false);
    const all = await w.body(await w.j('/admin/adfree', undefined, w.adm)); expect(all.recent[0]).toMatchObject({ uid: a.id, state: 'revoked' }); expect(all.stats.activeUsers).toBe(0);
    const au = await w.body(await w.j('/admin/admin-audit?limit=100', undefined, w.adm)); const paths = au.items.map((x: any) => x.path); expect(paths.some((p: string) => p.startsWith('/admin/adfree/grant/'))).toBe(true); expect(paths.some((p: string) => p.startsWith('/admin/adfree/end/'))).toBe(true);
    w.close();
  });
  it('Play yeniden doğrulama: iade edilen alım hakkı kaldırır; değişmeyen alıma dokunmaz', async () => {
    const w = await boot(); const a = await w.reg('ada'); await w.j('/api/adfree/verify', { sku: 'adfree_30d', token: 'tok-30-kkkkkkkk' }, a.h);
    const ok = await w.body(await w.j(`/admin/adfree/reconcile/${a.id}`, {}, w.adm)); expect(ok).toMatchObject({ ok: true, checked: 1, ended: 0 }); expect(ok.ent.active).toBe(true);
    w.V.st['tok-30-kkkkkkkk'] = 'canceled'; const rf = await w.body(await w.j(`/admin/adfree/reconcile/${a.id}`, {}, w.adm)); expect(rf).toMatchObject({ checked: 1, ended: 1 }); expect(rf.ent.active).toBe(false);
    w.close();
  });
});

// ---- İstemci
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
describe('V4.3.154 istemci: maç sayacı', () => {
  let X: typeof import('../web-app/src/game/adxCount');
  beforeEach(async () => { (globalThis as any).localStorage = store(); vi.resetModules(); X = await import('../web-app/src/game/adxCount'); });
  it('1–5. seviyede sayılmaz (sayaç 0 kalır); 6. seviyeden sonra sıfırdan başlar, 7. maçta sıra gelir; kayıtta saklanır', () => {
    const s: any = { managerLevel: 5 }; for (let i = 0; i < 20; i++) X.adxCount(s); expect(s.adx.n).toBe(0); expect(X.adxDue(s)).toBe(false);
    s.managerLevel = 6; for (let i = 0; i < 6; i++) X.adxCount(s); expect(s.adx.n).toBe(6); expect(X.adxDue(s)).toBe(false); X.adxCount(s); expect(s.adx.n).toBe(7); expect(X.adxDue(s)).toBe(true);
    const copy = JSON.parse(JSON.stringify(s)); expect(copy.adx.n).toBe(7); // kayıt serileşir → uygulama kapanınca sıfırlanmaz
  });
  it('ayar (başlangıç seviyesi/aralık/kapalı) uygulanır; reklam kaldırma aktifken sayılmaz, süre bitince yeni sayaç başlar', () => {
    X.writeCfg({ enabled: true, startLevel: 3, every: 2, unitId: '' }); const s: any = { managerLevel: 3 }; X.adxCount(s); X.adxCount(s); expect(X.adxDue(s)).toBe(true);
    X.writeCfg({ enabled: false, startLevel: 3, every: 2, unitId: '' }); expect(X.adxDue(s)).toBe(false); X.writeCfg({ enabled: true, startLevel: 3, every: 2, unitId: '' });
    X.writeEnt({ perm: false, until: Date.now() + 5 * DAY, off: 0 }); X.adxCount(s); expect(s.adx.n).toBe(0); expect(X.adxDue(s)).toBe(false); // aktif paket: sayılmaz
    X.writeEnt({ perm: false, until: Date.now() - 1000, off: 0 }); X.adxCount(s); expect(s.adx.n).toBe(1); // paket bitti → sıfırdan 1
    X.writeEnt({ perm: true, until: 0, off: 0 }); X.adxCount(s); expect(s.adx.n).toBe(0);
  });
});

describe('V4.3.154 istemci: geçiş reklamı yalnız sonuç ekranından çıkarken', () => {
  const mkPlugin = (o: { failPrepare?: boolean; failShow?: boolean } = {}) => ({ initialize: vi.fn(async () => {}), prepareInterstitial: vi.fn(async () => { if (o.failPrepare) throw new Error('no fill'); return {}; }), showInterstitial: vi.fn(async () => { if (o.failShow) throw new Error('x'); }) });
  let ent: any = { active: false, permanent: false, until: 0, remainingMs: 0 }; let cfgRes: any = { ok: true, data: { enabled: true, startLevel: 6, every: 7, unitId: 'ca-app-pub-4446596500153010/1111111111', sale: {}, billing: true, serverNow: 0, skus: [] } }; let sess: any = { id: 7 };
  vi.doMock('../web-app/src/game/online', () => ({ getSess: () => sess, api: async (_m: string, p: string) => (p === '/api/adfree/cfg' ? cfgRes : { ok: true, data: { ent, serverNow: Date.now() } }) }));
  const run = async (plugin: any, level = 6, n = 7) => {
    (globalThis as any).localStorage = store(); (globalThis as any).window = { Capacitor: { Plugins: { AdMob: plugin } } }; (globalThis as any).__fiEnv = { DEV: false };
    vi.resetModules(); const { useStore } = await import('../web-app/src/game/store'); const I = await import('../web-app/src/game/adInter'); I.__reset();
    useStore.setState({ save: { managerLevel: level, adx: { n } } as any, screen: 'report' } as any); return { useStore, I };
  };
  beforeEach(() => { ent = { active: false, permanent: false, until: 0, remainingMs: 0 }; cfgRes = { ok: true, data: { enabled: true, startLevel: 6, every: 7, unitId: 'ca-app-pub-4446596500153010/1111111111', sale: {}, billing: true, serverNow: 0, skus: [] } }; sess = { id: 7 }; });
  it('sıra gelince sonuç ekranında yüklenir, çıkışta gösterilir ve sayaç sıfırlanır', async () => {
    const p = mkPlugin(); const { useStore, I } = await run(p); expect(await I.preload()).toBe(true);
    expect(p.prepareInterstitial).toHaveBeenCalledWith({ adId: 'ca-app-pub-4446596500153010/1111111111', isTesting: false }); expect(p.showInterstitial).not.toHaveBeenCalled(); // sonuç ekranındayken GÖSTERİLMEZ
    expect(await I.showIfReady()).toBe(true); expect(p.showInterstitial).toHaveBeenCalledTimes(1); expect((useStore.getState().save as any).adx.n).toBe(0);
  });
  it('sıra gelmediyse / seviye yetmiyorsa / kapalıysa / birim yoksa yüklenmez; reklam kaldırma aktifse gösterilmez ve sayaç sıfırlanır', async () => {
    let p = mkPlugin(); let r = await run(p, 6, 6); expect(await r.I.preload()).toBe(false); expect(p.prepareInterstitial).not.toHaveBeenCalled();
    p = mkPlugin(); r = await run(p, 5, 50); expect(await r.I.preload()).toBe(false); expect(p.prepareInterstitial).not.toHaveBeenCalled();
    cfgRes.data.enabled = false; p = mkPlugin(); r = await run(p); expect(await r.I.preload()).toBe(false); cfgRes.data.enabled = true;
    cfgRes.data.unitId = ''; p = mkPlugin(); r = await run(p); expect(await r.I.preload()).toBe(false); expect(p.prepareInterstitial).not.toHaveBeenCalled(); cfgRes.data.unitId = 'ca-app-pub-4446596500153010/1111111111';
    ent = { active: true, permanent: true, until: 0, remainingMs: 0 }; p = mkPlugin(); r = await run(p); expect(await r.I.preload()).toBe(false); expect(p.prepareInterstitial).not.toHaveBeenCalled(); expect((r.useStore.getState().save as any).adx.n).toBe(0);
  });
  it('yükleme/gösterim hatası, ağ yokluğu, hak doğrulanamaması: reklam gösterilmez, hata fırlatılmaz, sayaç korunur (ilerleme engellenmez)', async () => {
    let p = mkPlugin({ failPrepare: true }); let r = await run(p); expect(await r.I.preload()).toBe(false); expect(await r.I.showIfReady()).toBe(false); expect((r.useStore.getState().save as any).adx.n).toBe(7);
    p = mkPlugin({ failShow: true }); r = await run(p); expect(await r.I.preload()).toBe(true); expect(await r.I.showIfReady()).toBe(false); expect((r.useStore.getState().save as any).adx.n).toBe(7);
    cfgRes = { ok: false, status: 0 }; p = mkPlugin(); r = await run(p); expect(await r.I.preload()).toBe(false); expect(p.prepareInterstitial).not.toHaveBeenCalled();
    cfgRes = { ok: true, data: { enabled: true, startLevel: 6, every: 7, unitId: 'ca-app-pub-4446596500153010/1111111111' } }; p = mkPlugin(); r = await run(p); expect(await r.I.showIfReady()).toBe(false); // hazır değilse çıkışta bekleme/gösterim yok
  });
  it('yalnız sonuç ekranı geçişleri tetikler: başka ekran geçişlerinde (açılış, menü, maç sırası) reklam yok', async () => {
    const p = mkPlugin(); const { useStore, I } = await run(p); I.startInterstitial();
    useStore.setState({ screen: 'home' } as any); await new Promise((r) => setTimeout(r, 20)); useStore.setState({ screen: 'live' } as any); await new Promise((r) => setTimeout(r, 20)); expect(p.prepareInterstitial).not.toHaveBeenCalled(); expect(p.showInterstitial).not.toHaveBeenCalled();
    useStore.setState({ screen: 'report' } as any); await new Promise((r) => setTimeout(r, 60)); expect(p.prepareInterstitial).toHaveBeenCalledTimes(1); useStore.setState({ screen: 'home' } as any); await new Promise((r) => setTimeout(r, 40)); expect(p.showInterstitial).toHaveBeenCalledTimes(1);
  });
});

describe('V4.3.154 yapı: market sekmesi, Android, yönetim paneli', () => {
  it('market: Reklam Kaldırma sekmesi, 3 paket, Play fiyatı, onay ekranı, geri yükleme; window.confirm yok', () => {
    const m = readFileSync('web-app/src/screens/market.tsx', 'utf8'); expect(m).toContain("'reklam'"); expect(m).toContain('AdFreeShop');
    const u = readFileSync('web-app/src/ui/AdFreeShop.tsx', 'utf8'); for (const k of ['adfree_30d', 'adfree_90d', 'adfree_permanent', 'En Popüler', 'Satın alımları geri yükle', 'Kalıcı olarak aktif', 'Zorunlu geçiş reklamları kaldırılır', 'askConfirm', 'PB.prices']) expect(u).toContain(k); expect(u).not.toMatch(/window\.confirm|[^a-zA-Z.]confirm\(/); expect(u).not.toMatch(/29,99|69,99|149,99/); // fiyat Play'den gelir
    const css = readFileSync('web-app/src/styles.css', 'utf8'); expect(css.split('/* V4.3.154: Market > Reklam Kaldırma')[1]).not.toContain('env(safe-area');
  });
  it('Android: PlayBilling eklentisi kayıtlı ve bağımlılık ekli; AdMob geçiş API\'si kullanılıyor', () => {
    expect(readFileSync('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java', 'utf8')).toContain('registerPlugin(PlayBillingPlugin.class)');
    const j = readFileSync('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/PlayBillingPlugin.java', 'utf8'); for (const k of ['@CapacitorPlugin(name = "PlayBilling")', 'queryProducts', 'purchase', 'queryOwned', 'launchBillingFlow']) expect(j).toContain(k);
    expect(readFileSync('web-app/android/app/build.gradle', 'utf8')).toContain('com.android.billingclient:billing');
  });
  it('yönetim paneli: görünüm kayıtlı (konsol + sayfa), yetki kuralı var, textarea yok', () => {
    const a = readFileSync('admin-panel/index.html', 'utf8'); expect(a).toContain("['adfree','payments.read']"); expect(a).toContain('async adfree(el)'); expect(a).not.toContain('<textarea');
    const c = readFileSync('admin-panel/console.html', 'utf8'); expect(c).toContain('adfree:['); expect(c).toContain("'c:adfree'");
    expect(readFileSync('server/src/adminAuth.ts', 'utf8')).toContain('shop-refund|adfree');
  });
});
