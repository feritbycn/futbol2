import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { simulateMatch } from '@fi/match-engine';
import { BIZ, bizUnlocked, bizBuildCost, CATS, catRef, PRODUCTS } from '@fi/shared';

export type Policy = { buy?: 'rich' | 'normal'; price: number; invest: boolean; sponsors: boolean; leagueId: string; gender?: 'M' | 'F'; ads?: boolean };
/** Deterministik: newSave tohumu Date.now() içerir; test kaydı sabit zamanla kurulur (aynı lig → aynı kadro). */
const FIXED_NOW = 1_700_000_000_000;
export const mkSave = (leagueId: string, gender: 'M' | 'F' = 'M') => { const real = Date.now; Date.now = () => FIXED_NOW; try { return mkSave0(leagueId, gender); } finally { Date.now = real; } };
const mkSave0 = (leagueId: string, gender: 'M' | 'F' = 'M') => G.newSave({ lang: 'tr', username: 'Sim' + leagueId, guest: true, club: { name: 'Sim FK', short: 'SIM', country: 'TR', leagueId, gender, colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 } } as any } as any);
export function buyStep(s: G.Save, p: Policy) {
  if (!p.buy) return;
  if (p.buy === 'rich' && !(s as any)._rich) { (s as any)._rich = 1; s.money += 4_000_000; }
  if (s.round % 3 !== 1 || s.players.length >= 30) return;
  const budget = p.buy === 'rich' ? 1e9 : s.money * 0.3, cands = [...s.market].filter((m) => m.marketValue <= budget).sort((a, b) => b.ovr - a.ovr).slice(0, 2);
  for (const m of cands) if (m.ovr > 58) { G.buy(s, m.id); }
  G.autoPick(s);
}
export function policyStep(s: G.Save, p: Policy) {
  const e = C.ensureEco(s); buyStep(s, p);
  if (p.price !== 1) for (const c of CATS) C.setTicketPrice(s, c.id, Math.round(catRef(c, G.leagueOf(s.leagueId).tier) * p.price));
  if (!e.combine.booked && s.round <= 3) C.sellCombine(s);
  if (p.sponsors) for (const l of Object.values(e.sponsors.offers)) { const best = [...l].sort((a, b) => b.pay - a.pay)[0]; if (best) C.signSponsor(s, best.id); }
  if (p.invest) {
    for (const b of BIZ) { if (bizUnlocked(b, s.stadiumStage, s.managerLevel) && (e.biz[b.id] || 0) < 2 && s.money > bizBuildCost(b, e.biz[b.id] || 0, G.leagueOf(s.leagueId).tier) * 3) C.buildBiz(s, b.id); }
    if (s.money > G.stadiumUpgradeCostOf(s) * 2.5) G.upgradeStadium(s);
    for (const pr of PRODUCTS) if ((e.shop.stock[pr.id] || 0) < 40 && s.money > 5000) C.orderStock(s, pr.id, 40);
    if (e.maint < 70) C.doMaintenance(s);
  }
}
export function playRounds(s: G.Save, rounds: number, p: Policy, log?: (r: number, s: G.Save) => void) {
  for (let i = 0; i < rounds; i++) {
    if (G.seasonOver(s)) { const sum = G.endSeason(s); G.startNextSeason(s, sum); }
    policyStep(s, p);
    const f = G.myFixture(s)!; C.beginMatch(s, f); const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); if (s.round % 4 === 0) G.autoPick(s);
    log?.(i, s);
  }
}
