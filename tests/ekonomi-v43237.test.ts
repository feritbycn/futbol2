import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService, ledgerCat } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { ClanStadiums } from '../server/src/clanStadium';
import { ClanSponsors, SPONSOR_MULT_MAX, offersOf } from '../server/src/clanSponsors';
import { ClanFacilities, upkeepOf } from '../server/src/clanFacilities';
import { WeeklyRewards } from '../server/src/weeklyRewards';
const mem: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = String(v); }, removeItem: (k: string) => { delete mem[k]; }, key: () => null, length: 0, clear: () => undefined };
import * as PR from '../web-app/src/game/present';
import { classify, startGainWatch } from '../web-app/src/game/gainWatch';
import { hintGain } from '../web-app/src/game/earnLog';
import { useStore } from '../web-app/src/game/store';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; const DAY = 86_400_000, WEEK = 7 * DAY;
const LOW: Record<string, number> = { drainage: 10, turnstile: 5, pitch: 5, health: 5, emergency: 5 };
async function world(sizes: number[] = [5]) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const cs = new ClanStadiums(svc, st, () => clock.t); const clans: { id: number; us: number[] }[] = [];
  for (const [k, n] of sizes.entries()) { const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `e${k}u${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], `e${k}u0`, { name: `Eko${k}`, tag: `E${k}K`, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `e${k}u${i}`, c.id); clans.push({ id: c.id, us }); }
  for (const x of clans) { const c = (await svc.getPublic(x.id))!; c.fans = 1_000_000; await svc.savePublic(c); } // dolu tribün: hesaplanan gelir sınırların üstünde
  const bal = async (i = 0) => (await svc.getPublic(clans[i].id))!.balance; const ev = (i: number, k: string, w: 'real' | 'ai') => svc.run(() => svc.stadiumEvent!(clans[i].id, `war:${k}`, { importance: 1, war: w })); return { st, clock, svc, war, cs, clans, bal, ev };
}
describe('V4.3.237 savaş kaynaklı stadyum geliri sınırları', () => {
  it('1/10/50/100 savaş: gerçek kadro savaş başı ≤2.000 ve gün ≤10.000; yapay zekâ ağırlıklı ≤250 ve gün ≤1.500', async () => {
    for (const [n, real, ai] of [[1, 2000, 250], [10, 10_000, 1500], [50, 10_000, 1500], [100, 10_000, 1500]] as const) for (const k of ['real', 'ai'] as const) {
      const w = await world(); const b0 = await w.bal(); const got: number[] = []; for (let i = 0; i < n; i++) got.push(await w.ev(0, `W${i}`, k)); const sum = got.reduce((a, x) => a + x, 0);
      expect(sum).toBe(k === 'real' ? real : ai); expect(Math.max(...got)).toBeLessThanOrEqual(k === 'real' ? 2000 : 250); expect((await w.bal()) - b0).toBe(sum); expect(await w.svc.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true, balanceOk: true });
    }
  }, 60_000);
  it('yapay zekâ payı genel sınıra dahil; sınır garanti ödeme değil: düşük hesaplanan gelir aynen ödenir', async () => {
    const w = await world(); for (let i = 0; i < 10; i++) await w.ev(0, `A${i}`, 'ai'); let s = 0; for (let i = 0; i < 10; i++) s += await w.ev(0, `R${i}`, 'real'); expect(s).toBe(8500); expect(await w.ev(0, 'A99', 'ai')).toBe(0);
    const v: any = await w.cs.view(w.clans[0].us[0]); expect(v.warIncome).toMatchObject({ today: 10_000, aiToday: 1500, daily: 10_000 });
  });
  it('gerçekten düşük gelir sınıra tamamlanmaz', async () => {
    /* az seyirci + bakım gideri yüksek stadyum: sınırsız hesap (final etkinliği) ile savaş geliri aynı düşük tutar olmalı */
    const run = async (key: string, war?: 'real') => { const w = await world(); const id = w.clans[0].id; const c = (await w.svc.getPublic(id))!; c.fans = 0; await w.svc.savePublic(c); await w.st.kvPut(`cstad:${id}`, { v: 1, model: 'neighborhood', level: 0, sys: LOW, invested: 0, maint: 0, combined: 0, traded: false, evKeys: [], revenue: 0, events: 0, log: [] }); return w.svc.run(() => w.svc.stadiumEvent!(id, key, { importance: 1, war })); };
    const full = await run('final:X'); expect(full).toBeGreaterThan(0); expect(full).toBeLessThan(2000); expect(await run('war:X', 'real')).toBe(full);
  });
  it('gece yarısı (Türkiye) sıfırlanır; sunucu yeniden başlasa da sayaç korunur; aynı savaş ikinci kez ödenmez; kasa ile defter eşit', async () => {
    const w = await world(); w.clock.t = T0 - 3600_000 + DAY - 60_000; /* 23:59 */ for (let i = 0; i < 5; i++) await w.ev(0, `D${i}`, 'real'); expect(await w.ev(0, 'D9', 'real')).toBe(0);
    const svc2 = new ClanService(w.st, () => w.clock.t); const cs2 = new ClanStadiums(svc2, w.st, () => w.clock.t); void cs2; const ev2 = (k: string) => svc2.run(() => svc2.stadiumEvent!(w.clans[0].id, `war:${k}`, { importance: 1, war: 'real' })); expect(await ev2('Y1')).toBe(0);
    w.clock.t += 120_000; /* 00:01 */ expect(await ev2('Y2')).toBe(2000); expect(await ev2('Y2')).toBe(0); expect(await ev2('D0')).toBe(0);
    /* yarım kalan işlem: defter yazıldı, stadyum belgesi yazılamadı → tekrar ödeme yok, sınır doğru */
    const d: any = await w.st.kvGet(`cstad:${w.clans[0].id}`); d.evKeys = d.evKeys.filter((x: string) => x !== 'war:Y2'); await w.st.kvPut(`cstad:${w.clans[0].id}`, d); const b = await w.bal(); expect(await ev2('Y2')).toBe(0); expect(await w.bal()).toBe(b); expect(await svc2.inToday(w.clans[0].id, 'stadwar:')).toBe(2000); expect(await svc2.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true, balanceOk: true });
  });
  it('aynı anda biten savaşlar ortak sınırı aşamaz; güncelleme öncesi kayıtlar sınırdan sayılmaz', async () => {
    const w = await world(); const id = w.clans[0].id; await w.svc.run(async () => { const c = (await w.svc.getPublic(id))!; await w.svc.creditPublic(c, 16_126, 'stadev:war:OLD:1', 'stadium:war:OLD', 'eski', 'ticket'); });
    const r = await Promise.all(Array.from({ length: 12 }, (_, i) => w.ev(0, `P${i}`, 'real'))); expect(r.reduce((a, x) => a + x, 0)).toBe(10_000);
  });
  it('gerçek savaş akışı: kadro ayrımı sunucu kaydından; galibiyet ödülü 250; sonuç/puan akışı sürer', async () => {
    expect(WarService.realMajority([1, 2, 3, -900001, -900002])).toBe(true); expect(WarService.realMajority([1, 2, -900001, -900002, -900003])).toBe(false);
    const w = await world([5, 5]); const seen: any[] = []; const o = w.svc.stadiumEvent!; w.svc.stadiumEvent = async (id, k, c) => { seen.push(c); return o(id, k, c); }; await w.war.queueWar(w.clans[0].us[0], 5); await w.war.queueWar(w.clans[1].us[0], 5); const [id] = await w.war.matchmake(); w.clock.t += 3_600_001; await w.war.advance(); w.clock.t += 300_001; await w.war.advance();
    const x = (await w.war.getWar(id))!; expect(x.status).toBe('done'); expect(seen).toEqual([{ importance: 1, war: 'real' }]); const all: any[] = []; for (const c of w.clans) all.push(...(((await w.st.kvGet(`clanledger:${c.id}`)) as any)?.entries || [])); if (x.result!.winner !== 'draw') expect(all.filter((e) => ledgerCat(e) === 'war').map((e) => e.amount)).toEqual([250]); const tk = all.filter((e) => e.source === 'ticket'); expect(tk.length).toBe(1); expect(tk[0].amount).toBeLessThanOrEqual(2000);
  }, 60_000);
});
describe('V4.3.237 haftalık ödül, sponsor, bakım', () => {
  it('klan kasası 250.000/125.000/60.000; eski yönetim kaydındaki kasa tutarı yeni değere geçer, elmas ve bireysel aynen; panel sonra değiştirebilir; tek dağıtım', async () => {
    const w = await world([2, 2, 2]); await w.st.kvPut('wkrew:cfg', { version: 3, enabled: true, minDays: 0, minWars: 0, user: [{ gold: 9, diamonds: 1, pack: 'gold' }, { gold: 8, diamonds: 1, pack: 'gold' }, { gold: 7, diamonds: 1, pack: 'gold' }], clan: [{ treasury: 1_000_000, diamondsPerMember: 33 }, { treasury: 500_000, diamondsPerMember: 22 }, { treasury: 250_000, diamondsPerMember: 11 }] });
    const gr: any = { weekTop: async (s: string) => (s === 'clan' ? w.clans.map((c, i) => ({ rank: i + 1, id: c.id, score: 9 - i })) : []), activeMembers: async () => [] }; const wr = new WeeklyRewards(w.st, gr, w.svc, () => w.clock.t); const cf = await wr.cfg(); expect(cf.clan).toEqual([{ treasury: 250_000, diamondsPerMember: 33 }, { treasury: 125_000, diamondsPerMember: 22 }, { treasury: 60_000, diamondsPerMember: 11 }]); expect(cf.user[0].gold).toBe(9);
    const b = await Promise.all([0, 1, 2].map((i) => w.bal(i))); const wk = S.weekKey(w.clock.t); await Promise.all([wr.settle(wk), wr.settle(wk)]); await wr.settle(wk); expect((await Promise.all([0, 1, 2].map((i) => w.bal(i)))).map((x, i) => x - b[i])).toEqual([250_000, 125_000, 60_000]);
    await wr.setCfg({ clan: cf.clan.map((x) => ({ ...x, treasury: 77_000 })), reason: 'panel' }, 'a'); expect((await wr.cfg()).clan[0].treasury).toBe(77_000); expect(ledgerCat(((await w.st.kvGet(`clanledger:${w.clans[0].id}`)) as any).entries.at(-1))).toBe('weekly');
  });
  it('sponsor: eşzamanlı sayfa açılışı/yenileme/çevrimdışı birikim aynı haftayı ve primi bir kez öder; çarpan sınırlı', async () => {
    const w = await world([3]); let mult = 50; (w.svc as any).facilityFx = async () => ({ sponsor: mult }); const sp = new ClanSponsors(w.svc, w.st, () => w.clock.t); const u = w.clans[0].us[0]; const v: any = await sp.view(u); expect(v.multiplier).toBe(SPONSOR_MULT_MAX); mult = NaN; expect(((await sp.view(u)) as any).multiplier).toBe(1);
    const o = (await sp.view(u) as any).offers.find((x: any) => x.eligible); expect(await sp.sign(u, o.id)).toEqual({ ok: true }); const b = await w.bal(); w.clock.t += (o.weeks + 3) * WEEK; await Promise.all([sp.view(u), sp.view(u), sp.tick(), sp.view(u)]); await sp.view(u); const ent = ((await w.st.kvGet(`clanledger:${w.clans[0].id}`)) as any).entries.filter((e: any) => e.source === 'sponsor'); expect(ent.filter((e: any) => !e.ref.endsWith(':bonus')).length).toBe(o.weeks); expect(ent.filter((e: any) => e.ref.endsWith(':bonus')).length).toBeLessThanOrEqual(1); expect((await w.bal()) - b).toBe(ent.reduce((a: number, e: any) => a + e.amount, 0)); expect(await w.svc.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true, balanceOk: true }); void offersOf;
  });
  it('tesis bakımı: eşzamanlı istek ve saatlik görev haftayı bir kez tahsil eder; başlangıç haftası kaydedilir', async () => {
    const w = await world([3]); const f = new ClanFacilities(w.svc, w.st, () => w.clock.t); const id = w.clans[0].id; await w.svc.run(async () => { const c = (await w.svc.getPublic(id))!; await w.svc.creditPublic(c, 500_000, 'seed', 'x', 'x', 'donation'); }); await w.st.kvPut(`cfac:${id}`, { v: 1, levels: { fan: 2 }, paidWeek: 0, unpaid: 0, invested: 0, log: [] });
    await f.tick(); const b = await w.bal(); w.clock.t += 2 * WEEK; await Promise.all([f.view(w.clans[0].us[0]), f.tick(), f.view(w.clans[0].us[0])]); expect(b - (await w.bal())).toBe(2 * upkeepOf({ fan: 2 }));
  });
  it('finans kategorileri: kaynaklar ayrışır, savaş ödülü görev gelirine karışmaz; eski istemci alanları durur', async () => {
    const w = await world([2]); const id = w.clans[0].id; const u = w.clans[0].us[0]; await w.svc.run(async () => { const c = (await w.svc.getPublic(id))!; await w.svc.creditPublic(c, 250, 'a', 'war:W1', 'Klan savaşı'); await w.svc.creditPublic(c, 500, 'b', 'wins:1', 'Günlük'); await w.svc.creditPublic(c, 9000, 'c', 'wkrew:1', 'Hafta'); await w.svc.debitPublic(c, 10, 'd', 'aihire:3', 'maaş'); await w.svc.debitPublic(c, 20, 'e', 'facility:fan', 't'); await w.svc.debitPublic(c, 30, 'f', 'facility:upkeep', 'b'); await w.svc.debitPublic(c, 40, 'g', 'stadium:repair', 'o'); });
    const q = async (f: string) => { const r: any = await w.svc.ledgerView(u, { filter: f }); return r.summary.in + r.summary.out; }; expect([await q('war'), await q('task'), await q('weekly'), await q('ai'), await q('facility'), await q('maint'), await q('expense')]).toEqual([250, 500, 9000, 10, 20, 70, 100]);
    const s: any = await w.svc.financeSummary(u); expect(s.cats.find((x: any) => x.cat === 'war').in).toBe(250); expect(s.categories.find((x: any) => x.source === 'task').in).toBe(9750); expect(((await w.svc.taskHistory(u)) as any).total).toBe(500);
  });
});
describe('V4.3.237 kazanç gösterimi', () => {
  beforeEach(() => { for (const k of Object.keys(mem)) delete mem[k]; PR.__reset(); });
  it('maç günü: gelir/gider/net ayrı; satış ve ödül maç gelirine karışmaz', () => {
    const r = classify([{ cat: 'tickets', amt: 100_408, key: 'tix:1' }, { cat: 'tv', amt: 75_000, key: 'tv:1:3' }, { cat: 'staff', amt: -50_000, key: 'staff:1:3' }, { cat: 'sales', amt: 9_000, note: 'sale' }, { cat: 'prizes', amt: 5_000, key: 'prz:national:e1:p1' }], 139_408, 0, []);
    expect(r.find((x) => x.src === 'match')).toMatchObject({ inc: 175_408, exp: 50_000, parts: { ticket: 100_408, tv: 75_000 } }); expect(r.find((x) => x.src === 'sale')!.inc).toBe(9_000); expect(r.find((x) => x.src === 'champion')!.inc).toBe(5_000);
  });
  it('kaynak eşleştirme: görev, yönetim, çevrimdışı; kendi penceresi olan ödül tekrar gösterilmez; yalnız gider kazanç sayılmaz', () => {
    expect(classify([], 500, 0, [{ src: 'task', g: 500, d: 0 }])).toEqual([{ src: 'task', inc: 500, exp: 0, d: 0 }]); expect(classify([], 700, 5, [{ src: 'admin', g: 700, d: 5 }])[0].src).toBe('admin'); expect(classify([], 500, 0, [{ src: 'shown', g: 500, d: 0 }])).toEqual([]); expect(classify([{ cat: 'transfers', amt: -900 }], -900, 0, [])).toEqual([]);
    expect(classify([{ cat: 'tv', amt: 900, key: 'tv:1:1' }, { cat: 'maint', amt: -100, key: 'run:1:1' }], 800, 0, [], { offline: true })).toEqual([{ src: 'offline', inc: 900, exp: 100, d: 0, parts: { tv: 900 } }]); expect(classify([], 1234, 0, [])[0].src).toBe('other');
  });
  it('gerçek kayıt: yükleme sırasında bekler, sırayla ve bir kez gösterilir; bakiyeye ikinci kez eklenmez', () => {
    vi.useFakeTimers(); (globalThis as any).window ||= globalThis; const s: any = G.newSave({ lang: 'tr', username: 'gk', guest: true, club: { name: 'T', short: 'T', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); useStore.getState().setSave(s); startGainWatch(); vi.setSystemTime(Date.now() + 5000); const id = s.createdAt;
    useStore.getState().mutate((x: any) => { C.book(x, { cat: 'sponsor', amt: 4_000, key: 'sp:a:1:1' }); }); useStore.getState().mutate((x: any) => { x.money += 1_000; hintGain('task', 1_000); }); useStore.getState().mutate((x: any) => { C.book(x, { cat: 'sales', amt: 7_000, note: 'sale' }); }); const m = useStore.getState().save!.money;
    expect(PR.usePresent.getState().cur).toBeNull(); expect(PR.gainList().map((x) => [x.src, x.inc])).toEqual([['offline', 4000], ['task', 1000], ['sale', 7000]]);
    PR.__reset(); PR.setOwner(id); /* kapanıp açıldı */ expect(PR.takeGain()!.src).toBe('offline'); PR.__reset(); PR.setOwner(id); expect(PR.gainList().map((x) => x.src)).toEqual(['task', 'sale']); expect(useStore.getState().save!.money).toBe(m); vi.useRealTimers();
  });
});
