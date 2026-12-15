import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

/** Sağlayıcı sahte: code "g-<sub>" / "f-<sub>" → sub. Gerçek Google/Facebook çağrısı yok. */
const fakeFetch: any = async (url: any, init?: any) => {
  const u = String(url);
  if (u === 'https://oauth2.googleapis.com/token') { const code = new URLSearchParams(init.body).get('code')!; return { ok: true, json: async () => ({ id_token: 'IDT-' + code }) }; }
  if (u.startsWith('https://oauth2.googleapis.com/tokeninfo')) { const code = decodeURIComponent(u.split('id_token=')[1]).slice(4); if (code.startsWith('g-bad')) return { ok: true, json: async () => ({ aud: 'baska', iss: 'accounts.google.com', sub: 'x' }) }; return { ok: true, json: async () => ({ aud: 'gid', iss: 'https://accounts.google.com', sub: code.slice(2), email: `${code.slice(2)}@gmail.com`, email_verified: 'true', name: 'Ali Veli' }) }; }
  if (u.startsWith('https://graph.facebook.com/v19.0/oauth/access_token')) { const code = new URL(u).searchParams.get('code')!; return { ok: true, json: async () => ({ access_token: 'AT-' + code }) }; }
  if (u.startsWith('https://graph.facebook.com/me')) { const t = new URL(u).searchParams.get('access_token')!.slice(3); return { ok: true, json: async () => ({ id: t.slice(2), name: 'Fb Kisi' }) }; }
  return { ok: false, json: async () => ({}) };
};
const boot = async (oauth: any = { google: { id: 'gid', secret: 'gs' }, facebook: { id: 'fid', secret: 'fs' }, publicUrl: 'https://futbol.test', fetch: fakeFetch }) => {
  const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true, oauth } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('POST', '/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, token: r.token as string, h: { authorization: `Bearer ${r.token}` } }; };
  let seq = 0; const poll = () => `poll-${(++seq).toString().padStart(2, '0')}-${'x'.repeat(30)}`;
  /** Tam akış: start → (tarayıcı) callback → poll */
  const flow = async (provider: string, intent: 'login' | 'link', code: string, h: any = {}) => {
    const p = poll(); const s: any = await (await j('POST', '/api/oauth/start', { provider, intent, poll: p }, h)).json(); if (!s.url) return { start: s, p };
    expect(((await (await j('POST', '/api/oauth/poll', { poll: p })).json()) as any).status).toBe('pending'); const state = new URL(s.url).searchParams.get('state')!;
    const cb = await fetch(`${base}/auth/${provider}/callback?code=${code}&state=${state}`); const out: any = await (await j('POST', '/api/oauth/poll', { poll: p })).json(); return { s, cb, out, p, state };
  };
  return { j, reg, flow, L: { 'x-admin-token': 'bootstrap-token' }, base, close: () => server.close() };
};
describe('Google/Facebook girişi ve hesap bağlama', () => {
  it('sağlayıcı yapılandırılmamışsa kapalı; yetkisiz bağlama reddedilir; yanlış state hata sayfası', async () => {
    const w = await boot({}); expect(await (await w.j('GET', '/api/oauth/providers')).json()).toEqual({ google: false, facebook: false });
    expect((await w.j('POST', '/api/oauth/start', { provider: 'google', intent: 'login', poll: 'p'.repeat(30) })).status).toBe(400); w.close();
    const x = await boot(); expect(await (await x.j('GET', '/api/oauth/providers')).json()).toEqual({ google: true, facebook: true });
    expect((await x.j('POST', '/api/oauth/start', { provider: 'google', intent: 'link', poll: 'p'.repeat(30) })).status).toBe(401); expect((await x.j('POST', '/api/oauth/start', { provider: 'yahoo', intent: 'login', poll: 'p'.repeat(30) })).status).toBe(400);
    expect((await fetch(`${x.base}/auth/google/callback?code=a&state=yok`)).status).toBe(200); const bad: any = await (await x.j('POST', '/api/oauth/poll', { poll: 'zz'.repeat(15) })).json(); expect(bad.status).toBe('pending');
    const st: any = await (await x.j('POST', '/api/oauth/start', { provider: 'google', intent: 'login', poll: 'q'.repeat(30) })).json(); expect(st.url).toContain('client_id=gid'); expect(st.url).toContain(encodeURIComponent('https://futbol.test/auth/google/callback')); x.close();
  });
  it('ilk giriş: yeni hesap açılır, aynı Google hesabıyla tekrar girişte aynı hesap gelir; sahte token (aud) reddedilir', async () => {
    const w = await boot(); const a = await w.flow('google', 'login', 'g-sub1'); expect(a.out.status).toBe('done'); expect(a.out.outcome).toMatchObject({ kind: 'login', created: true }); expect(a.out.outcome.user.username).toMatch(/^AliVeli/);
    const me: any = await (await w.j('GET', '/api/me/identities', undefined, { authorization: `Bearer ${a.out.outcome.token}` })).json(); expect(me.identities[0]).toMatchObject({ provider: 'google' }); expect(me.identities[0].email).toMatch(/^su\*+@gmail\.com$/);
    const b = await w.flow('google', 'login', 'g-sub1'); expect(b.out.outcome).toMatchObject({ kind: 'login', created: false, user: { id: a.out.outcome.user.id } });
    expect(((await (await w.j('POST', '/api/oauth/poll', { poll: a.p })).json()) as any).status).toBe('pending'); // sonuç bir kez okunur
    const c = await w.flow('google', 'login', 'g-bad1'); expect(c.out.outcome).toMatchObject({ kind: 'error', error: 'token_invalid' });
    const f = await w.flow('facebook', 'login', 'f-fb77'); expect(f.out.outcome).toMatchObject({ kind: 'login', created: true }); w.close();
  });
  it('misafir hesabı Google’a bağlanır (kayıtlı sayılır); çakışmada karşılaştırma + iki seçenek çalışır', async () => {
    const w = await boot(); const first = await w.flow('google', 'login', 'g-sub1'); const firstId = first.out.outcome.user.id; const A = await w.reg('MisafirA');
    await w.j('POST', '/api/me/ops/sync', { deviceId: 'DEV-A-0001', money: 500, diamonds: 3, gold: 2, level: 2, club: 'A FK' }, A.h);
    const l1 = await w.flow('google', 'link', 'g-sub9', A.h); expect(l1.out.outcome).toMatchObject({ kind: 'linked', provider: 'google' });
    const st: any = await (await w.j('GET', '/admin/ops/stats', undefined, w.L)).json(); expect(st.registered).toBe(2); expect(st.guests).toBe(0);
    // B (misafir) → g-sub1 (ilk hesapta kayıtlı) bağlamak ister: çakışma
    const B = await w.reg('MisafirB'); await w.j('POST', '/api/me/ops/sync', { deviceId: 'DEV-B-0001', money: 9, diamonds: 1, gold: 0, level: 1 }, B.h);
    const l2 = await w.flow('google', 'link', 'g-sub1', B.h); expect(l2.out.outcome.kind).toBe('conflict'); expect(l2.out.outcome.other).toMatchObject({ id: firstId }); expect(l2.out.outcome.mine).toMatchObject({ id: B.id, money: 9 });
    const again: any = await (await w.j('POST', '/api/oauth/poll', { poll: l2.p })).json(); expect(again.outcome.kind).toBe('conflict'); // karar verilene kadar kalır
    expect((await w.j('POST', '/api/oauth/resolve', { poll: l2.p, choice: 'keep_device' }, A.h)).status).toBe(400); // başka oturum çözemez
    const r1: any = await (await w.j('POST', '/api/oauth/resolve', { poll: l2.p, choice: 'keep_device' }, B.h)).json(); expect(r1).toMatchObject({ kind: 'linked', provider: 'google' });
    const idsB: any = await (await w.j('GET', '/api/me/identities', undefined, B.h)).json(); expect(idsB.identities).toHaveLength(1); const idsF: any = await (await w.j('GET', '/api/me/identities', undefined, { authorization: `Bearer ${first.out.outcome.token}` })).json(); expect(idsF.identities).toHaveLength(0);
    const re = await w.flow('google', 'login', 'g-sub1'); expect(re.out.outcome.user.id).toBe(B.id);
    // C → g-sub9 (A'da): keep_server → A ile giriş jetonu
    const C = await w.reg('MisafirC'); const l3 = await w.flow('google', 'link', 'g-sub9', C.h); expect(l3.out.outcome.other.id).toBe(A.id); const r2: any = await (await w.j('POST', '/api/oauth/resolve', { poll: l3.p, choice: 'keep_server' }, C.h)).json(); expect(r2).toMatchObject({ kind: 'login', user: { id: A.id } });
    expect(((await (await w.j('GET', '/api/me/identities', undefined, { authorization: `Bearer ${r2.token}` })).json()) as any).summary.id).toBe(A.id); w.close();
  });
  it('yasaklı hesap Google ile girerse yasak bilgisi + jeton döner; yönetici bağlantıyı kaldırabilir', async () => {
    const w = await boot(); const a = await w.flow('google', 'login', 'g-ban1'); const id = a.out.outcome.user.id; await w.j('POST', `/admin/ops/ban/${id}`, { banned: true, reason: 'hile testi' }, w.L);
    const b = await w.flow('google', 'login', 'g-ban1'); expect(b.out.outcome).toMatchObject({ kind: 'login', banned: true }); expect(b.out.outcome.ban.reason).toBe('hile testi'); expect(b.out.outcome.sid).toMatch(/^[A-Z2-9]{4}-/);
    expect(((await (await w.j('DELETE', `/admin/ops/identity/${id}/google`, undefined, w.L)).json()) as any).ok).toBe(true); const prof: any = await (await w.j('GET', `/admin/ops/profile/${id}`, undefined, w.L)).json(); expect(prof.identities).toEqual([]); w.close();
  });
});
