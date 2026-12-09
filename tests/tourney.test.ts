import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { TourneyService, doubleRoundRobin, drawGroups, koPairs, groupCount } from '../server/src/tourney';

const H = 3_600_000;
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + H;
async function world(n: number, size = 10) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const tn = new TourneyService(svc, war, () => clock.t);
  const clans: { id: number; users: number[] }[] = [];
  for (let k = 0; k < n; k++) {
    const users: number[] = []; for (let i = 0; i < size; i++) { const u: any = await st.createUser({ username: `t${k}u${i}`, passHash: 'x', guest: false }); users.push(u.id); }
    const c: any = await svc.createClan(users[0], `t${k}u0`, { name: `TK${k}`, tag: `T${k}K`, joinMode: 'open' }); for (let i = 1; i < size; i++) await svc.join(users[i], `t${k}u${i}`, c.id);
    const cl = await st.kvGet(`clan:${c.id}`); await (svc as any).post(cl, { dir: 'in', source: 'admin', amount: 20_000, actor: null, ref: 'seed', key: `seed:${c.id}` }); clans.push({ id: c.id, users });
  }
  return { st, svc, war, tn, clock, clans };
}
async function open(w: Awaited<ReturnType<typeof world>>, kind: any = 'amateur') {
  const t: any = await w.svc.createTournament({ kind, teamSize: 10, season: 's1', opensAt: T0 - 1, locksAt: T0 + H }, 'admin');
  for (const c of w.clans) expect(await w.svc.register(c.users[0], t.id, c.users)).toMatchObject({ ok: true }); return t.id as string;
}
async function runAll(w: Awaited<ReturnType<typeof world>>, tid: string, hook?: (round: number) => Promise<void>) {
  w.clock.t += H + 1; await w.svc.autoLock(w.clock.t); let guard = 0; const names: string[] = [];
  while ((await w.svc.tournament(tid)).status !== 'done' && guard++ < 60) { const r = await w.tn.advance(); names.push(...r.rounds); w.clock.t += H + 1; if (hook) await hook(guard); }
  return names;
}
const wallet = async (w: Awaited<ReturnType<typeof world>>, uid: number) => w.svc.wallet(uid);

describe('turnuva yardımcıları', () => {
  it('çift devre fikstürü: 4 takım 6 tur 12 maç, her çift iki kez; tek sayıda bay', () => {
    const r = doubleRoundRobin([1, 2, 3, 4]); expect(r.length).toBe(6); expect(r.flat().length).toBe(12); const seen = new Set(r.flat().map(([a, b]) => `${a}-${b}`)); expect(seen.size).toBe(12);
    const r5 = doubleRoundRobin([1, 2, 3, 4, 5]); expect(r5.flat().length).toBe(20); expect(r5.every((x) => x.length === 2)).toBe(true);
  });
  it('kura tohumludur (aynı tohum aynı grup), torbalar güce göredir, grup büyüklükleri en fazla 1 fark eder', () => {
    const ids = Array.from({ length: 10 }, (_, i) => i + 1); const a = drawGroups(ids, 2, 'x'), b = drawGroups(ids, 2, 'x'), c = drawGroups(ids, 2, 'y'); expect(a).toEqual(b); expect(a.groups.flat().sort((x, y) => x - y)).toEqual(ids);
    expect(Math.abs(a.groups[0].length - a.groups[1].length)).toBeLessThanOrEqual(1); expect(a.pots[0].sort((x, y) => x - y)).toEqual([1, 2]); void c;
    const g32 = drawGroups(Array.from({ length: 32 }, (_, i) => i + 1), 8, 'z'); expect(g32.groups.every((g) => g.length === 4)).toBe(true); expect(g32.groups.every((g) => g.some((id) => id <= 8))).toBe(true);
  });
  it('format: 32→8 grup, 16→4, 8→2, altı doğrudan eleme; bay geçme', () => {
    expect([32, 20, 16, 9, 8, 7, 4].map(groupCount)).toEqual([8, 4, 4, 2, 2, 0, 0]); expect(koPairs([1, 2, 3])).toEqual([[1, null], [2, 3]]); expect(koPairs([1, 2, 3, 4, 5]).filter((p) => p[1] == null).length).toBe(3);
  });
});

