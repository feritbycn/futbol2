// V4.3.125 Aşama 10: YALITILMIŞ yük ölçümü (bellek deposu, sahte kullanıcılar; gerçek hesaba/PostgreSQL'e dokunmaz).
// Çalıştır: npx tsx scripts/loadtest.ts 100 500 1000 2000   — sonuç = tek süreçte mantık/CPU maliyeti; PostgreSQL/ağ gecikmesi YOK.
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import jwt from 'jsonwebtoken';
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; };
async function round(n: number) {
  const store = new MemoryStore(); const secret = 'k'.repeat(32); const { server } = createApp(store, { jwtSecret: secret, adminToken: 'bootstrap-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const t0 = Date.now(); const ids: number[] = []; for (let i = 0; i < n; i++) { const u: any = await store.createUser({ username: 'lt' + i, passHash: 'x', guest: false }); ids.push(u.id); await store.kvPut(`level:${u.id}`, 5 + (i % 30)); await store.kvPut(`prof:${u.id}`, { money: 1_000_000, diamonds: 10, level: 5, at: Date.now() }); }
  const seedMs = Date.now() - t0; const tok = (id: number) => jwt.sign({ id, tv: 0 }, secret, { expiresIn: '1h' }); const lat: Record<string, number[]> = {}; const err: Record<string, number> = {}; const st: Record<string, number> = {};
  const hit = async (name: string, m: string, p: string, id: number, body?: any) => { const t = performance.now(); try { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', authorization: `Bearer ${tok(id)}`, 'x-admin-token': 'bootstrap-token' }, body: body ? JSON.stringify(body) : undefined }); await r.text(); (lat[name] ||= []).push(performance.now() - t); st[`${name} ${r.status}`] = (st[`${name} ${r.status}`] || 0) + 1; if (r.status >= 500) err[name] = (err[name] || 0) + 1; } catch { err[name] = (err[name] || 0) + 1; } };
  const conc = 50; const run = async (name: string, m: string, p: (id: number) => string, b?: (id: number) => any) => { const q = [...ids]; await Promise.all(Array.from({ length: conc }, async () => { while (q.length) { const id = q.pop()!; await hit(name, m, p(id), id, b?.(id)); } })); };
  const mem0 = process.memoryUsage().heapUsed / 1e6; const T = Date.now();
  await run('GET /health', 'GET', () => '/health'); await run('GET /api/gm/browse', 'GET', () => '/api/gm/browse'); await run('GET /api/me/identities', 'GET', () => '/api/me/identities'); await run('POST /api/me/level', 'POST', () => '/api/me/level', () => ({ level: 5, xp: 10 }));
  await hit('GET /admin/overview', 'GET', '/admin/overview', ids[0]); await hit('GET /admin/users', 'GET', '/admin/users?limit=200', ids[0]);
  const total = Date.now() - T; const rows = Object.entries(lat).map(([k, v]) => `${k.padEnd(26)} n=${String(v.length).padStart(5)}  p50=${pct(v, 0.5).toFixed(1)}ms  p95=${pct(v, 0.95).toFixed(1)}ms  max=${Math.max(...v).toFixed(0)}ms  5xx=${err[k] || 0}`);
  console.log(`\n== ${n} kullanıcı (tohum ${seedMs}ms, istek süresi ${total}ms, heap ${mem0.toFixed(0)}→${(process.memoryUsage().heapUsed / 1e6).toFixed(0)}MB, eşzamanlılık ${conc}) ==\n` + rows.join('\n') + '\nDurum kodları: ' + JSON.stringify(st)); server.close();
}
(async () => { for (const n of process.argv.slice(2).map(Number).filter(Boolean)) await round(n); process.exit(0); })();
