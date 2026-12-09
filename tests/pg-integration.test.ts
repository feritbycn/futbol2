import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { PgStore } from '../server/src/store';
import { Outbox } from '../server/src/outbox';
import { ClanService } from '../server/src/clan';
import { startPg } from './pgHelper';

const env = startPg(); afterAll(() => env?.stop());
const dir = 'server/sql/migrations/'; const files = readdirSync(dir).filter((f) => /^\d+_.*\.sql$/.test(f)).map((f) => ({ version: parseInt(f, 10), name: f, sql: readFileSync(dir + f, 'utf8') }));
const d = env ? describe : describe.skip; // PostgreSQL yoksa ATLANDI olarak görünür, geçti sayılmaz
if (!env) console.warn('PostgreSQL bulunamadı: pg-integration testleri ATLANDI');

d('3/64 gerçek PostgreSQL entegrasyonu', () => {
  it('migration: ilk kurulum uygulanır, tekrar çalıştırma no-op, değiştirilmiş migration reddedilir, bozuk migration geri alınır', async () => {
    const a = new PgStore(env!.url); const r1 = await a.migrate(files); expect(r1.applied).toEqual([1, 2]); expect(r1.current).toBe(2);
    const r2 = await a.migrate(files); expect(r2.applied).toEqual([]);
    await expect(a.migrate(files.map((f) => (f.version === 2 ? { ...f, sql: f.sql + '\n-- değişti' } : f)))).rejects.toThrow(/değiştirilmiş/);
    await expect(a.migrate([...files, { version: 3, name: '003_bozuk.sql', sql: 'CREATE TABLE ok_tablo(x int); SELECT bozuk_fonksiyon();' }])).rejects.toThrow();
    expect((await a.pool.query("SELECT to_regclass('ok_tablo') t")).rows[0].t).toBeNull(); // transaction geri alındı
    expect(Number((await a.pool.query('SELECT MAX(version) v FROM schema_migrations')).rows[0].v)).toBe(2); await a.pool.end();
  });
  it('iki bağlantı: eşzamanlı kvUpdate kayıpsız (satır kilidi), kvPutIfAbsent tek kazanan', async () => {
    const a = new PgStore(env!.url), b = new PgStore(env!.url); await a.migrate(files);
    await Promise.all(Array.from({ length: 40 }, (_, i) => (i % 2 ? a : b).kvUpdate<number>('bal:pg', (c) => (c ?? 0) + 5))); expect(await a.kvGet('bal:pg')).toBe(200);
    const wins = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).kvPutIfAbsent('evt:ödül:1', { i }))); expect(wins.filter(Boolean).length).toBe(1);
    await a.pool.end(); await b.pool.end();
  });
  it('transaction geri alma: kvUpdate içinde hata → değişiklik yok', async () => {
    const a = new PgStore(env!.url); await a.kvPut('rb', { v: 1 }); await expect(a.kvUpdate('rb', async () => { throw new Error('patla'); })).rejects.toThrow('patla'); expect(await a.kvGet('rb')).toEqual({ v: 1 });
    await a.kvUpdate('yeni:anahtar', () => undefined); expect(await a.kvGet('yeni:anahtar')).toBeUndefined(); await a.pool.end();
  });
  it('restart: havuz kapanıp yeniden açılınca veri durur; outbox bekleyen işleri sürdürür, tamamlananı tekrar vermez', async () => {
    let a = new PgStore(env!.url); let now = 1000; let ob = new Outbox(a, () => now);
    expect(await ob.add('match:9:finalize', 'finalize', { m: 9 })).toBe(true); expect(await ob.add('match:9:finalize', 'finalize', { m: 9 })).toBe(false);
    const c1 = await ob.claim('finalize'); expect(c1.length).toBe(1); await a.pool.end(); // işçi çöktü, lease sürüyor
    a = new PgStore(env!.url); ob = new Outbox(a, () => now); expect((await ob.claim('finalize')).length).toBe(0); now += 31_000; const c2 = await ob.claim('finalize'); expect(c2.length).toBe(1); expect(c2[0].tries).toBe(2);
    await ob.done('match:9:finalize'); now += 99_000; expect((await ob.claim('finalize')).length).toBe(0); expect(await ob.pending('finalize')).toBe(0); await a.pool.end();
  });
  it('gerçek PG üzerinde ClanService: eşzamanlı 15/20 günlük giriş tek 200 TL (ikinci ödül yok)', async () => {
    const a = new PgStore(env!.url); await a.migrate(files); const T0 = Date.UTC(2026, 0, 1) - 3 * 3600_000; let t = T0; const svc = new ClanService(a, () => t); const ids: number[] = [];
    for (let i = 0; i < 20; i++) { const u: any = await a.createUser({ username: `pgu${i}`, passHash: 'x', guest: false }); ids.push(u.id); }
    const c: any = await svc.createClan(ids[0], 'pgu0', { name: 'PG Klan', tag: 'PGK', joinMode: 'open' }); const cap = await a.kvGet(`clan:${c.id}`); cap.centerLevel = 1; await a.kvPut(`clan:${c.id}`, cap);
    for (let i = 1; i < 20; i++) await svc.join(ids[i], `pgu${i}`, c.id); t += 86_400_000;
    await Promise.all(ids.slice(0, 15).map((u) => svc.checkin(u))); await Promise.all(ids.slice(0, 15).map((u) => svc.checkin(u))); // tekrar çağrılar
    expect((await a.kvGet(`clan:${c.id}`)).balance).toBe(200); await a.pool.end();
  });
  it('yedekle / geri yükle: pg_dump → veri sil → psql ile geri yükle', async () => {
    const a = new PgStore(env!.url); await a.kvPut('bak:1', { x: 42 }); await a.pool.end(); const bin = env!.bin!; const root = process.getuid?.() === 0;
    const run = (cmd: string, args: string[], input?: string) => spawnSync(cmd, args, { encoding: 'utf8', input, maxBuffer: 1 << 28 });
    const dump = run(join(bin, 'pg_dump'), ['-h', '127.0.0.1', '-p', String(env!.port), '-U', 'fi', '--clean', '--if-exists', 'fitest']); expect(dump.status).toBe(0); expect(dump.stdout).toContain('bak:1');
    const b = new PgStore(env!.url); await b.pool.query("DELETE FROM kv WHERE key='bak:1'"); expect(await b.kvGet('bak:1')).toBeUndefined(); await b.pool.end();
    const rest = run(join(bin, 'psql'), ['-h', '127.0.0.1', '-p', String(env!.port), '-U', 'fi', '-d', 'fitest', '-v', 'ON_ERROR_STOP=1', '-q'], dump.stdout); expect(rest.status).toBe(0);
    const c = new PgStore(env!.url); expect(await c.kvGet('bak:1')).toEqual({ x: 42 }); await c.pool.end(); void root;
  }, 60000);
});
