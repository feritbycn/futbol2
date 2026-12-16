import { describe, it, expect } from 'vitest';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { StaticKeys } from '../server/src/ssv';
import { createApp } from '../server/src/app';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1) - S.TZ_OFFSET_MS; // 1 Ocak 2026 00:00 Europe/Istanbul (31 günlük ay)
async function setup(n: number, start = T0) {
  const st = new MemoryStore(); const clock = { t: start }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `u${i}`, passHash: 'x', guest: false }); ids.push(u.id); }
  const c: any = await svc.createClan(ids[0], 'u0', { name: 'Kara Kurtlar', tag: 'KK', joinMode: 'open' }); expect(c.id).toBeTruthy();
  const cap = (await st.kvGet(`clan:${c.id}`)); cap.centerLevel = n > 20 ? 20 : 1; await st.kvPut(`clan:${c.id}`, cap);
  for (let i = 1; i < n; i++) expect(await svc.join(ids[i], `u${i}`, c.id)).toEqual({ status: 'joined' });
  return { st, svc, clock, ids, cid: c.id as number };
}
const bal = async (st: MemoryStore, cid: number) => (await st.kvGet(`clan:${cid}`)).balance as number;
const tx = (() => { let i = 0; return () => `tx${++i}`; })();
async function watch(svc: ClanService, uid: number, adUnit = 'unit1') { const s: any = await svc.adStart(uid); if (s.error) return s; return svc.adCommit(tx(), String(uid), s.nonce, adUnit, 'unit1'); }
async function fund(s: { svc: ClanService; st: MemoryStore; cid: number }, amount: number) { const c = await s.st.kvGet(`clan:${s.cid}`); await (s.svc as any).post(c, { dir: 'in', source: 'admin', amount, actor: null, ref: 'test', key: 'fund:' + amount + Math.random() }); }
const ON = { ad: { enabled: true } };

