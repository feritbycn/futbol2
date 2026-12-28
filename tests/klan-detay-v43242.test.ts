import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { weekKey } from '@fi/shared';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.242 klan detayı/araması: toplam üye ve bu haftaki sıra', () => {
  it('arama, detay ve sıralama ekranı AYNI sırayı verir (gerçek + YZ klanı); tabloda olmayan 0; filtre sırayı değiştirmez', async () => {
    const st = new MemoryStore(); let t = Date.UTC(2026, 11, 30, 12); const app = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'adm', now: () => t } as any) as any; await new Promise<void>((r) => app.server.listen(0, r)); const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return (await r.json().catch(() => null)) as any; };
    const u = await j('POST', '/api/register', { username: 'Lider', password: 'secret1' }); await st.kvPut(`level:${u.user.id}`, 30); const h = { authorization: `Bearer ${u.token}` }; await j('POST', '/api/clan', { name: 'Birinci Klan', tag: 'BRN', crest: '01', joinMode: 'open' }, h); const cid = (await j('GET', '/api/clan/me', undefined, h)).clan.id;
    const first = (await j('GET', '/api/clans/search?limit=50', undefined, h)).items.filter((x: any) => x.sim); const wk = weekKey(t); for (const [i, x] of first.slice(0, 3).entries()) await st.kvPut(`simwarw:${Number(x.sid.replace(/\D/g, ''))}:${wk}`, { pts: 30 - i * 5, mw: 3 });
    t += 3600_000; /* sıralama önbelleği dolsun */
    const sv: any = await j('GET', '/api/rank/global?scope=clan&cat=sport&period=wk&size=50', undefined, h); const rank = new Map<number, number>(sv.rows.map((r: any) => [r.id, r.rank])); const key = (x: any) => (x.sim ? -Number(x.sid.replace(/\D/g, '')) - 1_000_000 : x.id);
    for (const q of ['', '&joinable=1', '&minLevel=3', '&sort=name']) { const r = await j('GET', `/api/clans/search?limit=50${q}`, undefined, h); expect(r.items.length).toBeGreaterThan(0); for (const x of r.items) if (sv.rows.length >= sv.total || rank.has(key(x))) expect(x.rank, `${q} ${x.name}`).toBe(rank.get(key(x)) || 0); }
    const list = (await j('GET', '/api/clans/search?limit=50', undefined, h)).items; const sim = list.find((x: any) => x.sim); const pd = await j('GET', `/api/clans/${key(sim)}`, undefined, h); expect(pd.rank).toBe(sim.rank); expect(pd.memberCount).toBe(sim.memberCount);
    const me = await j('GET', `/api/clans/${cid}`, undefined, h); expect(me.rank).toBe(rank.get(cid) || 0); expect(me.memberCount).toBe(me.realCount + me.aiCount); expect(list.find((x: any) => x.id === cid)?.rank ?? me.rank).toBe(me.rank); expect(sv.rows[0].sim && sv.rows[0].score > 0).toBe(true); expect(list[0].rank).toBe(1); expect(list.some((x: any) => x.sim && x.rank === 0)).toBe(true); app.server.close();
  }, 60_000);
  it('ekranda gerçek/YZ sayısı ayrı yazmaz; dört kutu ve metinler doğru', () => { const c = rd('web-app/src/screens/clanCenter.tsx'); const f = c.slice(c.indexOf('export function WeekRank'), c.indexOf('</dl>;', c.indexOf('export function ClanFacts'))); for (const t of ['Toplam üye', 'Bu haftaki sıra', 'Katılım', 'En az menajer seviyesi', 'Henüz sıralamada değil']) expect(f).toContain(t); for (const x of [c, rd('web-app/src/screens/clanApplyUi.tsx')]) expect(x).not.toMatch(/Gerçek oyuncu'|Yapay zekâ üye'/); });
});
