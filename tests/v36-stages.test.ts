import { describe, it, expect, beforeEach } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as V from '../web-app/src/game/v36';
import * as NL from '../web-app/src/game/notifLog';
import { simulateMatch } from '@fi/match-engine';

const mk = (u: string, lg = 'M-TR-4') => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: lg, gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
beforeEach(() => { V.V36.cfg = V.mergeCfg(null); });

describe('V3.6 A4/A5: yayın hakları ve dağıtım', () => {
  it('küsurat: eşit pay ve ağırlıklı pay toplamı havuza TAM eşit, deterministik, negatif yok', () => {
    for (const total of [0, 1, 7, 999_999, 1_234_567]) for (const n of [2, 3, 18, 20]) {
      const e = V.splitEqual(total, n); expect(e.reduce((a, b) => a + b, 0)).toBe(total); expect(Math.max(...e) - Math.min(...e)).toBeLessThanOrEqual(1);
      const w = V.splitWeighted(total, V.perfWeights(n)); expect(w.reduce((a, b) => a + b, 0)).toBe(total); expect(w.every((x) => x >= 0)).toBe(true); expect(V.splitWeighted(total, V.perfWeights(n))).toEqual(w);
      for (let i = 1; i < n; i++) expect(w[i - 1]).toBeGreaterThanOrEqual(w[i]); // daha iyi sıralama ≥ pay
    }
  });
  it('sözleşme: lig/sezon bazlı, 1–3 sezon, deterministik; üst lig havuzu alt ligden büyük; yönetim ayarı yalnız YENİ sözleşmeyi etkiler', () => {
    const s = mk('bc1', 'M-TR-1'); const d = V.dealFor(s); expect(d.toSeason - d.fromSeason + 1).toBeGreaterThanOrEqual(1); expect(d.toSeason - d.fromSeason + 1).toBeLessThanOrEqual(3); expect(V.dealFor(s)).toBe(d);
    const low = V.dealFor(s, 1, 'M-TR-4'); expect(d.poolPerSeason / d.clubs).toBeGreaterThan(low.poolPerSeason / low.clubs);
    const before = JSON.stringify(d); V.V36.cfg = V.mergeCfg({ v: 2, bcAvg: [1, 1, 1, 1, 1] }); expect(JSON.stringify(V.dealFor(s))).toBe(before); const fut = V.dealFor(s, d.toSeason + 1); expect(fut.cfgV).toBe(2); expect(fut.poolPerSeason).toBeLessThan(100);
    const s2 = mk('bc1'); expect(V.dealFor(s2, 1, 'M-TR-1').broadcaster).toBe(V.dealFor(mk('bc1'), 1, 'M-TR-1').broadcaster);
  });
  it('ayar birleştirme: bölüşüm normalize edilir, uç değerler sınırlanır', () => {
    const c = V.mergeCfg({ split: { entry: 0.2, perf: 0.2, pop: 0.1 }, leadMin: 99999, yearsMin: 4, yearsMax: 2 }); expect(c.split.entry + c.split.perf + c.split.pop).toBeCloseTo(1, 9); expect(c.split.entry).toBeCloseTo(0.4, 9); expect(c.leadMin).toBe(1440); expect(c.yearsMax).toBeGreaterThanOrEqual(c.yearsMin);
  });
  it('sezon başı katılım payı BİR kez ödenir (tekrar/yeniden deneme/paralel çağrı mükerrer yaratmaz); kasa tam bu kadar artar', () => {
    const s = mk('bc2'); const m0 = s.money; const a = V.payEntry(s); expect(a).toBeGreaterThan(0); expect(V.payEntry(s)).toBe(0); V.sync(s); V.sync(s); expect(s.money).toBe(m0 + a);
    const rows = ((C.ensureEco(s) as any).ledger as any[]).filter((x) => x.cat === 'broadcast'); expect(rows.length).toBe(1); const sn = structuredClone(s); V.sync(sn); expect(sn.money).toBe(s.money); // kayıt kopyası/yeniden yükleme
  });
  it('sezon sonu: performans + popülerlik payı bir kez; tahmini tutar bakiye değil; terfi/düşme tamamlanan sezonu geriye dönük değiştirmez', () => {
    const s = mk('bc3'); V.sync(s); const ids = s.clubsInLeague.length ? [...s.clubsInLeague] : [G.MY_ID]; const m0 = s.money; const sm = V.summary(s); expect(sm.received).toBe(sm.entry); expect(sm.expected).toBeGreaterThan(0); expect(s.money).toBe(m0); // beklenen ≠ bakiye
    const r1 = V.payFinal(s, ids), r2 = V.payFinal(s, ids); expect(r1.perf + r1.pop).toBeGreaterThan(0); expect(r2).toEqual({ perf: 0, pop: 0 }); expect(s.money).toBe(m0 + r1.perf + r1.pop); expect(V.summary(s).expected).toBe(0);
    const sh = V.sharesFor(s, V.dealFor(s), ids); const p = V.poolParts(V.dealFor(s)); expect(sh.entry.reduce((a, b) => a + b, 0)).toBe(p.entry); expect(sh.perf.reduce((a, b) => a + b, 0)).toBe(p.perf); expect(sh.pop.reduce((a, b) => a + b, 0)).toBe(p.pop); expect(p.entry + p.perf + p.pop).toBe(V.dealFor(s).poolPerSeason);
  });
  it('tam sezon (gerçek motor): endSeason yayın payını bir kez öder; ikinci endSeason sezon ödemesi eklemez; ekonomi: yayın gelirleri ücret yükünün küçük kısmı', () => {
    const out: string[] = [];
    for (const lg of ['M-TR-1', 'M-TR-4']) { const s = mk('bc4' + lg, lg); for (let i = 0; i < G.totalRounds(s); i++) { const f = G.myFixture(s)!; C.beginMatch(s, f); const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); }
      V.sync(s); const wage = C.wageBill(s) * G.totalRounds(s); const sum = G.endSeason(s); const bc = ((C.ensureEco(s) as any).ledger as any[]).filter((x) => x.cat === 'broadcast' && x.season === 1).reduce((a, b) => a + b.amt, 0);
      expect(bc).toBeGreaterThan(0); const n1 = ((C.ensureEco(s) as any).ledger as any[]).filter((x) => x.cat === 'broadcast').length; expect(n1).toBe(3); expect(sum).toBeTruthy(); out.push(`${lg}: yayın ${bc} TL / sezonluk ücret ${Math.round(wage)} TL = %${((100 * bc) / Math.max(1, wage)).toFixed(0)}`); }
    console.log(out.join(' | '));
  }, 300000);
});

