import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

async function boot() {
  const st: any = new MemoryStore(); let now = 1_800_000_000_000; const AT = { 'x-admin-token': 'boot-token' };
  const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token', now: () => now } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
  const reg = async (name: string) => { const u = (await j('POST', '/api/register', { username: name, password: 'secret12' })).body; return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
  const founder = await reg('Founder1'); await j('POST', '/admin/roles/founder', { userId: founder.id, on: true, reason: 'ilk kurulum' }, AT);
  const mod = await reg('Mod1x'); const mod2 = await reg('Mod2x'); const bad = await reg('Badguy1'); const norm = await reg('Normal1');
  for (const m of [mod, mod2]) await j('POST', '/api/roles/assign', { userId: m.id, role: m.id === mod.id ? 'mod' : 'admin', reason: 'görev ata', confirm: true }, founder.h);
  await st.kvPut('chatarc:m1', { mid: 'm1', channel: 'clan:1', uid: bad.id, name: 'Badguy1', body: 'küfürlü mesaj', ts: now - 1000 });
  await st.kvPut('chatarc:m2', { mid: 'm2', channel: 'clan:1', uid: norm.id, name: 'Normal1', body: 'masum', ts: now - 900 });
  return { st, j, server, founder, mod, mod2, bad, norm, AT, adv: (ms: number) => { now += ms; }, tick: () => now };
}
const open = (t: any, who: any, o: any = {}) => t.j('POST', '/api/cases/open', { target: t.bad.id, category: 'abuse', description: 'Sohbette küfür ve hakaret içeren mesaj yazdı.', req: who === t.mod ? { type: 'mute', minutes: 60 } : { type: 'ban', minutes: 4320 }, evidence: [{ kind: 'chat', ref: 'm1' }], opId: 'op-' + Math.random().toString(36).slice(2, 8), ...o }, who.h);

describe('V4.0.6 Aşama 2 — ceza vakaları + kurucu onayı', () => {
  it('MOD talep açar → yalnız PENDING; hedef oyuna devam eder; doğrulama kuralları; idempotency; tekrar ilişkilendirme', async () => {
    const t = await boot();
    const r = await open(t, t.mod, { opId: 'same-op' }); expect(r.status).toBe(200); expect(r.body.no).toBe('C-000001');
    expect((await t.j('GET', '/api/me/ops/sync', undefined, t.bad.h)).status).not.toBe(403); expect((await t.st.byId(t.bad.id)).banned).toBe(false); // talep tek başına ban değil
    expect((await open(t, t.mod, { opId: 'same-op' })).body).toMatchObject({ dup: true, id: r.body.id });
    expect((await open(t, t.norm)).status).toBe(403); // yetkisiz
    expect((await open(t, t.mod, { evidence: [] })).body.error).toBe('evidence_required'); expect((await open(t, t.mod, { evidence: [{ kind: 'chat', ref: 'yok' }] })).body.error).toBe('evidence_not_found');
    expect((await open(t, t.mod, { evidence: [{ kind: 'chat', ref: 'm2' }] })).body.error).toBe('evidence_target_mismatch'); expect((await open(t, t.mod, { description: '   kısa  ' })).body.error).toBe('description_required');
    expect((await open(t, t.mod, { category: 'xx' })).body.error).toBe('invalid_category'); expect((await open(t, t.mod, { target: t.mod.id })).body.error).toBe('self'); expect((await open(t, t.mod, { target: t.founder.id })).body.error).toBe('target_founder');
    expect((await open(t, t.mod, { req: { type: 'mute', minutes: 0 } })).body.error).toBe('invalid_sanction'); expect((await open(t, t.mod, { req: { type: 'ban', minutes: 4320 } })).status).toBe(403); // MOD ban talebi izni yok
    expect((await open(t, t.mod2, { req: { type: 'ban', minutes: 4320 } })).body).toMatchObject({ ok: true }); const l: any = (await t.j('GET', '/api/cases', undefined, t.founder.h)).body; expect(l.total).toBe(2); expect(l.items[0].related).toBeGreaterThanOrEqual(0);
    t.server.close();
  });
  it('doğrudan ban uçları kapalı; kurucu dışı karar veremez; eski sürüm reddedilir; eşzamanlı kararlarda yalnız biri işlenir; onayla → ban + kalan süre sunucu saatinden; süre dolunca erişim döner', async () => {
    const t = await boot(); const c = (await open(t, t.mod2)).body;
    expect((await t.j('POST', `/admin/ban/${t.bad.id}`, { banned: true }, t.AT)).body.error).toBe('case_required'); expect((await t.j('POST', `/admin/ops/ban/${t.bad.id}`, { banned: true, reason: 'abc' }, t.AT)).body.error).toBe('case_required');
    const d = (v: number, who: any = t.founder, o: any = {}) => t.j('POST', `/api/cases/${c.id}/decide`, { decision: 'approve', reason: 'kanıt yeterli', version: v, ...o }, who.h);
    expect((await d(1, t.mod2)).status).toBe(403); expect((await d(1, t.norm)).status).toBe(403); expect((await d(99)).body.error).toBe('stale_version');
    const [a, b] = await Promise.all([d(1), d(1)]); expect([a.status, b.status].sort()).toEqual([200, 409]); expect((await t.st.byId(t.bad.id)).banned).toBe(true);
    const sv: any = (await t.j('GET', '/api/cases/mine', undefined, t.bad.h)); expect(sv.status).toBe(200); expect(sv.body.sanctions[0]).toMatchObject({ caseNo: 'C-000001', type: 'ban', category: 'Küfür/hakaret' }); expect(sv.body.sanctions[0].until - sv.body.sanctions[0].startAt).toBe(4320 * 60000);
    const blocked = await t.j('GET', '/api/me/ops/sync', undefined, t.bad.h); expect(blocked.status).toBe(403); expect(blocked.body.ban).toMatchObject({ caseNo: 'C-000001' });
    t.adv(4320 * 60000 - 1000); expect((await t.j('GET', '/api/me/ops/sync', undefined, t.bad.h)).status).toBe(403); t.adv(2000); expect((await t.j('GET', '/api/me/ops/sync', undefined, t.bad.h)).status).not.toBe(403);
    const hs: any = (await t.j('GET', `/api/cases/user/${t.bad.id}`, undefined, t.mod2.h)).body.history; expect(hs[0].status).toBe('expired'); expect((await t.j('POST', `/api/cases/${c.id}/decide`, { decision: 'approve', reason: 'tekrar', version: 2 }, t.founder.h)).status).toBe(409);
    t.server.close();
  });
  it('ret ve ek kanıt ban üretmez; ek kanıt sonrası yeniden beklemeye döner; değiştirilmiş kapsamla onay (susturma); kurucunun kendi vakası açık onay ister', async () => {
    const t = await boot(); const c1 = (await open(t, t.mod2)).body; const dec = (id: string, o: any) => t.j('POST', `/api/cases/${id}/decide`, { reason: 'gerekçe var', ...o }, t.founder.h);
    expect((await dec(c1.id, { decision: 'more_evidence', version: 1 })).body.status).toBe('more_evidence'); expect((await t.st.byId(t.bad.id)).banned).toBe(false); expect((await dec(c1.id, { decision: 'approve', version: 2 })).status).toBe(409);
    expect((await t.j('POST', `/api/cases/${c1.id}/evidence`, { evidence: [], note: 'ek açıklama burada' }, t.mod2.h)).status).toBe(200);
    const m = await dec(c1.id, { decision: 'modify', version: 3, modified: { type: 'mute', minutes: 60 } }); expect(m.body).toMatchObject({ ok: true, status: 'applied' }); const b = await t.st.byId(t.bad.id); expect(b.banned).toBe(false); expect(await t.st.kvGet(`soc:mute:${t.bad.id}`)).toBe(t.tick() + 3600_000);
    const c2 = (await open(t, t.mod2, { target: t.norm.id, evidence: [{ kind: 'chat', ref: 'm2' }], req: { type: 'warn' } })).body; expect((await dec(c2.id, { decision: 'reject', version: 1 })).body.status).toBe('rejected'); expect((await t.st.kvGet(`soc:warn:${t.norm.id}`)) || 0).toBe(0);
    const c3 = (await open(t, t.founder, { req: { type: 'warn' } })).body; expect((await dec(c3.id, { decision: 'approve', version: 1 })).body.error).toBe('self_confirm_required'); expect((await dec(c3.id, { decision: 'approve', version: 1, selfConfirm: true })).body.status).toBe('applied');
    const st: any = (await t.j('GET', '/api/cases/stats', undefined, t.founder.h)).body; expect(st).toMatchObject({ pending: 0, applyFailed: 0 }); t.server.close();
  });
  it('itiraz: yasaklı hesap itiraz eder; kurucu kabul edince yasak kalkar (cancelled_appeal) ve ilk karar geçmişte kalır; erken kaldırma ayrı durum; konsol kararı yalnız kurucuya bağlı kişisel hesapla', async () => {
    const t = await boot(); const c = (await open(t, t.mod2)).body; const AT = t.AT;
    expect((await t.j('POST', `/admin/cases/${c.id}/decide`, { decision: 'approve', reason: 'konsoldan', version: 1 }, AT)).body.error).toBe('founder_account_required'); // paylaşılan token karar veremez
    await t.j('POST', '/admin/accounts', { name: 'ferit', password: 'uzun-sifre-123', roles: ['owner'] }, AT); await t.j('PUT', '/admin/accounts/ferit', { uid: t.founder.id }, AT); const lg: any = (await t.j('POST', '/admin/login', { name: 'ferit', password: 'uzun-sifre-123' })).body; const CH = { authorization: `Bearer ${lg.token}` };
    expect((await t.j('POST', `/admin/cases/${c.id}/decide`, { decision: 'approve', reason: 'konsoldan', version: 1 }, CH)).body.status).toBe('applied'); expect((await t.st.byId(t.bad.id)).banned).toBe(true);
    expect((await t.j('POST', `/api/cases/${c.id}/appeal`, { text: 'kısa' }, t.bad.h)).body.error).toBe('text_required'); expect((await t.j('POST', `/api/cases/${c.id}/appeal`, { text: 'Bu karar hatalı, lütfen yeniden incele.' }, t.bad.h)).status).toBe(200); expect((await t.j('POST', `/api/cases/${c.id}/appeal`, { text: 'Bu karar hatalı, lütfen yeniden incele.' }, t.bad.h)).status).toBe(409);
    expect((await t.j('POST', `/api/cases/${c.id}/appeal/resolve`, { accept: true, reason: 'haklı bulundu' }, t.mod2.h)).status).toBe(403); expect((await t.j('POST', `/api/cases/${c.id}/appeal/resolve`, { accept: true, reason: 'haklı bulundu' }, t.founder.h)).status).toBe(200);
    expect((await t.st.byId(t.bad.id)).banned).toBe(false); const d: any = (await t.j('GET', `/api/cases/${c.id}`, undefined, t.founder.h)).body.case; expect(d.decisions.map((x: any) => x.decision)).toEqual(['approve', 'appeal_accept']); expect((await t.j('GET', `/api/cases/user/${t.bad.id}`, undefined, t.mod2.h)).body.history[0].status).toBe('cancelled_appeal');
    const c2 = (await open(t, t.mod2, { opId: 'op-second' })).body; await t.j('POST', `/api/cases/${c2.id}/decide`, { decision: 'approve', reason: 'ikinci vaka', version: 1 }, t.founder.h); expect((await t.st.byId(t.bad.id)).banned).toBe(true);
    expect((await t.j('POST', '/api/cases/lift', { userId: t.bad.id, reason: 'af ediyorum' }, t.mod2.h)).status).toBe(403); expect((await t.j('POST', '/api/cases/lift', { userId: t.bad.id, reason: 'erken kaldırma' }, t.founder.h)).status).toBe(200); expect((await t.st.byId(t.bad.id)).banned).toBe(false); expect((await t.j('GET', `/api/cases/user/${t.bad.id}`, undefined, t.mod2.h)).body.history[0].status).toBe('lifted');
    const au: any = (await t.j('GET', '/admin/admin-audit?limit=200', undefined, AT)).body; expect(JSON.stringify(au)).toContain('case.approve'); t.server.close();
  });
});
