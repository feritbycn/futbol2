import pg from 'pg';

export interface User { id: number; username: string; email?: string; passHash: string; country?: string; banned: boolean; createdAt: number; guest: boolean; managerLevel?: number }
export interface ClubRec { userId: number; name: string; short: string; country: string; gender: 'M' | 'F'; colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; seed: string }
export interface Store {
  createUser(u: Omit<User, 'id' | 'createdAt' | 'banned'>): Promise<User | 'taken'>;
  byName(name: string): Promise<User | undefined>; byId(id: number): Promise<User | undefined>;
  saveClub(c: ClubRec): Promise<void>; clubOf(userId: number): Promise<ClubRec | undefined>;
  listUsers(): Promise<User[]>; ban(id: number, v: boolean): Promise<void>; setPass(id: number, passHash: string): Promise<void>; delUser(id: number): Promise<void>;
  kvGet(key: string): Promise<any | undefined>; kvPut(key: string, value: any): Promise<void>; kvList(prefix: string): Promise<{ key: string; value: any }[]>; kvDel(key: string): Promise<void>;
}
export class MemoryStore implements Store {
  users = new Map<number, User>(); clubs = new Map<number, ClubRec>(); next = 1;
  async createUser(u: Omit<User, 'id' | 'createdAt' | 'banned'>) {
    if ([...this.users.values()].some((x) => x.username.toLowerCase() === u.username.toLowerCase())) return 'taken' as const;
    const r: User = { ...u, id: this.next++, createdAt: Date.now(), banned: false }; this.users.set(r.id, r); return r;
  }
  async byName(n: string) { return [...this.users.values()].find((x) => x.username.toLowerCase() === n.toLowerCase()); }
  async byId(id: number) { return this.users.get(id); }
  async saveClub(c: ClubRec) { this.clubs.set(c.userId, c); }
  async clubOf(id: number) { return this.clubs.get(id); }
  async listUsers() { return [...this.users.values()]; }
  async ban(id: number, v: boolean) { const u = this.users.get(id); if (u) u.banned = v; }
  async setPass(id: number, h: string) { const u = this.users.get(id); if (u) u.passHash = h; }
  async delUser(id: number) { this.users.delete(id); this.clubs.delete(id); }
  kv = new Map<string, any>();
  async kvGet(k: string) { const v = this.kv.get(k); return v === undefined ? undefined : structuredClone(v); }
  async kvPut(k: string, v: any) { this.kv.set(k, structuredClone(v)); }
  async kvDel(k: string) { this.kv.delete(k); }
  async kvList(prefix: string) { return [...this.kv.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value: structuredClone(value) })); }
}
/** PostgreSQL deposu (sql/schema.sql ile). DATABASE_URL tanımlıysa kullanılır. */
export class PgStore implements Store {
  pool: pg.Pool;
  constructor(url: string) { this.pool = new pg.Pool({ connectionString: url }); }
  async init(schemaSql: string) { await this.pool.query(schemaSql); }
  private row(r: any): User { return { id: Number(r.id), username: r.username, email: r.email || undefined, passHash: r.pass_hash, country: r.country || undefined, banned: r.banned, createdAt: +new Date(r.created_at), guest: r.is_guest }; }
  async createUser(u: Omit<User, 'id' | 'createdAt' | 'banned'>) {
    try { const r = await this.pool.query('INSERT INTO users(username,email,pass_hash,country,is_guest) VALUES($1,$2,$3,$4,$5) RETURNING *', [u.username, u.email || null, u.passHash, u.country || null, u.guest]); return this.row(r.rows[0]); }
    catch (e: any) { if (e.code === '23505') return 'taken' as const; throw e; }
  }
  async byName(n: string) { const r = await this.pool.query('SELECT * FROM users WHERE LOWER(username)=LOWER($1)', [n]); return r.rows[0] ? this.row(r.rows[0]) : undefined; }
  async byId(id: number) { const r = await this.pool.query('SELECT * FROM users WHERE id=$1', [id]); return r.rows[0] ? this.row(r.rows[0]) : undefined; }
  async saveClub(c: ClubRec) { await this.pool.query('DELETE FROM clubs WHERE user_id=$1', [c.userId]); await this.pool.query('INSERT INTO clubs(user_id,name,short,country,gender,colors,emblem,seed) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [c.userId, c.name, c.short, c.country, c.gender, JSON.stringify(c.colors), JSON.stringify(c.emblem), c.seed]); }
  async clubOf(id: number) { const r = await this.pool.query('SELECT * FROM clubs WHERE user_id=$1', [id]); const x = r.rows[0]; return x ? { userId: id, name: x.name, short: x.short, country: x.country, gender: x.gender, colors: x.colors, emblem: x.emblem, seed: x.seed } : undefined; }
  async listUsers() { return (await this.pool.query('SELECT * FROM users ORDER BY id DESC LIMIT 500')).rows.map((r) => this.row(r)); }
  async ban(id: number, v: boolean) { await this.pool.query('UPDATE users SET banned=$2 WHERE id=$1', [id, v]); }
  async setPass(id: number, h: string) { await this.pool.query('UPDATE users SET pass_hash=$2 WHERE id=$1', [id, h]); }
  async delUser(id: number) { await this.pool.query('DELETE FROM clubs WHERE user_id=$1', [id]); await this.pool.query('DELETE FROM users WHERE id=$1', [id]); }
  async kvGet(k: string) { const r = await this.pool.query('SELECT value FROM kv WHERE key=$1', [k]); return r.rows[0]?.value; }
  async kvPut(k: string, v: any) { await this.pool.query('INSERT INTO kv(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()', [k, JSON.stringify(v)]); }
  async kvDel(k: string) { await this.pool.query('DELETE FROM kv WHERE key=$1', [k]); }
  async kvList(prefix: string) { const r = await this.pool.query('SELECT key,value FROM kv WHERE key LIKE $1', [prefix.replace(/[%_]/g, '\\$&') + '%']); return r.rows.map((x) => ({ key: x.key, value: x.value })); }
}
