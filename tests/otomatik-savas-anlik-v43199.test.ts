import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const realFetch = fetch;
async function boot() {
  const store: any = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await realFetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b === undefined ? undefined : JSON.stringify(b) }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
  return { store, j, close: () => server.close() };
}
const op = () => 'op' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
async function clan(x: any, tag: string, members: number) {
  const ids: number[] = []; const hs: any[] = [];
  for (let i = 0; i < members; i++) { const u = (await x.j('POST', '/api/register', { username: `${tag}${i}`, password: 'secret12' })).d; ids.push(u.user.id); hs.push({ authorization: `Bearer ${u.token}` }); await x.store.kvPut(`level:${u.user.id}`, 30); await x.store.kvPut(`soc:${u.user.id}`, { seen: Date.now() }); }
  await x.store.kvPut(`prof:${ids[0]}`, { uid: ids[0], at: Date.now(), diamonds: 100000 });
  const c = await x.j('POST', '/api/clan', { name: 'Klan ' + tag, tag: tag.toUpperCase().slice(0, 3), crest: '01', joinMode: 'open' }, hs[0]); expect(c.status, JSON.stringify(c.d)).toBe(200); const cid = c.d.id;
  for (let i = 1; i < members; i++) expect((await x.j('POST', '/api/clan/join', { clanId: cid }, hs[i])).status).toBe(200);
  return { ids, hs, cid };
}
const queues = async (x: any, cid: number) => ((await x.store.kvGet(`warclan:${cid}`)) || {}).queues || [];
describe('V4.3.199 Otomatik Savaş: işlem anında sunucuda rakip arama', () => {
  it('8 uygun üye, 50 hak, günlük 4/10: Satın Al ve Başlat anında 5 kişilik ekip aramaya girer, 3 üye bekler; aynı istek tekrarında çift ekip/çift hak yok', async () => {
    const x = await boot(); const k = await clan(x, 'kmb', 8);
    await x.store.kvPut(`warclan:${k.cid}`, { ...(((await x.store.kvGet(`warclan:${k.cid}`)) || {}) as any), dayCount: 4, day: undefined });
    const id = op(); const r = await x.j('POST', '/api/autowar/buy', { packId: 'p50', opId: id, renew: true, maxRenew: 0 }, k.hs[0]);
    expect(r.status, JSON.stringify(r.d)).toBe(200); expect(r.d.ok).toBe(true); expect(r.d.why?.code).toBe('searching');
    const q = await queues(x, k.cid); expect(q.length).toBe(1); expect(q[0].roster.length).toBe(5); expect(q[0].paid).toBe(true); expect(new Set(q[0].roster).size).toBe(5);
    const g = await x.j('GET', '/api/autowar', undefined, k.hs[0]); expect(g.d.state.left).toBe(50); expect(g.d.why.text).toContain('Rakip aranıyor'); expect(g.d.why.extra.eligible).toBe(3); // kalan 3 üye bekliyor, hak henüz düşmedi
    const again = await x.j('POST', '/api/autowar/buy', { packId: 'p50', opId: id, renew: true, maxRenew: 0 }, k.hs[0]); expect(again.d.replay).toBe(true); expect((await queues(x, k.cid)).length).toBe(1);
    await x.j('PUT', '/api/autowar/pause', { paused: true }, k.hs[0]); const res = await x.j('PUT', '/api/autowar/pause', { paused: false }, k.hs[0]); expect(res.d.why?.code).toBe('searching'); expect((await queues(x, k.cid)).length).toBe(1); // devam ettir: çift ekip yok
    const ren = await x.j('PUT', '/api/autowar/renew', { on: true, confirm: false }, k.hs[0]); expect(ren.status).toBe(200); expect((await queues(x, k.cid)).length).toBe(1);
    const logs = (await x.store.kvGet(`autowar:log:${k.cid}`)) as any[]; expect(logs.some((l) => l.kind === 'status' && String(l.detail).includes('Rakip aranıyor'))).toBe(true);
    x.close();
  }, 60_000);
  it('engel nedeni kullanıcıya ve loga yazılır: 4 üye → uygun üye bekleniyor + döküm; sunucu sürümü logda', async () => {
    const x = await boot(); const k = await clan(x, 'kmc', 5); await x.store.kvPut(`waropt:${k.ids[1]}`, { off: true, at: Date.now() }); // bir üye seçilemez
    const r = await x.j('POST', '/api/autowar/buy', { packId: 'p5', opId: op(), renew: false, maxRenew: 0 }, k.hs[0]); expect(r.d.why.code).toBe('waiting_members'); expect(r.d.why.text).toContain('Uygun üye bekleniyor');
    expect((await queues(x, k.cid)).length).toBe(0); const logs = (await x.store.kvGet(`autowar:log:${k.cid}`)) as any[]; const l = logs.find((e) => e.kind === 'status'); expect(l.detail).toContain('seçilebilir değil 1'); expect(l.detail).toContain('[sunucu V4.3.');
    x.close();
  }, 60_000);
  it('istemci: işlem anında "Otomatik rakip aranıyor..." gösterir ve savaş ekranını yeniler', () => {
    const b = readFileSync('web-app/src/ui/AutoWarBtn.tsx', 'utf8'); expect(b).toContain('Otomatik rakip aranıyor...'); expect(b).toContain('whyMsg(r.data?.why)'); expect(b).toContain('onChanged');
    expect(readFileSync('web-app/src/screens/clanWars.tsx', 'utf8')).toContain('<AutoWarBtn onChanged');
  });
});
