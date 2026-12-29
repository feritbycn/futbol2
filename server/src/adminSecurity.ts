// V4.3.245 — Yönetim paneli güvenliği: zorunlu 2FA (TOTP, RFC 6238), cihaz kaydı, sunucu taraflı oturumlar.
// Oturum/cihaz/bilet anahtarları 256 bit rastgeledir; veritabanında yalnız SHA-256 özeti durur ve tarayıcıya HttpOnly + Secure + SameSite=Strict çerezle verilir.
// 2FA gizli anahtarı AES-256-GCM ile şifreli, kurtarma kodları anahtarlı özet (HMAC) olarak saklanır. Hiçbiri günlüklere yazılmaz.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import QR from 'qrcode';
import type { Store } from './store';
import type { AdminAuth } from './adminAuth';

const MIN = 60_000, H = 60 * MIN, DAY = 24 * H;
export const SES_MS = 8 * H, IDLE_MS = 2 * H, DEV_MS = 180 * DAY, TICKET_MS = 10 * MIN, LOCK_MS = 15 * MIN, TRUST_MS = 30 * DAY, MAX_FAIL = 5, STEP = 30;
/** Panel tek kişiye (kurucu) aittir: hangi giriş yolu kullanılırsa kullanılsın TEK 2FA kaydı geçerlidir; ikinci bir giriş yolunu ele geçiren biri kendi telefonunu tanıtamaz. */
const SUB = 'kurucu';
export const C_SES = 'fi_adm', C_DEV = 'fi_adm_dev';
const sha = (x: string) => createHash('sha256').update(x).digest('hex'); const rnd = () => randomBytes(32).toString('base64url');
const eq = (a: string, b: string) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return timingSafeEqual(x, y); };

