import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { OAuth } from '../server/src/oauth';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const mk = () => { const store = new MemoryStore(); const o = new OAuth({ store, now: () => 1, sign: () => 't', randomHash: async () => 'h', summary: async (id: number) => ({ id, username: 'u' }), banInfo: async () => null, sid: () => 's' } as any, { publicUrl: 'https://x.test' } as any); return { store, o }; };
describe('V4.3.139: bağlı hesaptan çıkış + admin görünümü', () => {
  it('normal hesap bağlantıyı kaldırabilir; kayıt silinir; ikinci kez not_linked', async () => {
    const { o, store } = mk(); const u: any = await store.createUser({ username: 'Sifreli', passHash: 'h', guest: false }); await o.link(u.id, { provider: 'google', sub: 'S', email: 'a**@x.com', at: 1 });
    expect(await o.unlinkSelf(u.id, 'google')).toBe('ok'); const id5 = u.id; expect(await o.identitiesOf(id5)).toEqual([]); expect(await o.whoHas('google', 'S')).toBeUndefined(); expect(await o.unlinkSelf(id5, 'google')).toBe('not_linked');
  });
  it('misafir hesapta tek bağlantı kaldırılamaz; şifreli hesapta kaldırılabilir', async () => {
    const { o, store } = mk(); const g: any = await store.createUser({ username: 'Misafir1', passHash: 'h', guest: true }); await o.link(g.id, { provider: 'google', sub: 'G', at: 1 });
    expect(await o.unlinkSelf(g.id, 'google')).toBe('last_login'); expect((await o.identitiesOf(g.id)).length).toBe(1);
  });
  it('yalnız Google ile açılmış hesapta son giriş yöntemi kaldırılamaz; ikinci yöntem varsa kaldırılır', async () => {
    const { o, store } = mk(); await store.kvPut('oauthonly:7', true); await o.link(7, { provider: 'google', sub: 'S', at: 1 });
    expect(await o.unlinkSelf(7, 'google')).toBe('last_login'); expect((await o.identitiesOf(7)).length).toBe(1);
    await o.link(7, { provider: 'facebook', sub: 'F', at: 1 }); expect(await o.unlinkSelf(7, 'google')).toBe('ok'); expect((await o.identitiesOf(7)).map((i) => i.provider)).toEqual(['facebook']);
  });
  it('arayüz + admin: Çıkış yap düğmesi onay penceresiyle; admin profil giriş yöntemini gösterir', () => {
    const ac = rd('web-app/src/screens/account.tsx'); expect(ac).toContain('SignOutDialog'); expect(ac).toContain('Çıkış Yap'); expect(ac).not.toMatch(/window\.confirm|confirm\(/);
    expect(rd('server/src/app.ts')).not.toContain('/api/me/oauth/unlink'); expect(rd('server/src/adminOps.ts')).toContain('identities:'); expect(rd('admin-panel/console.html')).toContain('Giriş yöntemi');
  });
});
describe('V4.3.140: admin tam e-postayı görür, oyuncuya maskeli gider', () => {
  it('kaynak: emailFull yalnız admin profilinde; /api/me/identities alanı sızdırmaz', () => {
    expect(rd('server/src/adminOps.ts')).toContain('i.emailFull'); expect(rd('server/src/app.ts').split('\n').find((l) => l.includes("'/api/me/identities'"))).not.toContain('emailFull');
  });
});
