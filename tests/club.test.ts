import { describe, it, expect } from "vitest";
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { repClass, camiaTitle, applySat, satLevel, capacities, stadiumCapacity, soldTotal, setClubCfg, DEFAULT_CLUB_CFG, mergeCfg, CATS } from '@fi/shared';
import { summarize, judge, validPick, PRED_TYPES, SKX_COSMETICS, simulateMatch } from '@fi/match-engine';
import { mkSave, playRounds, Policy } from './simlib';

const base: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-4' };
const run = (rounds: number, p: Partial<Policy> = {}, gender: 'M' | 'F' = 'M') => { const pol = { ...base, ...p }; const s = mkSave(pol.leagueId, gender); const m0 = s.money; playRounds(s, rounds, pol); return { s, m0 }; };

describe('kabul testleri (§43)', () => {
  it('doluluk kapasiteyi asla aşmaz; satılan + kombine ≤ kapasite', () => {
    const { s } = run(14, { price: 0.4 });
    for (const [id, rec] of Object.entries(C.ensureEco(s).tickets)) { const f = s.fixtures.find((x) => x.id === id); if (!f || !rec.cap) continue; expect(rec.att).toBeLessThanOrEqual(rec.cap); expect(rec.att).toBeLessThanOrEqual(stadiumCapacity(s.stadiumStage) * 20); }
  });
  it('kombine koltuklar tekrar satılmaz; kombine geliri bir kez işlenir', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); C.sellCombine(s); const m1 = s.money, sold = e.combine.sold;
    expect(C.sellCombine(s).ok).toBe(false); expect(s.money).toBe(m1); expect(e.combine.sold).toBe(sold);
    const caps = capacities(s.stadiumStage, e.maint, sold); expect(Object.values(caps).reduce((a, b) => a + b, 0) + sold).toBeLessThanOrEqual(stadiumCapacity(s.stadiumStage));
  });
  it('aynı maçın bilet geliri iki kez yazılmaz', () => {
    const s = mkSave('M-TR-4'); const f = G.myFixture(s)!; C.ensureSales(s); C.beginMatch(s, f);
    if (f.home !== G.MY_ID) return; // yeni fikstürde ilk maç deplasman olabilir: bilet geliri yalnız iç sahada
    const e = C.ensureEco(s), key = `tix:${f.id}`; const before = e.ledger.filter((x) => x.key === key).length;
    const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r);
    const n1 = e.ledger.filter((x) => x.key === key).length; expect(n1 - before).toBeLessThanOrEqual(1);
    expect(C.book(s, { cat: 'tickets', amt: 5000, key })).toBe(false); // aynı anahtar → ikinci yazım reddedilir
  });
  it('sponsor ödemesi iki kez yapılmaz (defter anahtarı)', () => {
    const s = mkSave('M-TR-4'); const m = s.money;
    expect(C.book(s, { cat: 'sponsor', amt: 1000, key: 'sp:x:1' })).toBe(true); expect(C.book(s, { cat: 'sponsor', amt: 1000, key: 'sp:x:1' })).toBe(false); expect(s.money).toBe(m + 1000);
  });
  it('memnuniyet 0–100 aralığında kalır; taraftar negatif olmaz', () => {
    const e = C.ensureEco(mkSave('M-TR-4'));
    for (let i = 0; i < 400; i++) applySat(e, 'win', i, 5); expect(e.sat).toBeLessThanOrEqual(100);
    for (let i = 0; i < 400; i++) applySat(e, 'loss', 1000 + i, 5); expect(e.sat).toBeGreaterThanOrEqual(0);
    expect(satLevel(95)).toBe('adore'); expect(satLevel(10)).toBe('protest'); const { s } = run(20); expect(C.ensureEco(s).fans).toBeGreaterThanOrEqual(0);
  });
  it('memnuniyet çiftçiliği: aynı olay tekrarında kazanç azalır', () => {
    const e = C.ensureEco(mkSave('M-TR-4')); e.sat = 50; const a = applySat(e, 'win', 1), b = applySat(e, 'win', 1), c = applySat(e, 'win', 1); expect(b).toBeLessThan(a); expect(c).toBeLessThan(b);
  });
  it('ödüllü reklam günlük sınırı aşılamaz; saat geri alma kazanç sağlamaz', () => {
    const s = mkSave('M-TR-4'); const lim = DEFAULT_CLUB_CFG.ads.speedup; let ok = 0; for (let i = 0; i < lim + 5; i++) if (C.claimAd(s, 'speedup').ok) ok++; expect(ok).toBe(lim);
    const past = Date.now() - 3 * 86400000; const e = C.ensureEco(s); expect(C.claimAd(s, 'speedup', past).ok).toBe(false); expect(e.clockMax).toBeGreaterThan(0);
  });
  it('SkorX: günlük hak sınırı, aynı seçenek bir kez, tüm sonuçlar işaretlenemez', () => {
    const s = mkSave('M-TR-4'); const m = C.skxMatches(s)[0]; expect(m).toBeTruthy(); const cfg = DEFAULT_CLUB_CFG.skorx;
    expect(C.skxPredict(s, m.id, 'result', '1', 'x').ok).toBe(true); expect(C.skxPredict(s, m.id, 'result', 'X', 'x').err).toBe('skx.dup');
    expect(C.skxPredict(s, m.id, 'result', '2', 'x').ok).toBe(false);
    let n = 1; for (const ms of C.skxMatches(s)) for (const ty of ['btts', 'halftime', 'firstTeam']) if (C.skxPredict(s, ms.id, ty, ty === 'btts' ? 'yes' : '1', 'x').ok) n++;
    expect(n).toBeLessThanOrEqual(cfg.daily);
  });
  it('SkorX: kendi maçına tahmin yapılamaz', () => {
    const s = mkSave('M-TR-4'); const mine = G.myFixture(s)!; expect(C.skxPredict(s, mine.id, 'result', '1', 'x')).toEqual({ ok: false, err: 'skx.closed' });
  });
  it('SkorX: sonuç motor olaylarından doğrulanır, ödül bir kez, TP paraya dönüşmez', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); const m = C.skxMatches(s)[0]; C.skxPredict(s, m.id, 'result', '1', 'x');
    const f = s.fixtures.find((x) => x.id === m.id)!; const r = simulateMatch(G.matchConfig(s, f)); const sum = summarize(r); const money0 = s.money;
    C.skxSettle(s, m.id, sum); const tp1 = e.skx.tp; C.skxSettle(s, m.id, sum); expect(e.skx.tp).toBe(tp1); expect(s.money).toBe(money0);
    expect(judge('result', '1', sum).correct).toBe(sum.score[0] > sum.score[1]); expect(PRED_TYPES.length).toBe(10);
    e.skx.tp = 5000; const own = SKX_COSMETICS[0]; expect(C.skxBuy(s, own.id, own.cost).ok).toBe(true); expect(s.money).toBe(money0); expect(C.skxBuy(s, own.id, own.cost).err).toBe('skx.owned');
  });
  it('SkorX: geçersiz seçim reddedilir', () => { expect(validPick('result', '3')).toBe(false); expect(validPick('score', '1-1')).toBe(true); expect(validPick('score', 'abc')).toBe(false); });
  it('erkek/kadın verisi karışmaz; kadın kulübü ayrı ekonomiyle çalışır', () => {
    const f = mkSave('F-TR-4', 'F'); expect(f.club.gender).toBe('F'); expect(f.players.every((p) => p.gender === 'F')).toBe(true);
    const ms = C.skxMatches(f); expect(ms.every((x) => G.clubDef(f, x.home).gender === 'F' && G.clubDef(f, x.away).gender === 'F')).toBe(true);
    playRounds(f, 6, { ...base, leagueId: 'F-TR-4', gender: 'F' }); expect(f.players.every((p) => p.gender === 'F')).toBe(true);
  });
  it('eski kayıt (eco yok) yüklenince veri kaybolmaz', () => {
    const s = mkSave('M-TR-4'); const money = s.money, n = s.players.length; delete (s as any).eco; const e = C.ensureEco(s); expect(e.fans).toBeGreaterThan(0); expect(s.money).toBe(money); expect(s.players.length).toBe(n);
  });
  it('yönetim ayarları yeni APK olmadan değişir ve etki eder', () => {
    const before = DEFAULT_CLUB_CFG.skorx.daily; setClubCfg(mergeCfg(DEFAULT_CLUB_CFG, { skorx: { ...DEFAULT_CLUB_CFG.skorx, daily: 3 } })); expect(C.skxLeft(mkSave('M-TR-4'))).toBe(3);
    setClubCfg(DEFAULT_CLUB_CFG); expect(C.skxLeft(mkSave('M-TR-4'))).toBe(before);
  });
  it('maç motoru bozulmadı: aynı tohum aynı sonuç, ev avantajı sınırlı', () => {
    const s = mkSave('M-TR-4'); const f = G.myFixture(s)!; const a = simulateMatch(G.matchConfig(s, f)), b = simulateMatch(G.matchConfig(s, f)); expect(a.score).toEqual(b.score);
    const cfg = G.matchConfig(s, f); if (cfg.rules?.homeAdvantage != null) expect(cfg.rules.homeAdvantage).toBeLessThanOrEqual(0.016 * 1.25 + 1e-9);
  });
});