describe('turnuva akışı (gerçek maç motoru, otomatik)', () => {
  it('4 klan: yarı final → final + 3.lük maçı; şampiyon gerçek sonuçla belirlenir; ödül/ücret/elmas doğru, bir kez', async () => {
    const w = await world(4); const tid = await open(w); const names = await runAll(w, tid); expect(names).toEqual([`${tid}:SF`, `${tid}:F`]);
    const t = await w.svc.tournament(tid); expect(t.status).toBe('done'); const run = t.run; expect(run.phase).toBe('done'); expect(run.ranking.length).toBe(4); expect(run.champion).toBe(run.ranking[0]);
    const fin = run.rounds.find((r: any) => r.name === 'F'); expect(fin.results.length).toBe(2); expect(fin.results[0].winner).toBe(run.ranking[0]); expect(run.rounds[0].results.every((r: any) => r.winner)).toBe(true);
    const champ = w.clans.find((c) => c.id === run.ranking[0])!; const wl = await wallet(w, champ.users[3]); expect(wl.balance).toBe(2250); expect(wl.diamonds).toBe(10);
    const second = w.clans.find((c) => c.id === run.ranking[1])!; expect((await wallet(w, second.users[1])).balance).toBe(Math.floor(Math.floor(25000 * 0.8 * 0.9) / 10));
    expect((await w.st.kvGet(`clan:${champ.id}`)).balance).toBe(20_000 - 5000 + 750 + 2500); // seed − ücret + resmi katılım görevi + %10 kasa payı
    for (const c of w.clans) expect((await w.svc.verifyLedger(c.id)).ok).toBe(true);
    const before = (await wallet(w, champ.users[3])).balance; await w.tn.advance(); await w.tn.advance(); expect((await wallet(w, champ.users[3])).balance).toBe(before);
    expect((await w.svc.userEffect(champ.users[2])).kind).toBe('gold'); expect((await w.svc.userEffect(w.clans.find((c) => c.id === run.ranking[1])!.users[2])).kind).toBe('silver');
  }, 120_000);
  it('8 klan: kura 2 grup × 4, grup puan tabloları, ilk iki yarı finale; her oyuncunun katılımı kaydedilir', async () => {
    const w = await world(8); const tid = await open(w); const names = await runAll(w, tid); const t = await w.svc.tournament(tid); const run = t.run;
    expect(run.draw.groups.length).toBe(2); expect(run.draw.groups.every((g: number[]) => g.length === 4)).toBe(true); expect(names.filter((n) => /:G\d$/.test(n)).length).toBe(6); expect(names.some((n) => n.endsWith(':SF'))).toBe(true); expect(names.some((n) => n.endsWith(':F'))).toBe(true);
    for (const tab of Object.values<any>(run.tables)) { expect(tab.every((r: any) => r.p === 6)).toBe(true); expect(tab.reduce((s: number, r: any) => s + r.w, 0)).toBe(tab.reduce((s: number, r: any) => s + r.l, 0)); }
    const reg = t.regs[w.clans[0].id]; expect(Object.values<number>(reg.assigned).every((n) => n >= 6)).toBe(true); expect(run.ranking.length).toBe(8); expect(new Set(run.ranking).size).toBe(8);
    expect(run.ranking.slice(0, 4).sort()).toEqual(run.rounds.find((r: any) => r.name === 'SF').fixtures.flatMap((f: any) => [f.a, f.b]).sort());
  }, 180_000);
  it('3 klan: bay geçme ile eleme; 2 klan: doğrudan final', async () => {
    const w = await world(3); const tid = await open(w); const names = await runAll(w, tid); const run = (await w.svc.tournament(tid)).run; expect(names).toEqual([`${tid}:SF`, `${tid}:F`]); expect(run.ranking.length).toBe(3); expect(new Set(run.ranking).size).toBe(3);
    const w2 = await world(2); const t2 = await open(w2); const n2 = await runAll(w2, t2); expect(n2).toEqual([`${t2}:F`]); expect((await w2.svc.tournament(t2)).run.ranking.length).toBe(2);
  }, 120_000);
  it('tek klan kaldıysa turnuva iptal edilir, ücret tam ve bir kez iade edilir', async () => {
    const w = await world(1); const tid = await open(w); const before = (await w.st.kvGet(`clan:${w.clans[0].id}`)).balance; expect(before).toBe(15_750); await runAll(w, tid); const t = await w.svc.tournament(tid);
    expect(t.cancelled).toBe(true); expect((await w.st.kvGet(`clan:${w.clans[0].id}`)).balance).toBe(20_750); await w.tn.advance(); expect((await w.st.kvGet(`clan:${w.clans[0].id}`)).balance).toBe(20_750);
  });
  it('klandan ayrılan oyuncu %80 şartını sağlayamaz ve ödül almaz; kalanların payı artmaz', async () => {
    const w = await world(4); const tid = await open(w); let left = 0; const leaver = w.clans[0].users[9];
    await runAll(w, tid, async () => { if (!left && (await w.svc.tournament(tid)).run?.idx >= 1) { left = 1; await w.svc.leave(leaver); } });
    const run = (await w.svc.tournament(tid)).run; const rank = run.ranking.indexOf(w.clans[0].id) + 1; const lw = await wallet(w, leaver); const stay = await wallet(w, w.clans[0].users[1]);
    if (rank === 1) { expect(lw.balance).toBe(0); expect(stay.balance).toBe(2250); } else if (rank > 0) { expect(lw.balance).toBeLessThanOrEqual(stay.balance); }
    const t = await w.svc.tournament(tid); expect(t.regs[w.clans[0].id].played[leaver]).toBeLessThan(t.regs[w.clans[0].id].assigned[leaver]);
  }, 120_000);
});

import { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
describe('yönetici manuel sonuç girişi yalnızca denetlenen istisna', () => {
  it('gerekçesiz reddedilir, otomatik tur sürerken engellenir, gerekçeyle denetim kaydı bırakır', async () => {
    const clock = { t: T0 }; const { server, clans } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', now: () => clock.t }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const adm = async (p: string, b: any) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => null) }; };
    const t: any = await clans.createTournament({ kind: 'amateur', teamSize: 10, season: 's', opensAt: T0 - 1, locksAt: T0 + 10 }, 'admin'); await clans.lockTournament(t.id, 'admin');
    expect((await adm(`/admin/tournaments/${t.id}/settle`, { results: [] })).s).toBe(400);
    const tt = await clans.tournament(t.id); tt.run = { phase: 'groups' }; await clans.putTour(tt); expect((await adm(`/admin/tournaments/${t.id}/settle`, { results: [], reason: 'sunucu arızası düzeltmesi' })).s).toBe(409);
    tt.run = undefined; await clans.putTour(tt); expect((await adm(`/admin/tournaments/${t.id}/settle`, { results: [], reason: 'sunucu arızası düzeltmesi' })).s).toBe(200);
    expect((await clans.auditLog()).some((a: any) => a.action === 'tournament_override_settle')).toBe(true); server.close();
  });
});
