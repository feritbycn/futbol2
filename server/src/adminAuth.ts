// 49/64 Yönetim paneli güvenliği: tek paylaşımlı ADMIN_TOKEN yerine admin hesapları + rol/izin (RBAC), denetim kaydı (zincirli, silinemez),
// kilitlenme (brute-force) koruması. ADMIN_TOKEN yalnız "ilk kurulum / acil durum" erişimidir (owner), denetimde 'legacy' diye işaretlenir ve kapatılabilir.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type express from 'express';
import type { Store } from './store';

export const PERMS = ['users.read', 'users.ban', 'payments.read', 'payments.write', 'config.read', 'config.write', 'tournaments.write', 'social.moderate', 'ops.read', 'audit.read', 'admins.manage', 'live.read', 'live.source', 'live.publish', 'live.test', 'sponsor.manage', 'sponsor.finance'] as const;
export type Perm = (typeof PERMS)[number];
export const ROLES: Record<string, Perm[] | ['*']> = {
  owner: ['*'],
  finance: ['payments.read', 'payments.write', 'ops.read', 'config.read', 'audit.read'],
  economy: ['config.read', 'config.write', 'tournaments.write', 'ops.read', 'live.read', 'live.source', 'live.publish'],
  ops: ['ops.read', 'users.read', 'users.ban', 'config.read', 'tournaments.write', 'live.read', 'live.test'],
  support: ['users.read', 'social.moderate', 'ops.read'],
  sponsor: ['sponsor.manage', 'config.read'],
  sponsor_finance: ['sponsor.manage', 'sponsor.finance', 'config.read'],
  auditor: ['audit.read', 'users.read', 'payments.read', 'config.read', 'ops.read', 'live.read'],
};
/** Yol → gereken izin. İlk eşleşen kazanır; eşleşmeyen yol yalnız owner'a açıktır (varsayılan ret). */
const RULES: [RegExp, Record<string, Perm>][] = [
  [/^\/admin\/sponsor\/(deal\/payment|revenue|prices|packages|calc|offers?|offer\/.*)$/, { '*': 'sponsor.finance' }], [/^\/admin\/sponsor\//, { '*': 'sponsor.manage' }],
  [/^\/admin\/complaints\/cats$/, { GET: 'social.moderate', '*': 'config.write' }], [/^\/admin\/complaints\/(?!finalize)/, { '*': 'social.moderate' }], [/^\/admin\/complaints$/, { '*': 'social.moderate' }],
  [/^\/admin\/airivals\//, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/roles\//, { '*': 'admins.manage' }],  [/^\/admin\/market\/(signals|ledger|retention)$/, { GET: 'config.read' }], [/^\/admin\/market\/review$/, { '*': 'config.write' }], [/^\/admin\/events$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/academy$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/gm\/cfg$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/daily-gift(\/log)?$/, { GET: 'config.read', '*': 'admins.manage' }] /* ayarları yalnız kurucu değiştirir */, [/^\/admin\/rental$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/np$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/rankfx/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/chatpool(\/(cfg|msg|import|preview))?$/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/gift-camps(\/.*)?$/, { GET: 'payments.read', '*': 'payments.write' }],
  [/^\/admin\/ads-mgr(\/act)?$/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/clancd(\/(cfg|user\/\d+))?$/, { GET: "config.read", "*": "config.write" }],
  [/^\/admin\/aihire(\/(cfg|team(\/\d+)?))?$/, { GET: "config.read", "*": "config.write" }],
  [/^\/admin\/chat\/history$/, { GET: 'social.moderate' }],
  [/^\/admin\/trainxfer(\/.*)?$/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/modapp\/(accept|remove-mod)(\/.*)?$/, { '*': 'admins.manage' }], [/^\/admin\/modapp\/perf\/\d+\/\d+\/(approve|reject)$/, { '*': 'admins.manage' }], [/^\/admin\/modapp\/cfg$/, { '*': 'config.write' }], [/^\/admin\/modapp(\/.*)?$/, { '*': 'social.moderate' }],
  [/^\/admin\/chatguide(\/.*)?$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/chatconv(\/(list|cfg|scenario|toggle|stop))?$/, { GET: "config.read", "*": "config.write" }], [/^\/admin\/gifts$/, { GET: 'payments.read', '*': 'payments.write' }], [/^\/admin\/automod(\/.*)?$/, { GET: 'social.moderate', '*': 'social.moderate' }], [/^\/admin\/(feed|staff-reports(\/\d+)?)$/, { GET: 'social.moderate' }], [/^\/admin\/clanstats(\/(cfg|redistribute))?$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/upg$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/eco\//, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/rank\/(cfg|weeks)/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/test-access\//, { GET: 'users.read', '*': 'admins.manage' }], [/^\/admin\/promo/, { GET: 'users.read', "*": 'admins.manage' }], [/^\/admin\/cases/, { GET: 'users.read', '*': 'admins.manage' }], [/^\/admin\/profile\//, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/lf\/tests?/, { GET: 'live.read', '*': 'live.test' }], [/^\/admin\/lf\/(team\/[^/]+\/status|source\/[^/]+\/publish)/, { '*': 'live.publish' }], [/^\/admin\/lf\/selection/, { '*': 'live.publish' }], [/^\/admin\/lf\//, { GET: 'live.read', '*': 'live.source' }],
  [/^\/admin\/ops\/purchases/, { GET: 'payments.read' }], [/^\/admin\/ops\/(words|chat)/, { GET: 'social.moderate', '*': 'social.moderate' }], [/^\/admin\/ops\/(cfg|srcmax)/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/ops\/logs\/raw/, { GET: 'audit.read' }],
  [/^\/admin\/ops\/directive\/\d+$/, { '*': 'payments.write' }],
  [/^\/admin\/ops\/players\/\d+\/role/, { GET: 'users.read', '*': 'admins.manage' }], [/^\/admin\/ops\/clans\/\d+\/balance/, { '*': 'payments.write' }],
  [/^\/admin\/ops\//, { GET: 'users.read', '*': 'users.ban' }],
  [/^\/admin\/ops\/purchases/, { GET: 'payments.read' }], [/^\/admin\/ops\/(words|chat)/, { GET: 'social.moderate', '*': 'social.moderate' }], [/^\/admin\/ops\/(cfg|srcmax)/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/ops\//, { GET: 'users.read', '*': 'users.ban' }],
  [/^\/admin\/me$/, { GET: 'users.read' }], // me: herhangi bir oturum yeter (aşağıda özel işlenir)
  [/^\/admin\/accounts/, { '*': 'admins.manage' }],
  [/^\/admin\/(admin-audit|audit)/, { '*': 'audit.read' }],
  [/^\/admin\/users$/, { GET: 'users.read' }], [/^\/admin\/user-log\//, { GET: 'users.read' }], [/^\/admin\/ban\//, { '*': 'users.ban' }],
  [/^\/admin\/screen-gates/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/(shop-skus|shop-refund|adfree|wallet\/|skx\/cancel)/, { GET: 'payments.read', '*': 'payments.write' }],
  [/^\/admin\/clan\/[^/]+\/ledger\/verify/, { '*': 'ops.read' }], [/^\/admin\/clan\/[^/]+\/ledger\//, { GET: 'payments.read', '*': 'payments.write' }],
  [/^\/admin\/wars(\/(clan-auto|seed|seed-cfg|recalc|seed\/history))?$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/rank-rewards/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/announcements/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/(disc-cfg|clan-cfg|club-config|career-cfg|stadium-cfg|var-cfg|train-cfg|notif-cfg|config-log)/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/(disc-stats|disc-suspects|skx\/suspicious|overview|release-status)/, { '*': 'ops.read' }],
  [/^\/admin\/tournaments/, { '*': 'tournaments.write' }], [/^\/admin\/social\//, { '*': 'social.moderate' }], [/^\/admin\/feedback\/cfg$/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/feedback\/[^/]+\/reward(\/cancel)?$/, { '*': 'payments.write' }], [/^\/admin\/feedback/, { '*': 'social.moderate' }], [/^\/admin\/simclans/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/flags/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/transfer/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/(live-score|real-teams)/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/clock/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/community/, { GET: 'config.read', '*': 'config.write' }],
];
export const permFor = (method: string, path0: string): Perm | '*owner' => { const path = path0.replace(/^\/api(?=\/admin\/)/, ''); for (const [re, m] of RULES) if (re.test(path)) return (m[method] || m['*'] || '*owner') as Perm; return '*owner'; };
export const can = (roles: string[], perm: Perm | '*owner') => roles.some((r) => { const p = ROLES[r]; if (!p) return false; if ((p as string[]).includes('*')) return true; if (perm === '*owner') return false; return (p as string[]).includes(perm); });
interface Acct { uid?: number; name: string; salt: string; hash: string; roles: string[]; disabled?: boolean; createdAt: number; by: string }
const SECRET_KEYS = /pass|token|secret|key|signature/i;
const redact = (v: any, d = 0): any => (d > 3 ? '…' : Array.isArray(v) ? v.slice(0, 20).map((x) => redact(x, d + 1)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[gizli]' : redact(x, d + 1)])) : typeof v === 'string' ? v.slice(0, 120) : v);
const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 32).toString('hex');

export class AdminAuth {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private secret: string, private legacyToken: string, private now: () => number = Date.now, private legacyOn = true) {}
  /** V4.3.245: tanımlıysa yönetim API'sine YALNIZ 2FA'dan geçmiş sunucu oturumu girebilir; başlıkla gelen jeton/JWT hiç değerlendirilmez. */
  session?: (req: express.Request) => Promise<{ name: string; roles: string[]; legacy: boolean; uid?: number; sid?: string } | null>;
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async accounts() { return ((await this.store.kvList('admacct:')).map((x) => x.value as Acct)).map((a) => ({ uid: a.uid, name: a.name, roles: a.roles, disabled: !!a.disabled, createdAt: a.createdAt, by: a.by })); }
  private validRoles = (r: any): r is string[] => Array.isArray(r) && r.length > 0 && r.length <= 4 && r.every((x) => typeof x === 'string' && x in ROLES);
  async create(by: string, o: { name: string; password: string; roles: string[] }): Promise<{ ok: true } | { error: string }> {
    const name = String(o.name || '').toLowerCase(); if (!/^[a-z0-9_.-]{3,32}$/.test(name)) return { error: 'invalid_name' }; if (typeof o.password !== 'string' || o.password.length < 10) return { error: 'weak_password' }; if (!this.validRoles(o.roles)) return { error: 'invalid_roles' };
    return this.lock(async () => { const salt = randomBytes(16).toString('hex'); const ok = await this.store.kvPutIfAbsent(`admacct:${name}`, { name, salt, hash: hashPw(o.password, salt), roles: o.roles, createdAt: this.now(), by } satisfies Acct); return ok ? { ok: true as const } : { error: 'exists' }; });
  }
  async update(name: string, o: { roles?: string[]; disabled?: boolean; password?: string; uid?: number | null }): Promise<{ ok: true } | { error: string }> {
    return this.lock(async () => {
      const a = (await this.store.kvGet(`admacct:${name.toLowerCase()}`)) as Acct | undefined; if (!a) return { error: 'not_found' }; const was = a.roles.includes('owner') && !a.disabled;
      if (o.roles !== undefined) { if (!this.validRoles(o.roles)) return { error: 'invalid_roles' }; a.roles = o.roles; } if (typeof o.disabled === 'boolean') a.disabled = o.disabled; if (o.uid !== undefined) { if (o.uid === null) delete a.uid; else if (Number.isInteger(o.uid) && o.uid > 0) a.uid = o.uid; else return { error: 'invalid_uid' }; } if (o.password !== undefined) { if (o.password.length < 10) return { error: 'weak_password' }; a.salt = randomBytes(16).toString('hex'); a.hash = hashPw(o.password, a.salt); }
      if (was && !(a.roles.includes('owner') && !a.disabled)) { const owners = (await this.store.kvList('admacct:')).map((x) => x.value as Acct).filter((x) => x.name !== a.name && x.roles.includes('owner') && !x.disabled); if (!owners.length && !this.legacyOn) return { error: 'last_owner' }; }
      await this.store.kvPut(`admacct:${a.name}`, a); return { ok: true as const };
    });
  }
  /** Giriş: 5 hatalı denemede 15 dk kilit. Başarılıda 8 saatlik imzalı admin jetonu (roller her istekte yeniden okunur → rol/devre dışı anında etkili). */
  async login(name: string, password: string): Promise<{ token: string; roles: string[]; exp: number } | { error: string }> {
    const n = String(name || '').toLowerCase(); const fk = `admfail:${n}`; const f = ((await this.store.kvGet(fk)) || { n: 0, until: 0 }) as { n: number; until: number };
    if (f.until > this.now()) return { error: 'locked' };
    const a = (await this.store.kvGet(`admacct:${n}`)) as Acct | undefined; const good = !!a && !a.disabled && (() => { const h = Buffer.from(hashPw(String(password || ''), a.salt), 'hex'), e = Buffer.from(a.hash, 'hex'); return h.length === e.length && timingSafeEqual(h, e); })();
    if (!good) { f.n++; if (f.n >= 5) { f.until = this.now() + 15 * 60_000; f.n = 0; } await this.store.kvPut(fk, f); return { error: 'bad_credentials' }; }
    await this.store.kvPut(fk, { n: 0, until: 0 }); const exp = this.now() + 8 * 3600_000; return { token: jwt.sign({ adm: a!.name, typ: 'admin' }, this.secret, { expiresIn: '8h' }), roles: a!.roles, exp };
  }
  async who(req: express.Request): Promise<{ name: string; roles: string[]; legacy: boolean; uid?: number } | null> {
    if (this.session) return this.session(req);
    const tk = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (tk) { try { const p: any = jwt.verify(tk, this.secret); if (p.typ !== 'admin') return null; const a = (await this.store.kvGet(`admacct:${p.adm}`)) as Acct | undefined; if (!a || a.disabled) return null; return { name: a.name, roles: a.roles, legacy: false, uid: a.uid }; } catch { return null; } }
    const lt = String(req.headers['x-admin-token'] || ''); if (this.legacyOn && this.legacyToken && lt.length === this.legacyToken.length && timingSafeEqual(Buffer.from(lt), Buffer.from(this.legacyToken))) return { name: 'legacy-token', roles: ['owner'], legacy: true };
    return null;
  }
  /** Express ara katmanı: kimlik → izin → (yanıt bitince) denetim kaydı. Reddedilen denemeler de kaydedilir. */
  middleware(): express.RequestHandler {
    return async (req, res, next) => {
      const path = req.originalUrl.split('?')[0]; const perm = permFor(req.method, path); const w = await this.who(req);
      const log = (status: number) => this.audit({ admin: w?.name || 'anon', roles: w?.roles || [], legacy: !!w?.legacy, method: req.method, path, perm: String(perm), status, body: req.method === 'GET' || path.startsWith('/admin/security') ? undefined /* doğrulama kodu günlüğe yazılmaz */ : redact(req.body) });
      if (!w) { res.on('finish', () => void log(res.statusCode)); return res.status(!this.session && (req.headers.authorization || req.headers['x-admin-token']) ? 403 : 401).json({ error: 'forbidden' }); }
      if (!(path === '/admin/me' || can(w.roles, perm))) { res.on('finish', () => void log(res.statusCode)); return res.status(403).json({ error: 'forbidden', need: String(perm) }); }
      (req as any).admin = w; if (req.method !== 'GET' || w.legacy) res.on('finish', () => void log(res.statusCode)); next();
    };
  }
  /** Zincirli (hash) denetim kaydı: kayıt silinmez/değiştirilmez; sıra no + önceki hash. */
  /** V4.0.6: kritik kayıtlar önce/sonra, değişen alan ve sayısal fark içerir; sır alanları maskelenir; kayıt zincirlidir (değiştirilemez, düzeltme yeni olaydır). */
  static normalize(e: Record<string, any>) {
    const path = String(e.path || ''); const method = String(e.method || ''); const src = method === 'GAME' ? 'game' : e.admin === 'sistem' || e.admin === 'system' ? 'system' : 'web_admin';
    const cat = /^(role|template)/.test(path) || /^\/admin\/(accounts|roles)/.test(path) ? 'yetki' : /^(case|sanction)|\/ban|punish|\/cases/.test(path) ? 'ceza' : /profile|purchase|shop|wallet|ledger|economy|refund/.test(path) ? 'ekonomi' : /\/lf\/|live-score/.test(path) ? 'canlı skor' : /transfer/.test(path) ? 'transfer' : /clan/.test(path) ? 'klan' : /cfg|flags|config|notif/.test(path) ? 'ayar' : /promo|gift/.test(path) ? 'hediye kodu' : 'diğer';
    const before = e.before === undefined ? undefined : redact(e.before), after = e.after === undefined ? undefined : redact(e.after); let changed: string[] | undefined, delta: Record<string, number> | undefined;
    if (before && after && typeof before === 'object' && typeof after === 'object') { changed = []; delta = {}; for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) { if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) { changed.push(k); if (typeof before[k] === 'number' && typeof after[k] === 'number') delta[k] = after[k] - before[k]; } } }
    return { ...e, ...(before !== undefined ? { before } : {}), ...(after !== undefined ? { after } : {}), src, cat, result: Number(e.status) >= 400 || e.error ? 'fail' : 'ok', ...(changed ? { changed, delta, noChange: changed.length === 0 } : {}) };
  }
  async audit(e: Record<string, any>) {
    const ne = AdminAuth.normalize(e);
    await this.lock(async () => { const head = ((await this.store.kvGet('admaudit:head')) || { n: 0, h: '0' }) as { n: number; h: string }; const rec = { n: head.n + 1, t: this.now(), ...ne, prev: head.h }; const h = createHash('sha256').update(head.h + JSON.stringify(rec)).digest('hex').slice(0, 32); await this.store.kvPut(`admaudit:${String(rec.n).padStart(9, '0')}`, { ...rec, h }); await this.store.kvPut('admaudit:head', { n: rec.n, h }); });
  }
  /** Sunucu tarafı filtre + imleç sayfalama: tüm kayıt istemciye yüklenmez (en çok 20.000 kayıt taranır, imleç döner). */
  async auditSearch(f: { q?: string; actor?: string; role?: string; target?: string; cat?: string; action?: string; result?: string; caseId?: string; from?: number; to?: number; src?: string; sanction?: string; changed?: boolean; before?: number; limit?: number; currentRole?: (actor: string) => Promise<string | null> }) {
    const head = ((await this.store.kvGet('admaudit:head')) || { n: 0 }) as { n: number }; const out: any[] = []; const lim = Math.min(200, f.limit || 50); let n = Math.min(f.before ? f.before - 1 : head.n, head.n); let scanned = 0; const q = (f.q || '').toLowerCase().trim();
    for (; n >= 1 && out.length < lim && scanned < 20000; n--, scanned++) { const r: any = await this.store.kvGet(`admaudit:${String(n).padStart(9, '0')}`); if (!r) continue;
      if (f.from && r.t < f.from) { n = 0; break; } if (f.to && r.t > f.to) continue;
      if (f.cat && r.cat !== f.cat) continue; if (f.result && r.result !== f.result) continue; if (f.src && r.src !== f.src) continue; if (f.caseId && r.caseId !== f.caseId) continue; if (f.changed !== undefined && !!(r.changed && r.changed.length) !== f.changed) continue;
      if (f.actor && !(`${r.admin} ${r.actorUid ?? ''}`.toLowerCase().includes(f.actor.toLowerCase()))) continue; if (f.role) { const rr = [...(r.roles || []), r.actorRole].filter(Boolean); if (!rr.includes(f.role)) continue; }
      if (f.target && !String(r.target ?? '').toLowerCase().includes(f.target.toLowerCase())) continue; if (f.action && !String(r.path || '').toLowerCase().includes(f.action.toLowerCase())) continue; if (f.sanction && !JSON.stringify(r.after || {}).includes(`"type":"${f.sanction}"`)) continue;
      if (q && !`${r.n} ${r.admin} ${r.actorUid ?? ''} ${r.target ?? ''} ${r.path} ${r.reason || ''} ${r.caseId || ''}`.toLowerCase().includes(q)) continue;
      if (f.currentRole) { const cr = await f.currentRole(String(r.admin)); (r as any).currentRole = cr; } out.push(r); }
    return { items: out, total: head.n, next: out.length >= lim && n >= 1 ? n + 1 : null, scanned };
  }
  async auditList(before?: number, limit = 50) { const head = ((await this.store.kvGet('admaudit:head')) || { n: 0 }) as { n: number }; const out: any[] = []; for (let n = Math.min(before ? before - 1 : head.n, head.n); n >= 1 && out.length < Math.min(200, limit); n--) { const r = await this.store.kvGet(`admaudit:${String(n).padStart(9, '0')}`); if (r) out.push(r); } return { items: out, total: head.n }; }
  async verifyAudit(): Promise<{ ok: boolean; n: number; badAt?: number }> { const head = ((await this.store.kvGet('admaudit:head')) || { n: 0 }) as { n: number }; let prev = '0'; for (let n = 1; n <= head.n; n++) { const r: any = await this.store.kvGet(`admaudit:${String(n).padStart(9, '0')}`); if (!r) return { ok: false, n: head.n, badAt: n }; const { h, ...rec } = r; if (rec.prev !== prev || createHash('sha256').update(prev + JSON.stringify(rec)).digest('hex').slice(0, 32) !== h) return { ok: false, n: head.n, badAt: n }; prev = h; } return { ok: true, n: head.n }; }
}
