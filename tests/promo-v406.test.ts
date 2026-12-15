import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { Promo } from '../server/src/promo';

const camp = (o: any = {}) => ({ name: 'Test kampanya', title: 'Hoş geldin', startAt: 1000, endAt: 9_000_000_000_000, totalLimit: 0, perAccount: 1, mode: 'fixed', fixed: [{ type: 'gold', amount: 50 }], ...o });
describe('V4.0.6 Aşama 4 — Hediye kodları (servis)', () => {
  it('kod normalize/benzersiz; aralık başlangıç dahil bitiş hariç; toplam+hesap limiti; idempotent opId; misafir engeli; hedefleme AND/OR', async () => {
    let t = 5000; const p = new Promo(new MemoryStore() as any, () => t, () => 0);
    const c: any = await p.create(1, camp({ code: ' yaz-2027 ', startAt: 5000, endAt: 6000, totalLimit: 2 })); expect(c.campaign.code).toBe('YAZ-2027');
    expect(await p.create(1, camp({ code: 'yaz-2027' }))).toEqual({ error: 'code_taken' }); expect(await p.create(1, camp({ code: 'x' }))).toEqual({ error: 'code_format' });
    expect(await p.create(1, camp({ endAt: 10, startAt: 20 }))).toEqual({ error: 'dates' }); expect(await p.create(1, camp({ fixed: [{ type: 'gold', amount: 0 }] }))).toEqual({ error: 'fixed_rewards' }); expect(await p.create(1, camp({ fixed: [{ type: 'pack', pack: 'yok' }] }))).toEqual({ error: 'fixed_rewards' });
    const u = (id: number, x: any = {}) => ({ id, ...x });
    const a: any = await p.redeem(u(10), 'yaz-2027', 'op-000001'); expect(a.ok).toBe(true); expect(a.ent.rewards).toEqual([{ type: 'gold', amount: 50 }]);
    const rep: any = await p.redeem(u(10), 'YAZ-2027', 'op-000001'); expect(rep.replay).toBe(true); expect((await p.get(c.campaign.id))!.used).toBe(1);
    expect(await p.redeem(u(10), 'YAZ-2027', 'op-000002')).toEqual({ error: 'already_used' }); expect(await p.redeem(u(11, { guest: true }), 'YAZ-2027', 'op-000003')).toEqual({ error: 'guest_blocked' });
    expect((await p.redeem(u(12), 'YAZ-2027', 'op-000004') as any).ok).toBe(true); expect(await p.redeem(u(13), 'YAZ-2027', 'op-000005')).toEqual({ error: 'limit_full' });
    t = 6000; expect(await p.redeem(u(14), 'YAZ-2027', 'op-000006')).toEqual({ error: 'expired' }); expect(await p.redeem(u(14), 'YOKKOD', 'op-000007')).toEqual({ error: 'invalid_code' });
    const d: any = await p.create(1, camp({ code: 'LVL-AND', target: { minLevel: 5, maxLevel: 10, uids: [20], logic: 'and' } })); const o: any = await p.create(1, camp({ code: 'LVL-OR', target: { minLevel: 5, uids: [21], logic: 'or' } })); void d; void o;
    expect(await p.redeem(u(20, { level: 3 }), 'LVL-AND', 'op-000010')).toEqual({ error: 'not_eligible' }); expect(await p.redeem(u(30, { level: 7 }), 'LVL-AND', 'op-000011')).toEqual({ error: 'not_eligible' });
    expect(((await p.redeem(u(20, { level: 7 }), 'LVL-AND', 'op-000012')) as any).ok).toBe(true); expect(((await p.redeem(u(21, { level: 1 }), 'LVL-OR', 'op-000013')) as any).ok).toBe(true); expect(((await p.redeem(u(31, { level: 9 }), 'LVL-OR', 'op-000014')) as any).ok).toBe(true); expect(await p.redeem(u(32, { level: 1 }), 'LVL-OR', 'op-000015')).toEqual({ error: 'not_eligible' });
    // duraklatılmış/taslak kod geçersiz görünür
    await p.setStatus(1, d.campaign.id, 'paused'); expect(await p.redeem(u(22, { level: 7 }), 'LVL-AND', 'op-000016')).toEqual({ error: 'invalid_code' });
  });
  it('eşzamanlı kullanım: toplam limit 3, 20 hesap aynı anda → tam 3 başarı; sayaç tutarlı', async () => {
    const p = new Promo(new MemoryStore() as any, () => 5000); await p.create(1, camp({ code: 'RACE-1', totalLimit: 3 })); const rs = await Promise.all(Array.from({ length: 20 }, (_, i) => p.redeem({ id: 100 + i }, 'RACE-1', 'race-op-' + i)));
    expect(rs.filter((r: any) => r.ok).length).toBe(3); expect(rs.filter((r: any) => r.error === 'limit_full').length).toBe(17); expect((await p.list())[0].used).toBe(3);
    const same = await Promise.all(Array.from({ length: 5 }, (_, i) => p.redeem({ id: 500 }, 'RACE-1', 'same-op-' + i))); expect(same.filter((r: any) => r.ok).length).toBeLessThanOrEqual(1);
  });
  it('rastgele havuz: enjekte RNG ile deterministik; karma = sabit+rastgele; yüzdeler; simülasyon sayaç/hak YAZMAZ; yayın sonrası değişiklik yeni sürüm, eski hak değişmez', async () => {
    const seq = [0, 99_000_000, 0]; let i = 0; const p = new Promo(new MemoryStore() as any, () => 5000, () => seq[i++ % seq.length]);
    const c: any = await p.create(1, camp({ code: 'POOL-1', mode: 'mixed', fixed: [{ type: 'diamonds', amount: 5 }], pool: { picks: 1, entries: [{ reward: { type: 'gold', amount: 10 }, weight: 70 }, { reward: { type: 'xp', amount: 100 }, weight: 30 }] } }));
    const r1: any = await p.redeem({ id: 1 }, 'POOL-1', 'pool-op-1'); expect(r1.ent.rewards).toEqual([{ type: 'diamonds', amount: 5 }, { type: 'gold', amount: 10 }]); const r2: any = await p.redeem({ id: 2 }, 'POOL-1', 'pool-op-2'); expect(r2.ent.rewards[1]).toEqual({ type: 'xp', amount: 100 });
    const before = (await p.get(c.campaign.id))!.used; const sim: any = p.simulate(await p.get(c.campaign.id) as any, 1000); expect(sim.preview).toBe(true); expect(Object.values(sim.observed).reduce((a: number, b: any) => a + b, 0)).toBe(1000); expect((await p.get(c.campaign.id))!.used).toBe(before); expect(sim.theory.map((x: any) => x.pct)).toEqual([70, 30]);
    const up: any = await p.update(1, c.campaign.id, { fixed: [{ type: 'diamonds', amount: 99 }], mode: 'mixed', pool: c.campaign.pool }, 1); expect(up.campaign.version).toBe(2); expect(await p.update(1, c.campaign.id, {}, 1)).toEqual({ error: 'stale_version' });
    expect(((await p.history(1))[0] as any).rewards[0].amount).toBe(5); const r3: any = await p.redeem({ id: 3 }, 'POOL-1', 'pool-op-3'); expect(r3.ent.rewards[0].amount).toBe(99); expect(r3.ent.ver).toBe(2);
    expect(await p.create(1, camp({ code: 'POOL-2', mode: 'random', fixed: [], pool: { picks: 1, entries: [{ reward: { type: 'gold', amount: 1 }, weight: -1 }] } }))).toEqual({ error: 'pool' });
    const cl: any = await p.claim(1, r1.ent.id); expect(cl.ok).toBe(true); expect((await p.claim(1, r1.ent.id) as any).replay).toBe(true); expect(await p.claim(2, r1.ent.id)).toEqual({ error: 'unknown' });
    const rep: any = await p.report(c.campaign.id); expect(rep.uses).toBe(3); expect(rep.claimed).toBe(1); expect(rep.unclaimed).toBe(2);
  });
});
describe('V4.0.6 Aşama 4 — Hediye kodları (HTTP/yetki)', () => {
  it('yalnız kurucu kampanya oluşturur (MOD/oyuncu 403); oyuncu kullanır, geçmiş+claim; geçersiz kod hız sınırı 429 (ban yok); denetim kaydı; konsol bağlı kurucu hesabı gerekir', async () => {
    const st: any = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const AT = { 'x-admin-token': 'boot-token' };
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
    const reg = async (n: string) => { const u = (await j('POST', '/api/register', { username: n, password: 'secret12' })).body; return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
    const f = await reg('Founder7'); await j('POST', '/admin/roles/founder', { userId: f.id, on: true, reason: 'kurulum' }, AT); const m = await reg('Moderz1'); await j('POST', '/api/roles/assign', { userId: m.id, role: 'mod', reason: 'görev ata', confirm: true }, f.h); const pl = await reg('Oyuncu77');
    const now = Date.now(); const b = { name: 'Açılış', title: 'Açılış hediyesi', code: 'ACILIS1', startAt: now - 1000, endAt: now + 86400000, totalLimit: 10, perAccount: 1, mode: 'fixed', fixed: [{ type: 'gold', amount: 25 }, { type: 'pack', pack: 'bronze', amount: 1 }] };
    expect((await j('POST', '/api/promo/admin/campaigns/create', b, m.h)).status).toBe(403); expect((await j('POST', '/api/promo/admin/campaigns/create', b, pl.h)).status).toBe(403); expect((await j('POST', '/admin/promo/campaigns/create', b, AT)).status).toBe(403);
    const c = await j('POST', '/api/promo/admin/campaigns/create', b, f.h); expect(c.status).toBe(200); expect((await j('POST', '/api/promo/admin/campaigns/create', b, f.h)).status).toBe(409);
    const rd = await j('POST', '/api/promo/redeem', { code: 'acilis1 ', opId: 'http-op-0001' }, pl.h); expect(rd.status).toBe(200); expect(rd.body.ent.rewards.length).toBe(2); expect((await j('POST', '/api/promo/redeem', { code: 'ACILIS1', opId: 'http-op-0002' }, pl.h)).status).toBe(409);
    const h = await j('GET', '/api/promo/history', undefined, pl.h); expect(h.body.items.length).toBe(1); expect((await j('POST', '/api/promo/claim', { id: rd.body.ent.id }, pl.h)).body.ok).toBe(true);
    const rep = await j('POST', '/api/promo/admin/campaigns/report', { id: c.body.campaign.id }, f.h); expect(rep.body.uses).toBe(1); expect((await j('POST', '/api/promo/admin/campaigns/report', { id: c.body.campaign.id }, pl.h)).status).toBe(403);
    const au: any = (await j('GET', '/admin/audit-search?cat=' + encodeURIComponent('hediye kodu'), undefined, AT)).body; expect(au.items.some((x: any) => x.path === 'promo.create')).toBe(true); expect(au.items.some((x: any) => x.path === 'promo.redeem')).toBe(true);
    let last = 0; for (let i = 0; i < 12; i++) last = (await j('POST', '/api/promo/redeem', { code: 'YANLIS' + i, opId: 'bad-op-' + String(i).padStart(4, '0') }, pl.h)).status; expect(last).toBe(429);
    expect((await j('GET', '/api/me', undefined, pl.h)).status).not.toBe(403); // ban yok
    expect((await j('POST', '/api/promo/redeem', { code: 'ACILIS1', opId: 'g-op-000001' })).status).toBe(401); server.close();
  });
});