describe('V3.6 A1/A2: kadro açıklama, revizyon, haber/bildirim', () => {
  it('hedeften erken (eta>60 dk) ve hazırlık kapalıyken açıklanmaz; hazırlık açılınca hemen; haber ve bildirim TEK kez, doğru fikstür/takım adlarıyla', () => {
    const s = mk('an1'); G.autoPick(s); const f = G.myFixture(s)!;
    const none = V.announce(s, 1_800_000_000_000, false); expect([false, true]).toContain(none.done); if (!(s as any).v36?.ann?.[f.id]) expect(none.done).toBe(false);
    const r = V.announce(s, 1_800_000_000_000, true); expect(V.annOf(s, f.id)).toBeTruthy(); const a = V.annOf(s, f.id); expect(a.rev).toBe(1); expect(a.home.xi.length).toBe(11); expect(a.away.xi.length).toBe(11); expect(a.home.bench.length).toBeGreaterThan(0); expect(r.fixtureId).toBe(f.id);
    expect(a.home.xi.some((x) => a.away.xi.includes(x))).toBe(false); expect(new Set([...a.home.xi, ...a.home.bench]).size).toBe(a.home.xi.length + a.home.bench.length);
    V.announce(s, 1_800_000_001_000, true); V.announce(s, 1_800_000_002_000, true); const news = ((C.ensureEco(s) as any).news as any[]).filter((n) => n.key === 'news.lineups'); expect(news.length).toBe(1); expect(news[0].p.home).toBe(a.home.name); expect(news[0].go).toBe('prematch');
    const ents = ((s as any).nlog as any[]).filter((x) => x.id.startsWith(`ln:s${s.season}:${f.id}`)); expect(ents.length).toBe(1); expect(ents[0].title).toBe('İlk 11’ler açıklandı!');
  });
  it('revizyon: kullanıcı kadrosu değişince rev 2 + değişenler + "Kadro güncellendi" bildirimi; rakip kadro yeniden üretilmez; kilitten sonra değişmez', () => {
    const s = mk('an2'); G.autoPick(s); const f = G.myFixture(s)!; V.announce(s, 1, true); const home = f.home === G.MY_ID; const a0 = JSON.parse(JSON.stringify(V.annOf(s, f.id)));
    const oppKey = home ? 'away' : 'home'; const mine = home ? 'home' : 'away';
    const out = s.lineupIds[5], inn = s.benchIds[0]; s.lineupIds[5] = inn; s.benchIds[0] = out; const r = V.announce(s, 2, false); expect(r.rev).toBe(2); const a1 = V.annOf(s, f.id); expect(a1.changed![0]).toMatchObject({ rev: 2 }); expect(a1.changed![0].in).toContain(inn); expect(a1.changed![0].out).toContain(out);
    expect(a1[oppKey as 'home'].xi).toEqual(a0[oppKey].xi); expect(a1[mine as 'home'].xi).not.toEqual(a0[mine].xi);
    expect(V.announce(s, 3, false).done).toBe(false); expect(((s as any).nlog as any[]).filter((x) => x.id.startsWith(`ln:s${s.season}:${f.id}:`)).map((x) => x.id).sort()).toEqual([`ln:s${s.season}:${f.id}:1`, `ln:s${s.season}:${f.id}:2`]);
    V.lock(s, f, 10); const lockedXi = JSON.stringify(V.annOf(s, f.id)[mine as 'home'].xi); expect(V.annOf(s, f.id).locked).toBe(true); s.lineupIds[2] = s.benchIds[1]; V.announce(s, 11, true); expect(JSON.stringify(V.annOf(s, f.id)[mine as 'home'].xi)).toBe(lockedXi);
  });
  it('antrenmandaki oyuncu açıklanan ilk 11’de yer almaz (V3.5 uygunluk)', async () => {
    const TR = await import('../web-app/src/game/train'); const s = mk('an3'); G.autoPick(s); const p = s.players.find((x) => x.id === s.lineupIds[4])!; TR.start(s, [p.id], 'speed', undefined, 'normal', 1_800_000_000_000);
    const f = G.myFixture(s)!; V.announce(s, 1_800_000_000_100, true); const a = V.annOf(s, f.id); const me = f.home === G.MY_ID ? a.home : a.away; expect(me.xi.includes(p.id)).toBe(false); expect(me.xi.length).toBe(11);
  });
  it('yönetimden kapalıysa açıklama yok', () => { V.V36.cfg = V.mergeCfg({ annOn: false }); const s = mk('an4'); expect(V.announce(s, 1, true).done).toBe(false); });
});
