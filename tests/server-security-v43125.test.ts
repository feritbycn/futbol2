import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { bootPlan } from '../server/src/boot';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const run = async (fn: (base: string) => Promise<void>) => { const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); try { await fn(`http://127.0.0.1:${(server.address() as any).port}`); } finally { server.close(); } };
describe('V4.3.125 Aşama 9: genel sunucu güvenliği', () => {
  it('üretimde veritabanı/JWT/ADMIN yoksa başlamaz; bellek moduna sessizce DÜŞMEZ; varsayılan/zayıf gizli anahtar reddedilir', () => {
    const base = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), ADMIN_TOKEN: 'y'.repeat(30) };
    expect(bootPlan({ ...base }).mode).toBe('fail'); expect(bootPlan({ ...base, DATABASE_URL: 'postgres://x' }).mode).toBe('pg');
    expect(bootPlan({ ...base, ALLOW_MEMORY_STORE: '1' }).mode).toBe('fail'); // ALLOW_MEMORY_STORE üretimde etkisiz
    expect(bootPlan({ ...base, DATABASE_URL: 'p', JWT_SECRET: 'dev-secret-change-me' }).mode).toBe('fail'); expect(bootPlan({ ...base, DATABASE_URL: 'p', ADMIN_TOKEN: 'changeme' }).mode).toBe('fail');
    expect(bootPlan({ ...base, DATABASE_URL: 'p', JWT_SECRET: '' }).mode).toBe('fail'); expect(bootPlan({ NODE_ENV: 'staging' }).mode).toBe('fail');
  });
  it('geçersiz JSON ve beklenmeyen hata: yığın izi/dosya yolu sızmaz, temiz JSON döner', async () => {
    await run(async (b) => {
      const r = await fetch(b + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bozuk' }); const t = await r.text(); expect(r.status).toBe(400); expect(t).not.toMatch(/at .*\(|node_modules|\/home\/|SyntaxError/); expect(JSON.parse(t).error).toBe('invalid_json');
      const big = await fetch(b + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 'x'.repeat(2_000_000) }) }); expect([400, 413]).toContain(big.status); expect(await big.text()).not.toMatch(/node_modules|\/home\//);
    });
  });
  it('yönetici ve test uçları kimlik doğrulamasız erişilemez (401/403) — örnek uçlar', async () => {
    await run(async (b) => { for (const [m, p] of [['GET', '/admin/users'], ['POST', '/admin/lf/seed'], ['GET', '/admin/test-access/1'], ['POST', '/admin/automod/test'], ['POST', '/admin/wars/seed'], ['GET', '/admin/overview']] as const) { const r = await fetch(b + p, { method: m, headers: { 'content-type': 'application/json' }, body: m === 'POST' ? '{}' : undefined }); expect([401, 403], p).toContain(r.status); } });
  });
  it('kaynak: üretimde bellek deposu yalnız bootPlan memory modunda; sahte/mock sağlayıcılar üretimde kapalı; son hata yakalayıcı var', () => {
    const idx = readFileSync('server/src/index.ts', 'utf8'); expect(idx).toContain("plan.mode === 'fail'"); expect(idx).toContain('process.exit(1)'); expect(idx).toContain('unhandledRejection');
    const ls = readFileSync('server/src/liveScore.ts', 'utf8'); expect(ls).toMatch(/NODE_ENV !== 'production' && this\.env\.LIVE_SCORE_MOCK/);
    expect(readFileSync('server/src/app.ts', 'utf8')).toContain("server_error");
  });
});
