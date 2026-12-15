// 49/64 Yönetim paneli güvenliği: tek paylaşımlı ADMIN_TOKEN yerine admin hesapları + rol/izin (RBAC), denetim kaydı (zincirli, silinemez),
// kilitlenme (brute-force) koruması. ADMIN_TOKEN yalnız "ilk kurulum / acil durum" erişimidir (owner), denetimde 'legacy' diye işaretlenir ve kapatılabilir.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type express from 'express';
import type { Store } from './store';

export const PERMS = ['users.read', 'users.ban', 'payments.read', 'payments.write', 'config.read', 'config.write', 'tournaments.write', 'social.moderate', 'ops.read', 'audit.read', 'admins.manage', 'live.read', 'live.source', 'live.publish', 'live.test'] as const;
export type Perm = (typeof PERMS)[number];
export const ROLES: Record<string, Perm[] | ['*']> = {
  owner: ['*'],
  finance: ['payments.read', 'payments.write', 'ops.read', 'config.read', 'audit.read'],
  economy: ['config.read', 'config.write', 'tournaments.write', 'ops.read', 'live.read', 'live.source', 'live.publish'],
  ops: ['ops.read', 'users.read', 'users.ban', 'config.read', 'tournaments.write', 'live.read', 'live.test'],
  support: ['users.read', 'social.moderate', 'ops.read'],
  auditor: ['audit.read', 'users.read', 'payments.read', 'config.read', 'ops.read', 'live.read'],
};
/** Yol → gereken izin. İlk eşleşen kazanır; eşleşmeyen yol yalnız owner'a açıktır (varsayılan ret). */
const RULES: [RegExp, Record<string, Perm>][] = [
  [/^\/admin\/roles\//, { '*': 'admins.manage' }], [/^\/admin\/profile\//, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/lf\/tests?/, { GET: 'live.read', '*': 'live.test' }], [/^\/admin\/lf\/(team\/[^/]+\/status|source\/[^/]+\/publish)/, { '*': 'live.publish' }], [/^\/admin\/lf\//, { GET: 'live.read', '*': 'live.source' }],
  [/^\/admin\/ops\/purchases/, { GET: 'payments.read' }], [/^\/admin\/ops\/(words|chat)/, { GET: 'social.moderate', '*': 'social.moderate' }], [/^\/admin\/ops\/(cfg|srcmax)/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/ops\//, { GET: 'users.read', '*': 'users.ban' }],
  [/^\/admin\/ops\/purchases/, { GET: 'payments.read' }], [/^\/admin\/ops\/(words|chat)/, { GET: 'social.moderate', '*': 'social.moderate' }], [/^\/admin\/ops\/(cfg|srcmax)/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/ops\//, { GET: 'users.read', '*': 'users.ban' }],
  [/^\/admin\/me$/, { GET: 'users.read' }], // me: herhangi bir oturum yeter (aşağıda özel işlenir)
  [/^\/admin\/accounts/, { '*': 'admins.manage' }],
  [/^\/admin\/(admin-audit|audit)/, { '*': 'audit.read' }],
  [/^\/admin\/users$/, { GET: 'users.read' }], [/^\/admin\/user-log\//, { GET: 'users.read' }], [/^\/admin\/ban\//, { '*': 'users.ban' }],
  [/^\/admin\/(shop-skus|shop-refund|wallet\/|skx\/cancel)/, { GET: 'payments.read', '*': 'payments.write' }],
  [/^\/admin\/clan\/[^/]+\/ledger\/verify/, { '*': 'ops.read' }], [/^\/admin\/clan\/[^/]+\/ledger\//, { GET: 'payments.read', '*': 'payments.write' }],
  [/^\/admin\/(disc-cfg|clan-cfg|club-config|career-cfg|stadium-cfg|var-cfg|train-cfg|notif-cfg|config-log)/, { GET: 'config.read', '*': 'config.write' }],
  [/^\/admin\/(disc-stats|disc-suspects|skx\/suspicious|overview|release-status)/, { '*': 'ops.read' }],
  [/^\/admin\/tournaments/, { '*': 'tournaments.write' }], [/^\/admin\/social\//, { '*': 'social.moderate' }], [/^\/admin\/feedback/, { '*': 'social.moderate' }], [/^\/admin\/flags/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/transfer/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/(live-score|real-teams)/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/clock/, { GET: 'config.read', '*': 'config.write' }], [/^\/admin\/community/, { GET: 'config.read', '*': 'config.write' }],
];
export const permFor = (method: string, path0: string): Perm | '*owner' => { const path = path0.replace(/^\/api(?=\/admin\/)/, ''); for (const [re, m] of RULES) if (re.test(path)) return (m[method] || m['*'] || '*owner') as Perm; return '*owner'; };
export const can = (roles: string[], perm: Perm | '*owner') => roles.some((r) => { const p = ROLES[r]; if (!p) return false; if ((p as string[]).includes('*')) return true; if (perm === '*owner') return false; return (p as string[]).includes(perm); });
interface Acct { name: string; salt: string; hash: string; roles: string[]; disabled?: boolean; createdAt: number; by: string }
const SECRET_KEYS = /pass|token|secret|key|signature/i;
const redact = (v: any, d = 0): any => (d > 3 ? '…' : Array.isArray(v) ? v.slice(0, 20).map((x) => redact(x, d + 1)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[gizli]' : redact(x, d + 1)])) : typeof v === 'string' ? v.slice(0, 120) : v);
const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 32).toString('hex');

export class AdminAuth {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private secret: string, private legacyToken: string, private now: () => number = Date.now, private legacyOn = true) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async accounts() { return ((await this.store.kvList('admacct:')).map((x) => x.value as Acct)).map((a) => ({ name: a.name, roles: a.roles, disabled: !!a.disabled, createdAt: a.createdAt, by: a.by })); }
  private validRoles = (r: any): r is string[] => Array.isArray(r) && r.length > 0 && r.length <= 4 && r.every((x) => typeof x === 'string' && x in ROLES);
  async create(by: string, o: { name: string; password: string; roles: string[] }): Promise<{ ok: true } | { error: string }> {
    const name = String(o.name || '').toLowerCase(); if (!/^[a-z0-9_.-]{3,32}$/.test(name)) return { error: 'invalid_name' }; if (typeof o.password !== 'string' || o.password.length < 10) return { error: 'weak_password' }; if (!this.validRoles(o.roles)) return { error: 'invalid_roles' };
    return this.lock(async () => { const salt = randomBytes(16).toString('hex'); const ok = await this.store.kvPutIfAbsent(`admacct:${name}`, { name, salt, hash: hashPw(o.password, salt), roles: o.roles, createdAt: this.now(), by } satisfies Acct); return ok ? { ok: true as const } : { error: 'exists' }; });
  }
  async update(name: string, o: { roles?: string[]; disabled?: boolean; password?: string }): Promise<{ ok: true } | { error: string }> {
    return this.lock(async () => {
      const a = (await this.store.kvGet(`admacct:${name.toLowerCase()}`)) as Acct | undefined; if (!a) return { error: 'not_found' }; const was = a.roles.includes('owner') && !a.disabled;
      if (o.roles !== undefined) { if (!this.validRoles(o.roles)) return { error: 'invalid_roles' }; a.roles = o.roles; } if (typeof o.disabled === 'boolean') a.disabled = o.disabled; if (o.password !== undefined) { if (o.password.length < 10) return { error: 'weak_password' }; a.salt = randomBytes(16).toString('hex'); a.hash = hashPw(o.password, a.salt); }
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
  async who(req: express.Request): Promise<{ name: string; roles: string[]; legacy: boolean } | null> {
    const tk = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (tk) { try { const p: any = jwt.verify(tk, this.secret); if (p.typ !== 'admin') return null; const a = (await this.store.kvGet(`admacct:${p.adm}`)) as Acct | undefined; if (!a || a.disabled) return null; return { name: a.name, roles: a.roles, legacy: false }; } catch { return null; } }
    const lt = String(req.headers['x-admin-token'] || ''); if (this.legacyOn && this.legacyToken && lt.length === this.legacyToken.length && timingSafeEqual(Buffer.from(lt), Buffer.from(this.legacyToken))) return { name: 'legacy-token', roles: ['owner'], legacy: true };
    return null;
  }
  /** Express ara katmanı: kimlik → izin → (yanıt bitince) denetim kaydı. Reddedilen denemeler de kaydedilir. */
  middleware(): express.RequestHandler {
    return async (req, res, next) => {
      const path = req.originalUrl.split('?')[0]; const perm = permFor(req.method, path); const w = await this.who(req);
      const log = (status: number) => this.audit({ admin: w?.name || 'anon', roles: w?.roles || [], legacy: !!w?.legacy, method: req.method, path, perm: String(perm), status, body: req.method === 'GET' ? undefined : redact(req.body) });
      if (!w) { res.on('finish', () => void log(res.statusCode)); return res.status(w === null && (req.headers.authorization || req.headers['x-admin-token']) ? 403 : 401).json({ error: 'forbidden' }); }
      if (!(path === '/admin/me' || can(w.roles, perm))) { res.on('finish', () => void log(res.statusCode)); return res.status(403).json({ error: 'forbidden', need: String(perm) }); }
      (req as any).admin = w; if (req.method !== 'GET' || w.legacy) res.on('finish', () => void log(res.statusCode)); next();
    };
  }
  /** Zincirli (hash) denetim kaydı: kayıt silinmez/değiştirilmez; sıra no + önceki hash. */
  async audit(e: Record<string, any>) {
    await this.lock(async () => { const head = ((await this.store.kvGet('admaudit:head')) || { n: 0, h: '0' }) as { n: number; h: string }; const rec = { n: head.n + 1, t: this.now(), ...e, prev: head.h }; const h = createHash('sha256').update(head.h + JSON.stringify(rec)).digest('hex').slice(0, 32); await this.store.kvPut(`admaudit:${String(rec.n).padStart(9, '0')}`, { ...rec, h }); await this.store.kvPut('admaudit:head', { n: rec.n, h }); });
  }
  async auditList(before?: number, limit = 50) { const head = ((await this.store.kvGet('admaudit:head')) || { n: 0 }) as { n: number }; const out: any[] = []; for (let n = Math.min(before ? before - 1 : head.n, head.n); n >= 1 && out.length < Math.min(200, limit); n--) { const r = await this.store.kvGet(`admaudit:${String(n).padStart(9, '0')}`); if (r) out.push(r); } return { items: out, total: head.n }; }
  async verifyAudit(): Promise<{ ok: boolean; n: number; badAt?: number }> { const head = ((await this.store.kvGet('admaudit:head')) || { n: 0 }) as { n: number }; let prev = '0'; for (let n = 1; n <= head.n; n++) { const r: any = await this.store.kvGet(`admaudit:${String(n).padStart(9, '0')}`); if (!r) return { ok: false, n: head.n, badAt: n }; const { h, ...rec } = r; if (rec.prev !== prev || createHash('sha256').update(prev + JSON.stringify(rec)).digest('hex').slice(0, 32) !== h) return { ok: false, n: head.n, badAt: n }; prev = h; } return { ok: true, n: head.n }; }
}
