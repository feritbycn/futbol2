import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { createHash } from 'node:crypto';

export interface User { id: number; username: string; email?: string; passHash: string; country?: string; banned: boolean; createdAt: number; guest: boolean; managerLevel?: number }
export interface ClubRec { userId: number; name: string; short: string; country: string; gender: 'M' | 'F'; colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; seed: string }
export interface Store {
  createUser(u: Omit<User, 'id' | 'createdAt' | 'banned'>): Promise<User | 'taken'>;
  byName(name: string): Promise<User | undefined>; byId(id: number): Promise<User | undefined>;
  saveClub(c: ClubRec): Promise<void>; clubOf(userId: number): Promise<ClubRec | undefined>;
  /** Giriş adını değiştirir (kullanıcı ID'si, oturumlar ve ilişkiler sabit kalır). Başka hesapta varsa 'taken'. */
  rename(id: number, username: string): Promise<true | 'taken' | 'not_found'>;
  /** V4.3.125 Aşama 4: ad bazlı karşılıklı dışlama. Bellek: süreç içi sıra; PostgreSQL: süreç içi sıra + pg_advisory_lock (birden çok sunucu süreci arasında da tek işlem). Yeniden girişli DEĞİL. */
  withLock?<T>(name: string, fn: () => Promise<T>): Promise<T>;
  listUsers(): Promise<User[]>;
  /** V4.3.125: sınırsız ve verimli kullanıcı erişimi — anahtar kümeli (id) sayfalama, doğru toplamlar. */
  listUsersPage(o: { afterId?: number; limit?: number }): Promise<User[]>; countUsers(): Promise<{ total: number; banned: number; guests: number }>; ban(id: number, v: boolean): Promise<void>; setGuest(id: number, v: boolean): Promise<void>; setPass(id: number, passHash: string): Promise<void>; delUser(id: number): Promise<void>;
  kvGet(key: string): Promise<any | undefined>; kvPut(key: string, value: any): Promise<void>; kvList(prefix: string): Promise<{ key: string; value: any }[]>; kvDel(key: string): Promise<void>;
  /** Benzersiz olay anahtarı: yalnız ilk yazan true alır (idempotent ödül/olay). */
  kvPutIfAbsent(key: string, value: any): Promise<boolean>;
  /** Atomik oku-değiştir-yaz (PG: transaction + satır kilidi). fn undefined dönerse kayıt değişmez. */
  kvUpdate<T = any>(key: string, fn: (cur: T | undefined) => T | undefined | Promise<T | undefined>): Promise<T | undefined>;
}
export class MemoryStore implements Store {
  private lockChains = new Map<string, Promise<unknown>>();
  private heldLocks = new AsyncLocalStorage<Set<string>>();
  withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const held = this.heldLocks.getStore();
    if (held?.has(name)) return fn();
    const prev = this.lockChains.get(name) || Promise.resolve();
    const run = () => this.heldLocks.run(new Set([...(held || []), name]), fn);
    const r = prev.then(run, run); this.lockChains.set(name, r.catch(() => undefined)); return r;
  }
  users = new Map<number, User>(); clubs = new Map<number, ClubRec>(); next = 1;
  async createUser(u: Omit<User, 'id' | 'createdAt' | 'banned'>) {
    if ([...this.users.values()].some((x) => x.username.toLowerCase() === u.username.toLowerCase())) return 'taken' as const;
    const r: User = { ...u, id: this.next++, createdAt: Date.now(), banned: false }; this.users.set(r.id, r); return r;
  }
  async byName(n: string) { return [...this.users.values()].find((x) => x.username.toLowerCase() === n.toLowerCase()); }
  async byId(id: number) { return this.users.get(id); }
  async saveClub(c: ClubRec) { this.clubs.set(c.userId, c); }
  async rename(id: number, n: string) { const u = this.users.get(id); if (!u) return 'not_found' as const; if ([...this.users.values()].some((x) => x.id !== id && x.username.toLowerCase() === n.toLowerCase())) return 'taken' as const; u.username = n; return true as const; }
  async clubOf(id: number) { return this.clubs.get(id); }
  async listUsers() { return [...this.users.values()]; }
  async listUsersPage(o: { afterId?: number; limit?: number }) { const lim = Math.max(1, Math.min(5000, o.limit || 500)); return [...this.users.values()].filter((u) => o.afterId === undefined || u.id < o.afterId).sort((a, b) => b.id - a.id).slice(0, lim); }
  async countUsers() { const a = [...this.users.values()]; return { total: a.length, banned: a.filter((u) => u.banned).length, guests: a.filter((u) => u.guest).length }; }
  async ban(id: number, v: boolean) { const u = this.users.get(id); if (u) u.banned = v; }
  async setGuest(id: number, v: boolean) { const u = this.users.get(id); if (u) u.guest = v; }
  async setPass(id: number, h: string) { const u = this.users.get(id); if (u) u.passHash = h; }
  async delUser(id: number) { this.users.delete(id); this.clubs.delete(id); }
  kv = new Map<string, any>();
  async kvGet(k: string) { const v = this.kv.get(k); return v === undefined ? undefined : structuredClone(v); }
  async kvPut(k: string, v: any) { this.kv.set(k, structuredClone(v)); }
  async kvDel(k: string) { this.kv.delete(k); }
  private uChain: Promise<unknown> = Promise.resolve();
  async kvPutIfAbsent(k: string, v: any) { if (this.kv.has(k)) return false; this.kv.set(k, structuredClone(v)); return true; }
  kvUpdate<T = any>(k: string, fn: (cur: T | undefined) => T | undefined | Promise<T | undefined>): Promise<T | undefined> {
    const run = async () => { const cur = this.kv.has(k) ? (structuredClone(this.kv.get(k)) as T) : undefined; const nv = await fn(cur); if (nv !== undefined) this.kv.set(k, structuredClone(nv)); return nv ?? cur; };
    const r = this.uChain.then(run, run); this.uChain = r.catch(() => undefined); return r;
  }
  async kvList(prefix: string) { return [...this.kv.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value: structuredClone(value) })); }
}
/** PostgreSQL deposu (sql/schema.sql ile). DATABASE_URL tanımlıysa kullanılır. */
export class PgStore implements Store {
  pool: pg.Pool;
  private lockChains = new Map<string, Promise<unknown>>();
  /** Önce süreç içi sıra (süreç başına en çok 1 bekleyen havuz bağlantısı tutar → havuz tükenmesi/kilitlenme yok), sonra veritabanı danışma kilidi (süreçler arası). Bağlantı koparsa kilit otomatik düşer. */
  private tx = new AsyncLocalStorage<{ client: pg.PoolClient; locks: Set<string>; active: boolean }>();
  private db() { const t = this.tx.getStore(); return t?.active ? t.client : this.pool; }
  withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const active = this.tx.getStore();
    if (active?.active) return (async () => {
      if (!active.locks.has(name)) {
        await active.client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [name]);
        active.locks.add(name);
      }
      return fn();
    })();
    const prev = this.lockChains.get(name) || Promise.resolve();
    const run = async () => {
      const c = await this.pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [name]);
        const ctx = {client:c, locks:new Set([name]), active:true};
        let result: T; try { result = await this.tx.run(ctx, fn); } finally { ctx.active = false; }
        const end = await c.query('COMMIT'); if (end.command !== 'COMMIT') throw new Error('transaction_rolled_back');
        return result;
      } catch (e) { await c.query('ROLLBACK').catch(() => undefined); throw e; }
      finally { c.release(); }
    };
    const r = prev.then(run, run); this.lockChains.set(name, r.catch(() => undefined)); return r;
  }
  constructor(url: string) { this.pool = new pg.Pool({ connectionString: url }); }
  async init(schemaSql: string) { await this.db().query(schemaSql); }
  /** Sürümlü migration: sıra numarasına göre, advisory lock altında, tek transaction'da; uygulanmış dosya değiştiyse DURUR. */
  async migrate(files: { version: number; name: string; sql: string }[]): Promise<{ applied: number[]; current: number }> {
    const c = await this.pool.connect(); const applied: number[] = [];
    try {
      await c.query('SELECT pg_advisory_lock(727001)');
      await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (version INT PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
      const done = new Map<number, string>((await c.query('SELECT version, checksum FROM schema_migrations')).rows.map((r: any) => [Number(r.version), String(r.checksum)]));
      for (const f of [...files].sort((a, b) => a.version - b.version)) {
        const sum = createHash('sha256').update(f.sql).digest('hex');
        if (done.has(f.version)) { if (done.get(f.version) !== sum) throw new Error(`migration ${f.version} (${f.name}) uygulandıktan sonra değiştirilmiş`); continue; }
        try { await c.query('BEGIN'); await c.query(f.sql); await c.query('INSERT INTO schema_migrations(version,name,checksum) VALUES($1,$2,$3)', [f.version, f.name, sum]); await c.query('COMMIT'); applied.push(f.version); }
        catch (e) { await c.query('ROLLBACK').catch(() => undefined); throw e; }
      }
      const cur = Number((await c.query('SELECT COALESCE(MAX(version),0) v FROM schema_migrations')).rows[0].v); return { applied, current: cur };
    } finally { await c.query('SELECT pg_advisory_unlock(727001)').catch(() => undefined); c.release(); }
  }
  private row(r: any): User { return { id: Number(r.id), username: r.username, email: r.email || undefined, passHash: r.pass_hash, country: r.country || undefined, banned: r.banned, createdAt: +new Date(r.created_at), guest: r.is_guest }; }
  async createUser(u: Omit<User, 'id' | 'createdAt' | 'banned'>) {
    try { const r = await this.db().query('INSERT INTO users(username,email,pass_hash,country,is_guest) VALUES($1,$2,$3,$4,$5) RETURNING *', [u.username, u.email || null, u.passHash, u.country || null, u.guest]); return this.row(r.rows[0]); }
    catch (e: any) { if (e.code === '23505') return 'taken' as const; throw e; }
  }
  async byName(n: string) { const r = await this.db().query('SELECT * FROM users WHERE LOWER(username)=LOWER($1)', [n]); return r.rows[0] ? this.row(r.rows[0]) : undefined; }
  async byId(id: number) { const r = await this.db().query('SELECT * FROM users WHERE id=$1', [id]); return r.rows[0] ? this.row(r.rows[0]) : undefined; }
  async rename(id: number, n: string) { try { const r = await this.db().query('UPDATE users SET username=$2 WHERE id=$1', [id, n]); return r.rowCount ? (true as const) : ('not_found' as const); } catch (e: any) { if (e.code === '23505') return 'taken' as const; throw e; } }
  async saveClub(c: ClubRec) { await this.db().query('DELETE FROM clubs WHERE user_id=$1', [c.userId]); await this.db().query('INSERT INTO clubs(user_id,name,short,country,gender,colors,emblem,seed) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [c.userId, c.name, c.short, c.country, c.gender, JSON.stringify(c.colors), JSON.stringify(c.emblem), c.seed]); }
  async clubOf(id: number) { const r = await this.db().query('SELECT * FROM clubs WHERE user_id=$1', [id]); const x = r.rows[0]; return x ? { userId: id, name: x.name, short: x.short, country: x.country, gender: x.gender, colors: x.colors, emblem: x.emblem, seed: x.seed } : undefined; }
  /** V4.3.125: ESKİ HATA — LIMIT 500 en eski hesapları sıralama/istatistik/duyuru kapsamından sessizce çıkarıyordu. Artık tüm kullanıcılar, id'ye göre anahtar kümeli sayfalarla (bellek patlatmadan) okunur. */
  async listUsers() { const out: User[] = []; let after: number | undefined; for (;;) { const pg = await this.listUsersPage({ afterId: after, limit: 2000 }); if (!pg.length) break; out.push(...pg); after = pg[pg.length - 1].id; if (pg.length < 2000) break; } return out; }
  async listUsersPage(o: { afterId?: number; limit?: number }) { const lim = Math.max(1, Math.min(5000, Math.floor(o.limit || 500))); const r = o.afterId === undefined ? await this.db().query('SELECT * FROM users ORDER BY id DESC LIMIT $1', [lim]) : await this.db().query('SELECT * FROM users WHERE id < $1 ORDER BY id DESC LIMIT $2', [o.afterId, lim]); return r.rows.map((x) => this.row(x)); }
  async countUsers() { const r = await this.db().query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE banned)::int AS banned, COUNT(*) FILTER (WHERE is_guest)::int AS guests FROM users'); const x = r.rows[0]; return { total: x.total, banned: x.banned, guests: x.guests }; }
  async ban(id: number, v: boolean) { await this.db().query('UPDATE users SET banned=$2 WHERE id=$1', [id, v]); }
  async setGuest(id: number, v: boolean) { await this.db().query('UPDATE users SET is_guest=$2 WHERE id=$1', [id, v]); }
  async setPass(id: number, h: string) { await this.db().query('UPDATE users SET pass_hash=$2 WHERE id=$1', [id, h]); }
  /** V4.3.125: tek işlemde — çocuk kayıtlar temizlenir/anonimleştirilir (sohbet mesajlarında ad silinir; rapor yapan kimliği boşaltılır), sonra kullanıcı silinir. */
  async delUser(id: number) { const c = await this.pool.connect(); try { await c.query('BEGIN'); await c.query('DELETE FROM clubs WHERE user_id=$1', [id]); await c.query('DELETE FROM friends WHERE user_id=$1 OR friend_id=$1', [id]); await c.query('DELETE FROM clan_members WHERE user_id=$1', [id]); await c.query('DELETE FROM invite_codes WHERE owner_id=$1', [id]); await c.query("UPDATE chat_messages SET username='Silinmiş hesap' WHERE user_id=$1", [id]); await c.query('UPDATE reports SET reporter_id=NULL WHERE reporter_id=$1', [id]); await c.query('DELETE FROM users WHERE id=$1', [id]); await c.query('COMMIT'); } catch (e) { await c.query('ROLLBACK').catch(() => undefined); throw e; } finally { c.release(); } }
  async kvGet(k: string) { const r = await this.db().query('SELECT value FROM kv WHERE key=$1', [k]); return r.rows[0]?.value; }
  async kvPut(k: string, v: any) { await this.db().query('INSERT INTO kv(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()', [k, JSON.stringify(v)]); }
  async kvDel(k: string) { await this.db().query('DELETE FROM kv WHERE key=$1', [k]); }
  async kvPutIfAbsent(k: string, v: any) { const r = await this.db().query('INSERT INTO kv(key,value) VALUES($1,$2) ON CONFLICT (key) DO NOTHING RETURNING key', [k, JSON.stringify(v)]); return (r.rowCount ?? 0) > 0; }
  async kvUpdate<T = any>(k: string, fn: (cur: T | undefined) => T | undefined | Promise<T | undefined>): Promise<T | undefined> {
    const work = async (c: pg.PoolClient) => {
      await c.query("INSERT INTO kv(key,value) VALUES($1,'null'::jsonb) ON CONFLICT (key) DO NOTHING", [k]);
      const r = await c.query('SELECT value FROM kv WHERE key=$1 FOR UPDATE', [k]);
      const cur = r.rows[0]?.value === null ? undefined : (r.rows[0]?.value as T | undefined);
      const nv = await fn(cur);
      if (nv !== undefined) await c.query('UPDATE kv SET value=$2, updated_at=now() WHERE key=$1', [k, JSON.stringify(nv)]);
      else if (cur === undefined) await c.query("DELETE FROM kv WHERE key=$1 AND value='null'::jsonb", [k]);
      return nv ?? cur;
    };
    const active = this.tx.getStore(); if (active?.active) return work(active.client);
    const c = await this.pool.connect();
    try { await c.query('BEGIN'); const out = await work(c); await c.query('COMMIT'); return out; }
    catch (e) { await c.query('ROLLBACK').catch(() => undefined); throw e; } finally { c.release(); }
  }
  async kvList(prefix: string) { const r = await this.db().query('SELECT key,value FROM kv WHERE key LIKE $1', [prefix.replace(/[%_]/g, '\\$&') + '%']); return r.rows.map((x) => ({ key: x.key, value: x.value })); }
}
