import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService, type AutoCfg } from '../server/src/war';
import { Scheduler, clanJobs } from '../server/src/jobs';
import { createApp } from '../server/src/app';

const MIN = 60_000, DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; // pazartesi 12:00 İstanbul
const CFG: AutoCfg = { enabled: true, minMin: 10, maxMin: 30, size: 5, perDay: 8, selectReal: true };
const SIMS = Array.from({ length: 8 }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 2 + (i % 2), members: 12 }));
function mk(store = new MemoryStore(), clock = { t: T0 }) { const svc = new ClanService(store, () => clock.t); const war = new WarService(svc, store, () => clock.t); war.sims = { list: async () => SIMS.slice() }; return { store, clock, svc, war }; }
type W = ReturnType<typeof mk>;
const run = async (w: W, minutes: number, cfg = CFG, each?: () => Promise<void>) => { for (let i = 0; i < minutes; i++) { w.clock.t += MIN; await w.war.autoTick(cfg); await w.war.matchmake(); await w.war.advance(); await each?.(); } };
/** Gerçek oyuncunun katıldığı (dönüşmüş) yapay zekâ klanı. */
async function managed(w: W, n = 9, real = 1) { const us: number[] = []; for (let i = 0; i < real; i++) us.push(((await w.store.createUser({ username: `g${n}_${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await w.svc.createClan(us[0], `g${n}_0`, { name: `Dönüşen ${n}`, tag: `D${n}N`, joinMode: 'open' }); for (let i = 1; i < real; i++) await w.svc.join(us[i], `g${n}_${i}`, c.id); await w.store.kvPut(`simclan:real:${c.id}`, { sid: `SIM-C-${String(n).padStart(3, '0')}`, logo: 'arma_02', at: w.clock.t }); await w.store.kvPut(`warsim:snap:${n}`, { sid: `SIM-C-${n}`, name: `Dönüşen ${n}`, tag: 'D', logo: 'arma_02', level: 2, members: 12 }); return { id: c.id as number, us }; }

describe('Aşama 96: yapay zekâ klanlarının otomatik savaşları', () => {
  it('kimse çevrimiçi değilken başlar, 60 dk kuralı ve gerçek motorla biter; hepsi aynı anda başlamaz; bekleme süreleri değişken; puan yalnız savaştan', async () => {
    const w = mk(); expect(await w.war.autoTick({ ...CFG, enabled: false })).toEqual([]);
    let maxStart = 0; for (let i = 0; i < 180; i++) { w.clock.t += MIN; const a = await w.war.autoTick(CFG); maxStart = Math.max(maxStart, a.length); await w.war.matchmake(); await w.war.advance(); } expect(maxStart).toBeLessThanOrEqual(2);
    const done = (await w.war.listWars()).filter((x) => x.status === 'done'); expect(done.length).toBeGreaterThanOrEqual(3);
    for (const x of done) { expect(x.endAt! - x.startAt).toBe(60 * MIN); expect(x.matches.length).toBe(5); expect(x.settled).toBe(true); expect(x.a).not.toBe(x.b); expect(x.result!.a).toBe(x.matches.reduce((s, m) => s + m.pa, 0)); expect(x.doneAt! - x.startAt).toBeGreaterThan(0); expect(x.doneAt! - x.startAt).toBeLessThanOrEqual(61 * MIN); }
    expect(new Set(done.map((x) => x.startAt)).size).toBeGreaterThan(1);
    const wk = S.weekKey(w.clock.t); let pts = 0, exp = 0; for (let n = 1; n <= 8; n++) pts += ((await w.store.kvGet(`simwarw:${n}:${wk}`)) as any)?.pts || 0; for (const x of done) exp += x.result!.tablePointsA + x.result!.tablePointsB; expect(pts).toBe(exp);
    const h = await w.war.history(done[0].a, 20); expect(h.items.length).toBeGreaterThan(0); expect(h.items[0].A.name).toMatch(/^Yapay/); // kendi aralarındaki savaşlar iki klanın da geçmişinde
  }, 120_000);
  it('günlük sınır ve eş zamanlı savaş sınırı yapay zekâ klanları için de geçerli; bir üye aynı anda tek savaşta', async () => {
    const w = mk(); await w.svc.setCfg({ war: { perDay: 2, maxActive: 2 } }, 'test');
    await run(w, 8 * 60, { ...CFG, perDay: 50 }, async () => { const act = (await w.war.log.active()).filter((x) => x.status !== 'done'); const seen = new Set<number>(); for (const x of act) for (const u of [...x.rosterA, ...x.rosterB]) { expect(seen.has(u)).toBe(false); seen.add(u); } });
    const per: Record<number, number> = {}; for (const x of await w.war.listWars()) for (const id of [x.a, x.b]) per[id] = (per[id] || 0) + 1; expect(Math.max(...Object.values(per))).toBeLessThanOrEqual(2); expect(Object.keys(per).length).toBeGreaterThanOrEqual(4);
  }, 120_000);
  it('yeniden başlatma: yeni süreç aynı depodan sürer; sonuç işlenirken kesilen savaş çift puan vermeden tamamlanır', async () => {
    const w = mk(); await run(w, 45); const act = (await w.war.log.active()).filter((x) => x.status === 'locked'); expect(act.length).toBeGreaterThan(0);
    const w2 = mk(w.store, w.clock); await run(w2, 65, { ...CFG, enabled: false }); const x = (await w2.war.getWar(act[0].id))!; expect(x.status).toBe('done'); expect(x.settled).toBe(true);
    const wk = S.weekKey(x.doneAt!); const k = `simwarw:${-x.a}:${wk}`; const before = ((await w.store.kvGet(k)) as any).pts; const sum = (await w2.war.log.sums(x.a)).length; const led = JSON.stringify(await w.store.kvGet(`simwar:${-x.a}`));
    await w2.war.log.put({ ...x, settled: false }); const w3 = mk(w.store, w.clock); await w3.war.advance(); await w3.war.advance(); expect((await w3.war.getWar(x.id))!.settled).toBe(true);
    expect(((await w.store.kvGet(k)) as any).pts).toBe(before); expect((await w3.war.log.sums(x.a)).length).toBe(sum); expect(JSON.stringify(await w.store.kvGet(`simwar:${-x.a}`))).toBe(led);
  }, 120_000);
  it('eski sürümdeki savaş kayıtları dizine alınır ve korunur', async () => {
    const st = new MemoryStore(); const old = { id: 'W7', size: 5, a: 1, b: -3, rosterA: [1], rosterB: [-301], strengthA: 55, strengthB: 55, status: 'done', createdAt: T0 - DAY, lockAt: T0 - DAY, startAt: T0 - DAY, endAt: T0 - DAY + 60 * MIN, sim: true, matches: [{ a: 1, b: -301, ga: 2, gb: 1, pa: 3, pb: 0, seed: 's' }], result: { a: 3, b: 0, winner: 'a', tablePointsA: 3, tablePointsB: 0 } }; await st.kvPut('war:W7', old);
    const w = mk(st); expect(await w.war.log.sums(1)).toMatchObject([{ i: 'W7', r: 'W', gf: 2, ga: 1, p: 0 }]); expect(await w.war.log.sums(-3)).toMatchObject([{ r: 'L', p: 0 }]); await w.war.advance(); expect(await st.kvGet('war:W7')).toEqual(old);
  });
});

describe('Aşama 96: gerçek üyeler yapay zekâ klanında', () => {
  it('tek gerçek üyeli klan savaşabilir; gerçek üye otomatik seçilir, bildirim alır, maçını kendi başlatır; ödül/puan klana işlenir; klan kaydına yapay üye yazılmaz', async () => {
    const w = mk(); const c = await managed(w); const team: number[][] = [], pair: any[] = []; w.war.onTeam = (_t, u) => { team.push(u); }; w.war.onPair = (x) => { pair.push(x); };
    await run(w, 90, CFG, async () => { const me: any = await w.war.me(c.us[0]); const a = me.actives.find((x: any) => x.pairs?.some((p: number[]) => p.includes(c.us[0]))); if (a && !a.matches.some((m: any) => m.a === c.us[0] || m.b === c.us[0])) expect(await w.war.startMatch(c.us[0], a.id)).toMatchObject({ ok: true }); });
    expect(team.flat()).toContain(c.us[0]); expect(pair.some((x) => [...x.rosterA, ...x.rosterB].includes(c.us[0]))).toBe(true);
    const me: any = await w.war.me(c.us[0]); expect(me.managed).toBe(true); expect(me.canManage).toBe(true); expect(me.members.filter((m: any) => m.ai).length).toBe(4) /* V4.3.203: yalnız 5 kişilik tek ekibe tamamlanır */; expect(me.members.every((m: any) => m.name && m.rating > 0)).toBe(true); expect(me.history.length).toBeGreaterThan(0);
    let full: any = null, mine: any = null; for (const h of me.history) { const f: any = await w.war.view(c.us[0], h.id); const m = f.matches.find((x: any) => x.a === c.us[0] || x.b === c.us[0]); if (m) { full = f; mine = m; break; } } /* V4.3.45: ekip sayısı üye sayısına bağlı; gerçek üyenin savaşı aranır */ expect(mine).toBeTruthy(); expect(full.crs[full.rosterA.find((u: number) => u < 0)]).toMatchObject({ aiLogo: expect.stringMatching(/^arma_/) });
    const raw: any = await w.store.kvGet(`clan:${c.id}`); expect(Object.keys(raw.members)).toEqual([String(c.us[0])]);
    const st: any = await w.war.stats(c.us[0], 'all'); expect(st.total).toBe(me.history.length); expect(st.weekPoints).toBe(me.history.reduce((x: number, y: any) => x + y.earned.points, 0));
  }, 120_000);
  it('ayar kapalıyken otomatik seçilmez ve bekleyen otomatik ekipten çıkar; manuel savaş başlatabilir', async () => {
    const w = mk(); const c = await managed(w); await w.war.setAutoPick(c.us[0], false); const team: number[] = []; w.war.onTeam = (_t, u) => { team.push(...u); }; await run(w, 100); expect(team).toEqual([]);
    for (const x of await w.war.listWars(c.id)) expect([...x.rosterA, ...x.rosterB]).not.toContain(c.us[0]);
    await w.store.kvPut(`warclan:${c.id}`, { ...(await w.store.kvGet(`warclan:${c.id}`)), queues: [{ id: 'T999', size: 5, roster: [c.us[0], -901, -902, -903, -904], at: w.clock.t, auto: true }] }); await w.war.setAutoPick(c.us[0], true); await w.war.setAutoPick(c.us[0], false); expect(((await w.store.kvGet(`warclan:${c.id}`)) as any).queues).toEqual([]);
    w.clock.t += 2 * 3600_000; await w.war.advance(); const q: any = await w.war.queueWar(c.us[0], 5); expect(q.ok).toBe(true); const me: any = await w.war.me(c.us[0]); expect(me.queues[0].roster).toContain(c.us[0]);
  }, 120_000);
  it('klana katılmadan önceki savaşlar geçmişte görünür; haftalık puan dönüşümde kaybolmaz', async () => {
    const w = mk(); await run(w, 150); const n = [1, 2, 3, 4, 5, 6, 7, 8]; let pick = 0; for (const i of n) if ((await w.war.log.sums(-i)).length) pick = i; expect(pick).toBeGreaterThan(0); const before = (await w.war.log.sums(-pick)).length; const c = await managed(w, pick);
    expect((await w.war.history(c.id, 50)).items.length).toBe(before); const wk = S.weekKey(w.clock.t); expect(await w.war.weekPoints(c.id, wk)).toBe(((await w.store.kvGet(`simwarw:${pick}:${wk}`)) as any).pts);
  }, 120_000);
  it('klan savaş sürerken kapanırsa savaş yine tamamlanır, diğer klanın geçmişinde ad korunur', async () => {
    const w = mk(); const c = await managed(w); let id = ''; for (let i = 0; i < 120 && !id; i++) { await run(w, 1); id = (await w.war.log.active(c.id)).find((x) => x.status === 'locked')?.id || ''; } expect(id).toBeTruthy();
    await w.svc.leave(c.us[0]); await w.store.kvDel(`clan:${c.id}`); await run(w, 62, { ...CFG, enabled: false }); const x = (await w.war.getWar(id))!; expect(x.status).toBe('done'); const opp = x.a === c.id ? x.b : x.a; const h = await w.war.history(opp, 5); const it0 = h.items.find((y: any) => y.id === id); expect([it0.A.name, it0.B.name]).toContain('Dönüşen 9');
  }, 120_000);
});

describe('Aşama 96: iş zamanlayıcı', () => {
  it('art arda hata veren dönemsel iş kalıcı olarak durmaz; sonraki dönemde yeniden çalışır', async () => {
    let bad = true, n = 0; const s = new Scheduler(new MemoryStore(), 'x').add({ name: 'j', periodKey: (t) => String(Math.floor(t / 1000)), run: async () => { n++; if (bad) throw new Error('geçici'); } });
    for (let i = 0; i < 12; i++) await s.runDue(i * 1000); expect(n).toBe(12); bad = false; expect(await s.runDue(13_000)).toEqual(['j']); void clanJobs;
  });
});

describe('Aşama 96: sunucu uçları ve tek sıralama kaynağı', () => {
  it('klan listesi, sıralama, giriş ekranı ve efektler aynı haftalık puanı gösterir; ödül şartları, yapay zekâ kasası, çift ödül yok; sohbet logosu', async () => {
    let t = T0; const st = new MemoryStore(); const { server, war, clans } = createApp(st, { jwtSecret: 'k', adminToken: 'adm', now: () => t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const A = { 'x-admin-token': 'adm' };
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: (await r.json().catch(() => ({}))) as any }; };
    const reg = async (n: string) => { const a = (await j('POST', '/api/register', { username: n, password: 'secret1' })).d; return { id: a.user.id as number, h: { authorization: 'Bearer ' + a.token } }; }; const u1 = await reg('ayse1'), u2 = await reg('veli2');
    const c: any = await clans.createClan(u1.id, 'ayse1', { name: 'Gerçek Klan', tag: 'GRK', joinMode: 'open' }); await clans.join(u2.id, 'veli2', c.id); for (const nm of ['ek3', 'ek4', 'ek5']) { const ux = await reg(nm); await clans.join(ux.id, nm, c.id); } const wk = S.weekKey(t);
    const l = (await j('GET', '/admin/airivals/list?scope=clan', undefined, A)).d; const [s1, s2, s3] = l.rivals; await st.kvPut(`simwarw:${s1.n}:${wk}`, { pts: 9, mw: 4, mt: 15 }); await st.kvPut(`warwk:${c.id}:${wk}`, { pts: 6, played: 1 }); await st.kvPut(`warall:${c.id}`, { pts: 6, played: 1 }); await st.kvPut(`simwarw:${s2.n}:${wk}`, { pts: 3 }); await st.kvPut(`simwarw:${s3.n}:${wk}`, { pts: 1 });
    const b = (await j('GET', '/api/rank/global?scope=clan&cat=sport&period=wk', undefined, u1.h)).d; expect(b.rows.map((r: any) => [r.rank, r.name, r.score])).toEqual([[1, s1.name, 9 * 20 + 4 * 3 + 15 * 2], [2, 'Gerçek Klan', 120], [3, s2.name, 60], [4, s3.name, 20]]); expect(b.me.rank).toBe(2);
    const sp = (await j('GET', '/api/rank/splash')).d; expect(sp.clans.map((r: any) => [r.rank, r.name, r.score])).toEqual(b.rows.map((r: any) => [r.rank, r.name, r.score]));
    const li = (await j('GET', '/api/clans/search?limit=50', undefined, u1.h)).d.items; expect(li.slice(0, 4).map((x: any) => [x.rank, x.name, x.points])).toEqual(b.rows.map((r: any) => [r.rank, r.name, r.score])); expect((await j('GET', `/api/clans/${c.id}`, undefined, u1.h)).d).toMatchObject({ rank: 2, points: 120 });
    const fx = (await j('GET', '/api/rankfx')).d; expect(fx.clan).toEqual({}); // V4.3.164: canlı hafta efekt vermez; tamamlanan haftanın ilk üçü verir
    // sohbet: takım adı kaydı olmasa da logo gönderilir
    const cr = { colors: ['#aa0000', '#ffcc00'], emblem: { shape: 1, icon: 2, pattern: 0 }, logo: '05' }; expect((await j('PUT', '/api/me/crest', { ...cr, logo: '../x' }, u1.h)).s).toBe(400); expect((await j('PUT', '/api/me/crest', cr, u1.h)).s).toBe(200);
    await j('PUT', '/admin/chat/cfg', { minLevel: { global: 1, clan: 1, dm: 1 }, reason: 'test' }, A); await st.kvPut(`level:${u1.id}`, 20); expect((await j('POST', '/api/chat/global', { body: 'merhaba' }, u1.h)).s).toBe(200); const m = (await j('GET', '/api/chat/feed?channel=global', undefined, u2.h)).d.msgs.find((x: any) => x.uid === u1.id); expect(m.cr).toEqual(cr); expect(m.clan).toEqual({ tag: 'GRK', id: c.id });
    // haftalık ödül: gerçek üye şartı (üyelik süresi + savaş katılımı), yapay zekâ klanına yalnız kendi kasası
    await st.kvPut(`warpart:${u1.id}:${wk}`, { ids: ['W1'] }); await st.kvUpdate(`contrib:${u1.id}`, (x: any) => x); const ct = await import('../server/src/clanContrib'); const cc = new ct.ClanContrib(st, clans, () => t); await cc.win(u1.id, 'q1'); await cc.win(u2.id, 'q2');
    expect((await j('GET', '/api/rankings/rewards/progress', undefined, u1.h)).d).toMatchObject({ minDays: 3, minWars: 1, wars: 1, daysAtEnd: 6 });
    t += 7 * DAY; const r1 = (await j('GET', '/api/rankings/rewards', undefined, u1.h)).d.items; expect(r1.find((x: any) => x.scope === 'clan')).toMatchObject({ rank: 2, diamonds: 20, tag: 'GRK', state: 'granted' }); expect((await j('GET', '/api/rankings/rewards', undefined, u2.h)).d.items.some((x: any) => x.scope === 'clan')).toBe(false);
    expect((await st.kvGet(`simtreas:${s1.n}`) as any)).toMatchObject({ bal: 1_000_000, podium: 1 }); const bal = (await clans.getPublic(c.id)).balance; await st.kvDel(`wkrew:done:${wk}`); await j('GET', '/api/rankings/rewards', undefined, u1.h); expect((await clans.getPublic(c.id)).balance).toBe(bal); expect((await st.kvGet(`simtreas:${s1.n}`) as any).bal).toBe(1_000_000); // aynı hafta yeniden işlense de çift ödül yok
    const rid = r1.find((x: any) => x.scope === 'clan').id; expect((await j('POST', `/api/rankings/rewards/claim/${encodeURIComponent(rid)}`, {}, u1.h)).s).toBe(200); expect((await j('POST', `/api/rankings/rewards/claim/${encodeURIComponent(rid)}`, {}, u1.h)).s).toBe(409);
    { const fx2 = (await j('GET', '/api/rankfx')).d; expect(fx2.clan).toMatchObject({ [c.id]: 2, [-s1.n]: 1, [-s2.n]: 3 }); expect(fx2.clan[-s3.n]).toBeUndefined(); expect(fx2.week).toBeGreaterThan(0); } // hafta tamamlandı → geçen haftanın ilk 3'ü efekt alır
    // tercih ve yönetim uçları
    expect((await j('PUT', '/api/war/prefs', { autoPick: false }, u1.h)).d).toEqual({ ok: true, autoPick: false }); expect((await j('GET', '/api/war/me', undefined, u1.h)).d.autoPick).toBe(false);
    expect((await j('GET', '/admin/wars')).s).toBeGreaterThanOrEqual(401); expect((await j('GET', '/admin/wars?status=done', undefined, A)).d.items).toEqual([]); expect((await j('PUT', '/admin/simclans/cfg', { autoWarPerDay: 0, reason: 'test' }, A)).s).toBe(400); expect((await j('PUT', '/admin/simclans/cfg', { autoWarPerDay: 5, autoSelectReal: false, autoWarSize: 0, reason: 'test' }, A)).d.cfg).toMatchObject({ autoWarPerDay: 5, autoSelectReal: false }); expect((await j('PUT', '/admin/rank-rewards', { minDays: 5, minWars: 2, simEligible: false, reason: 'test' }, A)).d.cfg).toMatchObject({ minDays: 5, minWars: 2, simEligible: false });
    void war; server.close();
  }, 60_000);
});

describe('Aşama 96: sunucu yedeği', () => {
  it('50 KB üstü gerçek kayıt yedeği kabul edilir', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const H = { 'content-type': 'application/json' };
    const a: any = await (await fetch(url + '/api/register', { method: 'POST', headers: H, body: JSON.stringify({ username: 'yedek1', password: 'secret1' }) })).json(); const r = await fetch(url + '/api/me/ops/backup', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + a.token }, body: JSON.stringify({ data: JSON.stringify({ money: 1, pad: 'x'.repeat(300_000) }) }) }); expect(r.status).toBe(200); server.close();
  });
});