// ---- TOTP
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const b32enc = (b: Buffer) => { let bits = '', o = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) o += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return o; };
export const b32dec = (s: string) => { let bits = ''; for (const c of s.toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += B32.indexOf(c).toString(2).padStart(5, '0'); const o: number[] = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
export function hotp(secret: Buffer, counter: number): string { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(counter)); const h = createHmac('sha1', secret).update(m).digest(); const o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0'); }
export const totpAt = (b32: string, t: number) => hotp(b32dec(b32), Math.floor(t / 1000 / STEP));

export interface UaInfo { type: 'Telefon' | 'Tablet' | 'Bilgisayar'; browser: string; os: string; name: string }
/** Yalnız GÖSTERİM içindir; güvenlik kararı tarayıcı bilgisine dayanmaz. */
export function parseUa(raw: unknown): UaInfo {
  const u = String(raw || '').slice(0, 400); const v = (re: RegExp) => (re.exec(u)?.[1] || '').split('.')[0]; const br = /EdgA?\//.test(u) ? `Edge ${v(/EdgA?\/([\d.]+)/)}` : /OPR\//.test(u) ? `Opera ${v(/OPR\/([\d.]+)/)}` : /SamsungBrowser\//.test(u) ? `Samsung Internet ${v(/SamsungBrowser\/([\d.]+)/)}` : /(Firefox|FxiOS)\//.test(u) ? `Firefox ${v(/(?:Firefox|FxiOS)\/([\d.]+)/)}` : /(Chrome|CriOS)\//.test(u) ? `Chrome ${v(/(?:Chrome|CriOS)\/([\d.]+)/)}` : /Safari\//.test(u) && /Version\//.test(u) ? `Safari ${v(/Version\/([\d.]+)/)}` : 'Bilinmeyen tarayıcı';
  const os = /iPad/.test(u) ? 'iPadOS' : /iPhone|iPod/.test(u) ? 'iOS' : /Android/.test(u) ? `Android ${v(/Android ([\d.]+)/)}`.trim() : /Windows/.test(u) ? 'Windows' : /CrOS/.test(u) ? 'ChromeOS' : /Mac OS X/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : 'Bilinmeyen sistem'; const type = /iPad|Tablet/.test(u) || (/Android/.test(u) && !/Mobile/.test(u)) ? 'Tablet' : /Mobi|iPhone|Android/.test(u) ? 'Telefon' : 'Bilgisayar'; return { type, browser: br, os, name: `${br} · ${os}` };
}

interface Tfa { ct: string; at: number; last: number; rec: string[] }
interface Ses { id: string; sub: string; name: string; dev: string; ua: UaInfo; ip: string; at: number; seen: number; exp: number }
interface Dev { /** V4.3.246 "30 gün hatırla": bu ana kadar bu cihazda parola yeter, kod sorulmaz */ trust?: number; id: string; sub: string; name: string; ua: UaInfo; ip: string; at: number; seen: number; exp: number }
interface Tick { sub: string; name: string; via: 'acct' | 'token'; exp: number; setup?: string }
interface Ev { at: number; ev: string; name: string; ip: string; dev: string; ok: boolean }
export interface Who { name: string; roles: string[]; legacy: boolean; uid?: number; sid?: string; sub?: string }
type Err = { error: string; until?: number };
export interface SecOpts { key: string; legacyToken?: string; now?: () => number; notify?: (text: string) => Promise<unknown> }

export class AdminSecurity {
  private k: Buffer; private mk: Buffer; private chain: Promise<unknown> = Promise.resolve(); private now: () => number;
  constructor(private store: Store, private auth: AdminAuth, private o: SecOpts) { this.k = Buffer.from(hkdfSync('sha256', o.key, 'fi-admin-2fa', 'aes', 32)); this.mk = Buffer.from(hkdfSync('sha256', o.key, 'fi-admin-2fa', 'mac', 32)); this.now = o.now || Date.now; }
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('admsec', f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private enc(x: string, sub: string) { const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', this.k, iv); c.setAAD(Buffer.from(sub)); const d = Buffer.concat([c.update(x, 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map((b) => b.toString('base64url')).join('.'); }
  private dec(x: string, sub: string): string | null { try { const [iv, tag, d] = x.split('.').map((s) => Buffer.from(s, 'base64url')); const c = createDecipheriv('aes-256-gcm', this.k, iv); c.setAAD(Buffer.from(sub)); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); } catch { return null; } }
  private recH = (c: string) => createHmac('sha256', this.mk).update(c.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
  /** Güvenlik günlüğü: olay, ad, IP, cihaz. Kod/anahtar/parola/oturum değeri ASLA yazılmaz. */
  private async ev(ev: string, name: string, req: express.Request, ok: boolean) { const e: Ev = { at: this.now(), ev, name: name.slice(0, 40), ip: String(req.ip || ''), dev: parseUa(req.headers['user-agent']).name, ok }; await this.store.kvUpdate<Ev[]>('admsec:log', (l) => [e, ...(l || [])].slice(0, 300)); await this.auth.audit({ admin: e.name, roles: [], legacy: false, method: 'AUTH', path: `security.${ev}`, perm: 'login', status: ok ? 200 : 401, ip: e.ip, device: e.dev }); }
  private async tfa(sub: string) { return (await this.store.kvGet(`adm2fa:${sub}`)) as Tfa | undefined; }
  private async locked(sub: string): Promise<number> { const f = (await this.store.kvGet(`adm2fail:${sub}`)) as { n: number; until: number } | undefined; return f && f.until > this.now() ? f.until : 0; }
  /** Başarısız deneme: 5. denemede 15 dk engel. */
  private async miss(sub: string): Promise<Err> { let until = 0; await this.store.kvUpdate<{ n: number; until: number }>(`adm2fail:${sub}`, (c) => { const n = (c?.n || 0) + 1; until = n >= MAX_FAIL ? this.now() + LOCK_MS : 0; return { n: until ? 0 : n, until }; }); return until ? { error: 'locked', until } : { error: 'bad_code' }; }
  private okReset(sub: string) { return this.store.kvPut(`adm2fail:${sub}`, { n: 0, until: 0 }); }
  /** Kod penceresi ±30 sn; kullanılmış (veya daha eski) adım bir daha kabul edilmez. Döner: eşleşen adım. */
  private step(secret: string, code: string, last: number): number | null { if (!/^\d{6}$/.test(code)) return null; const s = b32dec(secret), c = Math.floor(this.now() / 1000 / STEP); let hit: number | null = null; for (const d of [0, -1, 1]) if (eq(hotp(s, c + d), code) && c + d > last && hit === null) hit = c + d; return hit; }
  /** 2FA kodunu ya da kurtarma kodunu tek kullanımlık olarak tüketir. */
  private async consume(sub: string, code: string): Promise<{ ok: true; rec: boolean; left: number } | Err> {
    const u = await this.locked(sub); if (u) return { error: 'locked', until: u }; const raw = String(code || '').trim(); let out: { ok: true; rec: boolean; left: number } | null = null, broken = false;
    await this.store.kvUpdate<Tfa>(`adm2fa:${sub}`, (t) => { out = null; if (!t) return undefined; const dg = raw.replace(/\s/g, ''); if (/^\d{6}$/.test(dg)) { const sec = this.dec(t.ct, sub); if (!sec) { broken = true; return undefined; } const st = this.step(sec, dg, t.last); if (st === null) return undefined; out = { ok: true, rec: false, left: t.rec.length }; return { ...t, last: st }; } const h = this.recH(raw); if (!t.rec.includes(h)) return undefined; const rec = t.rec.filter((x) => x !== h); out = { ok: true, rec: true, left: rec.length }; return { ...t, rec }; });
    if (broken) return { error: 'key_changed' }; if (!out) return this.miss(sub); await this.okReset(sub); return out;
  }
  private newCodes() { return Array.from({ length: 10 }, () => { let s = ''; for (const b of randomBytes(10)) s += 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]; return `${s.slice(0, 5)}-${s.slice(5)}`; }); }

  // ---- çerez / istek
  private cookies(q: express.Request) { const o: Record<string, string> = {}; for (const p of String(q.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } return o; }
  private local = (q: express.Request) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(String(q.headers.host || ''));
  private setC(q: express.Request, r: express.Response, k: string, v: string, ms: number, path: string) { r.append('Set-Cookie', `${k}=${v}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(ms / 1000)}${this.local(q) ? '' : '; Secure'}`); }
  private setSes(q: express.Request, r: express.Response, v: string, ms: number) { this.setC(q, r, C_SES, v, ms, '/'); }

  // ---- giriş
  /** 1. adım: parola (veya kurulum/acil durum jetonu). Oturum AÇMAZ; yalnız 10 dk geçerli bilet verir. Tek istisna: kurucunun kodla doğrulayıp "30 gün hatırla" dediği, sunucu kaydı geçerli cihaz. */
  async first(q: express.Request, r: express.Response): Promise<any> {
    const b = q.body || {}; let via: 'acct' | 'token' = 'acct', name = String(b.name || '').toLowerCase().slice(0, 32); const ipk = `admfail:tok:${sha(String(q.ip || '')).slice(0, 16)}`;
    if (typeof b.token === 'string' && b.token) { via = 'token'; name = 'kurucu-jetonu'; const f = ((await this.store.kvGet(ipk)) || { n: 0, until: 0 }) as { n: number; until: number }; if (f.until > this.now()) return { error: 'locked', until: f.until }; const t = this.o.legacyToken || ''; if (!t || !eq(b.token.trim(), t)) { f.n++; if (f.n >= MAX_FAIL) { f.n = 0; f.until = this.now() + LOCK_MS; } await this.store.kvPut(ipk, f); await this.ev('login.password', name, q, false); return { error: 'bad_credentials' }; } }
    else { const o: any = await this.auth.login(name, String(b.password || '')); if (o.error) { await this.ev('login.password', name, q, false); return { error: o.error }; } if (!this.allowed(o.roles)) { await this.ev('login.not_allowed', name, q, false); return { error: 'not_allowed' }; } }
    const sub = SUB; const u = await this.locked(sub); if (u) return { error: 'locked', until: u }; const t = await this.tfa(sub); const dv = await this.device(q, sub);
    if (t && dv && (dv.trust || 0) > this.now()) { await this.ev('login.trusted', name, q, true); await this.open(q, r, { sub, name, via, exp: 0 }); return { ok: true, step: 'done' }; }
    const tk = rnd(); await this.store.kvPut(`admtick:${sha(tk)}`, { sub, name, via, exp: this.now() + TICKET_MS } as Tick); await this.ev('login.password', name, q, true);
    return { ok: true, step: t ? 'code' : 'setup', ticket: tk, device: { ...parseUa(q.headers['user-agent']), ip: String(q.ip || ''), at: this.now(), known: !!dv } };
  }
  /** Panele yalnız kurucu (owner) girebilir; 2FA doğru olsa bile diğer roller reddedilir. */
  private allowed(roles: string[]) { return roles.includes('owner'); }
  private async tick(tk: unknown): Promise<{ k: string; t: Tick } | null> { if (typeof tk !== 'string' || tk.length > 80) return null; const k = `admtick:${sha(tk)}`; const t = (await this.store.kvGet(k)) as Tick | undefined; if (!t) return null; if (t.exp <= this.now()) { await this.store.kvDel(k); return null; } return { k, t }; }
  private async pack(sub: string, name: string) { const secret = b32enc(randomBytes(20)); const lb = encodeURIComponent(`Futbol İmparatorluğu:${name === "kurucu-jetonu" ? "kurucu" : name}`); const uri = `otpauth://totp/${lb}?secret=${secret}&issuer=${encodeURIComponent('Futbol İmparatorluğu')}&algorithm=SHA1&digits=6&period=${STEP}`; return { ct: this.enc(secret, sub), out: { ok: true, key: secret.match(/.{1,4}/g)!.join(' '), qr: await QR.toString(uri, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 }) } }; }
  /** İlk kurulum: yalnız 2FA'sı OLMAYAN hesap için. Kod onaylanana kadar hiçbir şey etkinleşmez. */
  async setup(q: express.Request): Promise<any> { const x = await this.tick(q.body?.ticket); if (!x) return { error: 'ticket_expired' }; if (await this.tfa(x.t.sub)) return { error: 'already_set' }; const p = await this.pack(x.t.sub, x.t.name); await this.store.kvPut(x.k, { ...x.t, setup: p.ct }); return p.out; }
  private async enroll(sub: string, ct: string, code: string, replace: boolean): Promise<{ ok: true; codes: string[] } | Err> {
    const u = await this.locked(sub); if (u) return { error: 'locked', until: u }; const sec = this.dec(ct, sub); if (!sec) return { error: 'ticket_expired' }; const st = this.step(sec, String(code || '').replace(/\s/g, ''), 0); if (st === null) return this.miss(sub); const codes = this.newCodes(); const t: Tfa = { ct, at: this.now(), last: st, rec: codes.map(this.recH) };
    if (replace) await this.store.kvPut(`adm2fa:${sub}`, t); else if (!(await this.store.kvPutIfAbsent(`adm2fa:${sub}`, t))) return { error: 'already_set' }; await this.okReset(sub); return { ok: true, codes };
  }
  async confirm(q: express.Request, r: express.Response): Promise<any> { const x = await this.tick(q.body?.ticket); if (!x || !x.t.setup) return { error: 'ticket_expired' }; const e = await this.enroll(x.t.sub, x.t.setup, q.body?.code, false); if ('error' in e) { await this.ev('2fa.setup', x.t.name, q, false); return e; } await this.store.kvDel(x.k); await this.ev('2fa.setup', x.t.name, q, true); await this.open(q, r, x.t); return { ok: true, codes: e.codes }; }
  async verify(q: express.Request, r: express.Response): Promise<any> {
    const x = await this.tick(q.body?.ticket); if (!x) return { error: 'ticket_expired' }; if (!(await this.identity(x.t.name))) return { error: 'not_allowed' }; const c = await this.consume(x.t.sub, q.body?.code); if ('error' in c) { await this.ev(c.error === 'locked' ? '2fa.locked' : '2fa.code', x.t.name, q, false); return c; }
    await this.store.kvDel(x.k); await this.ev(c.rec ? '2fa.recovery' : '2fa.code', x.t.name, q, true); await this.open(q, r, x.t, q.body?.remember === true && !c.rec); if (c.rec) await this.o.notify?.(`Yönetim paneline kurtarma koduyla giriş yapıldı (${parseUa(q.headers['user-agent']).name}, IP ${q.ip}). Kalan kod: ${c.left}.`); return { ok: true, ...(c.rec ? { recoveryLeft: c.left } : {}) };
  }
  // ---- cihaz + oturum
  private async device(q: express.Request, sub: string): Promise<Dev | null> { const v = this.cookies(q)[C_DEV]; if (!v || v.length > 80) return null; const d = (await this.store.kvGet(`admdev:${sha(v)}`)) as Dev | undefined; return d && d.sub === sub && d.exp > this.now() ? d : null; }
  private async open(q: express.Request, r: express.Response, t: Tick, remember = false) {
    const ua = parseUa(q.headers['user-agent']), ip = String(q.ip || ''), n = this.now(); let d = await this.device(q, t.sub); const isNew = !d; const tr = remember ? { trust: n + TRUST_MS } : {};
    if (d) await this.store.kvPut(`admdev:${sha(this.cookies(q)[C_DEV])}`, { ...d, ua, name: ua.name, ip, seen: n, ...tr }); else { const v = rnd(); d = { id: randomBytes(8).toString('hex'), sub: t.sub, name: ua.name, ua, ip, at: n, seen: n, exp: n + DEV_MS, ...tr }; await this.store.kvPut(`admdev:${sha(v)}`, d); this.setC(q, r, C_DEV, v, DEV_MS, '/admin'); }
    const old = this.cookies(q)[C_SES]; if (old) await this.store.kvDel(`admsess:${sha(old)}`); const v = rnd(); const s: Ses = { id: randomBytes(8).toString('hex'), sub: t.sub, name: t.name, dev: d.id, ua, ip, at: n, seen: n, exp: n + SES_MS }; await this.store.kvPut(`admsess:${sha(v)}`, s); this.setSes(q, r, v, SES_MS); await this.ev('session.open', t.name, q, true);
    if (isNew) { await this.ev('device.new', t.name, q, true); await this.o.notify?.(`Yönetim paneline yeni cihazdan giriş: ${ua.type}, ${ua.name}, IP ${ip}. Sen değilsen "Güvenlik ve Oturumlar"dan oturumu sonlandır ve parolanı değiştir.`); }
  }
  /** Oturum sahibinin GÜNCEL yetkisi (hesap devre dışı/rol değişimi anında etkili). */
  private async identity(name: string): Promise<Who | null> { if (name === 'kurucu-jetonu') return this.o.legacyToken ? { name, roles: ['owner'], legacy: true } : null; const a = (await this.auth.accounts()).find((x) => x.name === name); if (!a || a.disabled || !this.allowed(a.roles)) return null; return { name: a.name, roles: a.roles, legacy: false, uid: a.uid }; }
  async who(q: express.Request): Promise<Who | null> {
    const v = this.cookies(q)[C_SES]; if (!v || v.length > 80) return null; const k = `admsess:${sha(v)}`; const s = (await this.store.kvGet(k)) as Ses | undefined; if (!s) return null; const t = this.now(); if (s.exp <= t || t - s.seen > IDLE_MS) { await this.store.kvDel(k); return null; }
    /* CSRF: durum değiştiren istek panelin kendisinden gelmelidir */ if (q.method !== 'GET' && q.method !== 'HEAD' && q.headers['x-adm'] !== '1') return null;
    const w = await this.identity(s.name); if (!w) { await this.store.kvDel(k); return null; } if (t - s.seen > MIN) await this.store.kvUpdate<Ses>(k, (c) => (c ? { ...c, seen: t, ip: String(q.ip || c.ip) } : undefined)); return { ...w, sid: s.id, sub: s.sub };
  }
  private async all<T>(p: string) { return (await this.store.kvList(p)).map((x) => ({ k: x.key, v: x.value as T })); }
  async endWhere(f: (s: Ses) => boolean) { let n = 0; for (const x of await this.all<Ses>('admsess:')) if (f(x.v)) { await this.store.kvDel(x.k); n++; } return n; }
  /** Cihaz(lar)ın "30 gün hatırla" iznini kaldırır; sonraki girişte kod yine istenir. */
  async forget(f: (d: Dev) => boolean) { let n = 0; for (const x of await this.all<Dev>('admdev:')) if (x.v.trust && f(x.v)) { await this.store.kvUpdate<Dev>(x.k, (c) => (c ? { ...c, trust: undefined } : undefined)); n++; } return n; }
  /** Oturumu uzaktan kapatılan cihaz hatırlanmaz da. */
  private async endAndForget(f: (s: Ses) => boolean) { const ds = new Set((await this.all<Ses>('admsess:')).filter((x) => f(x.v)).map((x) => x.v.dev)); const n = await this.endWhere(f); await this.forget((d) => ds.has(d.id)); return n; }
  /** Hesabın parolası değişince/kapatılınca açık oturumları düşer. */
  async endAccount(name: string, keep?: string) { await this.forget(() => true); return this.endWhere((s) => s.name === name.toLowerCase() && s.id !== keep); }
  async view(w: Who) {
    const t = this.now(); const own = w.roles.includes('owner'); const ss = (await this.all<Ses>('admsess:')).map((x) => x.v).filter((s) => s.exp > t && t - s.seen <= IDLE_MS && (own || s.sub === w.sub)); const ds = (await this.all<Dev>('admdev:')).map((x) => x.v).filter((d) => d.exp > t && (own || d.sub === w.sub)); const f = await this.tfa(w.sub!);
    const pub = (x: Ses | Dev) => ({ id: x.id, name: x.name, type: x.ua.type, browser: x.ua.browser, os: x.ua.os, ip: x.ip, at: x.at, seen: x.seen }); const first = new Map(ds.map((d) => [d.id, d.at]));
    return { sessions: ss.sort((a, b) => b.seen - a.seen).map((s) => ({ ...pub(s), account: s.name, name: s.ua.name, firstLogin: first.get(s.dev) || s.at, exp: s.exp, current: s.id === w.sid })), devices: ds.sort((a, b) => b.seen - a.seen).map((d) => ({ ...pub(d), trust: (d.trust || 0) > t ? d.trust : 0, current: ss.some((s) => s.id === w.sid && s.dev === d.id) })), tfa: { at: f?.at || 0, recoveryLeft: f?.rec.length || 0 }, log: own ? (((await this.store.kvGet('admsec:log')) as Ev[]) || []).slice(0, 60) : [], serverNow: t };
  }
  /** 2FA değiştirme ve kurtarma kodu yenileme: parola + geçerli 2FA kodu yeniden istenir. */
  async reauth(q: express.Request, w: Who): Promise<{ ok: true } | Err> {
    const b = q.body || {}; const u = await this.locked(w.sub!); if (u) return { error: 'locked', until: u }; const pw = String(b.password || ''); const good = w.legacy ? !!this.o.legacyToken && eq(pw.trim(), this.o.legacyToken) : !((await this.auth.login(w.name, pw)) as any).error; if (!good) { await this.ev('reauth', w.name, q, false); const m = await this.miss(w.sub!); return m.error === 'locked' ? m : { error: 'bad_credentials' }; }
    const c = await this.consume(w.sub!, b.code); await this.ev('reauth', w.name, q, 'ok' in c); return 'ok' in c ? { ok: true } : c;
  }
  async rotate(q: express.Request, w: Who): Promise<any> { const a = await this.reauth(q, w); if ('error' in a) return a; const p = await this.pack(w.sub!, w.name); const tk = rnd(); await this.store.kvPut(`admtick:${sha(tk)}`, { sub: w.sub!, name: w.name, via: 'acct', exp: this.now() + TICKET_MS, setup: p.ct } as Tick); return { ...p.out, ticket: tk }; }
  async rotateConfirm(q: express.Request, w: Who): Promise<any> { const x = await this.tick(q.body?.ticket); if (!x || !x.t.setup || x.t.sub !== w.sub) return { error: 'ticket_expired' }; const e = await this.enroll(w.sub!, x.t.setup, q.body?.code, true); await this.ev('2fa.changed', w.name, q, 'ok' in e); if ('error' in e) return e; await this.store.kvDel(x.k); await this.endWhere((s) => s.sub === w.sub && s.id !== w.sid); await this.forget(() => true); await this.o.notify?.('Yönetim panelinin iki aşamalı doğrulaması değiştirildi; diğer oturumlar kapatıldı.'); return e; }
  async newRecovery(q: express.Request, w: Who): Promise<any> { const a = await this.reauth(q, w); if ('error' in a) return a; const codes = this.newCodes(); await this.store.kvUpdate<Tfa>(`adm2fa:${w.sub}`, (t) => (t ? { ...t, rec: codes.map(this.recH) } : undefined)); await this.ev('2fa.recovery_renewed', w.name, q, true); return { ok: true, codes }; }
  async sweep() { const t = this.now(); for (const p of ['admsess:', 'admdev:', 'admtick:']) for (const x of await this.all<{ exp: number }>(p)) if (x.v.exp <= t) await this.store.kvDel(x.k); }

  register(app: express.Express, admin: express.RequestHandler) {
    const lim = rateLimit({ windowMs: 15 * MIN, limit: 60, standardHeaders: true, legacyHeaders: false }); const ST: Record<string, number> = { locked: 429, bad_credentials: 401, bad_code: 401, ticket_expired: 410, not_allowed: 403, already_set: 409, key_changed: 409 }; const send = (r: express.Response, x: any) => r.status(x?.error ? ST[x.error] || 400 : 200).json(x); const w = (q: express.Request) => (q as any).admin as Who;
    app.use('/admin', (q, r, n) => { r.setHeader('Cache-Control', 'no-store'); if (String(q.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'http' && !/"https"/.test(String(q.headers['cf-visitor'] || ''))) return r.status(426).json({ error: 'https_required' }); n(); });
    app.post('/admin/login', lim, async (q, r) => send(r, await this.first(q, r))); app.post('/admin/2fa/setup', lim, async (q, r) => send(r, await this.setup(q))); app.post('/admin/2fa/confirm', lim, async (q, r) => send(r, await this.confirm(q, r))); app.post('/admin/2fa/verify', lim, async (q, r) => send(r, await this.verify(q, r)));
    app.get('/admin/security', admin, async (q, r) => r.json(await this.view(w(q))));
    app.post('/admin/security/logout', admin, async (q, r) => { await this.endWhere((s) => s.id === w(q).sid); await this.ev('session.logout', w(q).name, q, true); this.setSes(q, r, '', 0); r.json({ ok: true }); });
    app.post('/admin/security/end-others', admin, async (q, r) => { const n = await this.endAndForget((s) => s.id !== w(q).sid && (w(q).roles.includes('owner') || s.sub === w(q).sub)); await this.ev('session.end_others', w(q).name, q, true); r.json({ ok: true, n }); });
    app.post('/admin/security/end-all', admin, async (q, r) => { const own = w(q).roles.includes('owner'), sub = w(q).sub; const n = await this.endWhere((s) => own || s.sub === sub); for (const x of await this.all<Dev>('admdev:')) if (own || x.v.sub === sub) await this.store.kvDel(x.k); await this.ev('session.end_all', w(q).name, q, true); this.setSes(q, r, '', 0); r.json({ ok: true, n }); });
    app.post('/admin/security/session/:id/end', admin, async (q, r) => { const n = await this.endAndForget((s) => s.id === q.params.id && (w(q).roles.includes('owner') || s.sub === w(q).sub)); if (n) await this.ev('session.end', w(q).name, q, true); r.status(n ? 200 : 404).json(n ? { ok: true } : { error: 'not_found' }); });
    app.post('/admin/security/device/:id/forget', admin, async (q, r) => { const n = await this.forget((d) => d.id === q.params.id && (w(q).roles.includes('owner') || d.sub === w(q).sub)); if (n) await this.ev('device.forget', w(q).name, q, true); r.status(n ? 200 : 404).json(n ? { ok: true } : { error: 'not_found' }); });
    app.post('/admin/security/device/:id/revoke', admin, async (q, r) => { let n = 0; for (const x of await this.all<Dev>('admdev:')) if (x.v.id === q.params.id && (w(q).roles.includes('owner') || x.v.sub === w(q).sub)) { await this.store.kvDel(x.k); n++; } if (n) { await this.endWhere((s) => s.dev === q.params.id); await this.ev('device.revoke', w(q).name, q, true); } r.status(n ? 200 : 404).json(n ? { ok: true } : { error: 'not_found' }); });
    app.post('/admin/security/2fa/change', admin, lim, async (q, r) => send(r, await this.rotate(q, w(q)))); app.post('/admin/security/2fa/change-confirm', admin, lim, async (q, r) => send(r, await this.rotateConfirm(q, w(q)))); app.post('/admin/security/2fa/recovery', admin, lim, async (q, r) => send(r, await this.newRecovery(q, w(q))));
  }
}
