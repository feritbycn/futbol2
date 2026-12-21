// V4.3.161: Arkadaşlarım yenilemesi (arayüz yapısı) + sunucu kuralları (seviye alanı, istek/iptal, kendine/tekrar/limit) + ücretsiz paket ödül ekranı.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const boot = async () => {
  const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 'k', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: (await r.json().catch(() => ({}))) as any }; };
  const reg = async (n: string) => { const r = await j('/api/register', { username: n, password: 'secret1' }); return { id: r.j.user.id as number, h: { authorization: `Bearer ${r.j.token}` } }; };
  return { server, store, j, reg };
};
describe('V4.3.161 arkadaşlar', () => {
  it('arama sonucunda menajer seviyesi gelir; istek gönder → tekrar reddedilir → iptal; kendine istek yok; kabul etmeden arkadaşlık olmaz', async () => {
    const x = await boot(); const a = await x.reg('alpha1'), b = await x.reg('bravo1'); await x.store.kvPut(`prof:${b.id}`, { level: 17 });
    const f = await x.j('/api/social/find?q=bravo1&page=0', undefined, a.h); expect(f.j.items[0]).toMatchObject({ id: b.id, lvl: 17, rel: 'none' });
    expect((await x.j('/api/social/request', { id: b.id, name: '' }, a.h)).s).toBe(200);
    expect((await x.j('/api/social/request', { id: b.id, name: '' }, a.h)).s).toBeGreaterThanOrEqual(400);
    expect((await x.j('/api/social/request', { id: a.id, name: '' }, a.h)).j.error).toBe('self');
    expect(((await x.j('/api/social/friends', undefined, a.h)).j.friends || []).length).toBe(0); expect(((await x.j('/api/social/friends', undefined, a.h)).j.sent || []).length).toBe(1);
    expect((await x.j('/api/social/cancel', { userId: b.id }, a.h)).s).toBe(200); expect(((await x.j('/api/social/friends', undefined, a.h)).j.sent || []).length).toBe(0);
    await x.j('/api/social/request', { id: b.id, name: '' }, a.h); expect((await x.j('/api/social/respond', { userId: a.id, accept: true }, b.h)).s).toBe(200);
    const fl = (await x.j('/api/social/friends', undefined, a.h)).j.friends; expect(fl[0]).toMatchObject({ id: b.id, lvl: 17 }); x.server.close();
  });
  it('engellenen istek gönderemez', async () => {
    const x = await boot(); const a = await x.reg('alpha2'), b = await x.reg('bravo2'); expect((await x.j('/api/social/block', { userId: a.id }, b.h)).s).toBe(200); expect((await x.j('/api/social/request', { id: b.id, name: '' }, a.h)).s).toBeGreaterThanOrEqual(400); x.server.close();
  });
  it('arayüz: iki panel, kod şeridi, Tümü/Çevrimiçi, ⋮ menüsü, rozetler, tekrar dene; misafir + sunucu oturumu çalışır', () => {
    const f = rd('web-app/src/screens/friends.tsx');
    for (const s of ['fr-grid', 'fr-code', 'İstek gönder', 'İstek gönderildi', 'Tümü', 'Çevrimiçi', 'Arkadaşlıktan çıkar', 'Engelle', 'Şikâyet et', 'Tekrar dene', 'Arkadaşlık kodun kopyalandı.', 'Bekleyen istek: ']) expect(f).toContain(s);
    expect(f).toContain('!!(useStore((x) => x.save) as any)?.guest && !getSess()'); expect(f).toContain('fr-bd');
    expect(rd('web-app/src/styles.css')).toContain('minmax(0,4fr) minmax(0,6fr)');
  });
  it('ücretsiz futbolcu paketi: ödül hazır penceresi kapatılamaz, "Paketi Aç" ile açılır; bekleyen doğrulama yoklanır', () => {
    const c = rd('web-app/src/ui/AdPackCard.tsx'); expect(c).toContain('Paketi Aç'); expect(c).toContain('<Modal onClose={() => undefined}>'); expect(c).toContain('setInterval(() => { void load(); }, 4000)'); expect(c).toContain("go('packs', { open: id })");
  });
});
