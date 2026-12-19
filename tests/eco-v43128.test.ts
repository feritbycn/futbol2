import { describe, it, expect, vi } from 'vitest';
vi.mock('@fi/match-engine', async (orig) => { const m: any = await orig(); const { fastSim } = await import('./ecosimstate'); return { ...m, simulateMatch: fastSim(m.simulateMatch) }; });
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as K from '../web-app/src/game/contracts';
import * as FR from '../web-app/src/game/finReport';
import { mkSave } from './simlib';
import { run } from './ecosimlib';
import { sim } from './ecosimstate';
const star = (s: G.Save, ovr: number, legacy: boolean) => { const p: any = s.players[0]; p.ovr = ovr; p.age = 26; p.potential = ovr + 2; p.marketValue = S.marketValue(ovr, 26, ovr + 2, 2, 50); p.stats = undefined; p.contract = { salary: legacy ? S.weeklySalaryLegacy(p.marketValue) : S.weeklySalary(p.marketValue), seasonsLeft: 1 }; return p; };
describe('V4.3.128 ekonomi düzeltmesi', () => {
  it('sözleşme yenileme: eski şişkin maaş tabanı yenileme fiyatını şişirmez (formül fiyatının en çok %15 üstü); imzalı sözleşme değişmez', () => {
    for (const ovr of [75, 90, 99]) { const s = mkSave('M-TR-1'); const p = star(s, ovr, true); const before = JSON.stringify(p.contract); const need = K.demand(s, p, 2); const formula = K.demand(s, { ...p, contract: { salary: 0, seasonsLeft: 1 } }, 2);
      expect(need).toBeLessThanOrEqual(Math.round(formula * 1.16)); expect(need).toBeGreaterThanOrEqual(formula); expect(JSON.stringify(p.contract)).toBe(before); }
    const s = mkSave('M-TR-1'); const p = star(s, 99, true); expect(K.fee(K.demand(s, p, 2), 2)).toBeLessThan(400_000); /* önce ~24 milyon */
  });
  it('sözleşme süreleri: 1/2/3/4 sezon farklı fiyat, yıllık maliyet uzun sözleşmede düşer; bakiyeden bağımsız', () => {
    const f = [1, 2, 3, 4].map((y) => S.contractFee(1000, y)); expect(f[0] < f[1] && f[1] < f[2] && f[2] < f[3]).toBe(true); expect(f[3] / 4).toBeLessThan(f[0]);
    const s = mkSave('M-TR-1'); const p = star(s, 85, false); const a = K.demand(s, p, 2); s.money = 1; expect(K.demand(s, p, 2)).toBe(a);
  });
  it('sözleşme uzatma: fiyat formül tablosundan (maaş×10 değil), defterde "contracts", çift tahsilat yok, yanlış kategoriye (other) düşmez', () => {
    const s = mkSave('M-TR-1'); const p = star(s, 95, true); s.money = 5_000_000; const cost = G.extendCost(s, p); expect(cost).toBeLessThan(p.contract.salary * 10); expect(cost).toBe(S.contractFee(Math.min(p.contract.salary, S.weeklySalary(p.marketValue) * 1.3), 1));
    const m0 = s.money; expect(G.extendContract(s, p.id).ok).toBe(true); expect(m0 - s.money).toBe(cost); const e = C.ensureEco(s) as any; const row = e.ledger.filter((x: any) => x.note === 'extend'); expect(row.length).toBe(1); expect(row[0].cat).toBe('contracts'); expect(row[0].key).toContain('extend:'); expect(FR.groupOf(row[0])).toBe('contracts');
  });
  it('gider kategorileri: kredi, etkinlik, işletme, üretim, prim, scout, profil ücretleri "Diğer"e gizlenmez; işlem satırında defter no + referans var', () => {
    const g = (cat: string, note = '') => FR.groupOf({ cat, amt: -10, note });
    expect(g('loans')).toBe('loans'); expect(g('events')).toBe('events'); expect(g('biz')).toBe('biz'); expect(g('production')).toBe('prod'); expect(g('wages')).toBe('bonus'); expect(g('other', 'scout')).toBe('scout'); expect(g('other', 'camp')).toBe('scout'); expect(g('other', 'analysis')).toBe('scout');
    expect(g('other', 'avatar')).toBe('profile'); expect(g('other', 'clubName')).toBe('profile'); expect(g('transfers')).toBe('buy'); expect(g('training')).toBe('train'); expect(g('maint')).toBe('maint'); expect(g('staff')).toBe('staff'); expect(g('upgrades')).toBe('upgrades'); expect(g('other', 'zzz')).toBe('other');
    const s = mkSave('M-TR-1'); C.book(s, { cat: 'loans', amt: -500, key: 'k1', note: 'bank' }); C.book(s, { cat: 'events', amt: -300, key: 'k2' }); G.endSeason(s); const rep = FR.reportOf(s, s.season)!; const l = rep.exp.find((x) => x.id === 'loans')!; expect(l.amt).toBe(500); expect(l.tx[0].id).toBeGreaterThan(0); expect(l.tx[0].ref).toBe('k1'); expect(rep.exp.find((x) => x.id === 'events')!.amt).toBe(300);
    expect(rep.exp.find((x) => x.id === 'other')?.amt || 0).toBe(0); // bilinen kalemler genel kategoriye yazılmaz
  });
  it('lig ödülü: şampiyon belirgin fazla (≥%35 üstü 2.den), 2.>3.>…>son; son sıra yine de taban alır (toparlanma mümkün); üst lig daha fazla', () => {
    for (const tier of [1, 2, 3, 4]) { const p = (r: number) => S.leaguePrizeBy(tier, r, 20); expect(p(1)).toBeGreaterThanOrEqual(p(2) * 1.35); expect(p(2)).toBeGreaterThan(p(3)); for (let r = 3; r < 20; r++) expect(p(r)).toBeGreaterThan(p(r + 1)); expect(p(20)).toBeGreaterThan(0.1 * p(1)); }
    expect(S.leaguePrizeBy(1, 1, 20)).toBeGreaterThan(S.leaguePrizeBy(2, 1, 20));
  });
  it('yıldız çekim çarpanı: 70 ve altı 1.0, artan, üst sınırlı; geçersiz ayar yok sayılır', () => {
    expect(S.appealOf(50)).toBe(1); expect(S.appealOf(70)).toBe(1); let prev = 1; for (const g of [75, 80, 85, 90, 95, 99]) { const a = S.appealOf(g); expect(a).toBeGreaterThanOrEqual(prev); prev = a; } expect(S.appealOf(99)).toBeLessThanOrEqual(4.5); expect(S.appealOf(120)).toBe(S.appealOf(99));
    const d = structuredClone(S.DEFAULT_BALANCE); S.setBalance({ appeal: [[70, 50]] } as any); expect(S.BALANCE.appeal).toEqual(d.appeal); S.setBalance(null);
  });
  it('yaklaşan yenilemeler gerçek gider değildir: bakiyeyi/raporu değiştirmez; yalnız bu sezon bitenler sayılır, sonraki sezonlar ayrı gösterilir', () => {
    const s = mkSave('M-TR-1'); s.players.forEach((p, i) => { p.contract.seasonsLeft = i < 5 ? 1 : 3; }); const m = s.money; const u = FR.upcomingRenewals(s); expect(u.n).toBe(5); expect(u.later).toBe(s.players.length - 5); expect(u.total).toBeGreaterThan(0); expect(u.dueDays).toBeGreaterThanOrEqual(0); expect(s.money).toBe(m);
    G.endSeason(s); const rep = FR.reportOf(s, s.season)!; expect(rep.expense).toBe(rep.exp.reduce((a, g) => a + g.amt, 0)); expect(rep.upcoming.n).toBe(5); expect(Math.round(rep.open + rep.income - rep.expense + rep.unbooked)).toBe(rep.close);
  });
  it('simülasyon (hızlı): 75 GEN şampiyon 3 sezonda sürdürülebilir kâr (eski şişkin maaşlarla başlasa bile); 99 GEN şampiyon artık sözleşmeyle batmaz', () => {
    sim.real = false;
    const a = run({ gen: 75, rank: 'first', tier: 1, seasons: 3, legacySalaries: true }); for (const r of a) { expect(r.net).toBeGreaterThan(0.2 * r.income); expect(r.otherExp).toBe(0); }
    const b = run({ gen: 99, rank: 'first', tier: 1, seasons: 3, legacySalaries: true }); for (const r of b) expect(r.contractExp).toBeLessThan(r.income); expect(b[2].money).toBeGreaterThan(0);
  }, 120000);
});
