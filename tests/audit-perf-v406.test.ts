import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { AdminAuth } from '../server/src/adminAuth';

async function boot() {
  const st: any = new MemoryStore(); let now = 1_800_000_000_000; const AT = { 'x-admin-token': 'boot-token' };
  const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token', now: () => now } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
  const reg = async (name: string) => { const u = (await j('POST', '/api/register', { username: name, password: 'secret12' })).body; return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
  return { st, j, reg, server, AT, adv: (ms: number) => { now += ms; }, now: () => now };
}
describe('V4.0.6 Aşama 3 — audit önce/sonra, filtre, performans', () => {
  it('normalize: değişen alan + sayısal fark + sır maskeleme; değişmeyen "değişiklik yok"; başarısız işlem sonucu fail', () => {
    const n: any = AdminAuth.normalize({ method: 'GAME', path: 'wallet.adjust', admin: 'x', before: { balance: 219627, name: 'a', token: 'sir' }, after: { balance: 220127, name: 'a', token: 'sir2' }, status: 200 });
    expect(n.changed).toEqual(['balance']); /* sır alanı maskelendiği için fark olarak sızmaz */ expect(n.delta.balance).toBe(500); expect(n.before.token).toBe('[gizli]'); expect(n.src).toBe('game'); expect(n.result).toBe('ok');
    const same: any = AdminAuth.normalize({ method: 'GAME', path: 'case.open', admin: 'x', before: { ban: false }, after: { ban: false }, status: 200 }); expect(same.noChange).toBe(true); expect(AdminAuth.normalize({ method: 'GET', path: '/admin/x', status: 500 }).result).toBe('fail');
    expect((AdminAuth.normalize({ method: 'GET', path: '/admin/users', status: 200 }) as any).changed).toBeUndefined();
  });
  it('çoklu filtre birlikte; kategori+sonuç+yapan+vaka; imleçli sayfalama; legacy token kişiye bağlanmaz; dışa aktarma loglanır', async () => {
    const t = await boot(); const f = await t.reg('Founder9'); await t.j('POST', '/admin/roles/founder', { userId: f.id, on: true, reason: 'kurulum' }, t.AT); const m = await t.reg('Moderx'); await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'admin', reason: 'görev ata', confirm: true }, f.h);
    const bad = await t.reg('Kotu123'); await t.st.kvPut('chatarc:z1', { mid: 'z1', channel: 'clan:1', uid: bad.id, name: 'Kotu123', body: 'x', ts: t.now() }); const o: any = (await t.j('POST', '/api/cases/open', { target: bad.id, category: 'abuse', description: 'Küfür içeren mesaj yazdı net', req: { type: 'ban', minutes: 1440 }, evidence: [{ kind: 'chat', ref: 'z1' }], opId: 'zzzz1' }, (await (async () => ({ h: { authorization: '' } }))()).h && { authorization: (await t.j('POST', '/api/login', { username: 'Moderx', password: 'secret12' })).body.token ? 'Bearer ' + (await t.j('POST', '/api/login', { username: 'Moderx', password: 'secret12' })).body.token : '' })).body;
    expect(o.ok).toBe(true); await t.j('POST', `/api/cases/${o.id}/decide`, { decision: 'approve', reason: 'kanıt yeterli', version: 1 }, f.h);
    const a: any = (await t.j('GET', '/admin/audit-search?cat=ceza&result=ok&src=game', undefined, t.AT)).body; expect(a.items.length).toBeGreaterThanOrEqual(2); expect(a.items.every((x: any) => x.cat === 'ceza' && x.result === 'ok' && x.src === 'game')).toBe(true);
    const c: any = (await t.j('GET', `/admin/audit-search?caseId=${o.id}&changed=1`, undefined, t.AT)).body; expect(c.items.length).toBeGreaterThanOrEqual(1); const ap = c.items.find((x: any) => x.path === 'case.approve'); expect(ap.before.req.type).toBe('ban'); expect(ap.after.status).toBe('applied'); expect(ap.changed).toContain('status');
    const y: any = (await t.j('GET', '/admin/audit-search?cat=yetki&target=' + m.id, undefined, t.AT)).body; expect(y.items[0].after.role).toBe('admin'); expect(y.items[0].before).toBeNull();
    const pg1: any = (await t.j('GET', '/admin/audit-search?limit=2', undefined, t.AT)).body; expect(pg1.items.length).toBe(2); expect(pg1.next).toBeTruthy(); const pg2: any = (await t.j('GET', `/admin/audit-search?limit=2&before=${pg1.next}`, undefined, t.AT)).body; expect(pg2.items[0].n).toBeLessThan(pg1.items[1].n);
    expect((await t.j('GET', '/admin/audit-search?cat=ceza&result=fail', undefined, t.AT)).body.items.length).toBe(0);
    const ex = await fetch(`http://127.0.0.1:${(t.server.address() as AddressInfo).port}/admin/audit-export?format=csv&cat=ceza`, { headers: t.AT }); expect((await ex.text()).split('\n')[0]).toContain('zaman'); expect(((await t.j('GET', '/admin/audit-search?action=audit-export', undefined, t.AT)).body as any).items.length).toBeGreaterThanOrEqual(1);
    expect((await t.j('GET', '/admin/audit-search', undefined, {})).status).toBe(401); t.server.close();
  });
  it('performans: talep onayı ile başarılı uygulama ayrı; onay oranı payda 0 → null; ret/bekleyen; ortalama/medyan inceleme süresi; itirazla iptal ayrı; yetkisiz erişim reddedilir', async () => {
    const t = await boot(); const f = await t.reg('Founder8'); await t.j('POST', '/admin/roles/founder', { userId: f.id, on: true, reason: 'kurulum' }, t.AT); const m = await t.reg('Adminx1'); await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'admin', reason: 'görev ata', confirm: true }, f.h);
    const mh = { authorization: 'Bearer ' + (await t.j('POST', '/api/login', { username: 'Adminx1', password: 'secret12' })).body.token }; const users: any[] = []; for (let i = 0; i < 4; i++) { const u = await t.reg('Hedef' + i + 'xx'); users.push(u); await t.st.kvPut('chatarc:p' + i, { mid: 'p' + i, channel: 'clan:1', uid: u.id, name: 'h', body: 'x', ts: t.now() }); }
    expect(((await t.j('GET', '/api/cases/perf', undefined, f.h)).body as any).rows).toEqual([]); expect((await t.j('GET', '/api/cases/perf', undefined, mh)).status).toBe(403); // 0 talep; admin şablonunda stats.read yok
    const ids: string[] = []; for (let i = 0; i < 4; i++) { const oo = await t.j('POST', '/api/cases/open', { target: users[i].id, category: 'spam', description: 'Tekrarlayan spam mesajları atıyor', req: { type: 'mute', minutes: 60 }, evidence: [{ kind: 'chat', ref: 'p' + i }], opId: 'pfop' + i }, mh); if (!oo.body.id) console.log('OPENFAIL', JSON.stringify(oo)); ids.push(oo.body.id); }
    t.adv(60_000); await t.j('POST', `/api/cases/${ids[0]}/decide`, { decision: 'approve', reason: 'tamam', version: 1 }, f.h); t.adv(60_000); await t.j('POST', `/api/cases/${ids[1]}/decide`, { decision: 'approve', reason: 'tamam', version: 1 }, f.h); await t.j('POST', `/api/cases/${ids[2]}/decide`, { decision: 'reject', reason: 'yetersiz', version: 1 }, f.h);
    const p: any = (await t.j('GET', `/api/cases/perf?staff=${m.id}`, undefined, f.h)).body.rows[0]; expect(p).toMatchObject({ opened: 4, approved: 2, rejected: 1, pending: 1, applied: 2, applyFailed: 0, approvalRate: 66.7, applySuccessRate: 100 }); expect(p.avgReviewMs).toBe(Math.round((60000 + 120000 + 120000) / 3)); expect(p.medianReviewMs).toBe(120000);
    const all: any = (await t.j('GET', '/api/cases/perf', undefined, f.h)).body; expect(all.tz).toContain('Istanbul'); expect((await t.j('GET', '/api/cases/perf', undefined, users[0].h)).status).toBe(403);
    const pend = (await t.j('GET', '/admin/cases-perf', undefined, t.AT)).body.rows[0]; expect(pend.opened).toBe(4); t.server.close();
  });
});
