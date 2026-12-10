import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as WM from './worldmkt';

/** Kart deposu: 400 karta kadar saklanır; kadro dışı fazla kartlar (ilk 11, yedekler, kiralık, korumalı hariç) hızlı satılır. Transfer penceresine bağlı değildir. */
export const QUICK_RATE = 0.4, MIN_KEEP = 18;
export type Rar = S.Rarity;
export interface Filter { rarity: Rar | 'all'; pos: string; q: string; sort: 'ovr' | 'value' | 'age' | 'rarity'; maxOvr?: number }
export const isProtected = (s: Save, p: S.Player) => s.lineupIds.includes(p.id) || s.benchIds.includes(p.id) || (p as any)._loanId != null || (p as any)._loanLeft != null || !!(p as any)._keep || p.id === (s as any).captainId;
export const quickPrice = (p: S.Player) => Math.max(500, Math.round(p.marketValue * QUICK_RATE));
export const used = (s: Save) => s.players.length;
export function list(s: Save, f: Filter): S.Player[] {
  let a = s.players.filter((p) => !isProtected(s, p)); if (f.rarity !== 'all') a = a.filter((p) => S.rarityOf(p.ovr) === f.rarity); if (f.pos !== 'all') a = a.filter((p) => p.position === f.pos); if (f.q) a = a.filter((p) => p.name.toLowerCase().includes(f.q.toLowerCase())); if (f.maxOvr != null) a = a.filter((p) => p.ovr <= f.maxOvr!);
  const R: Record<string, number> = { bronze: 1, silver: 2, gold: 3, rare: 4, elite: 5, legendary: 6 }; const c: Record<Filter['sort'], (x: S.Player, y: S.Player) => number> = { ovr: (x, y) => y.ovr - x.ovr, value: (x, y) => y.marketValue - x.marketValue, age: (x, y) => x.age - y.age, rarity: (x, y) => R[S.rarityOf(y.ovr)] - R[S.rarityOf(x.ovr)] || y.ovr - x.ovr };
  return a.sort(c[f.sort]);
}
export const keep = (s: Save, id: string, on: boolean) => { const p = s.players.find((x) => x.id === id); if (p) (p as any)._keep = on || undefined; };
/** Seçili kartları tek işlemle sat. Korumalı/kiralık/ilk 11/yedek satılmaz; en az MIN_KEEP oyuncu kalır; para defterine tek anahtarla yazılır. */
export function sellMany(s: Save, ids: string[], now = Date.now()): { ok: boolean; sold: number; total: number; skipped: number; err?: 'none_selected' | 'min_keep' } {
  const set = new Set(ids); const picks = s.players.filter((p) => set.has(p.id) && !isProtected(s, p)); if (!picks.length) return { ok: false, sold: 0, total: 0, skipped: ids.length, err: 'none_selected' };
  const okList: S.Player[] = []; let left = s.players.length; for (const p of picks) { if (left - 1 < MIN_KEEP) break; okList.push(p); left--; } if (!okList.length) return { ok: false, sold: 0, total: 0, skipped: ids.length, err: 'min_keep' };
  const total = okList.reduce((t, p) => t + quickPrice(p), 0); const gone = new Set(okList.map((p) => p.id));
  if (!C.book(s, { cat: 'sales', amt: total, key: `cardsale:${s.season}:${s.round}:${now}:${okList.length}:${okList[0].id}`, note: 'card_stock_sale' } as any)) { s.money += total; }
  for (const p of okList) WM.sellTo(s, p.id, quickPrice(p));
  s.players = s.players.filter((p) => !gone.has(p.id)); for (const id of gone) delete s.purchases[id];
  return { ok: true, sold: okList.length, total, skipped: ids.length - okList.length };
}
