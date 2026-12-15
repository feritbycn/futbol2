import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { tagCheck, tagSkeleton } from '../server/src/clan';
import { safeUrl } from '../server/src/community';
import { safeLink, applyGift } from '../web-app/src/game/community';

const boot = async () => {
  const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'bootstrap-token' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; };
  const reg = async (u: string) => { const r = await j('POST', '/api/register', { username: u, password: 'secret12' }); return { authorization: `Bearer ${r.d.token || r.d.tok}` }; };
  return { j, reg, A: { 'x-admin-token': 'bootstrap-token' }, close: () => server.close() };
};
describe('43 klan etiketi', () => {
  it('2–5 karakter, yasaklı/ayrılmış reddedilir; benzer karakterler aynı iskelet', () => {
    expect(tagCheck('A')).not.toBe('ok'); expect(tagCheck('ABCDEF')).not.toBe('ok'); expect(tagCheck('FCB')).toBe('ok'); expect(tagSkeleton('B0S')).toBe(tagSkeleton('BOS'));
  });
  it('benzersiz: aynı/benzer etiket ikinci klanda reddedilir', async () => {
    const w = await boot(); const a = await w.reg('lider1'), b = await w.reg('lider2');
    const c1 = await w.j('POST', '/api/clan', { name: 'Birinci Klan', tag: 'ASLN', crest: '01', joinMode: 'approval' }, a); const c2 = await w.j('POST', '/api/clan', { name: 'Ikinci Klan', tag: 'ASLN', crest: '01', joinMode: 'approval' }, b);
    expect([c1.status, c2.status].filter((x) => x === 200).length).toBeLessThanOrEqual(1); expect(c2.status).not.toBe(200); w.close();
  });
});
describe('42 topluluk kanalları', () => {
  it('yalnız HTTPS + izinli alan adı; kimlik bilgisi/port/yanlış alan adı reddedilir', () => {
    expect(safeLink('telegram', 'https://t.me/kanal')).toBe(true); expect(safeLink('telegram', 'http://t.me/kanal')).toBe(false); expect(safeLink('instagram', 'https://evil.com/x')).toBe(false); expect(safeLink('x', 'https://u:p@x.com/a')).toBe(false); expect(safeLink('x', 'javascript:alert(1)')).toBe(false); expect(safeUrl('instagram', 'https://instagram.com:8443/a')).toBeFalsy();
  });
  it('hediye hesap başına bir kez; ikinci talep reddedilir; hesapsız (misafir) alamaz; istemci ikinci uygulamayı engeller', async () => {
    const w = await boot(); await w.j('PUT', '/admin/community', { channels: { telegram: 'https://t.me/futbol', instagram: 'https://evil.com/x' }, gift: { kind: 'gold', amount: 5 } }, w.A);
    const pub = await w.j('GET', '/api/community'); expect(pub.d.channels.map((c: any) => c.id)).toEqual(['telegram']);
    const a = await w.reg('oyuncuA'); const r1 = await w.j('POST', '/api/community/gift', {}, a); expect(r1.status).toBe(200); expect(r1.d.gift).toMatchObject({ kind: 'gold', amount: 5 }); expect((await w.j('POST', '/api/community/gift', {}, a)).status).toBe(400); expect((await w.j('POST', '/api/community/gift')).status).toBe(401);
    expect((await w.j('GET', '/api/community/me', undefined, a)).d.gift.claimed).toBe(true); w.close();
    const s: any = { diamonds: 0 }; { const g0 = s.diamonds || 0; expect(applyGift(s, { kind: 'gold', amount: 5 }).ok).toBe(true); expect(s.diamonds).toBe(g0 + Math.ceil(5 / 4)); expect(applyGift(s, { kind: 'gold', amount: 5 }).ok).toBe(false); expect(s.diamonds).toBe(g0 + Math.ceil(5 / 4)); }
  });
});
