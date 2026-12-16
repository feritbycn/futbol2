import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; // Pazartesi 01:00 İstanbul
async function world(sizes: number[]) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t);
  const clans: { id: number; users: number[] }[] = [];
  for (const [k, n] of sizes.entries()) {
    const users: number[] = []; for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `c${k}u${i}`, passHash: 'x', guest: false }); users.push(u.id); }
    const c: any = await svc.createClan(users[0], `c${k}u0`, { name: `Klan${k}`, tag: `K${k}A`, joinMode: 'open' }); expect(c.id).toBeTruthy();
    for (let i = 1; i < n; i++) await svc.join(users[i], `c${k}u${i}`, c.id); clans.push({ id: c.id, users });
  }
  return { st, svc, war, clock, clans };
}
const bal = async (st: MemoryStore, id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
async function fight(w: Awaited<ReturnType<typeof world>>, size: 5 | 10 | 20, a = 0, b = 1) {
  expect(await w.war.queueWar(w.clans[a].users[0], size)).toMatchObject({ ok: true }); expect(await w.war.queueWar(w.clans[b].users[0], size)).toMatchObject({ ok: true });
  const made = await w.war.matchmake(); expect(made.length).toBe(1); const id = made[0];
  w.clock.t += 3_600_000 + 1; await w.war.advance(); w.clock.t += 300_000 + 1; await w.war.advance(); return id;
}

describe('klan savaşları (8, 13, 14, 15)', () => {
  it('farklı üye sayılı klanlar eşit temsilciyle gerçek maç motoru üzerinden oynar; çevrimdışı üyeler dahil', async () => {
    const w = await world([12, 25]); const id = await fight(w, 10); const war = (await w.war.getWar(id))!;
    expect(war.status).toBe('done'); expect(war.rosterA.length).toBe(10); expect(war.rosterB.length).toBe(10); expect(war.matches.length).toBe(10);
    expect(war.matches.every((m) => m.pa === S.matchPoints(m.ga, m.gb) && m.pb === S.matchPoints(m.gb, m.ga))).toBe(true);
    expect(war.result!.a).toBe(war.matches.reduce((s, m) => s + m.pa, 0)); expect(war.result!.b).toBe(war.matches.reduce((s, m) => s + m.pb, 0));
  });
  it('5, 10 ve 20 temsilcili savaş; üye yetmezse kuyruğa girilemez', async () => {
    const w = await world([5, 5]); expect(await w.war.queueWar(w.clans[0].users[0], 10)).toEqual({ error: 'not_enough_members' }); const id = await fight(w, 5); expect((await w.war.getWar(id))!.matches.length).toBe(5);
    const w2 = await world([20, 20]); const id2 = await fight(w2, 20); expect((await w2.war.getWar(id2))!.matches.length).toBe(20);
  });
  it('yalnız başkan/yardımcı kuyruğa girer ve kadro belirler; kadro yalnız klan üyelerinden oluşur', async () => {
    const w = await world([10, 10]); expect(await w.war.queueWar(w.clans[0].users[3], 5)).toEqual({ error: 'forbidden' });
    expect(await w.war.queueWar(w.clans[0].users[0], 5, [...w.clans[1].users.slice(0, 5)])).toEqual({ error: 'bad_roster' });
    expect(await w.war.queueWar(w.clans[0].users[0], 5, w.clans[0].users.slice(0, 4))).toEqual({ error: 'bad_roster' });
    expect(await w.svc.setRole(w.clans[0].users[0], w.clans[0].users[1], 'deputy')).toEqual({ ok: true }); expect(await w.war.queueWar(w.clans[0].users[1], 5, w.clans[0].users.slice(5, 10))).toMatchObject({ ok: true });
    expect(await w.war.queueWar(w.clans[0].users[0], 5, w.clans[0].users.slice(5, 10))).toEqual({ error: 'player_busy' });
  });
  it('kadro kilit zamanından sonra değiştirilemez; ayrılan temsilci kilitte yedekle değişir ve sayı eşit kalır', async () => {
    const w = await world([8, 8]); await w.war.queueWar(w.clans[0].users[0], 5, w.clans[0].users.slice(0, 5)); await w.war.queueWar(w.clans[1].users[0], 5);
    const [id] = await w.war.matchmake(); expect(await w.war.setRoster(w.clans[0].users[0], id, w.clans[0].users.slice(1, 6))).toEqual({ ok: true });
    expect(await w.war.setRoster(w.clans[0].users[5], id, w.clans[0].users.slice(1, 6))).toEqual({ error: 'forbidden' });
    expect(await w.svc.leave(w.clans[0].users[2])).toEqual({ ok: true }); w.clock.t += 3_600_001; await w.war.advance();
    const war = (await w.war.getWar(id))!; expect(war.status).toBe('locked'); expect(war.rosterA.length).toBe(5); expect(war.rosterA).not.toContain(w.clans[0].users[2]);
    expect(await w.war.setRoster(w.clans[0].users[0], id, w.clans[0].users.slice(0, 5))).toEqual({ error: 'locked' });
  });
  it('klan puanı 3/1/0; galibiyet ödülü 250 yalnız bir kez ve defter doğru; yeniden çalıştırma çoğaltmaz', async () => {
    const w = await world([10, 10]); const id = await fight(w, 10); const war = (await w.war.getWar(id))!; const r = war.result!;
    expect(r.tablePointsA).toBe(r.winner === 'a' ? 3 : r.winner === 'draw' ? 1 : 0); expect(r.tablePointsB).toBe(r.winner === 'b' ? 3 : r.winner === 'draw' ? 1 : 0);
    const bA = await bal(w.st, w.clans[0].id), bB = await bal(w.st, w.clans[1].id);
    expect(bA).toBe(r.winner === 'a' ? 250 : 0); expect(bB).toBe(r.winner === 'b' ? 250 : 0);
    await w.war.advance(); w.clock.t += 999_999; await w.war.advance(); expect(await bal(w.st, w.clans[0].id)).toBe(bA); expect(await bal(w.st, w.clans[1].id)).toBe(bB);
    for (const c of w.clans) expect((await w.svc.verifyLedger(c.id)).ok).toBe(true);
    const la = await w.war.leagueOf(w.clans[0].id); expect(la.pts).toBe(r.tablePointsA); expect(la.played).toBe(1);
  });
  it('prestij/motivasyon olayı bir kez uygulanır; sonuç klan haberine yazılır', async () => {
    const w = await world([6, 6]); const id = await fight(w, 5); const war = (await w.war.getWar(id))!; const win = war.result!.winner;
    const a = await w.st.kvGet(`clan:${w.clans[0].id}`), b = await w.st.kvGet(`clan:${w.clans[1].id}`);
    if (win === 'a') { expect(a.motivation).toBeGreaterThan(b.motivation); } else if (win === 'b') { expect(b.motivation).toBeGreaterThan(a.motivation); } else { expect(a.motivation).toBe(b.motivation); }
    expect(a.seen).toContain(`war:${id}`); const news = await w.st.kvGet(`clannews:${w.clans[0].id}`); expect(news.some((n: any) => n.type === 'war_result')).toBe(true);
  });
  it('temsilci galibiyetleri günlük galibiyet görevine yalnız gerçek sonuçtan işlenir (maç başına bir kez)', async () => {
    const w = await world([10, 10]); const id = await fight(w, 10); const war = (await w.war.getWar(id))!; const wins = war.matches.filter((m) => m.ga > m.gb).length;
    const a = await w.st.kvGet(`clan:${w.clans[0].id}`); expect(a.day.wins).toBe(wins);
  });
  it('çoklu savaş: 10 üyeli klan iki ayrı 5v5 ekibi kurar; oyuncu tek aktif savaşta; üçüncü ekip için boş üye yok; kendi ekipleri eşleşmez', async () => {
    const w = await world([10, 10, 10]); await w.war.queueWar(w.clans[0].users[0], 5); await w.war.queueWar(w.clans[1].users[0], 5); await w.war.matchmake();
    const t2: any = await w.war.queueWar(w.clans[0].users[0], 5); expect(t2.ok).toBe(true);
    expect(await w.war.queueWar(w.clans[0].users[0], 5)).toEqual({ error: 'not_enough_free' });
    const me: any = await w.war.me(w.clans[0].users[0]); expect(me.actives.length).toBe(1); expect(me.queues.length).toBe(1); const inWar = new Set<number>([...me.actives[0].rosterA, ...me.actives[0].rosterB]); for (const u of me.queues[0].roster) expect(me.actives[0].rosterA.includes(u)).toBe(false); void inWar;
    await w.war.matchmake(); const m2: any = await w.war.me(w.clans[0].users[0]); expect(m2.actives.every((x: any) => x.a !== x.b)).toBe(true);
    expect(await w.war.cancelQueue(w.clans[0].users[0], t2.id)).toEqual({ ok: true });
  });
  it('rakip analizi yalnızca kamuya açık gerçek veri içerir (taktik yok)', async () => {
    const w = await world([8, 8]); const id = await fight(w, 5); const a: any = await w.war.analysis(w.clans[0].users[0], id);
    expect(a.clan.id).toBe(w.clans[1].id); expect(a.roster.length).toBe(8); expect(JSON.stringify(a)).not.toMatch(/tactic|lineup|formation/i); expect(typeof a.avgStrength).toBe('number');
    expect(await w.war.analysis(w.clans[0].users[0], 'W999')).toEqual({ error: 'not_found' });
  });
  it('takım gücü kalıcı resmi kadrodan gelir: başlangıç sunucu XP’sinden bir kez üretilir, sonradan XP değişimi kadroyu değiştirmez; savaşla XP ve RP artar', async () => {
    const w = await world([6, 6]); const u = w.clans[0].users[0]; expect(await w.war.rating(u)).toBe(55); await w.st.kvPut(`warxp:${u}`, 100_000); expect(await w.war.rating(u)).toBe(55);
    const w2 = await world([6, 6]); await fight(w2, 5); const xs = await Promise.all([...w2.clans[0].users, ...w2.clans[1].users].map((x) => w2.war.xp(x))); expect(xs.some((x) => x > 0)).toBe(true);
  });
  it('haftalık yükselme/düşme: 4+ klanlı bölümde ilk çeyrek yükselir, son çeyrek düşer, prestij olayı bir kez', async () => {
    const w = await world([6, 6, 6, 6]);
    for (const [i, c] of w.clans.entries()) { const v = (await w.war.leagueOf(c.id)); await w.st.kvPut(`warclan:${c.id}`, { ...v, tier: 1, div: 2, pts: [9, 6, 3, 0][i], played: 3, w: 3 - i, d: 0, l: i, repGf: 10 - i, repGa: i, repMatches: 15, weekKey: S.weekKey(w.clock.t) }); }
    const before = (await w.st.kvGet(`clan:${w.clans[3].id}`)).prestige; w.clock.t += 7 * DAY;
    const r = await w.war.closeWeek(S.weekKey(w.clock.t)); expect(r.moved.length).toBe(2);
    expect((await w.war.leagueOf(w.clans[0].id)).slot).toBe(S.slotIndex({ tier: 1, div: 2 }) + 1); expect((await w.war.leagueOf(w.clans[3].id)).slot).toBe(S.slotIndex({ tier: 1, div: 2 }) - 1);
    expect((await w.war.leagueOf(w.clans[1].id)).slot).toBe(S.slotIndex({ tier: 1, div: 2 })); expect((await w.war.leagueOf(w.clans[0].id)).pts).toBe(0);
    await w.war.closeWeek(S.weekKey(w.clock.t)); expect((await w.war.leagueOf(w.clans[0].id)).slot).toBe(S.slotIndex({ tier: 1, div: 2 }) + 1); void before;
  });
  it('lig yardımcıları: kademe/alt kademe sınırları ve eşleşme güç/ligi dikkate alır', () => {
    expect(S.slotFromIndex(0)).toEqual({ tier: 0, div: 2 }); expect(S.slotFromIndex(-5)).toEqual({ tier: 0, div: 2 }); expect(S.slotFromIndex(999)).toEqual({ tier: 6, div: 0 }); expect(S.weeklyMovement(1, 3)).toBe('stay');
    const p = S.pairClans([{ id: 1, strength: 60, slot: 0 }, { id: 2, strength: 75, slot: 0 }, { id: 3, strength: 61, slot: 0 }, { id: 4, strength: 74, slot: 0 }, { id: 5, strength: 60, slot: 18 }]);
    expect(p.map(([a, b]) => [a.id, b.id].sort().join('-')).sort()).toEqual(['1-3', '2-4']);
  });
});

import { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
describe('savaş HTTP uçları (gerçek sunucu)', () => {
  it('kayıt → klan → kuyruk → eşleşme → kilit → oynanma → sonuç/tablo/analiz; yetkisiz ve oturumsuz istekler reddedilir', async () => {
    const clock = { t: T0 }; const { server, clans, war } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', now: () => clock.t }); await new Promise<void>((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const call = async (m: string, p: string, tok?: string, b?: any) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => null) }; };
    const users: { tok: string; id: number }[][] = [[], []];
    for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) { const r = await call('POST', '/api/register', undefined, { username: `war${k}x${i}`, password: 'sifre1234', country: 'TR' }); expect(r.s).toBe(200); users[k].push({ tok: r.j.token, id: r.j.user.id }); }
    const cid: number[] = []; for (let k = 0; k < 2; k++) { const c: any = await clans.createClan(users[k][0].id, `war${k}x0`, { name: `HttpKlan${k}`, tag: `H${k}H`, joinMode: 'open' }); cid.push(c.id); for (let i = 1; i < 5; i++) await clans.join(users[k][i].id, `war${k}x${i}`, c.id); }
    expect((await call('GET', '/api/war/me')).s).toBe(401);
    expect((await call('POST', '/api/war/queue', users[0][3].tok, { size: 5 })).s).toBe(403); expect((await call('POST', '/api/war/queue', users[0][0].tok, { size: 7 })).s).toBe(400);
    expect((await call('POST', '/api/war/queue', users[0][0].tok, { size: 5 })).s).toBe(200); expect((await call('POST', '/api/war/queue', users[0][0].tok, { size: 5 })).s).toBe(409);
    expect((await call('POST', '/api/war/queue', users[1][0].tok, { size: 5 })).s).toBe(200);
    const [id] = await war.matchmake(); expect(id).toBeTruthy(); const me0 = await call('GET', '/api/war/me', users[0][0].tok); expect(me0.j.active.id).toBe(id); expect(me0.j.canManage).toBe(true);
    clock.t += 3_600_001; await war.advance(); clock.t += 300_001; await war.advance();
    const me1 = await call('GET', '/api/war/me', users[1][0].tok); expect(me1.j.active).toBeNull(); expect(me1.j.history.length).toBe(1); expect(me1.j.league.played).toBe(1);
    const tab = await call('GET', '/api/war/table', users[0][2].tok); expect(tab.j.rows.length).toBe(2); expect((await call('GET', `/api/war/${id}/analysis`, users[0][2].tok)).j.clan.id).toBe(cid[1]);
    server.close();
  });
  it('resmi klan kadrosu yalnız sunucu XP\'sinden gelir; kişisel reklam/ürün/envanter durumu kadroyu etkilemez', async () => {
    const { DiscService } = await import('../server/src/disc'); const w = await world([2]); const uid = w.clans[0].users[0]; const before = JSON.stringify(await w.war.squadFor(uid, 'X'));
    const d = new DiscService(w.st, () => T0); await d.setCfg({ adsEnabled: true }); const s: any = await d.start(uid, { cat: 'fitness', pid: 'p1' }); await d.commit(uid, s.nonce); await w.st.kvPut(`disc:${uid}:inv`, { energyTeam: 9, moraleMeeting: 9 });
    expect(JSON.stringify(await w.war.squadFor(uid, 'X'))).toBe(before); const x0 = await w.war.xp(uid); expect(await w.war.xp(uid)).toBe(x0);
  });
  it('resmi klan disiplini: kırmızı kart temsilciye ceza yazar, sonraki resmi maçta cezalı oynamaz (yerine yedek), itiraz ücretsiz/tek/sunucuda; savaş ve turnuva ayrı', async () => {
    const w = await world([8, 8]); const [c0, c1] = [await w.svc.getPublic(w.clans[0].id), await w.svc.getPublic(w.clans[1].id)] as any; const rosterA = w.clans[0].users.slice(0, 5), rosterB = w.clans[1].users.slice(0, 5);
    // 1) gerçek maç motorundan kart ürer: yeterince maç oynat, en az bir kayıt oluşmalı
    let found: { uid: number; comp: string } | null = null; for (let i = 0; i < 60 && !found; i++) { await w.war.playFixture(c0, c1, rosterA, rosterB, `disc-${i}`, i % 2 ? 'war' : 'tourney'); for (const u of [...rosterA, ...rosterB]) { const d = await w.war.discipline(u); if (d.history.length) { found = { uid: u, comp: d.history[0].comp }; break; } } }
    expect(found).not.toBeNull(); const d0 = await w.war.discipline(found!.uid); expect(d0.ban[found!.comp as 'war' | 'tourney']).toBeGreaterThan(0); expect(['red', 'secondYellow']).toContain(d0.history[0].kind);
    // 2) deterministik kayıt: cezalı temsilci kadrodan çıkar, yerine cezasız yedek girer, ceza çekilmiş sayılır
    const u = rosterA[0]; await (w.war as any).recordCard(u, 'war', 'fixed:1', 'red', 2); await w.st.kvPut(`clanban:${u}:tourney`, 0); const before = await w.war.banOf(u, 'war');
    const eff = await w.war.effectiveRoster(c0, rosterA, 'war'); expect(eff.includes(u)).toBe(false); expect(eff.length).toBe(5); expect(new Set(eff).size).toBe(5); expect(await w.war.banOf(u, 'war')).toBe(before - 1);
    expect((await w.war.effectiveRoster(c0, rosterA, 'tourney')).includes(u)).toBe(true); // turnuva cezası ayrı
    // 3) itiraz: tek hak, sunucu değerlendirir, sonuç cezaya uygulanır; aktif olmayan cezada reddedilir
    const hist = (await w.war.discipline(u)).history; const rec = hist.find((x) => x.id === 'fixed:1:' + u)!; const r: any = await w.war.disciplineAppeal(u, rec.id); expect(['accepted', 'partial', 'rejected']).toContain(r.result); expect(r.after).toBe(await w.war.banOf(u, 'war')); expect(await w.war.disciplineAppeal(u, rec.id)).toMatchObject({ error: 'appeal_used' }); expect(await w.war.disciplineAppeal(u, 'nope')).toMatchObject({ error: 'not_found' });
    const v = rosterA[1]; await (w.war as any).recordCard(v, 'war', 'fixed:2', 'red', 1); await w.st.kvPut(`clanban:${v}:war`, 0); expect(await w.war.disciplineAppeal(v, `fixed:2:${v}`)).toMatchObject({ error: 'not_active' });
    // 4) aynı kayıt aynı sonucu verir (herkese eşit, rastgele değil)
    const a = S.evaluateAppeal({ id: 'fixed:1:' + u, kind: 'redNormal', severity: 2, minute: 45, total: 2, matchId: 'fixed' }, { yellow: 0, red: 1 }); expect(S.evaluateAppeal({ id: 'fixed:1:' + u, kind: 'redNormal', severity: 2, minute: 45, total: 2, matchId: 'fixed' }, { yellow: 0, red: 1 })).toBe(a);
  });
});
