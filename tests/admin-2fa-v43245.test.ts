// V4.3.245 — yönetim paneli 2FA, yeni cihaz ve oturum güvenliği (gerçek HTTP sunucusu üzerinden)
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { b32dec, b32enc, hotp, parseUa, totpAt } from '../server/src/adminSecurity';
import { reset2fa } from '../server/src/admin2faReset';

const TOK = 'kurulum-jetonu-cok-uzun-rastgele', KEY = 'j'.repeat(40), PW = 'Kurucu-Parola-9911';
const UA1 = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', UA2 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const open: any[] = []; let store: MemoryStore, now: number, base: string;
async function up(extra: any = {}) { const a: any = createApp(store, { jwtSecret: KEY, adminToken: TOK, admin2fa: true, now: () => now, founderIds: [1], ...extra }); await new Promise<void>((r) => a.server.listen(0, r)); open.push(a.server); base = `http://127.0.0.1:${a.server.address().port}`; return a; }
class Br { jar: Record<string, string> = {}; raw: string[] = []; constructor(public ua = UA1) {}
  async j(m: string, p: string, b?: any, h: Record<string, string> = {}) { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-adm': '1', 'user-agent': this.ua, cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), ...h }, body: b ? JSON.stringify(b) : undefined }); for (const c of r.headers.getSetCookie()) { this.raw.push(c); const [kv] = c.split(';'); const i = kv.indexOf('='); if (/Max-Age=0/.test(c)) delete this.jar[kv.slice(0, i)]; else this.jar[kv.slice(0, i)] = kv.slice(i + 1); } return { s: r.status, b: (await r.json().catch(() => ({}))) as any }; } }
const code = (key: string, dt = 0) => totpAt(key, now + dt); const tick = (s = 31) => { now += s * 1000; };
async function enroll(br: Br) { const l = await br.j('POST', '/admin/login', { token: TOK }); expect(l.b.step).toBe('setup'); const q = await br.j('POST', '/admin/2fa/setup', { ticket: l.b.ticket }); const key = q.b.key.replace(/ /g, ''); const c = await br.j('POST', '/admin/2fa/confirm', { ticket: l.b.ticket, code: code(key) }); expect(c.s).toBe(200); tick(); return { key, codes: c.b.codes as string[], qr: q.b.qr as string }; }
async function login(br: Br, key: string, cd?: string) { const l = await br.j('POST', '/admin/login', { token: TOK }); expect(l.b.step).toBe('code'); const r = await br.j('POST', '/admin/2fa/verify', { ticket: l.b.ticket, code: cd ?? code(key) }); return { ...r, l: l.b }; }
beforeEach(async () => { store = new MemoryStore(); now = Date.parse('2026-12-29T12:00:00Z'); await up(); });
afterAll(() => open.forEach((s) => s.close()));

describe('TOTP', () => {
  it('RFC 4226/6238 örnek değerleriyle uyumlu (Google Authenticator standardı)', () => {
    const k = Buffer.from('12345678901234567890'); expect([0, 1, 2, 9].map((c) => hotp(k, c))).toEqual(['755224', '287082', '359152', '520489']); expect(totpAt(b32enc(k), 59_000)).toBe('287082'); expect(totpAt(b32enc(k), 1111111109_000)).toBe('081804'); expect(b32dec(b32enc(k)).equals(k)).toBe(true);
  });
  it('cihaz türü/tarayıcı/sistem gösterimi', () => { expect(parseUa(UA1)).toMatchObject({ type: 'Bilgisayar', browser: 'Chrome 140', os: 'Windows' }); expect(parseUa(UA2)).toMatchObject({ type: 'Telefon', browser: 'Safari 18', os: 'iOS' }); });
});

describe('giriş', () => {
  it('mevcut kurucu ADMIN_TOKEN ile kurulum yapabilir: QR + elle anahtar + kod onayı + 10 kurtarma kodu; onaysız hiçbir şey etkinleşmez', async () => {
    const b = new Br(); const l = await b.j('POST', '/admin/login', { token: TOK }); expect(l.b.device).toMatchObject({ type: 'Bilgisayar', browser: 'Chrome 140', os: 'Windows', known: false }); expect(l.b.device.ip).toBeTruthy(); await b.j('POST', '/admin/2fa/setup', { ticket: l.b.ticket });
    expect((await b.j('POST', '/admin/2fa/confirm', { ticket: l.b.ticket, code: '000000' })).s).toBe(401); expect((await b.j('GET', '/admin/me')).s).toBe(401);
    const b2 = new Br(); const e = await enroll(b2); expect(e.qr).toContain('<svg'); expect(e.key).toMatch(/^[A-Z2-7]{32}$/); expect(new Set(e.codes).size).toBe(10); expect((await b2.j('GET', '/admin/me')).b.roles).toEqual(['owner']);
  });
  it('doğru parola + doğru kod girer; çerez HttpOnly + SameSite=Strict (alan adında Secure)', async () => {
    const e = await enroll(new Br()); const a = new Br(); expect((await login(a, e.key)).s).toBe(200); expect((await a.j('GET', '/admin/me')).s).toBe(200); expect(readFileSync('server/src/adminSecurity.ts', 'utf8')).toContain("this.local(q) ? '' : '; Secure'"); expect(a.raw).toHaveLength(2);
    expect(a.raw.every((c) => /HttpOnly/.test(c) && /SameSite=Strict/.test(c))).toBe(true);
  });
  it('kurucu hesabı (ad+parola) AYNI doğrulayıcıyı kullanır; hatalı parola 2. adıma geçemez', async () => {
    const a = new Br(); const e = await enroll(a); expect((await a.j('POST', '/admin/accounts', { name: 'ferit', password: PW, roles: ['owner'] })).s).toBe(200); const b = new Br(UA2);
    expect((await b.j('POST', '/admin/login', { name: 'ferit', password: 'yanlis-parola' })).b.ticket).toBeUndefined(); const l = await b.j('POST', '/admin/login', { name: 'ferit', password: PW }); expect(l.b.step).toBe('code'); expect((await b.j('GET', '/admin/me')).s).toBe(401);
    expect((await b.j('POST', '/admin/2fa/setup', { ticket: l.b.ticket })).b.error).toBe('already_set'); expect((await b.j('POST', '/admin/2fa/verify', { ticket: l.b.ticket, code: code(e.key) })).s).toBe(200); expect((await b.j('GET', '/admin/me')).b.name).toBe('ferit');
  });
  it('hatalı kod, süresi dolmuş kod ve kullanılmış kod reddedilir', async () => {
    const { key } = await enroll(new Br()); const wrong = String((Number(code(key)) + 1) % 1e6).padStart(6, '0'); expect((await login(new Br(), key, wrong)).b.error).toBe('bad_code');
    const old = code(key); tick(95); expect((await login(new Br(), key, old)).b.error).toBe('bad_code');
    const c = code(key); expect((await login(new Br(), key, c)).s).toBe(200); expect((await login(new Br(), key, c)).b.error).toBe('bad_code'); // aynı kod ikinci kez
  });
  it('eşzamanlı iki istekte aynı kod yalnız bir oturum açar', async () => { const { key } = await enroll(new Br()); const c = code(key); const r = await Promise.all([1, 2, 3].map(() => login(new Br(), key, c))); expect(r.filter((x) => x.s === 200)).toHaveLength(1); });
  it('5 hatalı kodda 15 dk engel: doğru kod da kabul edilmez; süre dolunca açılır', async () => {
    const { key } = await enroll(new Br()); let r: any; for (let i = 0; i < 5; i++) r = await login(new Br(), key, 'AAAAA-AAAA' + i); expect(r.s).toBe(429); expect(r.b.until - now).toBe(900_000);
    expect((await new Br().j('POST', '/admin/login', { token: TOK })).s).toBe(429); now += 901_000; expect((await login(new Br(), key)).s).toBe(200);
  });
  it('giriş bileti 10 dakikada ölür', async () => { const { key } = await enroll(new Br()); const b = new Br(); const l = await b.j('POST', '/admin/login', { token: TOK }); now += 601_000; expect((await b.j('POST', '/admin/2fa/verify', { ticket: l.b.ticket, code: code(key) })).s).toBe(410); });
  it('kurtarma koduyla giriş: bir kez çalışır, sayaç düşer, kurucuya haber verilir', async () => {
    const e = await enroll(new Br()); const b = new Br(UA2); const r = await login(b, e.key, e.codes[3].toLowerCase()); expect(r.s).toBe(200); expect(r.b.recoveryLeft).toBe(9); expect((await login(new Br(), e.key, e.codes[3])).s).toBe(401); expect((await b.j('GET', '/admin/security')).b.tfa.recoveryLeft).toBe(9); expect(JSON.stringify(await store.kvGet('admfeed'))).toContain('kurtarma koduyla');
  });
});

describe('yetki', () => {
  it('2FA oturumu olmadan hiçbir /admin yolu açılmaz; ADMIN_TOKEN başlığı ve eski JWT artık geçmez', async () => {
    const src = ['app', 'adManager', 'gifts', 'career', 'adFreeRoutes', 'announcements', 'feedbackRoutes', 'adminOpsRoutes', 'clanRoutes', 'supportRoutes', 'shopRoutes', 'skorx', 'discRoutes', 'adminSecurity'].map((f) => readFileSync(`server/src/${f}.ts`, 'utf8')).join('\n');
    const routes = [...src.matchAll(/app\.(get|post|put|delete)\('(\/admin\/[^']*)'/g)].map((m) => [m[1].toUpperCase(), m[2].replace(/:\w+/g, '1')]).filter(([, p]) => !/^\/admin\/(login|2fa\/)/.test(p)); routes.push(['GET', '/admin/ops/stats'], ['GET', '/admin/ops/players'], ['GET', '/admin/audit'], ['GET', '/admin/reports'], ['GET', '/admin/support/tickets']);
    expect(routes.length).toBeGreaterThan(180); const { default: jwt } = await import('../server/node_modules/jsonwebtoken/index.js' as any).catch(() => import('jsonwebtoken' as any)); await store.kvPut('admacct:eski', { name: 'eski', salt: 'x', hash: 'x', roles: ['owner'], createdAt: 0, by: 't' }); const old = jwt.sign({ adm: 'eski', typ: 'admin' }, KEY, { expiresIn: '8h' });
    const bad: string[] = []; for (const [m, p] of routes) { const r = await new Br().j(m, p, m === 'GET' ? undefined : {}, { 'x-admin-token': TOK, authorization: `Bearer ${old}` }); if (r.s !== 401) bad.push(`${m} ${p} ${r.s}`); } expect(bad).toEqual([]);
  }, 60_000);
  it('oyun içi yönetici/moderatör ve kurucu dışı panel hesapları doğru parola + kodla bile giremez', async () => {
    const a = new Br(); const e = await enroll(a); for (const role of ['support', 'ops', 'economy', 'finance', 'auditor']) { await a.j('POST', '/admin/accounts', { name: `p_${role}`, password: PW, roles: [role] }); const r = await new Br().j('POST', '/admin/login', { name: `p_${role}`, password: PW }); expect([r.s, r.b.error, r.b.ticket]).toEqual([403, 'not_allowed', undefined]); }
    const g = await new Br().j('POST', '/api/register', { username: 'modoyuncu', password: 'oyun-parolasi' }); const uid = g.b.user.id; await store.kvPut(`role:${uid}`, { role: 'admin', at: now }); const h = { authorization: `Bearer ${g.b.token}` };
    for (const p of ['/admin/me', '/admin/users', '/admin/security', '/admin/ops/stats']) expect((await new Br().j('GET', p, undefined, h)).s).toBe(401); expect((await new Br().j('POST', '/admin/login', { name: 'modoyuncu', password: 'oyun-parolasi' })).s).toBe(401);
    // giriş biletinden sonra yetkisi alınan hesap kodu doğru girse de içeri alınmaz; açık oturumu da hemen düşer
    await a.j('POST', '/admin/accounts', { name: 'ikinci', password: PW, roles: ['owner'] }); const b = new Br(); const l = await b.j('POST', '/admin/login', { name: 'ikinci', password: PW }); await a.j('PUT', '/admin/accounts/ikinci', { roles: ['support'] }); expect((await b.j('POST', '/admin/2fa/verify', { ticket: l.b.ticket, code: code(e.key) })).s).toBe(403);
  });
  it('üretimde kapatılamaz: NODE_ENV=production iken admin2fa:false yok sayılır; üretim girişi 2FA ile kurar', async () => {
    const o = process.env.NODE_ENV; process.env.NODE_ENV = 'production'; try { await up({ admin2fa: false }); } finally { process.env.NODE_ENV = o; } expect((await new Br().j('GET', '/admin/me', undefined, { 'x-admin-token': TOK })).s).toBe(401); expect(readFileSync('server/src/index.ts', 'utf8')).toContain('admin2fa: true');
  });
  it('şifresiz (http) erişim ve başka siteden gelen istek reddedilir', async () => { const a = new Br(); await enroll(a); expect((await a.j('GET', '/admin/me', undefined, { 'x-forwarded-proto': 'http' })).s).toBe(426); expect((await a.j('GET', '/admin/me', undefined, { 'x-forwarded-proto': 'https' })).s).toBe(200); expect((await a.j('POST', '/admin/security/end-others', {}, { 'x-adm': '' })).s).toBe(401); });
});

describe('cihaz ve oturum', () => {
  it('yeni cihaz: bildirim gider; tanınan cihazda gitmez ama kod yine istenir; User-Agent/IP taklidi cihazı tanıtmaz', async () => {
    const a = new Br(); const e = await enroll(a); const n0 = ((await store.kvGet('admfeed')) as any).items.length; const b = new Br(UA2); await login(b, e.key); tick(); const items = ((await store.kvGet('admfeed')) as any).items; expect(items.length).toBe(n0 + 1); expect(items.at(-1).text).toContain('Safari 18'); expect(JSON.stringify((await store.kvList('')).filter((x) => !x.key.startsWith('adm')))).toMatch(/yeni cihazdan giriş: Telefon, Safari 18/);
    const r = await login(b, e.key); tick(); expect(r.l.device.known).toBe(true); expect(r.l.step).toBe('code'); expect(((await store.kvGet('admfeed')) as any).items.length).toBe(n0 + 1); expect((await login(new Br(UA2), e.key)).l.device.known).toBe(false);
  });
  it('oturum listesi + uzaktan sonlandırma: kapanan oturum anahtarı hemen ve kalıcı olarak geçersiz', async () => {
    const a = new Br(); const e = await enroll(a); const b = new Br(UA2); await login(b, e.key); tick(); const v = (await a.j('GET', '/admin/security')).b; expect(v.sessions).toHaveLength(2); expect(v.sessions.filter((x: any) => x.current)).toHaveLength(1); const t = v.sessions.find((x: any) => !x.current); expect(t).toMatchObject({ type: 'Telefon', browser: 'Safari 18', os: 'iOS' }); expect(t.firstLogin).toBeLessThan(now); expect(t.ip).toBeTruthy();
    const stolen = { ...b.jar }; expect((await b.j('GET', '/admin/me')).s).toBe(200); expect((await a.j('POST', `/admin/security/session/${t.id}/end`, {})).s).toBe(200); expect((await b.j('GET', '/admin/me')).s).toBe(401); await login(b, e.key); const c = new Br(UA2); c.jar = stolen; expect((await c.j('GET', '/admin/me')).s).toBe(401); expect((await a.j('GET', '/admin/me')).s).toBe(200);
  });
  it('diğerlerini kapat / bu cihazdan çık / tüm cihazlardan çık', async () => {
    const a = new Br(); const e = await enroll(a); const bs = [new Br(UA2), new Br(UA2)]; for (const b of bs) { await login(b, e.key); tick(); } expect((await a.j('POST', '/admin/security/end-others', {})).b.n).toBe(2); for (const b of bs) expect((await b.j('GET', '/admin/me')).s).toBe(401); expect((await a.j('GET', '/admin/me')).s).toBe(200);
    const ck = { ...a.jar }; await a.j('POST', '/admin/security/logout', {}); const r = new Br(); r.jar = ck; expect((await r.j('GET', '/admin/me')).s).toBe(401);
    await login(a, e.key); tick(); await login(bs[0], e.key); tick(); expect((await a.j('POST', '/admin/security/end-all', {})).s).toBe(200); for (const b of [a, bs[0]]) expect((await b.j('GET', '/admin/me')).s).toBe(401); expect((await login(bs[0], e.key)).l.device.known).toBe(false);
  });
  it('cihaz kaydı kaldırılınca oturumu da kapanır; hareketsizlik ve azami süre oturumu bitirir', async () => {
    const a = new Br(); const e = await enroll(a); const b = new Br(UA2); await login(b, e.key); tick(); const d = (await a.j('GET', '/admin/security')).b.devices.find((x: any) => !x.current); await a.j('POST', `/admin/security/device/${d.id}/revoke`, {}); expect((await b.j('GET', '/admin/me')).s).toBe(401); now += 2 * 3600_000 + 1000; expect((await a.j('GET', '/admin/me')).s).toBe(401);
    await login(a, e.key); for (let i = 0; i < 8; i++) { now += 3500_000; await a.j('GET', '/admin/me'); } now += 1000_000; expect((await a.j('GET', '/admin/me')).s).toBe(401);
  });
  it('sunucu yeniden başlayınca 2FA, oturum, cihaz ve kurtarma kodları korunur', async () => {
    const a = new Br(); const e = await enroll(a); await up(); expect((await a.j('GET', '/admin/me')).s).toBe(200); expect((await a.j('GET', '/admin/security')).b.tfa.recoveryLeft).toBe(10); await a.j('POST', '/admin/security/logout', {}); const r = await login(a, e.key); expect(r.s).toBe(200); expect(r.l.device.known).toBe(true);
  });
});

describe('30 gün hatırla', () => {
  const L = (b: Br, h: any = { token: TOK }) => b.j('POST', '/admin/login', h); const rem = async (b: Br, key: string, cd?: string) => { const l = await L(b); const r = await b.j('POST', '/admin/2fa/verify', { ticket: l.b.ticket, code: cd ?? code(key), remember: true }); tick(); return r; };
  it('işaretlenen cihazda 30 gün yalnız parola yeter; yanlış parola, başka cihaz ve süre sonu kod ister', async () => {
    const e = await enroll(new Br()); const b = new Br(UA2); expect((await rem(b, e.key)).s).toBe(200); await b.j('POST', '/admin/security/logout', {}); expect((await b.j('GET', '/admin/me')).s).toBe(401); expect((await L(b, { token: 'yanlis' })).s).toBe(401); expect((await b.j('GET', '/admin/me')).s).toBe(401);
    now += 29 * 86400_000; const l = await L(b); expect(l.b).toEqual({ ok: true, step: 'done' }); expect((await b.j('GET', '/admin/me')).s).toBe(200); expect((await L(new Br(UA2))).b.step).toBe('code'); now += 2 * 86400_000; expect((await L(b)).b.step).toBe('code');
  });
  it('işaretlenmezse ve kurtarma koduyla girilirse hatırlanmaz', async () => { const e = await enroll(new Br()); const b = new Br(); await login(b, e.key); tick(); expect((await L(b)).b.step).toBe('code'); const c = new Br(); expect((await rem(c, e.key, e.codes[0])).s).toBe(200); expect((await L(c)).b.step).toBe('code'); });
  it('uzaktan sonlandırma, diğerlerini kapatma, hatırlamayı kaldırma, tüm cihazlardan çıkış, 2FA ve parola değişimi hatırlamayı siler', async () => {
    const a = new Br(); const e = await enroll(a); const b = new Br(UA2); let k = e.key; const sec = async () => (await a.j('GET', '/admin/security')).b;
    const acts: (() => Promise<any>)[] = [async () => a.j('POST', `/admin/security/session/${(await sec()).sessions.find((x: any) => !x.current).id}/end`, {}), () => a.j('POST', '/admin/security/end-others', {}), async () => a.j('POST', `/admin/security/device/${(await sec()).devices.find((x: any) => x.trust).id}/forget`, {}), async () => { await a.j('POST', '/admin/accounts', { name: 'ferit', password: PW, roles: ['owner'] }); return a.j('PUT', '/admin/accounts/ferit', { password: PW + '2' }); },
      async () => { const q = await a.j('POST', '/admin/security/2fa/change', { password: TOK, code: code(k) }); tick(); k = q.b.key.replace(/ /g, ''); const r = await a.j('POST', '/admin/security/2fa/change-confirm', { ticket: q.b.ticket, code: code(k) }); tick(); return r; }, () => a.j('POST', '/admin/security/end-all', {})];
    for (const f of acts) { expect((await rem(b, k)).s).toBe(200); expect((await f()).s).toBe(200); expect((await L(b)).b.step).toBe('code'); }
  });
});

describe('anahtar güvenliği', () => {
  it('2FA değiştirme parola + kod ister; eski telefon geçersiz olur, diğer oturumlar kapanır', async () => {
    const a = new Br(); const e = await enroll(a); const b = new Br(UA2); await login(b, e.key); tick(); expect((await a.j('POST', '/admin/security/2fa/change', { password: 'yanlis', code: code(e.key) })).b.error).toBe('bad_credentials'); expect((await a.j('POST', '/admin/security/2fa/change', { password: TOK, code: '12' })).b.error).toBe('bad_code'); const q = await a.j('POST', '/admin/security/2fa/change', { password: TOK, code: code(e.key) }); expect(q.s).toBe(200); tick(); const nk = q.b.key.replace(/ /g, '');
    expect((await a.j('POST', '/admin/security/2fa/change-confirm', { ticket: q.b.ticket, code: code(nk) })).b.codes).toHaveLength(10); tick(); expect((await b.j('GET', '/admin/me')).s).toBe(401); expect((await login(new Br(), e.key)).s).toBe(401); expect((await login(new Br(), nk, e.codes[0])).s).toBe(401); expect((await login(new Br(), nk)).s).toBe(200);
  });
  it('kurtarma kodu yenileme eski kodları geçersiz kılar', async () => { const a = new Br(); const e = await enroll(a); const r = await a.j('POST', '/admin/security/2fa/recovery', { password: TOK, code: code(e.key) }); expect(r.b.codes).toHaveLength(10); expect((await login(new Br(), e.key, e.codes[0])).s).toBe(401); expect((await login(new Br(), e.key, r.b.codes[0])).s).toBe(200); });
  it('veritabanında ve günlüklerde gizli anahtar, kurtarma kodu, parola, kod ya da oturum anahtarı düz metin bulunmaz', async () => {
    const a = new Br(); const e = await enroll(a); await a.j('POST', '/admin/accounts', { name: 'ferit', password: PW, roles: ['owner'] }); const c = code(e.key); await a.j('POST', '/admin/security/2fa/recovery', { password: TOK, code: c }); await new Promise((r) => setTimeout(r, 50)); const dump = JSON.stringify((await store.kvList('')).filter((x) => x.key.startsWith('adm')));
    for (const s of [e.key, TOK, PW, ...e.codes, ...e.codes.map((x) => x.replace('-', '')), ...Object.values(a.jar)]) expect(dump.includes(s)).toBe(false); const logs = JSON.stringify((await store.kvList('')).filter((x) => /^adm(audit|sec|feed)/.test(x.key))); expect(logs).toContain('security.2fa.setup'); expect(logs).not.toContain(`"${c}"`);
  });
  it('acil sıfırlama yalnız sunucu kabuğundan: oturumları düşürür ve yeniden kurulum ister, girişi atlatmaz', async () => { const a = new Br(); await enroll(a); expect(await reset2fa(store)).toBeGreaterThan(2); expect((await a.j('GET', '/admin/me')).s).toBe(401); expect((await new Br().j('POST', '/admin/login', { token: 'yanlis' })).s).toBe(401); expect((await new Br().j('POST', '/admin/login', { token: TOK })).b.step).toBe('setup'); expect(readFileSync('server/src/app.ts', 'utf8')).not.toContain('admin2faReset'); });
});

describe('arayüz', () => {
  it('oturum anahtarı betiğe/sessionStorage\'a yazılmaz; ekran ve ortalama kartı yerinde', () => { const c = readFileSync('admin-panel/console.html', 'utf8'), k = readFileSync('admin-panel/index.html', 'utf8'); for (const h of [c, k]) { expect(h).not.toContain('x-admin-token'); expect(h).not.toMatch(/sessionStorage\.setItem/); } expect(c).toContain('Güvenlik ve Oturumlar'); expect(c).toContain('Oturumu Sonlandır'); expect(c).toContain('innerHTML=`${dauCard(o.dau)}'); });
});
