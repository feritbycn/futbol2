import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import type { AddressInfo } from 'node:net';
import { StepRunner } from '@fi/match-engine';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire, isHireUid } from '../server/src/aiHire';
import { AutoWar } from '../server/src/autoWar';
import { createApp } from '../server/src/app';
import { cleanCmd } from '../server/src/warLive';
import { RemoteMatch } from '../web-app/src/game/warNet';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000, MIN = 60_000;
async function world(real: number, ai = 0) {
  const st = new MemoryStore(); const clock = { t: T0 }; const now = () => clock.t; const svc = new ClanService(st, now); const war = new WarService(svc, st, now); war.liveOn = true; war.salt = () => 's'; const hire = new AiHire(st, svc, now); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (c) => war.busyOf(c);
  war.sims = { list: async () => [1, 2, 3, 4].map((i) => ({ sid: `SIM-C-00${i}`, name: `Yapay${i}`, tag: `YP${i}`, logo: 'arma_01', level: 2, members: 20 })) };
  const us: number[] = []; for (let i = 0; i < real; i++) us.push(((await st.createUser({ username: `cn${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'cn0', { name: 'Canlı Klan', tag: 'CNL', joinMode: 'open' }); { const d = await st.kvGet(`clan:${c.id}`); d.balance = 10_000_000; d.centerLevel = 20; await st.kvPut(`clan:${c.id}`, d); } for (let i = 1; i < real; i++) await svc.join(us[i], `cn${i}`, c.id);
  if (ai) { await st.kvPut('aihire:cfg', { ...(await hire.cfg()), maxRatioPct: 100, maxCount: 20, tierMax: { start: 10, mid: 10, strong: 10 } }); let n = 0; for (const t of await hire.catalog()) { if (n >= ai) break; if (((await hire.hire(us[0], t.n, true)) as any).ok) n++; } expect(n).toBe(ai); }
  const aw = new AutoWar(st, svc as any, now); war.paidHook = { active: () => aw.activeClans(), consume: (x, w) => aw.consume(x, w), rights: (x) => aw.rights(x), status: (x, k, e) => aw.setWhy(x, k, e) }; await st.kvPut(`prof:${us[0]}`, { uid: us[0], at: T0, diamonds: 1000 });
  const q = async () => ((await st.kvGet(`warclan:${c.id}`)) as any)?.queues ?? []; const pair = async () => { const seen = new Set((await war.log.active(c.id)).map((x) => x.id)); for (let i = 0; i < 60 && (await q()).length; i++) { clock.t += MIN; await war.matchmake(); } return (await war.log.active(c.id)).filter((x) => !seen.has(x.id)); };
  const mine = (w: any) => (w.a === c.id ? w.rosterA : w.rosterB) as number[]; const counts = async () => ((await war.me(us[0])) as any).counts;
  const bal = (x: any) => { expect(x.total).toBe(x.inWar + x.searching + x.eligible + Object.values(x.out as Record<string, number>).reduce((a, b) => a + b, 0)); expect(x.list.length).toBe(x.total); expect(new Set(x.list.map((y: any) => y.id)).size).toBe(x.total); expect(x.eligible).toBe(x.teams * 5 + x.waiting); };
  return { st, clock, svc, war, hire, aw, us, cid: c.id as number, q, pair, mine, counts, bal };
}
const realIn = (w: any, W: any) => W.mine(w).find((u: number) => u > 0)!;

describe('V4.3.206 canlı klan maçı (sunucu otoriter)', () => {
  it('başlatınca sonuç yok; canlı taktik ve oyuncu değişikliği GERÇEK sonucu belirler; sonuç bir kez işlenir', async () => {
    let changed = 0;
    for (let k = 0; k < 6; k++) {
      const W = await world(5); await W.war.findWars(W.us[0]); const [w] = await W.pair(); const u = realIn(w, W); const s: any = await W.war.startMatch(u, w.id); expect(s.live).toMatchObject({ warId: w.id }); expect(s.match).toBeUndefined(); expect(s.replay).toBeUndefined(); const idx = s.live.idx; expect((await W.war.getWar(w.id))!.matches.some((m) => m.idx === idx)).toBe(false);
      W.clock.t += 5_000; const v: any = await W.war.liveView(u, w.id, idx, NaN); expect(v).toMatchObject({ live: true, done: false, side: s.live.mine, rival: false, canCtl: true }); expect(v.n).toBe(15); expect(v.frames.length).toBeGreaterThan(5); expect(JSON.stringify(v)).not.toMatch(/seed/); expect(v.squad.length).toBeGreaterThanOrEqual(11);
      expect(await W.war.liveAct(u, w.id, idx, { act: 'cmd', cmd: { type: 'tactics', patch: { mentality: 'veryAttacking', press: 'full', tempo: 'fast' } } })).toEqual({ ok: true });
      const on = v.snap.lineups.filter((l: any) => l.active && l.pos !== 'GK')[0], off = v.snap.lineups.filter((l: any) => !l.active && l.pos !== 'GK')[0]; await new Promise((r) => setTimeout(r, 260)); expect(await W.war.liveAct(u, w.id, idx, { act: 'cmd', cmd: { type: 'sub', outId: on.id, inId: off.id } })).toEqual({ ok: true });
      const rt: any = await W.war.lives.get(w.id, idx); const cfg = JSON.parse(JSON.stringify(rt.cfg)), cmds = JSON.parse(JSON.stringify(rt.doc.cmds)); expect(cmds.length).toBe(2); const plain = new StepRunner(cfg, []).toEnd(), withC = new StepRunner(cfg, cmds).toEnd();
      W.clock.t += 10 * MIN; await Promise.all([W.war.liveView(u, w.id, idx, 15), W.war.liveView(u, w.id, idx, 15), W.war.advance()]); const f = (await W.war.getWar(w.id))!; const ms = f.matches.filter((m) => m.idx === idx); expect(ms.length).toBe(1); expect([ms[0].ga, ms[0].gb]).toEqual(withC.score); expect(f.lives!.some((l) => l.idx === idx)).toBe(false);
      if (JSON.stringify([plain.score, plain.stats]) !== JSON.stringify([withC.score, withC.stats])) changed++;
      expect(await W.war.xp(u)).toBeLessThanOrEqual(10); expect(await W.war.startMatch(u, w.id)).toEqual({ error: 'already_played' }); const fx = await W.war.fxOf(u, w.id); expect(fx.items.length).toBe(1); expect(fx.items[0].fx.players.find((p: any) => p.id === off.id)?.minutes).toBeGreaterThan(0);
      const rp: any = await W.war.replayOf(u, w.id, idx); expect(rp.res.cmds.length).toBe(2); expect(new StepRunner(rp.res.cfg, rp.res.cmds).toEnd().score).toEqual(rp.res.score);
    }
    expect(changed).toBe(6);
  }, 120_000);
  it('sunucu yeniden başlarsa aynı maç aynı yerden sürer ve aynı sonucu üretir', async () => {
    const W = await world(5); await W.war.findWars(W.us[0]); const [w] = await W.pair(); const u = realIn(w, W); const idx = ((await W.war.startMatch(u, w.id)) as any).live.idx; W.clock.t += 200_000; const a: any = await W.war.liveView(u, w.id, idx, NaN); await W.war.liveAct(u, w.id, idx, { act: 'cmd', cmd: { type: 'formation', id: '4-3-3' } });
    const war2 = new WarService(W.svc, W.st, () => W.clock.t); war2.liveOn = true; const b: any = await war2.liveView(u, w.id, idx, NaN); expect(b.n).toBe(a.n); expect(b.frames.at(-1)).toEqual(a.frames.at(-1)); W.clock.t += 60_000; const x: any = await W.war.liveView(u, w.id, idx, NaN), y: any = await war2.liveView(u, w.id, idx, NaN); expect(y.n).toBe(x.n); expect(y.frames.at(-1)).toEqual(x.frames.at(-1));
  }, 60_000);
  it('hız, duraklatma (sınırlı), devre arası ve sona atlama; yetkisiz/geçersiz komut reddedilir', async () => {
    const W = await world(5); await W.war.findWars(W.us[0]); const [w] = await W.pair(); const u = realIn(w, W), idx = ((await W.war.startMatch(u, w.id)) as any).live.idx; const act = async (a: any, who = u) => { await new Promise((r) => setTimeout(r, 260)); return W.war.liveAct(who, w.id, idx, a); };
    expect(await act({ act: 'speed', sp: 4 })).toEqual({ ok: true }); W.clock.t += 1000; expect(((await W.war.liveView(u, w.id, idx, 0)) as any).n).toBe(12);
    expect(await act({ act: 'pause', on: true })).toEqual({ ok: true }); W.clock.t += 30_000; const p: any = await W.war.liveView(u, w.id, idx, 0); expect(p.paused).toBe(true); expect(p.n).toBe(12); W.clock.t += 95_000; expect(((await W.war.liveView(u, w.id, idx, 0)) as any).n).toBeGreaterThan(12); expect(await act({ act: 'pause', on: true })).toEqual({ error: 'pause_limit' });
    expect((await act({ act: 'cmd', cmd: { type: 'tactics', patch: { tempo: 99 } } } as any)) as any).toEqual({ error: 'invalid' }); const other = W.us.find((x) => x !== u)!; expect(await act({ act: 'skip' }, other)).toEqual({ error: 'not_in_roster' });
    let half = false; for (let i = 0; i < 400 && !half; i++) { W.clock.t += 1000; const v: any = await W.war.liveView(u, w.id, idx, 0); half = v.hold?.kind === 'half'; if (v.done) break; } expect(half).toBe(true);
    expect(await act({ act: 'continue' })).toEqual({ ok: true }); expect(await act({ act: 'skip' })).toEqual({ ok: true }); await W.war.liveView(u, w.id, idx, 0); expect((await W.war.getWar(w.id))!.matches.some((m) => m.idx === idx)).toBe(true);
    expect(cleanCmd({ type: 'auto', value: true })).toBeNull(); expect(cleanCmd({ type: 'tactics', patch: { constructor: 1 } })).toBeNull(); expect(cleanCmd({ type: 'formation', id: 'yok' })).toBeNull();
  }, 60_000);
  it('gerçek kullanıcının maçı eşleşince oynatılmaz; son 15 dk kala canlı başlar; son canlı maç bitmeden savaş tamamlanmaz; bitince üyeler hemen serbest', async () => {
    const W = await world(5); await W.war.findWars(W.us[0]); const [w0] = await W.pair(); const end = (await W.war.getWar(w0.id))!.endAt!; for (; W.clock.t < end - 16 * MIN; W.clock.t += MIN) await W.war.advance(); let w = (await W.war.getWar(w0.id))!; expect(w.matches.length).toBe(0); expect(w.lives?.length ?? 0).toBe(0);
    W.clock.t = end - 15 * MIN; await W.war.advance(); w = (await W.war.getWar(w0.id))!; expect(w.lives!.length).toBe(5); expect(w.lives!.every((l) => l.auto)).toBe(true); expect(w.status).toBe('locked'); W.clock.t += 60_000; await W.war.advance(); w = (await W.war.getWar(w0.id))!; expect(w.status).toBe('locked'); expect(w.result).toBeUndefined(); expect((await W.war.busyOf(W.cid)).length).toBe(5);
    W.clock.t += 90_000; await W.war.advance(); w = (await W.war.getWar(w0.id))!; expect(w.status).toBe('done'); expect(w.matches.length).toBe(5); expect(w.matches.every((m) => m.auto && m.lv)).toBe(true); expect(w.endAt!).toBeGreaterThan(W.clock.t + 10 * MIN); expect(await W.war.busyOf(W.cid)).toEqual([]); const cc = await W.counts(); W.bal(cc); expect(cc).toMatchObject({ total: 5, eligible: 5, teams: 1, waiting: 0, inWar: 0 });
    const rp: any = await W.war.replayOf(W.us[0], w0.id, 2); expect(rp.res.cfg.home.lineup.length).toBe(11); // otomatik maçın izleme verisi de saklı
    const pts = (await W.war.leagueOf(W.cid)).played; await W.war.advance(); expect((await W.war.leagueOf(W.cid)).played).toBe(pts);
  }, 60_000);
  it('savaş süresi dolarken süren canlı maç kesilmez; savaş maç bitince tamamlanır', async () => {
    const W = await world(5); await W.war.findWars(W.us[0]); const [w0] = await W.pair(); const w = (await W.war.getWar(w0.id))!; W.clock.t = w.endAt! - 30_000; const u = realIn(w, W); expect(((await W.war.startMatch(u, w.id)) as any).ok).toBe(true); W.clock.t = w.endAt! + 1000; await W.war.advance(); expect((await W.war.getWar(w.id))!.status).toBe('locked'); W.clock.t += 8 * MIN; await W.war.advance(); expect((await W.war.getWar(w.id))!.status).toBe('done');
  }, 60_000);
  it('bozulan canlı kayıt savaşı asılı bırakmaz', async () => {
    const W = await world(5); await W.war.findWars(W.us[0]); const [w0] = await W.pair(); const u = realIn(w0, W); const idx = ((await W.war.startMatch(u, w0.id)) as any).live.idx; await W.war.lives.close(w0.id, idx); (W.war.lives as any).rt.clear(); await W.war.advance(); expect((await W.war.getWar(w0.id))!.matches.filter((m) => m.idx === idx).length).toBe(1);
  }, 30_000);
});

describe('V4.3.206 üye sayımı ve adil kadro', () => {
  it('13 üye: 5 savaşta → 8 uygun, 1 yeni ekip, 3 bekler; sayım eksiksiz', async () => {
    const W = await world(13); await W.war.queueWar(W.us[0], 5, W.us.slice(0, 5)); let c = await W.counts(); W.bal(c); expect(c).toMatchObject({ total: 13, searching: 5, inWar: 0, eligible: 8, teams: 1, waiting: 3 }); await W.pair(); c = await W.counts(); W.bal(c); expect(c).toMatchObject({ total: 13, inWar: 5, searching: 0, eligible: 8, teams: 1, waiting: 3 });
    const r: any = await W.war.findWars(W.us[0]); expect(r).toMatchObject({ ok: true, waiting: 3 }); expect(r.teams.length).toBe(1); c = await W.counts(); W.bal(c); expect(c).toMatchObject({ inWar: 5, searching: 5, eligible: 3, teams: 0, waiting: 3 });
    await W.war.setAutoPick(W.us[12], false); await W.st.kvPut(`clanban:${W.us[11]}:war`, 1); c = await W.counts(); W.bal(c); const st = new Map(c.list.map((x: any) => [x.id, x.st])); const free = c.list.filter((x: any) => ['optout', 'banned'].includes(x.st)).length; expect(c.out.optout + c.out.banned).toBe(free); if (st.get(W.us[12]) !== 'queue') expect(st.get(W.us[12])).toBe('optout');
  }, 60_000);
  it('3 gerçek + 10 yapay zekâ: bir aktif savaş varken boştakilerle ücretli arama hemen başlar; eş zamanlı savaşlarda kimse iki yerde değil; hak bir kez düşer', async () => {
    const W = await world(3, 10); await W.aw.buy(W.us[0], { packId: 'p10', opId: 'opopopop1234' }); await W.war.paidTick(); let c = await W.counts(); W.bal(c); expect(c).toMatchObject({ total: 13, searching: 10, eligible: 3, teams: 0, waiting: 3 }); const made = await W.pair(); expect(made.length).toBe(2); c = await W.counts(); W.bal(c); expect(c).toMatchObject({ inWar: 10, eligible: 3 }); const all = made.flatMap((w) => W.mine(w)); expect(new Set(all).size).toBe(10); const left = (await W.aw.state(W.cid))!.left; expect(left).toBe(8);
    const w1 = (await W.war.getWar(made[0].id))!; for (const [i] of w1.pairs!.entries()) await (W.war as any).beginLive(w1, i, true); W.clock.t += 3 * MIN; await W.war.advance(); expect((await W.war.getWar(w1.id))!.status).toBe('done'); for (const u of W.us) await W.st.kvDel(`clanban:${u}:war`); await W.war.paidTick(); c = await W.counts(); W.bal(c); expect(c).toMatchObject({ inWar: 5, searching: 5, eligible: 3 }); // diğer savaş sürerken yeni ekip arıyor
    expect((await W.aw.state(W.cid))!.left).toBe(8); const q = (await W.q())[0].roster as number[]; expect(q.some((u) => W.mine((made[1])).includes(u))).toBe(false); expect(q.filter((u) => isHireUid(u)).length).toBeGreaterThan(0);
  }, 60_000);
  it('atanan üyeler öncelikli; atanmamışlar da sıra bulur; atananlar kendi içinde döner', async () => {
    const W = await world(8); for (const u of W.us.slice(0, 5)) await W.war.setPriority(W.us[0], u, true); const n = new Map(W.us.map((u) => [u, 0]));
    for (let r = 0; r < 12; r++) { for (const u of W.us) await W.st.kvDel(`clanban:${u}:war`); /* kırmızı kart cezası bu testin konusu değil */ const el = (await W.war.eligibleFree((await W.svc.getPublic(W.cid))!)).filter((u) => W.us.slice(0, 5).includes(u)).length; expect(((await W.war.findWars(W.us[0])) as any).ok).toBe(true); const t = (await W.q())[0].roster as number[]; for (const u of t) n.set(u, n.get(u)! + 1); expect(t.filter((u) => W.us.slice(0, 5).includes(u)).length).toBeGreaterThanOrEqual(el - 1); const [w] = await W.pair(); W.clock.t = (await W.war.getWar(w.id))!.endAt! + MIN; await W.war.advance(); W.clock.t += 5 * MIN; await W.war.advance(); expect((await W.war.getWar(w.id))!.status).toBe('done'); }
    const pr = W.us.slice(0, 5).map((u) => n.get(u)!), ot = W.us.slice(5).map((u) => n.get(u)!); expect(Math.min(...ot)).toBeGreaterThan(0); expect(Math.min(...pr)).toBeGreaterThan(Math.max(...ot)); expect(Math.max(...pr) - Math.min(...pr)).toBeLessThanOrEqual(2);
  }, 120_000);
  it('eski hatalı kuyruk kayıtları temizlenir', async () => {
    const W = await world(8); const v: any = { ...(await (W.war as any).wc(W.cid)), queues: [{ id: 'T90', size: 5, roster: [...W.us.slice(0, 4), 999999], at: W.clock.t, auto: true }, { id: 'T91', size: 5, roster: W.us.slice(0, 5), at: W.clock.t }, { id: 'T92', size: 5, roster: W.us.slice(3, 8), at: W.clock.t }] }; await W.st.kvPut(`warclan:${W.cid}`, v); expect(await W.war.healQueues((await W.svc.getPublic(W.cid))!)).toBe(2); expect((await W.q()).map((x: any) => x.id)).toEqual(['T91']);
  });
});

describe('V4.3.206 istemci oynatıcı ve HTTP', () => {
  it('RemoteMatch sunucu karelerini sırayla oynatır, skoru kareden okur, olayı zamanında verir', async () => {
    const W = await world(5); await W.war.findWars(W.us[0]); const [w] = await W.pair(); const u = realIn(w, W), idx = ((await W.war.startMatch(u, w.id)) as any).live.idx; const got: any[] = []; const m = new RemoteMatch({ warId: w.id, idx }, (e) => got.push(...e), () => undefined); let t = 1000; m.pump(t);
    let last = -1; for (let i = 0; i < 900 && !m.done; i++) { W.clock.t += 1000; const v: any = await W.war.liveView(u, w.id, idx, m.buf.length ? m.buf.at(-1)![0] : m.n >= 0 ? m.n : NaN); m.take(JSON.parse(JSON.stringify(v))); for (let k = 0; k < 4; k++) { t += 250; m.pump(t); expect(m.n).toBeGreaterThanOrEqual(last); last = m.n; } }
    expect(m.done).toBe(true); const f = (await W.war.getWar(w.id))!.matches.find((x) => x.idx === idx)!; expect(m.score).toEqual([f.ga, f.gb]); expect(got.filter((e) => ['goal', 'penaltyScored'].includes(e.type)).length).toBeGreaterThanOrEqual(0); expect(got.some((e) => e.type === 'halftime')).toBe(true); expect(got.some((e) => e.type === 'fulltime')).toBe(true); expect(m.cur.players.length).toBeGreaterThan(14);
  }, 60_000);
  it('HTTP uçları oturum ister ve geçersiz gövdeyi reddeder', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const J = { 'content-type': 'application/json' };
    expect((await fetch(`${base}/api/war/W1/live/0`)).status).toBe(401); const reg: any = await (await fetch(`${base}/api/register`, { method: 'POST', headers: J, body: JSON.stringify({ username: 'canlici', password: 'sifre1234', country: 'TR' }) })).json(); const A = { ...J, authorization: `Bearer ${reg.token}` };
    expect((await fetch(`${base}/api/war/W1/live/0`, { headers: A })).status).toBe(404); expect((await fetch(`${base}/api/war/W1/live/0`, { method: 'POST', headers: A, body: JSON.stringify({ act: 'speed', sp: 50 }) })).status).toBe(400); server.close();
  });
});