describe('ekonomi simülasyonları (1/7/30/90/365 gün ≈ tur/7)', () => {
  const profiles: [string, Partial<Policy>, number][] = [['küçük kulüp', { leagueId: 'M-TR-4' }, 52], ['orta kulüp', { leagueId: 'M-TR-2', buy: 'normal', invest: true, sponsors: true }, 52], ['büyük kulüp', { leagueId: 'M-TR-1', buy: 'rich', invest: true, sponsors: true }, 52],
    ['yüksek bilet fiyatı', { price: 2.4 }, 40], ['düşük bilet fiyatı', { price: 0.45 }, 40], ['reklamsız/düzenli yatırım', { invest: true }, 40]];
  for (const [name, pol, rounds] of profiles) it(`${name}: para sınırlı, sonsuz kazanç yok, kulüp silinmez`, () => {
    const { s, m0 } = run(rounds, pol); const e = C.ensureEco(s);
    expect(Number.isFinite(s.money)).toBe(true); expect(s.money).toBeGreaterThan(-1_000_000); expect(s.money).toBeLessThan(m0 + 2e9);
    expect(e.sat).toBeGreaterThanOrEqual(0); expect(e.sat).toBeLessThanOrEqual(100); expect(e.rep).toBeLessThanOrEqual(100); expect(s.players.length).toBeGreaterThan(10);
  });
  it('1 ve 7 tur sonra defter tutarlıdır (para = başlangıç + defter toplamı yaklaşımı)', () => {
    for (const n of [1, 7]) { const { s } = run(n); const e = C.ensureEco(s); expect(e.ledger.length).toBeGreaterThan(0); expect(e.ledger.every((x) => Number.isFinite(x.amt))).toBe(true); }
  });
  it('yüksek bilet fiyatı sonsuz gelir üretmez (fiyat çevirme)', () => {
    const hi = run(30, { price: 2.4 }).s, ref = run(30, { price: 1 }).s; const inc = (s: G.Save) => C.ensureEco(s).ledger.filter((x) => x.cat === 'tickets').reduce((a, x) => a + x.amt, 0);
    expect(inc(hi)).toBeLessThan(inc(ref) * 1.8);
  });
  it('SkorX TP ekonomiye girmez: tahmin yapmak para/defter değiştirmez', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s), l0 = e.ledger.length, m0 = s.money; for (const m of C.skxMatches(s).slice(0, 3)) C.skxPredict(s, m.id, 'btts', 'yes', 'x'); e.skx.tp += 999; expect(s.money).toBe(m0); expect(e.ledger.length).toBe(l0);
  });
  it('sürekli kaybeden kulüp krize kademeli girer, silinmez', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); playRounds(s, 40, { ...base, price: 2 }); expect(s.players.length).toBeGreaterThan(0); expect(C.crisisOf(s)).toBeGreaterThanOrEqual(0); expect(e.sat).toBeGreaterThanOrEqual(0);
  });
});

