import { describe, it, expect } from 'vitest';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { MemoryStore, PgStore } from '../server/src/store';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SIZES = [500, 501, 1000, 5000, 10000];
const fill = (st: MemoryStore, n: number) => { for (let i = 1; i <= n; i++) st.users.set(i, { id: i, username: 'u' + i, passHash: 'x', banned: i % 50 === 0, guest: i % 7 === 0, createdAt: i } as any); };
/** PgStore için sahte havuz: yalnız bu iki sorguyu taklit eder (gerçek PostgreSQL ile doğrulanmadı). */
const fakePg = (n: number) => { const rows = Array.from({ length: n }, (_, i) => ({ id: n - i, username: 'u' + (n - i), pass_hash: 'x', banned: (n - i) % 50 === 0, is_guest: (n - i) % 7 === 0, created_at: new Date(n - i) })); const calls: string[] = [];
  const pool: any = { query: async (sql: string, args: any[] = []) => { calls.push(sql); if (/COUNT\(\*\)/.test(sql)) return { rows: [{ total: n, banned: rows.filter((r) => r.banned).length, guests: rows.filter((r) => r.is_guest).length }] }; const m = /WHERE id < \$1 ORDER BY id DESC LIMIT \$2/.test(sql); const lim = m ? args[1] : args[0]; const lo = m ? args[0] : Infinity; return { rows: rows.filter((r) => r.id < lo).slice(0, lim) }; } };
  const st: any = Object.create(PgStore.prototype); st.pool = pool; st.tx = new AsyncLocalStorage(); st.lockChains = new Map(); return { st: st as PgStore, calls }; };
describe('V4.3.125 Aşama 7: 500 kullanıcı sınırı kaldırıldı', () => {
  for (const n of SIZES) it(`${n} kullanıcı: tümü listelenir, sayfalama eksiksiz/tekrarsız, doğru toplamlar`, async () => {
    const st = new MemoryStore(); fill(st, n); expect((await st.listUsers()).length).toBe(n); const c = await st.countUsers(); expect(c.total).toBe(n); expect(c.guests).toBe(Math.floor(n / 7)); expect(c.banned).toBe(Math.floor(n / 50));
    const seen = new Set<number>(); let after: number | undefined; for (;;) { const pg = await st.listUsersPage({ afterId: after, limit: 333 }); if (!pg.length) break; for (const u of pg) { expect(seen.has(u.id)).toBe(false); seen.add(u.id); } after = pg[pg.length - 1].id; } expect(seen.size).toBe(n); expect(seen.has(1)).toBe(true); // en eski hesap dışlanmaz
  });
  for (const n of SIZES) it(`PgStore (sahte havuz) ${n}: listUsers sınırsız, en eski hesap dahil, LIMIT 500 yok`, async () => {
    const { st, calls } = fakePg(n); const all = await st.listUsers(); expect(all.length).toBe(n); expect(all.some((u) => u.id === 1)).toBe(true); expect(calls.every((q) => !/LIMIT 500\b/.test(q))).toBe(true); expect((await st.countUsers()).total).toBe(n);
  });
  it('kaynak: store.ts\'de LIMIT 500 kalmadı; yönetici listesi sayfalı; genel bakış COUNT ile', () => { expect(rd('server/src/store.ts')).not.toMatch(/FROM users ORDER BY id DESC LIMIT 500/); expect(rd('server/src/app.ts')).toContain('store.countUsers()'); expect(rd('server/src/app.ts')).toContain('listUsersPage'); });
});
