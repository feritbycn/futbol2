import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { effectiveCount, aiScore, AI_DEFAULTS, validateAi, AI_LOGOS } from '../shared/src/aiRivals';
describe('Aşama 63: AI (simülasyon) rakipler', () => {
  it('saf kurallar: otomatik azaltma eşikleri, puan belirli/artan/tavanlı/geriye gitmez, doğrulama', () => {
    const t = AI_DEFAULTS.indTiers, c = AI_DEFAULTS.clanTiers;
    expect([0, 20, 21, 50, 51, 100, 101, 200, 201].map((n) => effectiveCount(100, t, n, true))).toEqual([100, 100, 75, 75, 40, 40, 15, 15, 0]); expect([0, 5, 6, 10, 11, 20, 21, 30, 31].map((n) => effectiveCount(20, c, n, true))).toEqual([20, 20, 20, 20, 20, 20, 20, 20, 20]); expect(effectiveCount(100, t, 999, false)).toBe(100);
    for (const p of ['slow', 'balanced', 'competitive', 'weekend', 'irregular'] as const) { let prev = -1; const r = AI_DEFAULTS.scoreRanges[p]; for (let i = 0; i <= 28; i++) { const s = aiScore('SIM-M-0001:5', p, r, i / 28); expect(s).toBeGreaterThanOrEqual(prev); expect(s).toBeLessThanOrEqual(r[1]); prev = s; } expect(aiScore('x', p, r, 0)).toBe(0); expect(aiScore('x', p, r, 0.5)).toBe(aiScore('x', p, r, 0.5)); }
    expect(validateAi({ rotatePct: 101 })).toContain('rotatePct'); expect(validateAi({ individualCount: 100, clanCount: 20, rotatePct: 60 })).toEqual([]);
  });
  it('uçtan uca: varsayılan 100/20, benzersiz isim/kulüp, logolar arma_01..20, sim kimlikleri, gerçek sıra etkilenmez, kapat/aç aynı grubu korur, rotasyon %60, admin düzenleme + RBAC', async () => {
    let now = Date.UTC(2027, 0, 5, 12); const ms = new MemoryStore(); const { server } = createApp(ms, { jwtSecret: 'k'.repeat(32), adminToken: 'bt', now: () => now } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; }; const A = { 'x-admin-token': 'bt' };
    const reg = await j('POST', '/api/register', { username: 'gercek1', password: 'secret12' }); const H = { authorization: `Bearer ${reg.d.token}` };
    const li = (await j('GET', '/admin/airivals/list?scope=user', undefined, A)); expect(li.status).toBe(200); const L = li.d.rivals; expect(L.length).toBe(100); expect(new Set(L.map((x: any) => x.name.toLowerCase())).size).toBe(100); expect(new Set(L.map((x: any) => x.club.toLowerCase())).size).toBe(100); expect(L.every((x: any) => /^SIM-M-\d{4}$/.test(x.sid) && AI_LOGOS.includes(x.logo) && x.level >= 3)).toBe(true);
    const lc = (await j('GET', '/admin/airivals/list?scope=clan', undefined, A)).d.rivals; expect(lc.length).toBe(100); expect(new Set(lc.map((x: any) => x.logo)).size).toBe(100); expect(new Set(lc.map((x: any) => x.name)).size).toBe(100);
    const b1 = await j('GET', '/api/rank/global?scope=user&cat=sport&period=wk&size=50', undefined, H); expect(b1.status).toBe(200); expect(b1.d.aiCount).toBe(100); expect(b1.d.realTotal).toBe(0); expect(b1.d.me.rank).toBeNull(); const sims = b1.d.rows.filter((r: any) => r.sim); expect(sims.length).toBe(b1.d.rows.length); expect(sims.every((r: any) => r.id < 0 && r.simId && r.logo && r.pid === undefined)).toBe(true);
    const b1b = await j('GET', '/api/rank/global?scope=user&cat=sport&period=wk&size=50', undefined, H); expect(b1b.d.rows.map((r: any) => r.score)).toEqual(b1.d.rows.map((r: any) => r.score)); // her açılışta aynı
    const bo = await j('GET', '/api/rank/global?scope=user&cat=sport&period=all&size=50', undefined, H); expect(bo.d.rows.some((r: any) => r.sim)).toBe(false); // yalnız haftalık görünüm
    const sp = await j('GET', '/api/rank/splash'); expect(JSON.stringify(sp.d)).not.toMatch(/SIM-/);
    const cfg0 = (await j('GET', '/admin/airivals/cfg', undefined, A)).d; expect(cfg0.stats.aiIndividual).toBe(100); expect(cfg0.stats.aiClans).toBe(100); expect(cfg0.stats.registered).toBe(1);
    expect((await j('PUT', '/admin/airivals/cfg', { cfg: { showIndividual: false } }, A)).d.err).toBe('reason_required'); expect((await j('PUT', '/admin/airivals/cfg', { cfg: { showIndividual: false }, reason: 'test kapat' }, A)).status).toBe(200);
    expect((await j('GET', '/api/rank/global?scope=user&cat=sport&period=wk&size=50', undefined, H)).d.aiCount).toBe(0); await j('PUT', '/admin/airivals/cfg', { cfg: { showIndividual: true }, reason: 'test ac' }, A); const li2 = (await j('GET', '/admin/airivals/list?scope=user', undefined, A)).d.rivals; expect(li2.map((x: any) => x.sid)).toEqual(L.map((x: any) => x.sid)); // açınca aynı grup, yeniden üretim yok
    const sid = L[0].sid; expect((await j('PUT', `/admin/airivals/user/${sid}`, { name: 'ManuelAI', reason: 'düzenle' }, A)).status).toBe(200); expect((await j('PUT', '/admin/airivals/user/SIM-M-9999', { name: 'X', reason: 'düzenle' }, A)).status).toBe(400); expect((await j('POST', '/admin/airivals/user', { name: 'ManuelAI', reason: 'olustur' }, A)).d.err).toBe('duplicate_name');
    expect((await j('GET', '/admin/airivals/preview?scope=user', undefined, A)).d.preview).toBe(true); expect((await j('GET', '/admin/airivals/cfg')).status).toBe(401); expect([401, 403]).toContain((await j('GET', '/admin/airivals/cfg', undefined, H)).status);
    now += 7 * 86_400_000; const g2 = (await j('GET', '/admin/airivals/list?scope=user', undefined, A)).d; const old = new Set(L.map((x: any) => x.sid)); const kept = g2.rivals.filter((x: any) => old.has(x.sid)).length; expect(g2.rivals.length).toBe(100); expect(kept).toBeGreaterThanOrEqual(39); expect(kept).toBeLessThanOrEqual(42); // ~%60 yenilendi, ~%40 kaldı (manuel kalan dahil)
    expect(g2.wk).toBe(li.d.wk + 1); server.close();
  });
});
