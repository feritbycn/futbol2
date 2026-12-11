// Antrenman/gelişim kartları (şartname §14) + TEST MODU. Kart doğrudan +GEN vermez: özellik puanı (+1/+2/+3/+5) verir; yaş, potansiyel, günlük/haftalık sınır ve azalan getiri uygulanır.
// TEST MODU (ayarlardan aç/kapat): kart alma butonu ve sınırların kaldırılması. Test kartları ayrı havuzdadır, mod kapalıyken görünmez/kullanılamaz; mod açıkken sunucuya seviye bildirimi gönderilmez.
import { DEV_BUILD, isTest, markDemo } from './devGate';
import type { Save } from './state';
import { calRead } from './calendar';
import { clamp, refreshOvr, type AttrKey, type Player } from '@fi/shared';

export type Quality = 'bronze' | 'silver' | 'gold' | 'premium';
export const QUALITIES: Quality[] = ['bronze', 'silver', 'gold', 'premium'];
export const POINTS: Record<Quality, number> = { bronze: 1, silver: 2, gold: 3, premium: 5 };
export const XP_POINTS: Record<Quality, number> = { bronze: 15, silver: 30, gold: 50, premium: 90 };
export type CardType = 'shot' | 'pass' | 'speed' | 'dribble' | 'defense' | 'physical' | 'stamina' | 'keeper' | 'vision' | 'finishing' | 'freekick' | 'penalty' | 'xp';
export const CARD_ATTR: Record<Exclude<CardType, 'xp'>, AttrKey> = { shot: 'shotPower', pass: 'shortPass', speed: 'pace', dribble: 'dribbling', defense: 'defending', physical: 'strength', stamina: 'stamina', keeper: 'reflexes', vision: 'vision', finishing: 'finishing', freekick: 'freeKick', penalty: 'penalties' };
export const CARD_TYPES = Object.keys(CARD_ATTR).concat('xp') as CardType[];
export const DAILY_CAP = 6, WEEKLY_CAP = 14, TEST_GRANT = 5, MAX_STACK = 999;
export interface CardRec { real: Record<string, number>; test: Record<string, number>; used: Record<string, { day: number; d: number; w: number; wk: number }>; log: { day: number; pid: string; key: string; gain: number; test?: boolean }[]; testGrants: number }
export const cardsOf = (s: Save): CardRec => { const a = s as any; return (a.cards ||= { real: {}, test: {}, used: {}, log: [], testGrants: 0 } as CardRec); };
export { isTest } from './devGate';
export const setTestMode = (s: Save, on: boolean) => { if (!DEV_BUILD) return; (s.settings as any).testMode = !!on; if (on) markDemo(s); };
const key = (t: CardType, q: Quality) => `${t}:${q}`;
export const count = (s: Save, t: CardType, q: Quality) => { const c = cardsOf(s); return (c.real[key(t, q)] || 0) + (isTest(s) ? (c.test[key(t, q)] || 0) : 0); };
export const total = (s: Save) => CARD_TYPES.reduce((a, t) => a + QUALITIES.reduce((b, q) => b + count(s, t, q), 0), 0);
/** Gerçek kaynaktan kart ekler (görev/paket/mağaza). */
export function grant(s: Save, t: CardType, q: Quality, n = 1) { const c = cardsOf(s); c.real[key(t, q)] = Math.min(MAX_STACK, (c.real[key(t, q)] || 0) + n); }
/** TEST: her tür × kaliteden TEST_GRANT adet. Yalnız test modu açıkken. */
export function grantTest(s: Save): { ok: boolean; err?: string; n?: number } {
  if (!isTest(s)) return { ok: false, err: 'test_off' }; const c = cardsOf(s); let n = 0;
  for (const t of CARD_TYPES) for (const q of QUALITIES) { c.test[key(t, q)] = Math.min(MAX_STACK, (c.test[key(t, q)] || 0) + TEST_GRANT); n += TEST_GRANT; } c.testGrants++; return { ok: true, n };
}
export const clearTest = (s: Save) => { cardsOf(s).test = {}; };
const dayKey = (s: Save) => calRead(s).day;
function usage(s: Save, p: Player) { const c = cardsOf(s), d = dayKey(s), wk = Math.floor(d / 7); const u = (c.used[p.id] ||= { day: d, d: 0, w: 0, wk }); if (u.day !== d) { u.day = d; u.d = 0; } if (u.wk !== wk) { u.wk = wk; u.w = 0; } return u; }
export interface Preview { ok: boolean; err?: string; attr?: AttrKey; before?: number; after?: number; gain: number; xp?: number }
/** Kullanım öncesi beklenen fark (tüketmez). */
export function preview(s: Save, pid: string, t: CardType, q: Quality): Preview {
  const p = s.players.find((x) => x.id === pid); if (!p) return { ok: false, err: 'no_player', gain: 0 }; if ((p as any)._loanId) return { ok: false, err: 'loaned', gain: 0 }; if (count(s, t, q) <= 0) return { ok: false, err: 'no_card', gain: 0 };
  if (t === 'xp') return { ok: true, gain: 0, xp: XP_POINTS[q] };
  if (t === 'keeper' && p.position !== 'GK') return { ok: false, err: 'gk_only', gain: 0 }; if (t !== 'keeper' && p.position === 'GK') return { ok: false, err: 'not_gk', gain: 0 };
  const attr = CARD_ATTR[t], before = p.attrs[attr]; const test = isTest(s); let pts = POINTS[q];
  if (!test) {
    const u = usage(s, p); pts = Math.min(pts, DAILY_CAP - u.d, WEEKLY_CAP - u.w); if (pts <= 0) return { ok: false, err: 'cap', attr, before, gain: 0 };
    const ageF = p.age <= 21 ? 1 : p.age <= 26 ? 0.85 : p.age <= 30 ? 0.6 : 0.4; const dim = before >= 85 ? 0.4 : before >= 75 ? 0.7 : 1; pts = Math.max(1, Math.round(pts * ageF * dim));
    if (p.ovr >= p.potential) return { ok: false, err: 'potential', attr, before, gain: 0 };
  }
  const after = clamp(before + pts, 1, 99); return { ok: after > before, err: after > before ? undefined : 'maxed', attr, before, after, gain: after - before };
}
export function use(s: Save, pid: string, t: CardType, q: Quality): Preview {
  const pv = preview(s, pid, t, q); if (!pv.ok) return pv; const p = s.players.find((x) => x.id === pid)!; const c = cardsOf(s), k = key(t, q); const test = isTest(s);
  if (t !== 'xp' && !test) { const probe: Player = { ...p, attrs: { ...p.attrs, [pv.attr!]: pv.after! } }; refreshOvr(probe); if (probe.ovr > p.potential) return { ok: false, err: 'potential', gain: 0 }; }
  // tüketim yalnız tüm kontroller geçince: önce gerçek kart, yoksa test havuzu
  let fromTest = false; if ((c.real[k] || 0) > 0) c.real[k]--; else { c.test[k]--; fromTest = true; }
  if (t === 'xp') { p.xp += pv.xp!; while (p.xp >= 60 + p.level * 14 && p.level < 100) { p.xp -= 60 + p.level * 14; p.level++; p.devPoints++; } c.log.push({ day: dayKey(s), pid, key: k, gain: pv.xp!, test: fromTest }); }
  else { p.attrs[pv.attr!] = pv.after!; refreshOvr(p); if (!test) { const u = usage(s, p); u.d += pv.gain; u.w += pv.gain; } c.log.push({ day: dayKey(s), pid, key: k, gain: pv.gain, test: fromTest }); }
  if (c.log.length > 200) c.log.splice(0, c.log.length - 200); return pv;
}
