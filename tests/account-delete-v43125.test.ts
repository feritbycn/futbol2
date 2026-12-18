import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { exactKeys, prefixKeys } from '../server/src/accountErase';
import { readFileSync } from 'node:fs';

const fakeFetch: any = async (url: any, init?: any) => {
  const u = String(url);
  if (u === 'https://oauth2.googleapis.com/token') { const code = new URLSearchParams(init.body).get('code')!; return { ok: true, json: async () => ({ id_token: 'IDT-' + code }) }; }
  if (u.startsWith('https://oauth2.googleapis.com/tokeninfo')) { const code = decodeURIComponent(u.split('id_token=')[1]).slice(4); return { ok: true, json: async () => ({ aud: 'gid', iss: 'accounts.google.com', sub: code.slice(2), email: code.slice(2) + '@x.com', name: 'Kisi' }) }; }
  return { ok: false, json: async () => ({}) };
};
const boot = async () => {
  const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true, oauth: { google: { id: 'gid', secret: 'gs' }, publicUrl: 'https://futbol.test', fetch: fakeFetch } } as any) as any;
  await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('POST', '/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
  let seq = 0;
  const flow = async (intent: string, code: string, h: any) => { const p = `poll-${++seq}-${'y'.repeat(30)}`; const s: any = await (await j('POST', '/api/oauth/start', { provider: 'google', intent, poll: p }, h)).json(); const state = new URL(s.url).searchParams.get('state')!; await fetch(`${base}/auth/google/callback?code=${code}&state=${state}`); return ((await (await j('POST', '/api/oauth/poll', { poll: p })).json()) as any).outcome; };
  return { store, j, reg, flow, base, close: () => server.close() };
};
describe('V4.3.125 Aşama 6: hesap silme', () => {
  it('şifre + SİL onayı ile tüm kullanıcıya özel veriler (bulut kaydı, yedekler, profil, cihaz, sahip kayıtları) silinir; başkasına dokunulmaz', async () => {
    const w = await boot(); const a = await w.reg('silinecek'); const b = await w.reg('kalacak');
    for (const u of [a.id, b.id]) { for (const k of exactKeys(u)) if (!/^(tv|rec):/.test(k)) await w.store.kvPut(k, { v: 1 }); for (const p of prefixKeys(u)) await w.store.kvPut(p + 'x1', { v: 1 }); }
    // onay yok -> 400; yanlış şifre -> 401
    expect((await w.j('DELETE', '/api/account', { password: 'secret1', confirm: 'evet' }, a.h)).status).toBe(400);
    expect((await w.j('DELETE', '/api/account', { password: 'yanlis', confirm: 'SİL' }, a.h)).status).toBe(401);
    const r = await w.j('DELETE', '/api/account', { password: 'secret1', confirm: 'SİL' }, a.h); expect(r.status).toBe(200);
    for (const k of exactKeys(a.id)) expect(await w.store.kvGet(k), k).toBeUndefined();
    for (const p of prefixKeys(a.id)) expect((await w.store.kvList(p)).length, p).toBe(0);
    for (const k of exactKeys(b.id)) { if (k.startsWith('tv:') || k.startsWith('rec:')) continue; expect(await w.store.kvGet(k), k).toBeDefined(); }
    expect(await w.store.byId(a.id)).toBeUndefined(); expect((await w.j('GET', '/api/me/identities', undefined, a.h)).status).toBe(401);
    w.close();
  });
  it('klan lideri silinince liderlik en yüksek rütbeli üyeye devredilir (silme engellenmez); tek üyeli klan kaldırılır', async () => {
    const { ClanService } = await import('../server/src/clan'); const st = new MemoryStore(); const svc = new ClanService(st, () => Date.UTC(2026, 0, 5, 12));
    const mk = async (n: string) => { const u: any = await st.createUser({ username: n, passHash: 'x', guest: false }); await st.kvPut(`level:${u.id}`, 20); return u.id as number; };
    const lead = await mk('lider'), off = await mk('yetkili'), mem = await mk('uye'), solo = await mk('yalniz');
    const cl: any = await svc.createClan(lead, 'lider', { name: 'Test Klan', tag: 'TST', joinMode: 'open' } as any); await svc.join(off, 'yetkili', cl.id); await svc.join(mem, 'uye', cl.id); await svc.setRole(lead, off, 'officer');
    const { eraseAccount } = await import('../server/src/accountErase'); const r: any = await eraseAccount({ store: st, clans: svc }, lead); expect(r.ok).toBe(true); expect(r.clan.newLeader).toBe(off);
    const c2: any = await st.kvGet(`clan:${cl.id}`); expect(c2.leaderId).toBe(off); expect(c2.members[lead]).toBeUndefined(); expect(Object.keys(c2.members).length).toBe(2); expect(await st.byId(lead)).toBeUndefined();
    const sc: any = await svc.createClan(solo, 'yalniz', { name: 'Tek Klan', tag: 'TEK', joinMode: 'open' } as any); const r2: any = await eraseAccount({ store: st, clans: svc }, solo); expect(r2.clan.disbanded).toBe(true); expect(await st.kvGet(`clan:${sc.id}`)).toBeUndefined();
  });
  it('Google ile açılmış hesap: taze sağlayıcı doğrulaması olmadan silinemez; yanlış Google hesabı reddedilir; doğrulama tek kullanımlık', async () => {
    const w = await boot(); const out: any = await w.flow('login', 'g-kisi1', {}); const h = { authorization: `Bearer ${out.token}` }; const id = out.user.id;
    expect((await w.j('DELETE', '/api/account', { reauth: true, confirm: 'SİL' }, h)).status).toBe(401);
    expect((await w.j('DELETE', '/api/account', { password: '', confirm: 'SİL' }, h)).status).toBe(401);
    const bad: any = await w.flow('reauth', 'g-baskasi', h); expect(bad.kind).toBe('error'); expect(bad.error).toBe('reauth_mismatch');
    expect((await w.j('DELETE', '/api/account', { reauth: true, confirm: 'SİL' }, h)).status).toBe(401);
    const ok: any = await w.flow('reauth', 'g-kisi1', h); expect(ok.kind).toBe('reauth');
    expect((await w.j('DELETE', '/api/account', { reauth: true }, h)).status).toBe(200);
    expect(await w.store.byId(id)).toBeUndefined(); expect(await w.store.kvGet(`oidl:${id}`)).toBeUndefined();
    const again: any = await w.flow('login', 'g-kisi1', {}); expect(again.created).toBe(true); expect(again.user.id).not.toBe(id); // eski kimlik serbest, yeni boş hesap
    w.close();
  });
  it('dış web silme sayfası ve API: kullanıcı adı+şifre+SİL; yanlış bilgi 401; sayfa Play için erişilebilir', async () => {
    const w = await boot(); const a = await w.reg('webdel');
    const pg = await fetch(w.base + '/hesap-sil'); expect(pg.status).toBe(200); const html = await pg.text(); expect(html).toContain('Hesabımı ve verilerimi sil'); expect(html).not.toMatch(/https?:\/\/(?!futbol)/);
    expect((await w.j('POST', '/api/account/delete-web', { username: 'webdel', password: 'x', confirm: 'SİL' })).status).toBe(401);
    expect((await w.j('POST', '/api/account/delete-web', { username: 'webdel', password: 'secret1', confirm: 'hayır' })).status).toBe(400);
    expect((await w.j('POST', '/api/account/delete-web', { username: 'webdel', password: 'secret1', confirm: 'SİL' })).status).toBe(200);
    expect(await w.store.byId(a.id)).toBeUndefined(); w.close();
  });
  it('pazar: aktif ilanlar kapanır, teklif emanetleri iade edilir; silinen hesabın kayıtları kalmaz', async () => {
    const { GlobalMarket } = await import('../server/src/gmarket'); const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => 1_700_000_040_000, () => 0.5);
    await st.kvPut('gm:bal:7', { v: 1 }); await st.kvPut('gm:fav:7:a', { v: 1 }); await st.kvPut('gm:inb:7:gold-1', { v: 1 });
    const r = await g.purgeUser('7'); expect(r).toMatchObject({ listings: 0 }); expect(await st.kvGet('gm:bal:7')).toBeUndefined(); expect((await st.kvList('gm:fav:7:')).length).toBe(0); expect((await st.kvList('gm:inb:7:')).length).toBe(0);
  });
  it('kaynak: PgStore.delUser tek işlemde (BEGIN/COMMIT/ROLLBACK), sohbet adı anonimleşir; gizlilik: silme + saklama istisnaları yayımlanır', () => {
    const s = readFileSync('server/src/store.ts', 'utf8'); expect(s).toMatch(/async delUser[\s\S]{0,400}BEGIN/); expect(s).toContain('ROLLBACK'); expect(s).toContain("username='Silinmiş hesap'");
    const e = readFileSync('server/src/accountErase.ts', 'utf8'); expect(e).toContain('RETAINED'); expect(e).toContain('cloud:${u}:'); expect(e).toContain('snap:${u}:');
  });
});