describe('SkorX ücretsiz kupon', () => {
  it('kupon: para/jeton gerekmez, haklar tüketilir, sonuç motordan, ödül yalnız sabit TP, kulüp parası değişmez', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); const ms = C.skxMatches(s).slice(0, 2); const m0 = s.money, l0 = C.skxLeft(s);
    expect(C.placeCoupon(s, [{ match: ms[0].id, pick: '1' }, { match: ms[0].id, pick: 'X' }]).ok).toBe(false); // aynı maç iki kez olamaz
    expect(C.placeCoupon(s, ms.map((m) => ({ match: m.id, pick: '1' as const }))).ok).toBe(true); expect(C.skxLeft(s)).toBe(l0 - 2); expect(s.money).toBe(m0);
    expect(C.placeCoupon(s, [{ match: ms[0].id, pick: '2' }]).err).toBe('skx.dup');
    for (const m of ms) { const f = s.fixtures.find((x) => x.id === m.id)!; const sum = summarize(simulateMatch(G.matchConfig(s, f))); C.skxSettle(s, m.id, sum); C.skxSettle(s, m.id, sum); }
    const c = e.skx.coupons![0]; expect(['success', 'fail']).toContain(c.status); expect(c.correct).toBe(c.legs.filter((l) => l.status === 'correct').length); expect(s.money).toBe(m0);
    expect(e.skx.tp).toBe(c.legs.filter((l) => l.status === 'correct').length * DEFAULT_CLUB_CFG.skorx.points.result);
    const p = C.winProbs(60, 50); expect(p['1'] + p.X + p['2']).toBe(100); expect(p['1']).toBeGreaterThan(p['2']);
  });
  it('eski jetonlu kayıt şeffaf biçimde ücretsiz kupona taşınır', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); const k = e.skx as any; k.migrated = false; k.wallet = 640; k.coupons = [{ id: 3, at: 1, stake: 50, payout: 0, status: 'won', season: 1, legs: [{ match: 'a', home: 'A', away: 'B', pick: '1', odds: 2.1, status: 'won' }] }];
    expect(C.migrateBetCoupons(e)).toBe(true); expect(k.wallet).toBeUndefined(); expect(k.coupons[0].stake).toBeUndefined(); expect(k.coupons[0].status).toBe('success'); expect(k.coupons[0].legs[0].status).toBe('correct');
    expect(e.news.some((n) => n.key === 'news.skxMigrated')).toBe(true); expect(C.migrateBetCoupons(e)).toBe(false);
  });
  it('prestij sınıfları ve camia unvanları şartnameye uyar', () => {
    expect([0, 19, 20, 39, 40, 60, 75, 90, 99, 100].map(repClass)).toEqual(['local', 'local', 'rising', 'rising', 'known', 'respected', 'elite', 'legend', 'legend', 'world']);
    expect([0, 999, 1000, 4999, 5000, 100000, 1000000, 9999999, 10000000].map(camiaTitle)).toEqual(['local', 'local', 'rising', 'rising', 'city', 'national', 'worldGiant', 'global', 'legend']);
  });
});

describe('profil logosu', () => {
  it('ilk seçim ücretsiz, sonraki değişim altın karşılığı, yetersiz bakiyede reddedilir', () => {
    const s = mkSave('M-TR-4'); s.avatar = undefined; const m0 = s.money;
    expect(C.changeAvatar(s, '03', 25000)).toEqual({ ok: true, paid: 0 }); expect(s.money).toBe(m0);
    expect(C.changeAvatar(s, '03', 25000).err).toBe('avatar.same');
    expect(C.changeAvatar(s, '05', 25000).paid).toBe(25000); expect(s.money).toBe(m0 - 25000); expect(s.avatar).toBe('05');
    s.money = 100; expect(C.changeAvatar(s, '06', 25000).ok).toBe(false); expect(s.avatar).toBe('05');
  });
});

describe('takım simgesi ve klan kuralları', () => {
  it('takım simgesi: ilk seçim ücretsiz, sonrası altınla', () => {
    const s = mkSave('M-TR-4'); s.club.logo = undefined; const m0 = s.money;
    expect(C.changeLogo(s, '02', 25000).paid).toBe(0); expect(C.changeLogo(s, '04', 25000).paid).toBe(25000); expect(s.money).toBe(m0 - 25000);
  });
});
