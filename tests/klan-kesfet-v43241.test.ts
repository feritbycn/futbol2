import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const boot = async () => {
  const st = new MemoryStore(); const app = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'adm' }) as any; await new Promise<void>((r) => app.server.listen(0, r)); const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: (await r.json().catch(() => null)) as any }; };
  const reg = async (n: string, lv = 30) => { const r = (await j('POST', '/api/register', { username: n, password: 'secret1' })).d; await st.kvPut(`level:${r.user.id}`, lv); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
  const mk = async (n: string, name: string, tag: string, joinMode: string, minLevel = 0) => { const u = await reg(n); const r = await j('POST', '/api/clan', { name, tag, crest: '01', joinMode, minLevel }, u.h); expect(r.s, JSON.stringify(r.d)).toBeLessThan(300); return { ...u, cid: (await j('GET', '/api/clan/me', undefined, u.h)).d.clan.id as number }; };
  return { st, j, reg, mk, close: () => app.server.close() };
};
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.241 Klan Keşfet', () => {
  it('ad/TAG/kod araması, süzgeçler (sıra ve puan değişmez), sayfalama tekrarsız', async () => {
    const w = await boot(); const a = await w.mk('LiderA', 'Şimşek Gücü', 'SMK', 'open'), b = await w.mk('LiderB', 'Kapalı Kale', 'KPL', 'invite'), c = await w.mk('LiderC', 'Usta Kulüp', 'UST', 'approval', 25); expect((await w.j('POST', '/api/clan/settings', { minLevel: 25 }, c.h)).s).toBe(200); const u = await w.reg('Gezgin', 10); const q = async (s: string, h = u.h) => (await w.j('GET', '/api/clans/search?limit=50&' + s, undefined, h)).d;
    expect((await q('q=simsek')).items.map((x: any) => x.id)).toEqual([a.cid]); expect((await q('q=smk')).items[0].id).toBe(a.cid); const code = (await w.j('GET', '/api/clan/invite/mine', undefined, b.h)).d.general.code; const k = await q('q=' + code); expect([k.items[0].id, k.invite.code]).toEqual([b.cid, code]); expect((await q('q=yokboyle')).total).toBe(0);
    const all: any[] = []; for (let p = 1, n = 1; p <= n; p++) { const r = (await w.j('GET', `/api/clans/search?limit=7&page=${p}`, undefined, u.h)).d; n = r.pages; all.push(...r.items); } const ids = all.map((x) => String(x.id)); expect(new Set(ids).size).toBe(ids.length); expect(ids.length).toBeGreaterThan(5); const by = new Map(all.map((x) => [String(x.id), x]));
    const same = (r: any) => { expect(r.items.length).toBe(Math.min(50, r.total)); for (const x of r.items) expect([x.rank, x.points]).toEqual([by.get(String(x.id)).rank, by.get(String(x.id)).points]); return Object.assign(r.items as any[], { total: r.total as number }); };
    const jn = same(await q('joinable=1')); expect(jn.length).toBeGreaterThan(0); expect(jn.every((x) => !x.full && x.joinMode !== 'invite' && (x.minLevel || 0) <= 10)).toBe(true); expect(jn.some((x) => x.id === a.cid)).toBe(true); expect(jn.some((x) => x.id === b.cid || x.id === c.cid)).toBe(false);
    expect(same(await q('filter=invite')).map((x) => x.id)).toEqual([b.cid]); const lv = [...new Set(all.map((x) => x.level))].sort((x, y) => x - y)[0]; expect(same(await q(`maxLevel=${lv}`)).total).toBe(all.filter((x) => x.level <= lv).length); expect(same(await q('minMembers=10')).total).toBe(all.filter((x) => x.memberCount >= 10).length); expect(same(await q('minPoints=100')).total).toBe(all.filter((x) => x.points >= 100).length);
    const ac = same(await q('active=1')); expect(ac.every((x) => ['active', 'veryActive'].includes(x.stat.activity.level.key))).toBe(true); expect(ac.total).toBe(all.filter((x) => ['active', 'veryActive'].includes(x.stat?.activity.level.key)).length); w.close();
  }, 60_000);
  it('üye olan inceler ama ayrılmadan katılamaz; profil: gerçek/YZ sayısı var, özel veri yok', async () => {
    const w = await boot(); const a = await w.mk('LiderA', 'Birinci Klan', 'BRN', 'open'), b = await w.mk('LiderB', 'İkinci Klan', 'IKN', 'open'); const p = (await w.j('GET', `/api/clans/${b.cid}`, undefined, a.h)).d; expect(p).toMatchObject({ name: 'İkinci Klan', memberCount: 1, aiMembers: [], viewer: { inClan: true, mine: false } }); expect(JSON.stringify(p)).not.toMatch(/passHash|ledger|"chat"|inviteCode|aiCount|realCount/);
    expect((await w.j('GET', '/api/clans/search?q=IKN', undefined, a.h)).d.items[0].id).toBe(b.cid); expect((await w.j('POST', '/api/clan/apply', { clanId: b.cid }, a.h)).s).toBeGreaterThanOrEqual(400); expect((await w.j('GET', '/api/clan/me', undefined, a.h)).d.clan.id).toBe(a.cid);
    const u = await w.reg('Yeni'); expect((await w.j('POST', '/api/clan/apply', { clanId: b.cid }, u.h)).d.status).toBe('joined'); w.close();
  }, 60_000);
  it('tek ekran: iki giriş butonu da clanDiscover açar; Bireysel sekmesinde yok; boş sonuç metni', () => { const c = rd('web-app/src/screens/clanCenter.tsx'); expect(c).toContain('Aramana uygun klan bulunamadı.'); for (const t of ['Klana Katıl', 'Başvuru Yap', 'Başvuruldu', 'Klan Dolu', 'Davet Gerekli']) expect(c).toContain(t); expect(c.match(/go\('clanDiscover'/g)!.length).toBeGreaterThanOrEqual(3); expect(rd('web-app/src/screens/globalRank.tsx')).toContain("scope === 'clan' && <ClanSearchBar />"); expect(rd('web-app/src/screens/clanv2.tsx')).toContain("tab === 'overview' ? <DiscoverBtn />"); });
});