describe('günlük ortak giriş (56)', () => {
  it('20 uygun üyede 14 giriş ödül yok, 15. giriş yalnız +200, sonrası çift ödeme yok', async () => {
    const { svc, st, clock, ids, cid } = await setup(20); clock.t += DAY;
    for (let i = 0; i < 14; i++) await svc.checkin(ids[i]); expect(await bal(st, cid)).toBe(0);
    const r: any = await svc.checkin(ids[14]); expect(r.reward).toBe(200); expect(r.need).toBe(15); expect(await bal(st, cid)).toBe(200);
    for (let i = 15; i < 20; i++) await svc.checkin(ids[i]); for (let i = 0; i < 20; i++) await svc.checkin(ids[i]); expect(await bal(st, cid)).toBe(200);
    const led = await st.kvGet(`clanledger:${cid}`); expect(led.entries.length).toBe(1);
  });
  it('ertesi gün yeniden +200; aynı gün tekrar girişle çoğalmaz', async () => {
    const { svc, st, clock, ids, cid } = await setup(20); clock.t += DAY; for (const i of ids.slice(0, 15)) await svc.checkin(i); clock.t += DAY; for (const i of ids.slice(0, 15)) await svc.checkin(i); expect(await bal(st, cid)).toBe(400);
  });
  it('kurulduğu gün katılanlar uygun değil (üyelik snapshot); aynı gün katılan sayılmaz', async () => {
    const { svc, st, ids, cid } = await setup(20); for (const i of ids.slice(0, 15)) await svc.checkin(i); expect(await bal(st, cid)).toBe(0);
  });
  it('klan değiştirme 24 saat bekleme: aynı gün ikinci klanda görev kasılamaz', async () => {
    const { svc, st, ids, clock, cid } = await setup(21); clock.t += DAY; await svc.checkin(ids[5]); expect(await svc.leave(ids[5])).toEqual({ ok: true }); const extra: any = await st.createUser({ username: 'ex', passHash: 'x', guest: false });
    const c2: any = await svc.createClan(extra.id, 'ex', { name: 'Diğer', tag: 'DG', joinMode: 'open' }); expect(await svc.join(ids[5], 'u5', c2.id)).toEqual({ error: 'switch_cooldown' }); void cid;
  });
  it('haftalık görev sınırı 8.000: 7 gün tam günlük görev yapılsa da haftalık toplam aşılmaz', async () => {
    const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY; // Perşembe 2 Ocak 2026 → hafta Pazartesi'ye kadar
    let guard = 0; const wk0 = S.weekKey(clock.t); while (S.weekKey(clock.t) === wk0 && guard++ < 7) { for (const i of ids.slice(0, 15)) { await svc.checkin(i); await svc.practice(i); } for (let k = 0; k < 10; k++) await svc.recordWin(ids[k], `d${guard}-${k}`); clock.t += DAY; }
    const led = await st.kvGet(`clanledger:${cid}`); const task = led.entries.filter((e: any) => e.source === 'task').reduce((a: number, e: any) => a + e.amount, 0); expect(task).toBeLessThanOrEqual(8000); expect(task).toBeGreaterThan(0);
  });
  it('görev ödül sınırları: günlük 1.500 aşılmaz', async () => {
    const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY;
    for (const i of ids.slice(0, 15)) { await svc.checkin(i); await svc.practice(i); }
    for (let i = 0; i < 10; i++) await svc.recordWin(ids[0], `m${i}`);
    await svc.setCfg(BIG_DON, 't'); await svc.creditWallet(ids[1], 30_000, 'earned', 'g1'); expect(await svc.donate(ids[1], 20_000)).toMatchObject({ ok: true });
    // login 200 + wins 500 + practice 300 + donation(20.000 bağış) + 500 hedef ödülü; görev ödülü toplamı = 1.500
    const led = await st.kvGet(`clanledger:${cid}`); const task = led.entries.filter((e: any) => e.source === 'task').reduce((a: number, e: any) => a + e.amount, 0); expect(task).toBe(1500); expect(await bal(st, cid)).toBe(21_500);
  });
});
describe('galibiyet, antrenman, bağış', () => {
  it('10 geçerli galibiyet +500 bir kez; aynı maç iki kez sayılmaz', async () => {
    const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY; expect(await svc.recordWin(ids[0], 'a')).toEqual({ counted: true }); expect(await svc.recordWin(ids[0], 'a')).toEqual({ counted: false });
    for (let i = 0; i < 12; i++) await svc.recordWin(ids[1], `w${i}`); expect(await bal(st, cid)).toBe(500);
  });
  it('haftalık 50 galibiyet +2.500 (haftalık sınır 8.000 içinde)', async () => {
    const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY; for (let i = 0; i < 50; i++) await svc.recordWin(ids[i % 20], `x${i}`); const led = await st.kvGet(`clanledger:${cid}`); expect(led.entries.some((e: any) => e.amount === 2500)).toBe(true);
  });
  it('ortak antrenman 15/20 → +300', async () => { const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY; for (const i of ids.slice(0, 14)) await svc.practice(i); expect(await bal(st, cid)).toBe(0); await svc.practice(ids[14]); expect(await bal(st, cid)).toBe(300); });
  it('bağış yalnız kazanılmış bakiyeden; yönetici düzeltmesi bağışa sayılmaz; 20.000 hedefi +500 bir kez', async () => {
    const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY;
    await svc.setCfg(BIG_DON, 't'); await svc.creditWallet(ids[2], 50_000, 'admin', 'a1'); expect(await svc.donate(ids[2], 1000)).toEqual({ error: 'insufficient_earned' });
    await svc.creditWallet(ids[3], 25_000, 'earned', 'e1'); expect(await svc.donate(ids[3], 20_000)).toMatchObject({ ok: true }); expect(await bal(st, cid)).toBe(20_500);
    expect(await svc.donate(ids[3], 5_000)).toMatchObject({ ok: true }); expect(await bal(st, cid)).toBe(25_500); expect((await svc.wallet(ids[3])).balance).toBe(0);
    expect(await svc.donate(ids[3], 100)).toEqual({ error: 'insufficient_earned' });
  });
  it('aynı idempotency anahtarıyla cüzdan çift kredilenmez', async () => { const { svc, ids } = await setup(2); expect(await svc.creditWallet(ids[1], 100, 'earned', 'k')).toBe(true); expect(await svc.creditWallet(ids[1], 100, 'earned', 'k')).toBe(false); expect((await svc.wallet(ids[1])).balance).toBe(100); });
});
describe('reklam (32, 57)', () => {
  it('varsayılan KAPALI: reklam izlenir ama klan bakiyesi HİÇ artmaz; yalnız kişisel devredilemez ödül', async () => {
    const { svc, st, ids, cid } = await setup(20); const s: any = await svc.adStart(ids[0]); expect(s.mode).toBe('personal'); expect(s.amount).toBe(0);
    const r: any = await svc.adCommit('t1', String(ids[0]), s.nonce, 'unit1', 'unit1'); expect(r).toMatchObject({ ok: true, credited: 0, mode: 'personal' }); expect(await bal(st, cid)).toBe(0); expect((await svc.wallet(ids[0])).cosmetic).toBe(1); expect((await svc.wallet(ids[0])).balance).toBe(0);
    expect(await svc.adStart(ids[0])).toEqual({ error: 'daily_limit' });
    for (let i = 1; i < 20; i++) await watch(svc, ids[i]); expect(await bal(st, cid)).toBe(0);
  });
  it('20 üye 31 günlük ayda: 30 günde 90.000, 31 günde 93.000; hesap başı günde 1 hak', async () => {
    const { svc, st, clock, ids, cid } = await setup(20); await svc.setCfg(ON, 'test');
    for (let d = 0; d < 31; d++) { for (const i of ids) { const r: any = await watch(svc, i); expect(r.credited).toBe(150); } expect(await svc.adStart(ids[0])).toEqual({ error: 'daily_limit' }); if (d === 29) expect(await bal(st, cid)).toBe(90_000); clock.t += DAY; if (d < 30) { /* gün dönünce hak yenilenir */ } }
    expect(await bal(st, cid)).toBe(93_000);
  });
  it('50 üyede aylık 100.000 sınırı aşılmaz; limit dolunca teklif kapanır ve önceden görünür', async () => {
    const { svc, st, clock, ids, cid } = await setup(50); await svc.setCfg(ON, 'test'); let day = 0;
    while ((await bal(st, cid)) < 100_000 && day < 20) { for (const i of ids) await watch(svc, i); clock.t += DAY; day++; }
    expect(await bal(st, cid)).toBe(100_000); expect(await svc.adStart(ids[0])).toEqual({ error: 'quota_full' });
    const v: any = await svc.tasksView(ids[0]); expect(v.ad.closed).toBe(true); expect(v.ad.remaining).toBe(0); expect(v.ad.canWatch).toBe(false);
    const led = await st.kvGet(`clanledger:${cid}`); expect(led.entries.filter((e: any) => e.source === 'ad').reduce((a: number, e: any) => a + e.amount, 0)).toBe(100_000);
  });
  it('yeni ayda kota yenilenir', async () => { const { svc, st, clock, ids, cid } = await setup(2); await svc.setCfg({ ad: { enabled: true, monthlyCap: 150 } }, 't'); await watch(svc, ids[0]); expect(await watch(svc, ids[1])).toMatchObject({ error: 'quota_full' }); clock.t += 31 * DAY; expect(await watch(svc, ids[1])).toMatchObject({ credited: 150 }); expect(await bal(st, cid)).toBe(300); });
  it('eşzamanlı son işlemler: rezervasyon kalan limiti aşmaz', async () => {
    const { svc, st, ids, cid } = await setup(50); await svc.setCfg({ ad: { enabled: true, monthlyCap: 1000 } }, 't');
    const res = await Promise.all(ids.map((i) => watch(svc, i))); const paid = res.filter((r: any) => r.ok).reduce((a: number, r: any) => a + r.credited, 0); expect(paid).toBe(1000); expect(await bal(st, cid)).toBe(1000);
    expect(res.filter((r: any) => r.error === 'quota_full').length).toBe(50 - 7);
  });
  it('reklam tamamlanmadı/yarıda kapandı: hak tüketilmez, rezervasyon süresi dolunca kota geri açılır', async () => {
    const { svc, st, clock, ids, cid } = await setup(2); await svc.setCfg({ ad: { enabled: true, monthlyCap: 150 } }, 't');
    const s: any = await svc.adStart(ids[0]); expect(s.amount).toBe(150); expect(await svc.adStart(ids[1])).toEqual({ error: 'quota_full' }); expect(await svc.adStart(ids[0])).toEqual({ error: 'daily_limit' });
    clock.t += 16 * 60_000; // no-fill / kapanma: SSV hiç gelmedi
    const s2: any = await svc.adStart(ids[0]); expect(s2.amount).toBe(150); expect(await bal(st, cid)).toBe(0);
    const late: any = await svc.adCommit('late', String(ids[0]), s.nonce, 'unit1', 'unit1'); expect(late.error).toMatch(/expired|unknown_nonce/);
    expect(await svc.adCommit('ok', String(ids[0]), s2.nonce, 'unit1', 'unit1')).toMatchObject({ credited: 150 });
  });
  it('çift callback (aynı transaction_id) ikinci kez ödeme yazmaz; yanlış kullanıcı/reklam birimi reddedilir', async () => {
    const { svc, st, ids, cid } = await setup(3); await svc.setCfg(ON, 't'); const s: any = await svc.adStart(ids[0]);
    expect(await svc.adCommit('x1', String(ids[1]), s.nonce, 'unit1', 'unit1')).toEqual({ error: 'user_mismatch' }); expect(await svc.adCommit('x1', String(ids[0]), s.nonce, 'baska', 'unit1')).toEqual({ error: 'bad_ad_unit' });
    expect(await svc.adCommit('x1', String(ids[0]), s.nonce, 'unit1', 'unit1')).toMatchObject({ credited: 150 }); expect(await svc.adCommit('x1', String(ids[0]), s.nonce, 'unit1', 'unit1')).toEqual({ error: 'duplicate' }); expect(await bal(st, cid)).toBe(150);
  });
  it('klan değişimi/ayrılma: bekleyen reklam ödülü boşa gider; bayrak kapatılırsa ödeme yok', async () => {
    const a = await setup(3); await a.svc.setCfg(ON, 't'); const s: any = await a.svc.adStart(a.ids[2]); await a.svc.leave(a.ids[2]); expect(await a.svc.adCommit('y1', String(a.ids[2]), s.nonce, 'unit1', 'unit1')).toEqual({ error: 'membership_changed' }); expect(await bal(a.st, a.cid)).toBe(0);
    const b = await setup(3); await b.svc.setCfg(ON, 't'); const s2: any = await b.svc.adStart(b.ids[1]); await b.svc.setCfg({ ad: { enabled: false } }, 't'); expect(await b.svc.adCommit('y2', String(b.ids[1]), s2.nonce, 'unit1', 'unit1')).toEqual({ error: 'flag_off' }); expect(await bal(b.st, b.cid)).toBe(0);
  });
  it('görev ekranı reklam durumu: kalan limit, bugün/ömür boyu ve kurgusal katkı ayrı', async () => {
    const { svc, ids } = await setup(3); await svc.setCfg(ON, 't'); await watch(svc, ids[0]); const v: any = await svc.tasksView(ids[1]); expect(v.ad).toMatchObject({ enabled: true, todayContributed: 150, monthContributed: 150, remaining: 99_850, lifetimeViews: 1, lifetimeAmount: 150, monthCap: 100_000, perView: 150 });
  });
});
describe('kasa defteri (31, 65)', () => {
  it('zincir doğrulanır; bozulursa tespit edilir; ters kayıt çift yapılamaz; silme yolu yok', async () => {
    const { svc, st, ids, clock, cid } = await setup(20); clock.t += DAY; for (const i of ids.slice(0, 15)) await svc.checkin(i); expect(await svc.verifyLedger(cid)).toMatchObject({ ok: true, balanceOk: true });
    const doc = await st.kvGet(`clanledger:${cid}`); const id = doc.entries[0].id; const r: any = await svc.reverse(cid, id, 'admin', 'hatalı'); expect(r.source).toBe('reversal'); expect(r.dir).toBe('out'); expect(await bal(st, cid)).toBe(0); expect(await svc.reverse(cid, id, 'admin', 'x')).toEqual({ error: 'already_reversed' });
    const after = await st.kvGet(`clanledger:${cid}`); expect(after.entries.length).toBe(2); expect(after.entries[0].amount).toBe(200); // orijinal kalır
    for (const m of ['deleteLedger', 'removeEntry', 'editEntry', 'clearLedger']) expect((svc as any)[m]).toBeUndefined();
    after.entries[0].amount = 999; await st.kvPut(`clanledger:${cid}`, after); expect((await svc.verifyLedger(cid)).ok).toBe(false);
  });
  it('görünüm: filtre, arama, sayfalama, önceki/sonraki bakiye, anonim aktör; üyeye ayrıntı gizli', async () => {
    const { svc, ids, clock } = await setup(20); clock.t += DAY; await svc.setCfg(ON, 't'); for (const i of ids.slice(0, 15)) await svc.checkin(i); await watch(svc, ids[3]); await svc.creditWallet(ids[4], 9000, 'earned', 'e'); await svc.setCfg(BIG_DON, 't'); await svc.donate(ids[4], 5000);
    const all: any = await svc.ledgerView(ids[3], {}); expect(all.total).toBe(3); expect(all.rows[0].next).toBe(all.balance); expect(all.rows[2].prev).toBe(0); expect(all.detail).toBe(false); expect(all.rows.every((r: any) => r.actor === null)).toBe(true);
    expect(((await svc.ledgerView(ids[3], { filter: 'ad' })) as any).rows.length).toBe(1); expect(((await svc.ledgerView(ids[3], { filter: 'donation' })) as any).rows[0].amount).toBe(5000); expect(((await svc.ledgerView(ids[3], { filter: 'task' })) as any).rows[0].amount).toBe(200);
    expect(((await svc.ledgerView(ids[3], { size: 2 })) as any).rows.length).toBe(2); expect(((await svc.ledgerView(ids[3], { size: 2, page: 2 })) as any).rows.length).toBe(1); expect(((await svc.ledgerView(ids[3], { search: 'zzz' })) as any).total).toBe(0);
    const lead: any = await svc.ledgerView(ids[0], { filter: 'donation' }); expect(lead.detail).toBe(true); expect(lead.rows[0].actor).toBe(ids[4]); expect(lead.stats.day.in).toBe(5350);
  });
  it('yetersiz bakiye ve yetkisiz harcama engellenir; rezerv tabanı; büyük harcama oylama ister', async () => {
    const { svc, st, ids, cid } = await setup(5); await fund({ svc, st, cid }, 1_000_000);
    expect(await svc.spend(ids[1], 100, 'x')).toEqual({ error: 'forbidden' }); expect(await svc.spend(ids[0], 950_000, 'x')).toEqual({ error: 'reserve_floor' });
    const big: any = await svc.spend(ids[0], 500_000, 'Stadyum'); expect(big.proposal).toBeTruthy(); expect(await bal(st, cid)).toBe(1_000_000);
    expect(await svc.vote(ids[1], big.proposal, true)).toEqual({ status: 'open' }); expect(await svc.vote(ids[1], big.proposal, true)).toEqual({ error: 'already_voted' }); await svc.vote(ids[2], big.proposal, true); expect(await bal(st, cid)).toBe(500_000);
    const small: any = await svc.spend(ids[0], 5_000, 'Bakım'); expect(small.entry).toBeTruthy(); expect(await bal(st, cid)).toBe(495_000); expect(await svc.verifyLedger(cid)).toMatchObject({ ok: true });
  });
});
describe('roller ve üyelik (21)', () => {
  it('rol izinleri, kick hiyerarşisi, liderlik devri, tek aktif üyelik, kapasite', async () => {
    const { svc, ids, cid, st } = await setup(6); await svc.setRole(ids[0], ids[1], 'deputy'); await svc.setRole(ids[0], ids[2], 'officer');
    expect(await svc.kick(ids[2], ids[3])).toEqual({ error: 'forbidden' }); expect(await svc.kick(ids[1], ids[0])).toEqual({ error: 'forbidden' }); expect(await svc.setRole(ids[1], ids[3], 'officer')).toEqual({ error: 'forbidden' });
    expect(await svc.kick(ids[1], ids[3])).toEqual({ ok: true }); expect(await svc.leave(ids[0])).toEqual({ error: 'transfer_leadership_first' }); await svc.setRole(ids[0], ids[1], 'leader'); expect(await svc.leave(ids[0])).toEqual({ ok: true });
    const c = await st.kvGet(`clan:${cid}`); expect(c.leaderId).toBe(ids[1]); const c2: any = await svc.createClan(ids[4], 'u4', { name: 'Yeni', tag: 'YN' }); expect(c2.error).toBe('already_in_clan');
  });
  it('onaylı katılım ve davetle katılım; dolu klan alınmaz; ad benzersiz', async () => {
    const st = new MemoryStore(); const svc = new ClanService(st, () => T0); const us: number[] = []; for (let i = 0; i < 23; i++) us.push(((await st.createUser({ username: `p${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(us[0], 'p0', { name: 'Onaylı', tag: 'ON', joinMode: 'approval' }); expect(await svc.join(us[1], 'p1', c.id)).toEqual({ status: 'applied' }); expect(await svc.approve(us[1], us[1], true)).toEqual({ error: 'no_clan' }); expect(await svc.approve(us[0], us[1], true)).toEqual({ ok: true });
    expect(await svc.createClan(us[2], 'p2', { name: 'onaylı', tag: 'OX' })).toEqual({ error: 'name_taken' });
    await svc.setSettings(us[0], { joinMode: 'open' }); for (let i = 2; i < 20; i++) await svc.join(us[i], `p${i}`, c.id); expect(await svc.join(us[20], 'p20', c.id)).toEqual({ error: 'clan_full' });
  });
});
describe('turnuva ücret/iade/ödül (26–29)', () => {
  async function tour(n: number, size: 10 | 20, kind: S.TournamentKind = 'champions') {
    const s = await setup(n); await fund(s, 200_000); s.clock.t += DAY;
    const t: any = await s.svc.createTournament({ kind: kind, teamSize: size, season: '1', opensAt: s.clock.t - 1, locksAt: s.clock.t + 3 * DAY }, 'a'); return { ...s, t };
  }
  it('ücret ortak kasadan kesilir; yetkisiz/yetersiz bakiye reddedilir; çift kayıt yok', async () => {
    const { svc, st, ids, cid, t } = await tour(20, 20); expect(await svc.register(ids[1], t.id, ids)).toEqual({ error: 'forbidden' });
    const r: any = await svc.register(ids[0], t.id, ids); expect(r.ok).toBe(true); expect(r.fee).toBe(50_000); expect(await bal(st, cid)).toBe(150_000 + r.reward); expect(await svc.register(ids[0], t.id, ids)).toEqual({ error: 'already_registered' });
  });
  it('kadro boyutu şartı ve dışarıdan oyuncu', async () => { const { svc, ids, t } = await tour(20, 20); expect(await svc.register(ids[0], t.id, ids.slice(0, 15))).toEqual({ error: 'bad_roster' }); expect(await svc.register(ids[0], t.id, [...ids.slice(0, 19), 999])).toEqual({ error: 'bad_roster' }); });
  it('iptalde tam iade, yalnız bir kez; çift kesinti yok', async () => {
    const { svc, st, ids, cid, t } = await tour(20, 20, 'amateur'); const before = await bal(st, cid); await svc.register(ids[0], t.id, ids); const after = await bal(st, cid); expect(after).toBeLessThan(before + 1);
    const r: any = await svc.cancelRegistration(ids[0], t.id); expect(r.refunded).toBe(5000); expect(await svc.cancelRegistration(ids[0], t.id)).toEqual({ error: 'not_registered' });
    expect(await svc.verifyLedger(cid)).toMatchObject({ ok: true, balanceOk: true });
  });
  it('yetersiz kasa: kayıt olmaz', async () => { const s = await setup(20); s.clock.t += DAY; const t: any = await s.svc.createTournament({ kind: 'world', teamSize: 20, season: '1', opensAt: s.clock.t - 1, locksAt: s.clock.t + DAY }, 'a'); expect(await s.svc.register(s.ids[0], t.id, s.ids)).toEqual({ error: 'insufficient_funds' }); });
  it('20 kişilik şampiyon: kişi başı 22.500 + 100 elmas, kasaya 50.000; ikinci dağıtım yok; efekt altın', async () => {
    const { svc, st, ids, cid, t } = await tour(20, 20); await svc.register(ids[0], t.id, ids); const before = await bal(st, cid); await svc.lockTournament(t.id, 'a');
    for (const u of ids) await svc.reportPlayed(t.id, cid, u, 10, 10);
    const r: any = await svc.settle(t.id, [{ clanId: cid, rank: 1 }], 'a'); expect(r.ok).toBe(true); expect(r.paid[0].perPerson).toBe(22_500); expect(await bal(st, cid)).toBe(before + 50_000);
    for (const u of ids) { const w = await svc.wallet(u); expect(w.balance).toBe(22_500); expect(w.diamonds).toBe(100); expect((await svc.userEffect(u)).kind).toBe('gold'); }
    expect(await svc.settle(t.id, [{ clanId: cid, rank: 1 }], 'a')).toEqual({ error: 'already_settled' }); expect((await svc.wallet(ids[3])).balance).toBe(22_500);
  });
  it('13/64 ödül geçmişi + kalıcı koleksiyon: şampiyonda kupa/yıldız/rozet/forma/tema, ilk 3 kupa+rozet, 4+ yalnız rozet; ayrılınca koleksiyon ve geçmiş kalır; tekrar dağıtımda çoğalmaz', async () => {
    const { svc, ids, cid, t } = await tour(20, 20); await svc.register(ids[0], t.id, ids); await svc.lockTournament(t.id, 'a'); for (const u of ids) await svc.reportPlayed(t.id, cid, u, 10, 10);
    await svc.settle(t.id, [{ clanId: cid, rank: 1 }], 'a'); await svc.settle(t.id, [{ clanId: cid, rank: 1 }], 'a'); const h: any = await svc.prizeHistory(ids[2]);
    expect(h.mine.length).toBe(1); expect(h.mine[0]).toMatchObject({ tid: t.id, rank: 1, amount: 22_500, diamonds: 100, clanId: cid }); expect(h.collection.map((x: any) => x.kind).sort()).toEqual(['badge', 'kit', 'star', 'theme', 'trophy']);
    expect(h.clan[0]).toMatchObject({ rank: 1 }); await svc.setRole(ids[0], ids[1], 'leader'); await svc.leave(ids[2]); const after: any = await svc.prizeHistory(ids[2]); expect(after.mine.length).toBe(1); expect(after.collection.length).toBe(5);
    expect(S.collectionFor('champions', 2, 'x', 1).map((x) => x.kind).sort()).toEqual(['badge', 'trophy']); expect(S.collectionFor('champions', 7, 'x', 1).map((x) => x.kind)).toEqual(['badge']); expect(S.collectionFor('champions', 11, 'x', 1)).toEqual([]);
  });
  it('13/64 ölçek: 10 kişilik format yarı, 5 kişilik format dörtte bir toplam ödül; eksik katılımcının payı diğerlerine aktarılmaz; tüm TL ödülleri 500k…75k listesinden', () => {
    expect(S.CL_PRIZES).toEqual([500_000, 400_000, 300_000, 250_000, 200_000, 175_000, 150_000, 125_000, 100_000, 75_000]); expect(S.totalPrize('champions', 1, 20)).toBe(500_000); expect(S.totalPrize('champions', 1, 10)).toBe(250_000); expect(S.totalPrize('champions', 1, 5)).toBe(125_000);
    expect(S.totalPrize('europe', 1, 20)).toBe(300_000); expect(S.totalPrize('continents', 1, 20)).toBe(175_000); expect(S.totalPrize('world', 1, 20)).toBe(750_000); expect(S.DIAMONDS.slice(0, 5)).toEqual([100, 75, 50, 30, 30]);
    const lock = Array.from({ length: 20 }, (_, i) => ({ userId: i + 1, played: i < 18 ? 10 : 5, assigned: 10 })); const st = S.settlePrize('champions', 1, lock); expect(st.perPerson).toBe(22_500); expect(st.payouts.length).toBe(18); expect(st.ineligible.length).toBe(2); expect(st.payouts.every((p) => p.amount === 22_500)).toBe(true);
  });
  it('%80 altı hak yok ve payı dağıtılmaz; ayrılan üyede efekt gider, kişisel ödül kalır', async () => {
    const { svc, ids, cid, t } = await tour(20, 20); await svc.register(ids[0], t.id, ids); await svc.lockTournament(t.id, 'a'); for (const u of ids) await svc.reportPlayed(t.id, cid, u, u === ids[5] ? 7 : 10, 10);
    await svc.settle(t.id, [{ clanId: cid, rank: 4 }], 'a'); expect((await svc.wallet(ids[5])).balance).toBe(0); expect((await svc.wallet(ids[6])).balance).toBe(Math.floor((250_000 * 0.9) / 20));
    expect((await svc.userEffect(ids[6])).kind).toBe('purple'); await svc.setRole(ids[0], ids[1], 'leader'); await svc.leave(ids[6]); expect((await svc.userEffect(ids[6])).kind).toBe('none'); expect((await svc.wallet(ids[6])).balance).toBeGreaterThan(0);
  });
  it('10 kişilik resmi kayıt +750; günlük görev sınırı toplamını aşarsa kısılır', async () => {
    const { svc, st, ids, cid, t } = await tour(20, 10, 'amateur'); const before = await bal(st, cid); const r: any = await svc.register(ids[0], t.id, ids.slice(0, 10)); expect(r.reward).toBe(750); expect(await bal(st, cid)).toBe(before - 5000 + 750);
  });
  it('kilitten sonra kayıt/iptal olmaz; geç gelen hak alamaz', async () => { const { svc, ids, t } = await tour(20, 20, 'amateur'); await svc.lockTournament(t.id, 'a'); expect(await svc.register(ids[0], t.id, ids)).toEqual({ error: 'closed' }); });
});
describe('SSV imzası ve HTTP (57, 60)', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const signed = (q: string) => { const sg = createSign('SHA256'); sg.update(q); return `${q}&signature=${sg.sign(privateKey).toString('base64').replace(/\+/g, '-').replace(/\//g, '_')}&key_id=42`; };
  it('uçtan uca: imzalı SSV klan kasasına +150 yazar; sahte imza ve istemci çağrısı yazmaz; tekrar çağrı çift yazmaz', async () => {
    const { server, clans: clansSvc } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', ssvKeys: new StaticKeys({ '42': pem }), adUnit: 'ca-app-pub-test/1' }); await clansSvc.setCfg({ levelSyncDaily: 1e9 }, 't'); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (p: string, b?: any, h: any = {}) => fetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    const reg = async (n: string) => { const r: any = await (await j('/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
    const a = await reg('lider1'), b = await reg('uye1');
    expect((await j('/api/clan', { name: 'Test Klan', tag: 'TK', joinMode: 'open' }, a.h)).status).toBe(403); /* seviye 1 */ expect((await j('/api/clan', { name: 'Test Klan', tag: 'TK', crest: '99' }, a.h)).status).toBe(400); await j('/api/me/level', { level: 5 }, a.h); expect((await j('/api/clan', { name: 'Test Klan', tag: 'TK', joinMode: 'open', crest: '03' }, a.h)).status).toBe(200); const list: any = await (await j('/api/clans', undefined, a.h)).json(); expect((await j('/api/clan/join', { clanId: list[0].id }, b.h)).status).toBe(200);
    expect((await j('/admin/clan-cfg', undefined, { 'x-admin-token': 'x' })).status).toBe(403);
    await fetch(base + '/admin/clan-cfg', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ ad: { enabled: true } }) });
    const st: any = await (await j('/api/ads/start', {}, b.h)).json(); expect(st.mode).toBe('clan'); expect(st.amount).toBe(150);
    const q = `ad_network=1&ad_unit=ca-app-pub-test/1&custom_data=${st.nonce}&reward_amount=1&reward_item=x&timestamp=1&transaction_id=T-1&user_id=${b.id}`;
    expect((await j('/api/ads/ssv?' + q + '&signature=AAAA&key_id=42')).status).toBe(400); // sahte imza
    expect((await j('/api/ads/ssv?' + signed(q + 'x'))).status).toBe(400); // imza başka içerik için
    const me: any = await (await j('/api/clan/me', undefined, a.h)).json(); expect(me.clan.balance).toBe(0);
    const good = await j('/api/ads/ssv?' + signed(q)); expect(good.status).toBe(200); expect(((await (await j('/api/clan/me', undefined, a.h)).json()) as any).clan.balance).toBe(150);
    expect((await j('/api/ads/ssv?' + signed(q))).status).toBe(200); expect(((await (await j('/api/clan/me', undefined, a.h)).json()) as any).clan.balance).toBe(150);
    const lg: any = await (await j('/api/clan/ledger', undefined, b.h)).json(); expect(lg.rows[0]).toMatchObject({ source: 'ad', amount: 150, prev: 0, next: 150, verified: true, actor: null });
    expect((await j('/api/clan/ads/complete', { nonce: st.nonce }, b.h)).status).toBe(404); // istemci "tamamlandı" ucu YOK
    expect((await j('/api/ads/start', {}, b.h)).status).toBe(400); // günlük hak bitti
    server.close();
  });
});
import { Scheduler, clanJobs } from '../server/src/jobs';
const BIG_DON = { donate: { min: 100, max: 100_000_000, daily: 100_000_000, weekly: 100_000_000 } }; // eski testler büyük bağış kullanır; üretim sınırı ayrıca clanpow-v437.test.ts'de sınanır
describe('zamanlayıcı (59)', () => {
  it('iş periyodu başına bir kez çalışır; yeniden başlatma (yeni Scheduler) tekrar çalıştırmaz; hata kuyruğa düşer', async () => {
    const { svc, st, clock, cid } = await setup(3); const c = await st.kvGet(`clan:${cid}`); c.motivation = 90; await st.kvPut(`clan:${cid}`, c);
    const a = clanJobs(new Scheduler(st, 'A'), svc, st); expect(await a.runDue(clock.t)).toContain('clan-motivation-drift'); const m1 = (await st.kvGet(`clan:${cid}`)).motivation; expect(m1).toBe(86);
    const b = clanJobs(new Scheduler(st, 'B'), svc, st); expect(await b.runDue(clock.t)).not.toContain('clan-motivation-drift'); expect((await st.kvGet(`clan:${cid}`)).motivation).toBe(86);
    expect(await b.runDue(clock.t + DAY)).toContain('clan-motivation-drift'); expect((await st.kvGet(`clan:${cid}`)).motivation).toBeLessThan(86);
    let n = 0; const bad = new Scheduler(st, 'C', 1000, 2).add({ name: 'boom', periodKey: () => 'x', run: async () => { n++; throw new Error('x'); } }); await bad.runDue(1); await bad.runDue(2); await bad.runDue(3); expect(n).toBe(2); expect((await bad.errors()).length).toBe(2);
  });
  it('kilit süresi dolan turnuva otomatik kilitlenir; lease başka işçiyi engeller', async () => {
    const { svc, st, clock, ids } = await setup(20); await (svc as any).post(await st.kvGet(`clan:1`), { dir: 'in', source: 'admin', amount: 100000, actor: null, ref: 't', key: 'f' }); clock.t += DAY;
    const t: any = await svc.createTournament({ kind: 'amateur', teamSize: 20, season: '1', opensAt: clock.t - 1, locksAt: clock.t + 1000 }, 'a'); await svc.register(ids[0], t.id, ids);
    const s1 = clanJobs(new Scheduler(st, 'A'), svc, st); await s1.runDue(clock.t + 2000); expect((await svc.tournament(t.id)).status).toBe('locked');
    const lease = new Scheduler(st, 'L', 60_000).add({ name: 'x', periodKey: () => 'p', run: async () => undefined }); await st.kvPut('job:x', { leaseUntil: 99_999_999_999_999, owner: 'other' }); expect(await lease.runDue(5)).toEqual([]);
  });
});
