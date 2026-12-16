import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { createApp } from '../server/src/app';
import { devCost, buyCost } from '../server/src/officialSquad';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
async function mk(n = 6) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t);
  const mkc = async (k: number) => { const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `s${k}u${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], `s${k}u0`, { name: `Sq${k}`, tag: `S${k}Q`, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `s${k}u${i}`, c.id); return us; };
  return { st, war, clock, A: await mkc(0), B: await mkc(1) };
}
describe('10/64 resmi klan kadrosu', () => {
  it('kalıcı kadro: ilk erişimde sunucu XP’sinden bir kez üretilir, kimlik/portre sabit, tekrar okuma aynı; XP sonradan değişse de kadro değişmez', async () => {
    const { st, war, A } = await mk(); await st.kvPut(`warxp:${A[0]}`, 1000); const a = await war.official.get(A[0]); expect(a.players.length).toBe(22); expect(a.label).toBe('competitive-official'); expect(a.source).toBe('server-xp'); expect(a.baseRating).toBe(65); expect(war.official.rating(a)).toBe(65);
    await st.kvPut(`warxp:${A[0]}`, 100_000); const b = await war.official.get(A[0]); expect(b.players.map((p) => p.id + p.name)).toEqual(a.players.map((p) => p.id + p.name)); expect(b.baseRating).toBe(65);
    expect(new Set(a.players.map((p) => p.id)).size).toBe(22); expect((await war.official.get(A[1])).players[0].id).not.toBe(a.players[0].id);
  });
  it('savaş: resmi kadro oynar, maç kaydında aynı oyuncu kimlikleri görünür; RP yalnız resmi sonuçtan kazanılır ve tekrar sayılmaz', async () => {
    const { war, clock, A, B, st } = await mk(); for (const g of [A, B]) expect(await war.queueWar(g[0], 5)).toMatchObject({ ok: true }); const [id] = await war.matchmake(); clock.t += 3_600_000 + 1; await war.advance(); clock.t += 300_000 + 1; await war.advance(); const w = (await war.getWar(id))!; expect(w.status).toBe('done');
    const m = w.matches[0]; const sqA = await war.official.get(m.a); expect(m.la!.length).toBe(11); expect(m.la!.every((x) => sqA.players.some((p) => p.id === x))).toBe(true);
    const total = (await Promise.all([...w.rosterA, ...w.rosterB].map(async (u) => (await war.official.get(u)).rp))).reduce((x, y) => x + y, 0); expect(total).toBeGreaterThan(0);
    const u0 = m.a; const before = (await war.official.get(u0)).rp; await war.official.credit(u0, 30, `${w.id}:0`); expect((await war.official.get(u0)).rp).toBe(before); void st;
  });
  it('geliştirme: RP yetersizse reddedilir; yeterliyse ovr +1, kimlik/ad/portre aynı, RP düşer; yarış koşulunda çift harcama olmaz', async () => {
    const { war, A } = await mk(); const sq = await war.official.get(A[0]); const p = sq.players[3]; expect(await war.official.develop(A[0], p.id)).toEqual({ error: 'need_rp' }); expect(await war.official.develop(A[0], 'yok')).toEqual({ error: 'not_found' });
    await war.official.credit(A[0], devCost(p.ovr) * 1 + 5, 'g1'); const rs = await Promise.all([war.official.develop(A[0], p.id), war.official.develop(A[0], p.id)]); expect(rs.filter((r: any) => r.ok).length).toBe(1); expect(rs.filter((r: any) => r.error === 'need_rp').length).toBe(1);
    const after = (await war.official.get(A[0])).players[3]; expect(after.ovr).toBe(p.ovr + 1); expect(after.id).toBe(p.id); expect(after.name).toBe(p.name); expect((after as any).portrait).toEqual((p as any).portrait); expect((await war.official.get(A[0])).rp).toBe(5);
  });
  it('transfer: haftalık aday havuzu deterministik (yeniden yükleyince değişmez), satın alınan aday havuzdan düşer, yeni kimlik kalıcı; RP yetersizse reddedilir', async () => {
    const { war, A } = await mk(); const c1 = await war.official.candidates(A[0]); const c2 = await war.official.candidates(A[0]); expect(c1).toEqual(c2); expect(c1.length).toBe(6);
    const sq = await war.official.get(A[0]); expect(await war.official.transfer(A[0], sq.players[5].id, c1[0].id)).toEqual({ error: 'need_rp' }); await war.official.credit(A[0], c1[0].cost + 3, 't1');
    const r: any = await war.official.transfer(A[0], sq.players[5].id, c1[0].id); expect(r.ok).toBe(true); const n = (await war.official.get(A[0])); expect(n.players[5].id).not.toBe(sq.players[5].id); expect(n.players[5].name).toBe(c1[0].name); expect(n.players[5].ovr).toBe(c1[0].ovr); expect(n.rp).toBe(3);
    const c3 = await war.official.candidates(A[0]); expect(c3.some((c) => c.id === c1[0].id)).toBe(false); expect(await war.official.transfer(A[0], sq.players[6].id, c1[0].id)).toEqual({ error: 'candidate_gone' }); expect(buyCost(60)).toBe(80);
  });
  it('HTTP: istemci kadro/ovr/RP gönderemez (yok sayılır); /squad yalnız sunucu verisini döner; oturumsuz 401; yetersiz RP 409', async () => {
    const st = new MemoryStore(); const app = createApp(st, { jwtSecret: 's', adminToken: 'a' }); await new Promise<void>((r) => app.server.listen(0, r)); const b = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const reg = await (await fetch(b + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Kadro1', password: 'secret1' }) })).json(); const h = { authorization: `Bearer ${reg.token}`, 'content-type': 'application/json' };
    expect((await fetch(b + '/api/war/squad')).status).toBe(401); const sq = await (await fetch(b + '/api/war/squad', { headers: h })).json(); expect(sq.players.length).toBe(22); expect(sq.rp).toBe(0); expect(sq.label).toBe('competitive-official'); expect(sq.candidates.length).toBe(6);
    const dv = await fetch(b + '/api/war/squad/develop', { method: 'POST', headers: h, body: JSON.stringify({ playerId: sq.players[0].id, ovr: 99, rp: 99999 }) }); expect(dv.status).toBe(409); const again = await (await fetch(b + '/api/war/squad', { headers: h })).json(); expect(again.players[0].ovr).toBe(sq.players[0].ovr); expect(again.rp).toBe(0);
    expect((await fetch(b + '/api/war/squad/transfer', { method: 'POST', headers: h, body: JSON.stringify({ outId: sq.players[0].id, candId: sq.candidates[0].id }) })).status).toBe(409); app.stop(); app.server.close();
  });
});
