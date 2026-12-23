import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { createRng } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { WarSnaps } from '../server/src/warSnap';
import { createApp } from '../server/src/app';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000;
const POS = ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST', 'GK', 'CB', 'CM', 'LB', 'ST', 'RM', 'CB'] as const;
const squad = (u: number) => { const rng = createRng(`d${u}`); const players = POS.map((position, i) => { const p: any = S.generatePlayer(rng.fork(`p${i}`), { gender: 'M', position, ovr: i < 11 ? 70 : 66, index: i + 1 } as any); p.id = `O${u}-${i}`; p.name = `Futbolcu ${i}`; p.altPositions = []; p.fitness = 100; p.injury = null; p.suspension = 4; /* lig cezası */ return p; }); return { players, lineupIds: players.slice(0, 11).map((p) => p.id), benchIds: players.slice(11).map((p) => p.id), formationId: '4-4-2', tactics: {} }; };
async function world(n = 5) {
  const st = new MemoryStore(); const clock = { t: T0 }; const now = () => clock.t; const svc = new ClanService(st, now); const war = new WarService(svc, st, now); war.liveOn = true; war.salt = () => 's'; war.sims = { list: async () => [1, 2, 3].map((i) => ({ sid: `SIM-C-00${i}`, name: `Yapay${i}`, tag: `YP${i}`, logo: 'arma_01', level: 2, members: 20 })) };
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `ds${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], 'ds0', { name: 'Disiplin Klan', tag: 'DSP', joinMode: 'open' }); { const d = await st.kvGet(`clan:${c.id}`); d.centerLevel = 20; await st.kvPut(`clan:${c.id}`, d); } for (let i = 1; i < n; i++) await svc.join(us[i], `ds${i}`, c.id);
  for (const u of us) { const r: any = await war.snaps.submit(u, squad(u)); expect(r.ok, JSON.stringify(r)).toBe(true); }
  const pair = async () => { expect(((await war.findWars(us[0])) as any).ok).toBe(true); for (let i = 0; i < 60; i++) { clock.t += 60_000; await war.matchmake(); const a = (await war.log.active(c.id)).filter((w) => w.status !== 'done'); if (a.length) return a[0].id; } throw new Error('eşleşme yok'); };
  const finish = async (id: string) => { const w = (await war.getWar(id))!; clock.t = w.endAt! - 60_000; for (let i = 0; i < 6 && (await war.getWar(id))!.status !== 'done'; i++) { await war.advance(); clock.t += 180_000; } expect((await war.getWar(id))!.status).toBe('done'); };
  return { st, clock, svc, war, us, cid: c.id as number, pair, finish };
}
describe('V4.3.207 klan savaşı disiplini: ceza yalnız futbolcuya', () => {
  it('cezalı futbolcu oynamaz, aynı mevkideki yedek girer, kulübede de bulunmaz; ceza her tamamlanan maçta 1 azalır; takım savaşa devam eder', async () => {
    const W = await world(); const u = W.us[0]; const id = `O${u}-9`; await W.st.kvPut(`pban:${u}`, { [id]: 2 });
    for (const left of [1, 0]) {
      const wid = await W.pair(); const w = (await W.war.getWar(wid))!; expect([...w.rosterA, ...w.rosterB]).toContain(u); const s: any = await W.war.startMatch(u, wid); const rt: any = await W.war.lives.get(wid, s.live.idx); const side = rt.cfg[s.live.mine]; const xi = side.lineup.map((l: any) => l.player.id);
      expect(xi.length).toBe(11); expect(xi).not.toContain(id); expect(xi).toContain(`O${u}-15`); /* yedek forvet */ expect(side.bench.map((p: any) => p.id)).not.toContain(id); expect(xi.filter((x: string) => x.startsWith(`O${u}-`)).length).toBe(11); // lig cezası (suspension) kadroyu etkilemez
      expect((await W.war.pbanOf(u))[id]).toBe(left + 1); await W.finish(wid); expect((await W.war.pbanOf(u))[id] ?? 0).toBe(left); await W.war.advance(); expect((await W.war.pbanOf(u))[id] ?? 0).toBe(left); // bir maç = bir azalma
    }
    const wid = await W.pair(); const s: any = await W.war.startMatch(u, wid); const rt: any = await W.war.lives.get(wid, s.live.idx); expect(rt.cfg[s.live.mine].lineup.map((l: any) => l.player.id)).toContain(id); // ceza bitti
  }, 60_000);
  it('gerçek maçlarda çıkan kırmızı kartlar kimseyi savaş dışı bırakmaz; kart geçmişi futbolcu adıyla yazılır', async () => {
    const W = await world(); let reds = 0; for (let i = 0; i < 25; i++) { const wid = await W.pair(); await W.finish(wid); const c: any = ((await W.war.me(W.us[0])) as any).counts; expect(c.eligible).toBe(5); expect(c.teams).toBe(1); }
    for (const u of W.us) { const d = await W.war.discipline(u); reds += d.history.length; for (const h of d.history) { expect(h.playerId).toMatch(new RegExp(`^O${u}-`)); expect(h.name).toBeTruthy(); } expect(new Set(d.history.map((h) => h.id)).size).toBe(d.history.length); for (const b of d.bans) expect(b.left).toBeGreaterThan(0); }
    expect(reds).toBeGreaterThan(0); expect((await W.st.kvList('clanban:')).length).toBe(0);
  }, 120_000);
  it('sunucu açılışında eski takım cezaları bir kez silinir; futbolcu cezası ve geçmiş korunur', async () => {
    const st = new MemoryStore(); const hist = [{ id: 'W1:0:7', comp: 'war', kind: 'red', matches: 3, at: 5 }]; await st.kvPut('clanban:7:war', 3); await st.kvPut('clanban:8:tourney', 1); await st.kvPut('pban:7', { P1: 2 }); await st.kvPut('pyacc:7', { P2: 1 }); await st.kvPut('clancard:7', hist);
    createApp(st, { jwtSecret: 'k', adminToken: 'a' }); await new Promise((r) => setTimeout(r, 60)); expect((await st.kvList('clanban:')).length).toBe(0); expect(await st.kvGet('pban:7')).toEqual({ P1: 2 }); expect(await st.kvGet('pyacc:7')).toEqual({ P2: 1 }); expect(await st.kvGet('clancard:7')).toEqual(hist);
  });
  it('yedek seçimi: önce aynı mevki; kaleci yerine yalnız kaleci; hiç yedek yoksa futbolcu oynar', async () => {
    const st = new MemoryStore(); const sn = new WarSnaps(st, () => T0); await sn.submit(1, squad(1)); const s = (await sn.get(1))!; expect(sn.eligible(s, { 'O1-1': 1 }).xi.map((p) => p.id)).toContain('O1-14'); expect(sn.eligible(s, { 'O1-0': 1 }).xi.filter((p) => p.position === 'GK').map((p) => p.id)).toEqual(['O1-11']); const none = sn.eligible({ ...s, benchIds: [] }, { 'O1-1': 1 }); expect(none.xi.length).toBe(11);
  });
  it('ekran: takım cezası ifadesi kalktı', () => { const c = readFileSync('web-app/src/screens/clanWars.tsx', 'utf8'), d = readFileSync('web-app/src/screens/discipline.tsx', 'utf8'); expect(c).not.toContain('Savaş cezalı'); expect(d).toContain('klan maçı kaldı'); expect(d).not.toContain('d.ban.war'); });
  it('V4.3.210: eski istemciler (≤V4.3.206) Disiplin Merkezi yanıtını çökmeden okur; gerçek HTTP yanıtı eski alanı içerir', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'a' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as any).port}`; const J = { 'content-type': 'application/json' };
    const reg: any = await (await fetch(`${base}/api/register`, { method: 'POST', headers: J, body: JSON.stringify({ username: 'eskisurum', password: 'sifre1234', country: 'TR' }) })).json(); const d: any = await (await fetch(`${base}/api/war/discipline`, { headers: { ...J, authorization: `Bearer ${reg.token}` } })).json(); server.close();
    expect(d.ban).toEqual({ war: 0, tourney: 0 }); expect(Array.isArray(d.history)).toBe(true); expect(Array.isArray(d.bans)).toBe(true); expect(d.history.length === 0 && !d.ban.war && !d.ban.tourney).toBe(true); // eski ekranın ilk koşulu
  });
});
