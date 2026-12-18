import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as K from '../web-app/src/game/contracts';
import * as FR from '../web-app/src/game/finReport';
import { simulateMatch } from '@fi/match-engine';
import { mkSave, policyStep } from './simlib';
import { readFileSync } from 'node:fs';
const play = (s: G.Save) => { while (!G.seasonOver(s)) { policyStep(s, { price: 1, invest: false, sponsors: true, leagueId: s.leagueId }); const f = G.myFixture(s)!; C.beginMatch(s, f); G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); if (s.round % 4 === 0) G.autoPick(s); } };
describe('V4.3.116 merkezi ekonomi dengesi', () => {
  it('lig ödülü: şampiyon > 2. > 3. > ortası > sonuncusu; son sıra bile taban alır; üst lig daha yüksek', () => {
    for (const tier of [1, 2, 3, 4]) { const p = (r: number) => S.leaguePrizeBy(tier, r, 20); expect(p(1)).toBeGreaterThan(p(2)); expect(p(2)).toBeGreaterThan(p(3)); expect(p(3)).toBeGreaterThan(p(10)); expect(p(10)).toBeGreaterThan(p(20)); expect(p(20)).toBeGreaterThan(0); }
    expect(S.leaguePrizeBy(1, 1, 20)).toBeGreaterThan(S.leaguePrizeBy(2, 1, 20)); expect(S.leaguePrizeBy(1, 20, 20)).toBeGreaterThan(0.2 * S.leaguePrizeBy(1, 1, 20));
  });
  it('sözleşme bedeli: GEN yükseldikçe artar; 1/2/3/4 sezon farklı ve toplam fiyat süreyle artar; bakiye/seviyeye bağlı değil', () => {
    let prev = 0; for (const o of [45, 55, 65, 75, 85, 90, 95, 99]) { const w = S.weeklySalary(S.marketValue(o, 26, o, 2, 50)); expect(w).toBeGreaterThan(prev); prev = w; }
    const w = 1000; const f = [1, 2, 3, 4].map((y) => S.contractFee(w, y)); expect(f[0]).toBeLessThan(f[1]); expect(f[1]).toBeLessThan(f[2]); expect(f[2]).toBeLessThan(f[3]); expect(f[0] / 1).toBeGreaterThan(f[1] / 2 * 0.99); // yıllık maliyet uzun sözleşmede ucuzlar
    const s = mkSave('M-TR-4'); const p = s.players[0]; const a = K.demand(s, p, 2); s.money = 1; s.managerLevel = 99; expect(K.demand(s, p, 2)).toBe(a);
  });
  it('yenileme: onay öncesi gösterilen fee ile tahsilat birebir aynı, tek ödeme (çift tahsilat yok), defter kategorisi contracts', () => {
    const s = mkSave('M-TR-4'); const p = s.players[0]; p.contract.seasonsLeft = 1; s.money = 5_000_000; const sal = K.demand(s, p, 2), quote = K.fee(sal, 2); const m0 = s.money;
    const r = K.offer(s, p.id, { salary: sal, seasons: 2 }); expect(r.status).toBe('accepted'); expect(m0 - s.money).toBe(quote);
    const e = C.ensureEco(s); expect(e.ledger.filter((x) => x.cat === 'contracts').reduce((a, x) => a + x.amt, 0)).toBe(-quote);
    expect(p.contract.seasonsLeft).toBe(3); expect(e.ledger.filter((x) => x.cat === 'contracts').length).toBe(1); // tek kayıt, tek ödeme
  });
  it('merkezi ayar: geçersiz değerler yok sayılır, geçerli değer uygulanır; varsayılana dönülebilir', () => {
    const d = structuredClone(S.DEFAULT_BALANCE); S.setBalance({ ticketMult: [9, 9, 9, 9] } as any); expect(S.BALANCE.ticketMult).toEqual(d.ticketMult); S.setBalance({ ticketMult: [0.5, 0.5, 0.5, 0.5] } as any); expect(S.BALANCE.ticketMult[0]).toBe(0.5); S.setBalance(null); expect(S.BALANCE.ticketMult).toEqual(d.ticketMult);
  });
});
describe('V4.3.116 sezon sonu finans raporu', () => {
  it('rapor gerçek defterden: kapanış = açılış + gelir − gider; mühürlenir; yeniden açmak/tekrar endSeason kesinti yapmaz; sonraki sezon açılışı = kapanış', () => {
    const s = mkSave('M-TR-4'); play(s); const m0 = s.money; const sum = G.endSeason(s); const rep = FR.reportOf(s, s.season)!; expect(rep).toBeTruthy();
    expect(rep.close).toBe(s.money); expect(Math.round(rep.open + rep.income - rep.expense + rep.unbooked)).toBe(rep.close); expect(rep.rank).toBe(sum.rank); expect(rep.inc.some((g) => g.id === 'league' && g.amt === sum.prize)).toBe(true);
    expect(rep.income).toBe(rep.inc.reduce((a, g) => a + g.amt, 0)); expect(rep.expense).toBe(rep.exp.reduce((a, g) => a + g.amt, 0)); expect(rep.close - m0).toBeGreaterThanOrEqual(sum.prize);
    const n = FR.reports(s).length; const bal = s.money; FR.sealSeason(s, { rank: 1, teams: 20, champion: true, played: 0, won: 0, drawn: 0, lost: 0 }); expect(FR.reports(s).length).toBe(n); expect(s.money).toBe(bal);
    // mühür sonrası yenileme sonraki sezonun giderine yazılır, rapor değişmez
    const p = s.players.find((x) => x.contract.seasonsLeft <= 1) || s.players[0]; p.contract.seasonsLeft = 1; s.money += 1_000_000; const before = JSON.stringify(rep); K.offer(s, p.id, { salary: K.demand(s, p, 2), seasons: 2 }); expect(JSON.stringify(FR.reportOf(s, s.season))).toBe(before);
    const closeBal = rep.close; G.startNextSeason(s, sum); const nr = (C.ensureEco(s) as any).opens[s.season]; expect(nr).toBe(closeBal);
  });
  it('ödenmemiş yenileme tahmini ayrı alan; gerçek gider toplamına girmez', () => {
    const s = mkSave('M-TR-4'); play(s); G.endSeason(s); const rep = FR.reportOf(s, s.season)!; expect(rep.upcoming.n).toBeGreaterThanOrEqual(0); expect(rep.exp.filter((g) => g.id === 'contracts').reduce((a, g) => a + g.amt, 0)).toBe(0);
  });
  it('kullanıcı arayüzü: iki sütun, tıklanabilir kategori, bağımsız kayan ayrıntı, Altın biçimi, yeni sezon düğmesi; para birimi sembolü yok', () => {
    const ui = readFileSync('web-app/src/ui/SeasonFinanceReport.tsx', 'utf8'), css = readFileSync('web-app/src/styles.css', 'utf8');
    expect(ui).toContain('Yeni Sezona Devam Et'); expect(ui).toContain('SEZON GELİRLERİ'); expect(ui).toContain('SEZON GİDERLERİ'); expect(ui).toContain('Ödenmemiş yaklaşan sözleşme'); expect(ui).toContain('aria-expanded'); expect(ui).not.toMatch(/[€₺]|\bTL\b|USD|EUR|\$\d/);
    expect(css).toContain('.fr-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)'); expect(css).toContain('.fr-dl{flex:1;min-height:0;overflow:auto');
    const me = readFileSync('web-app/src/screens/match.tsx', 'utf8'); expect(me).toContain('SeasonFinanceReport'); expect(me).toContain('finSeen');
  });
});
