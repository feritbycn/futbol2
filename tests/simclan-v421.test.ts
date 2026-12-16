import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { readFileSync } from 'node:fs';

describe('Aşama 91: AI klanlara gerçek başvuru', () => {
  it('Keşfet/Sıralamada AI klan, tek bekleyen başvuru, 10–20 dk gecikme, kabul → gerçek üyelik + hoş geldin, AI kapanınca iptal', async () => {
    let t = 1_700_000_000_000; const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', now: () => t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const A = { 'x-admin-token': 'adm' };
    const reg = async (n: string) => { const a: any = await (await j('POST', '/api/register', { username: n, password: 'secret1' })).json(); const h = { authorization: 'Bearer ' + a.token }; await j('POST', '/api/me/level', { level: 20, xp: 0 }, h); return h; };
    const h1 = await reg('simu1'), h2 = await reg('simu2'), h3 = await reg('simu3');
    const s1: any = await (await j('GET', '/api/clans/search?sort=points&limit=50', undefined, h1)).json(); const sims = s1.items.filter((c: any) => c.sim); expect(sims.length).toBeGreaterThan(3); expect(s1.items[0].rank).toBe(1);
    for (const x of sims.slice(0, 4)) expect((await j('PUT', '/admin/simclans/' + x.sid, { minLevel: 1, desc: 'Test açıklaması ' + x.sid, reason: 'test' }, A)).status).toBe(200); const c0 = sims[0]; expect(c0.desc.length).toBeGreaterThan(10);
    const ap: any = await (await j('POST', '/api/clan/sim/apply', { sid: c0.sid, note: 'Merhaba' }, h1)).json(); expect(ap.ok).toBe(true); const mins = (ap.decideAt - t) / 60_000; expect(mins).toBeGreaterThanOrEqual(10); expect(mins).toBeLessThanOrEqual(20);
    expect((await j('POST', '/api/clan/sim/apply', { sid: sims[1].sid }, h1)).status).toBe(409);
    const mine: any[] = await (await j('GET', '/api/clan/applications/mine', undefined, h1)).json(); expect(mine[0]).toMatchObject({ sim: true, status: 'pending', name: c0.name });
    t += 5 * 60_000; expect(((await (await j('GET', '/api/clan/sim/welcome', undefined, h1)).json()) as any).items.length).toBe(0);
    const ap2: any = await (await j('POST', '/api/clan/sim/apply', { sid: sims[2].sid }, h2)).json(); expect(ap2.ok).toBe(true);
    t += 16 * 60_000; const w: any = await (await j('GET', '/api/clan/sim/welcome', undefined, h1)).json(); expect(w.items.length).toBe(1); expect(w.items[0].name).toBe(c0.name); expect(w.title).toContain('Hoş Geldin');
    const me: any = await (await j('GET', '/api/clan/me', undefined, h1)).json(); expect(me.clan.name).toBe(c0.name); const s2: any = await (await j('GET', '/api/clans/search?limit=50', undefined, h1)).json(); expect(s2.items.filter((c: any) => c.name === c0.name && c.sim).length).toBe(0);
    await j('POST', '/api/clan/sim/welcome/ack', { id: w.items[0].id }, h1); expect(((await (await j('GET', '/api/clan/sim/welcome', undefined, h1)).json()) as any).items.length).toBe(0);
    // AI kapanır: bekleyen simülasyon başvurusu iptal, gerçek üye korunur
    const ap3: any = await (await j('POST', '/api/clan/sim/apply', { sid: sims[3].sid }, h3)).json(); expect(ap3.ok).toBe(true);
    expect((await j('PUT', '/admin/airivals/cfg', { cfg: { aiActive: false }, reason: 'test kapat' }, A)).status).toBe(200); t += 25 * 60_000; await j('GET', '/api/clan/sim/welcome', undefined, h3);
    const post: any[] = await (await j('GET', '/api/clan/applications/mine', undefined, h3)).json(); expect(post.filter((a: any) => a.sim && a.status === 'pending').length).toBe(0); expect(post.find((a: any) => a.sim && a.sid === sims[3].sid)!.status).toBe('withdrawn'); expect(((await (await j('GET', '/api/clan/me', undefined, h1)).json()) as any).clan.name).toBe(c0.name);
    const s3: any = await (await j('GET', '/api/clans/search?limit=50', undefined, h3)).json(); expect(s3.items.filter((c: any) => c.sim).length).toBe(0);
    server.close();
  });
  it('arayüz: sekmeler Sıralama|Keşfet|Başvurularım|büyüteç|Klan Kur, büyük arama kutusu ve popüler bölüm yok, hoş geldin penceresi', () => {
    const c = readFileSync(new URL('../web-app/src/screens/clanCenter.tsx', import.meta.url), 'utf8'); expect(c).toContain('cl3-mag'); expect(c).toContain('cl3-fpop'); expect(c).not.toContain('<Popular />'); const dsc = c.slice(c.indexOf('export function Discover'), c.indexOf('// ------------------------------------------------------------------ GENEL BAKIŞ')); expect(dsc).not.toContain('cl3-search');
    const i = c.indexOf('cl3-tabs cl3-tabs2'); const seg = c.slice(i, i + 1500); expect(seg.indexOf('Sıralama')).toBeLessThan(seg.indexOf('Keşfet')); expect(seg.indexOf('Keşfet')).toBeLessThan(seg.indexOf('Başvurularım')); expect(seg.indexOf('Başvurularım')).toBeLessThan(seg.indexOf('cl3-mag')); expect(seg.indexOf('cl3-mag')).toBeLessThan(seg.indexOf('Klan Kur'));
    const w = readFileSync(new URL('../web-app/src/ui/SimWelcome.tsx', import.meta.url), 'utf8'); for (const t of ['Klanıma Git', 'Kapat', 'Başvurun Kabul Edildi']) expect(w).toContain(t);
  });
});
