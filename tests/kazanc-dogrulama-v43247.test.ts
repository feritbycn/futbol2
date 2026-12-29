// V4.3.247 — akıllı kazanç doğrulama: gerçek oyun koduyla üretilen defter, gerçek sunucu mantığı
import { describe, expect, it } from 'vitest';
import * as S from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { STEPS, COMPLETE_BONUS } from '../web-app/src/game/guide';
import { rewardAt } from '../web-app/src/game/seasonPass';
import { MemoryStore } from '../server/src/store';
import { PlayerOps } from '../server/src/adminOps';
import { Earnings } from '../server/src/earnings';
import { creditVerified, debitTrust, getTrust, initVerifiedClub, spendableGold } from '../server/src/trust';

const T0 = Date.UTC(2026, 11, 29, 9); const START = S.DEFAULT_ECONOMY.startBudget;
async function mk(o: { store?: MemoryStore; clock?: { t: number }; created?: number } = {}) {
  const st = o.store || new MemoryStore(); const clock = o.clock || { t: T0 }; const u: any = await st.createUser({ username: 'k' + Math.random().toString(36).slice(2, 7), passHash: 'x', guest: false }); const uid = u.id as number; await st.saveClub({ userId: uid } as any); await initVerifiedClub(st, uid); const feed: string[] = [], audit: any[] = []; const boot = () => { const ops = new PlayerOps(st, () => clock.t); ops.earn = new Earnings(st, () => clock.t, { audit: (e) => audit.push(e), alert: (x) => feed.push(x), suspect: (a, d, x) => ops.addSuspect({ uid: a, kind: 'earn_review', detail: d, delta: x }), settle: (a, c) => ops.settleSuspects(a, c), createdAt: async () => T0 - (o.created ?? 86_400_000), adGold: async () => 5000 }); return ops; };
  const s: any = G.newSave({ lang: 'tr', username: 'k', guest: true, club: { leagueId: 'M-TR-1', name: 'Deneme FK', short: 'DFK', country: 'TR', gender: 'M', colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); C.ensureEco(s);
  const w = { st, clock, uid, s, feed, audit, ops: boot(), boot }; return { ...w, up: async (sv: any = s, ops = w.ops) => { await ops.backup(uid, JSON.stringify(sv)); await ops.sync(uid, undefined, { money: sv.money }); return (await getTrust(st, uid))!; }, play: (n = 1) => { for (let i = 0; i < n; i++) { const f = G.myFixture(s)!; G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); } }, list: (f: any = {}) => w.ops.earn!.list(uid, { limit: 200, ...f }), holds: async () => (await w.ops.earn!.holds(uid)) };
}
const champ = (w: any, claim?: number) => { const s = w.s, r = s.season, n = 38; s.finHist = [{ season: r, rank: 1, champion: true, played: n, won: 30, drawn: 4, lost: 4 }]; const prize = S.leaguePrizeBy(1, 1, 20); C.book(s, { cat: 'prizes', amt: claim ?? prize, key: `prize:${r}`, note: 'league' } as any); return prize; };

describe('kaynağa göre otomatik onay', () => {
  it('normal maç geliri: her satır otomatik doğrulanır, hepsi harcanabilir, şüpheli kaydı açılmaz', async () => {
    const w = await mk(); await w.up(); w.play(); w.clock.t += 1800_000; const t = await w.up(); expect(t.money).toBe(w.s.money); expect(t.quar).toBe(0); expect(await w.holds()).toEqual([]); const l = await w.list({ src: 'match' }); expect(l.total).toBeGreaterThan(2); expect(l.items.every((x) => x.st === 'auto' && x.ok === x.amt && x.id.startsWith(`E${w.uid}-`))).toBe(true); expect((await w.ops.suspects({ uid: w.uid })).length).toBe(0);
  });
  it('tam sezon (gerçek motor + sezon sonu ödülleri) elle onay istemeden geçer', async () => {
    const w = await mk(); await w.up(); while (!G.seasonOver(w.s)) { w.play(); w.clock.t += 1800_000; await w.up(); } const sum = G.endSeason(w.s); G.startNextSeason(w.s, sum); w.clock.t += 1800_000; const t = await w.up(); expect(t.money).toBe(w.s.money); expect(await w.holds()).toEqual([]); expect((await w.list()).items.some((x) => x.ref === 'prize:1' && x.amt === sum.prize && x.exp === sum.prize && x.x === 'E')).toBe(true);
  }, 120_000);
  it('milyonluk doğrulanmış şampiyonluk (yönetim ayarından) genel limite takılmaz', async () => {
    const w = await mk(); await w.st.kvPut('eco:cfg', { balance: { prize: { first: [9_000_000, 330_000, 150_000, 70_000], floorFrac: 0.12, curve: 1.15 } } }); try { await w.ops.earn!.setCfg({ lvl: [{ max: 999, day: 1000 }] }, 'k'); await w.up(); for (let i = 0; i < 25; i++) { w.play(); w.clock.t += 1800_000; await w.up(); } S.setBalance({ prize: { first: [9_000_000, 330_000, 150_000, 70_000], floorFrac: 0.12, curve: 1.15 } } as any); const p = champ(w); expect(p).toBe(9_000_000); const t = await w.up(); expect(t.quar).toBe(0); expect((await w.list({ src: 'champion' })).items[0]).toMatchObject({ st: 'auto', amt: 9_000_000, exp: 9_000_000, bad: 0 }); } finally { S.setBalance(null); }
  }, 60_000);
});
describe('kısmi karantina', () => {
  it('750.000 ödül için 900.000 bildirilirse yalnız 150.000 karantinaya gider', async () => {
    const w = await mk(); await w.up(); for (let i = 0; i < 25; i++) { w.play(); w.clock.t += 1800_000; await w.up(); } const before = await spendableGold(w.st, w.uid); expect(champ(w, 900_000)).toBe(750_000); const t = await w.up(); expect(t.money).toBe(before + 750_000); expect(t.quar).toBe(150_000);
    expect((await w.holds())[0]).toMatchObject({ st: 'partial', amt: 900_000, exp: 750_000, ok: 750_000, bad: 150_000 }); expect(w.feed).toHaveLength(1); expect((await w.ops.suspects({ uid: w.uid, status: 'open' })).map((x) => x.kind)).toEqual(['earn_review']);
    // yerel harcama şüpheli parayı temizlemez; normal gelir çalışmaya devam eder
    C.book(w.s, { cat: 'transfers', amt: -200_000 } as any); expect((await w.up()).money).toBe(before + 550_000); w.play(); w.clock.t += 1800_000; const t2 = await w.up(); expect(t2.quar).toBe(150_000); expect(t2.money).toBe(w.s.money - 150_000);
  }, 60_000);
  it('maç oynanmadan şampiyonluk ödülü ve tutarsız sezon raporu reddedilir', async () => { const w = await mk(); await w.up(); champ(w); const t = await w.up(); expect(t.money).toBe(START); expect((await w.holds())[0].why).toContain('maçları sunucudaki'); });
  it('kaynağı belirsiz küçük ve büyük kazanç harcanamaz; küçük olan yöneticiyi rahatsız etmez', async () => {
    const w = await mk(); await w.up(); w.s.money += 500; let t = await w.up(); expect([t.money, t.quar]).toEqual([START, 500]); expect(w.feed).toHaveLength(0); w.s.money += 40_000_000; t = await w.up(); expect([t.money, t.quar]).toEqual([START, 40_000_500]); expect(w.feed).toHaveLength(1); const h = await w.holds(); expect(h).toHaveLength(1); expect(h[0]).toMatchObject({ src: 'unknown', bad: 40_000_500, st: 'review' });
    C.book(w.s, { cat: 'prizes', amt: 77_777, key: 'uydurma:1', note: 'league' } as any); await w.up(); expect((await w.holds()).find((x) => x.ref === 'uydurma:1')).toMatchObject({ ok: 0, st: 'review' }); expect(await spendableGold(w.st, w.uid)).toBe(START);
  });
  it('oynanmamış kupanın ödülü (tutarı doğru olsa bile) ve sahte milli takım ödülü onaylanmaz', async () => {
    const w = await mk(); await w.up(); for (const [k, a] of [['prz:world:world:1:p1', 500_000], ['prz:champions:champions:1:win:champions:1:G1:0:0', 5000], ['nt:1', 1500]] as const) C.book(w.s, { cat: 'prizes', amt: a, key: k } as any); w.s.cups ||= { rights: [], eds: [], archive: [] }; w.s.cups.archive.push({ id: 'europe:1', cup: 'europe', season: 1, place: 'champion' }); C.book(w.s, { cat: 'prizes', amt: 200_000, key: 'prz:europe:europe:1:p1' } as any); await w.up(); expect(await spendableGold(w.st, w.uid)).toBe(START); expect((await w.holds()).filter((x) => x.ok === 0)).toHaveLength(4);
  });
  it('şişirilmiş maç satırları: imkânsız seyirci geçersiz, fazla yayın geliri kısmi', async () => { const w = await mk(); await w.up(); C.book(w.s, { cat: 'tickets', amt: 5_000_000, key: 'tix:sahte', note: '9999999' } as any); C.book(w.s, { cat: 'tv', amt: 1_000_000, key: 'tv:1:1' } as any); await w.up(); const h = await w.holds(); expect(h.find((x) => x.ref === 'tix:sahte')!.st).toBe('invalid'); expect(h.find((x) => x.ref === 'tv:1:1')).toMatchObject({ st: 'partial' }); expect(await spendableGold(w.st, w.uid)).toBeLessThan(START + 10_000); });
});
describe('çevrimdışı, tekrar, eşzamanlılık', () => {
  it('çevrimdışı birikmiş 10 maç satır satır doğrulanır; sıklık denetimi gerçek süreye göredir', async () => {
    const w = await mk(); w.s.managerLevel = 20; await w.up(); w.play(10); w.clock.t += 8 * 3600_000; const t = await w.up(); expect(t.quar).toBe(0); expect((await w.list({ src: 'match' })).items.filter((x) => x.off).length).toBeGreaterThanOrEqual(5);
    await w.ops.earn!.setCfg({ perHour: 1 }, 'k'); await w.st.kvUpdate<any>(`earnst:${w.uid}`, (c) => ({ ...c, budget: 0 })); w.play(5); w.clock.t += 60_000; expect((await w.up()).quar).toBeGreaterThan(0); expect((await w.holds())[0].why).toContain('olağan dışı');
  }, 60_000);
  it('aynı ödül ikinci kez: tekrar yükleme, ikinci cihaz ve anahtarı silinmiş defter kredi üretmez', async () => {
    const w = await mk(); await w.up(); w.play(); w.clock.t += 1800_000; const a = JSON.parse(JSON.stringify(w.s)); const t = await w.up(); await Promise.all([w.up(a), w.up(a), w.up()]); expect((await getTrust(w.st, w.uid))!.money).toBe(t.money);
    const row = w.s.eco.ledger.find((r: any) => r.key?.startsWith('tv:')); w.s.eco.ledger.push({ ...row, id: w.s.eco.nextLedger++ }); w.s.money += row.amt; const t2 = await w.up(); expect(t2.money).toBe(t.money); expect((await w.holds())[0]).toMatchObject({ st: 'dup', bad: row.amt });
  });
  it('yedeğe dönüş: yeniden kazanılan ödül geri gelir; Pazar\'da harcanıp yedeğe dönülerek ödül ikinci kez paraya çevrilemez', async () => {
    const w = await mk(); await w.up(); w.play(); w.clock.t += 1800_000; await w.up(); const back = JSON.parse(JSON.stringify(w.s)); w.play(); w.clock.t += 1800_000; const full = (await w.up()).money; await w.up(back); expect((await getTrust(w.st, w.uid))!.money).toBe(back.money); await w.up(); expect((await getTrust(w.st, w.uid))!.money).toBe(full);
    const gain = full - back.money; expect(gain).toBeGreaterThan(0); await debitTrust(w.st, w.uid, gain); await w.up(back); await w.up(); expect((await getTrust(w.st, w.uid))!.money).toBeLessThanOrEqual(back.money); expect((await w.holds()).some((x) => x.st === 'dup')).toBe(true);
  });
  it('Pazar harcaması ile doğrulama aynı anda: harcanan para geri gelmez', async () => { const w = await mk(); await w.up(); w.play(); w.clock.t += 1800_000; await Promise.all([w.up(), debitTrust(w.st, w.uid, 100_000)]); const t = (await getTrust(w.st, w.uid))!; expect(t.money).toBeLessThanOrEqual(w.s.money); w.s.money -= 100_000; C.note(w.s, { cat: 'transfers', amt: -100_000, key: 'gm:x', note: 'global-market' } as any); expect((await w.up()).money).toBe(w.s.money); });
  it('sunucu yeniden başlayınca kayıtlar ve mükerrer koruması sürer', async () => { const w = await mk(); await w.up(); w.play(); w.clock.t += 1800_000; const t = await w.up(); const n = (await w.list()).total; const o2 = w.boot(); expect((await w.up(w.s, o2)).money).toBe(t.money); expect((await o2.earn!.list(w.uid)).total).toBe(n); });
});
describe('sunucu kaydıyla eşleşen kazançlar', () => {
  it('reklam: sunucuda doğrulanmış kayıt yoksa geçersiz, varsa otomatik onay', async () => { const w = await mk(); await w.up(); C.book(w.s, { cat: 'other', amt: 5000, key: 'earn:gold-1', note: 'starter' } as any); C.book(w.s, { cat: 'other', amt: 5000, key: 'earn:gold-2', note: 'starter' } as any); await w.st.kvPut(`disc:${w.uid}`, { log: [{ cat: 'gold', pid: 'gold-2', verified: true }] }); const t = await w.up(); expect(t.money).toBe(START + 5000); expect((await w.holds())[0]).toMatchObject({ src: 'ad', st: 'invalid', ref: 'earn:gold-1' }); });
  it('yönetici hediyesi: yalnız sunucuda alınmış kampanya; satın alım paketi; hediye kodu / hata ödülü deftere yazılmasa da tanınır', async () => {
    const w = await mk(); await w.up(); await w.st.kvPut('gift:c:HK1', { id: 'HK1', rewards: [{ type: 'money', amount: 250_000 }] }); await w.st.kvPut(`gift:u:${w.uid}`, [{ id: `HK1-${w.uid}`, cid: 'HK1', st: 'claimed' }]); C.book(w.s, { cat: 'adminGift', amt: 250_000, key: `gift:HK1-${w.uid}:0` } as any); C.book(w.s, { cat: 'adminGift', amt: 999_000, key: 'gift:HK9-1:0' } as any); C.book(w.s, { cat: 'other', amt: 100_000, key: 'cm:k:1', note: 'clubmoney' } as any);
    await w.st.kvPut(`promo:ent:${w.uid}`, [{ id: 'P1', claimed: true, claimedAt: T0, rewards: [{ type: 'money', amount: 40_000 }] }]); w.s.money += 40_000; const t = await w.up(); expect(t.money).toBe(START + 390_000); expect(t.quar).toBe(999_000); expect((await w.list({ src: 'adminGift' })).items.filter((x) => x.st === 'auto').map((x) => x.amt).sort()).toEqual([250_000, 40_000].sort()); await w.up(); expect(await spendableGold(w.st, w.uid)).toBe(START + 390_000);
  });
  it('futbolcu satışı: önceki kadro kaydındaki oyuncu ve değeriyle eşleşir; kaydı olmayan satış bekler; günlük kategori sınırı uygulanır', async () => {
    const w = await mk(); await w.up(); const p = w.s.players.find((x: any) => !w.s.lineupIds.includes(x.id)); const net = Math.round(p.marketValue * 0.95); w.s.players = w.s.players.filter((x: any) => x !== p); w.s.money += net; C.note(w.s, { cat: 'sales', amt: net, note: 'sale' } as any); const t = await w.up(); expect(t.money).toBe(START + net); w.s.money += 3_000_000; C.note(w.s, { cat: 'sales', amt: 3_000_000, note: 'sale' } as any); expect((await w.up()).money).toBe(START + net); expect((await w.holds())[0].why).toContain('kadro kaydında');
  });
  it('banka kredisi inceleme istemez ama Global Pazar/klan bakiyesine eklenmez; yerel harcamada önce kredi erir', async () => {
    const w = await mk(); await w.up(); C.book(w.s, { cat: 'loanIn', amt: 50_000, key: 'bankloan:L-1', note: 'bank' } as any); let t = await w.up(); expect([t.money, t.quar]).toEqual([START, 50_000]); expect((await w.holds())[0]).toMatchObject({ st: 'local', bad: 50_000 }); expect((await w.ops.earn!.open()).total).toBe(0); expect(w.feed).toEqual([]); C.book(w.s, { cat: 'transfers', amt: -30_000 } as any); t = await w.up(); expect([t.money, t.quar]).toEqual([START, 20_000]); expect((await w.ops.suspects({ uid: w.uid, status: 'open' }))).toEqual([]);
  });
  it('günlük giriş ödülü sunucuca yatırılmışsa ikinci kez eklenmez', async () => { const w = await mk(); await w.up(); const rid = `sc-${w.uid}-d1`; await w.st.kvPut(`starter:rid:${rid}`, 1); await creditVerified(w.st, w.uid, 25_000, rid); C.book(w.s, { cat: 'other', amt: 25_000, key: `starter:${rid}`, note: 'starter' } as any); const t = await w.up(); expect([t.money, t.quar]).toEqual([START + 25_000, 0]); });
});
describe('eski karantina ve yönetici', () => {
  it('güncelleme öncesi karantina: doğrulanan kısım açılır, açıklanamayan kalır; ikinci kez eklenmez; oyuncu girmeden son yedekten de yapılır', async () => {
    const w = await mk(); w.play(6); w.clock.t += 6 * 3600_000; const real = w.s.money; w.s.money += 700_000; await w.st.kvUpdate<any>(`trust:${w.uid}`, (c) => ({ ...c, lastM: w.s.money, quar: w.s.money - c.money })); await w.st.kvPut(`snap:${w.uid}:000001`, { ts: 1, by: 'client', data: JSON.stringify(w.s) });
    expect(await w.ops.reviewOld()).toBe(1); let t = (await getTrust(w.st, w.uid))!; expect([t.money, t.quar]).toEqual([real, 700_000]); expect((await w.holds())[0]).toMatchObject({ src: 'legacy', st: 'quar', bad: 700_000 }); expect(await w.ops.reviewOld()).toBe(0); t = await w.up(); expect([t.money, t.quar]).toEqual([real, 700_000]);
  }, 60_000);
  it('elle onay yalnız karantinadaki tutarı bir kez açar; ret bakiyeyi silmez; ikisi de denetime yazılır', async () => {
    const w = await mk(); await w.up(); w.s.money += 60_000; await w.up(); const id = (await w.holds())[0].id; expect(await w.ops.earn!.decide(w.uid, id, 'approve', 'x', 'kurucu')).toEqual({ error: 'reason_required' }); const r = await Promise.all([1, 2].map(() => w.ops.earn!.decide(w.uid, id, 'approve', 'incelendi', 'kurucu'))); expect(r.filter((x) => 'ok' in x)).toHaveLength(1); expect(await spendableGold(w.st, w.uid)).toBe(START + 60_000); expect((await w.list({ st: 'manual' })).items[0]).toMatchObject({ by: 'kurucu', bad: 0 });
    w.s.money += 30_000; await w.up(); const h = (await w.holds()).find((x) => x.st === 'review')!; expect(await w.ops.earn!.decide(w.uid, h.id, 'reject', 'kaynak yok', 'kurucu')).toMatchObject({ ok: true }); expect((await w.up()).money).toBe(START + 60_000); expect(w.audit.map((x) => x.path)).toEqual(expect.arrayContaining(['earn.approve', 'earn.reject', 'earn.auto']));
  });
  it('ayarlar: otomatik doğrulama kapalıysa hepsi bekler; bozuk değer reddedilir; filtreler çalışır', async () => {
    const w = await mk(); await w.up(); expect(await w.ops.earn!.setCfg({ perHour: 0 }, 'k')).toEqual({ error: 'perHour' }); expect(await w.ops.earn!.setCfg({ lvl: [{ max: 5, day: 1 }, { max: 3, day: 1 }] }, 'k')).toEqual({ error: 'lvl' }); await w.ops.earn!.setCfg({ auto: false }, 'k'); w.play(); w.clock.t += 1800_000; const t = await w.up(); expect(t.money).toBeLessThanOrEqual(START); expect((await w.list({ st: 'review' })).total).toBeGreaterThan(0); expect((await w.list({ st: 'auto' })).total).toBe(0); expect((await w.list({ min: 1e9 })).total).toBe(0); expect((await w.list({ to: 1 })).total).toBe(0);
  });
  it('ödül tabloları tek kaynaktan: istemcideki değerler değişmedi', () => { expect(STEPS.every((x) => x.reward === S.GUIDE_REWARD)).toBe(true); expect(COMPLETE_BONUS).toBe(S.GUIDE_BONUS); for (let l = 1; l <= 50; l++) for (const p of [false, true]) { const r = rewardAt(l, p); if (r.kind === 'money') expect(r.amount).toBe(S.passGold(l, p)); } expect(S.DEFAULT_PRIZE_CFG.table.world).toEqual([500000, 300000, 150000]); expect(S.missionGold('win10')).toBe(15000); });
});
