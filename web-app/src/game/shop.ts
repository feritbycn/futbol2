import type { Save } from './state';
import * as P from './packs';
import * as K from './cards';

/** 08/14/15: Sabit içerikli antrenman kartı paketleri. Her ürün: içerik, fiyat (altın), günlük sınır önceden gösterilir; rastgelelik yok, aynı isimle iki ürün yok. */
export interface Bundle { id: string; name: [string, string]; cat: 'training'; cost: number; items: { t: K.CardType; q: K.Quality; n: number }[]; dayLimit: number }
export const BUNDLES: Bundle[] = [
  { id: 'shotBox', name: ['Şut antrenman kutusu', 'Shooting box'], cat: 'training', cost: 8, dayLimit: 3, items: [{ t: 'shot', q: 'bronze', n: 3 }] },
  { id: 'passBox', name: ['Pas antrenman kutusu', 'Passing box'], cat: 'training', cost: 8, dayLimit: 3, items: [{ t: 'pass', q: 'bronze', n: 3 }] },
  { id: 'xpBox', name: ['XP kutusu', 'XP box'], cat: 'training', cost: 15, dayLimit: 3, items: [{ t: 'xp', q: 'silver', n: 3 }] },
  { id: 'speedBox', name: ['Hızlandırıcı kutusu', 'Pace box'], cat: 'training', cost: 30, dayLimit: 2, items: [{ t: 'speed', q: 'silver', n: 2 }, { t: 'stamina', q: 'bronze', n: 2 }] },
  { id: 'proBox', name: ['Profesyonel paket', 'Pro bundle'], cat: 'training', cost: 70, dayLimit: 1, items: [{ t: 'finishing', q: 'gold', n: 1 }, { t: 'vision', q: 'gold', n: 1 }, { t: 'xp', q: 'gold', n: 2 }] },
  { id: 'eliteBox', name: ['Elit paket', 'Elite bundle'], cat: 'training', cost: 140, dayLimit: 1, items: [{ t: 'dribble', q: 'premium', n: 1 }, { t: 'defense', q: 'premium', n: 1 }] },
];
export interface ShopRec { bought: Record<string, { day: number; n: number }>; log: { id: string; day: number; cost: number; test: boolean }[] }
export const shopOf = (s: Save): ShopRec => ((s as any).shop ||= { bought: {}, log: [] } as ShopRec);
const today = (s: Save) => Math.floor((((s as any).cal?.day ?? 0) as number));
export let lastBuy: ReturnType<typeof buy> | undefined;
export function buy(s: Save, id: string, quotedCost?: number): { ok: boolean; err?: 'unknown' | 'price_changed' | 'limit' | 'no_gold' } { return (lastBuy = buy0(s, id, quotedCost)); }
function buy0(s: Save, id: string, quotedCost?: number): { ok: boolean; err?: 'unknown' | 'price_changed' | 'limit' | 'no_gold' } {
  const b = BUNDLES.find((x) => x.id === id); if (!b) return { ok: false, err: 'unknown' }; if (quotedCost != null && quotedCost !== b.cost) return { ok: false, err: 'price_changed' };
  const r = shopOf(s); const d = today(s); const rec = (r.bought[id] ||= { day: d, n: 0 }); if (rec.day !== d) { rec.day = d; rec.n = 0; } if (rec.n >= b.dayLimit) return { ok: false, err: 'limit' };
  const test = K.isTest(s) && ((s as any).gold ?? 0) < b.cost; if (!P.spend(s, b.cost)) return { ok: false, err: 'no_gold' };
  const c = K.cardsOf(s); for (const it of b.items) { const k = `${it.t}:${it.q}`; const pool = test ? c.test : c.real; pool[k] = Math.min(K.MAX_STACK, (pool[k] || 0) + it.n); }
  rec.n++; r.log.unshift({ id, day: d, cost: b.cost, test }); if (r.log.length > 100) r.log.length = 100; return { ok: true };
}

/** TEST MODU: istenen miktarda TL / altın / elmas ekler. Yalnız test modu açıkken; kayıt tutulur (gerçek ekonomi kaynağı değildir, global pazar/klan/resmi kuralları etkilemez). */
export type TestRes = 'money' | 'gold' | 'diamonds';
export function grantTestResource(s: Save, kind: TestRes, amount: number): { ok: boolean; err?: 'test_off' | 'bad_amount' } {
  if (!K.isTest(s)) return { ok: false, err: 'test_off' }; const n = Math.floor(amount); if (!Number.isFinite(n) || n < 1 || n > 1_000_000_000) return { ok: false, err: 'bad_amount' };
  if (kind === 'money') s.money += n; else if (kind === 'diamonds') s.diamonds += n; else P.pOf(s).goldTest += n;
  const a = s as any; (a.testLog ||= []).unshift({ kind, n, at: Date.now() }); if (a.testLog.length > 50) a.testLog.length = 50; return { ok: true };
}
