import type { Save } from './state';
import * as C from './club';
import * as S from '@fi/shared';
import { MY_ID, leagueOf } from './state';
import { cupsOf, CUP_NAME_TR } from './cups';
import { calRead } from './calendar';

/** 29: Şampiyonluk kutlaması. Taban +memnuniyet (lig +10 / kupa +7) mevcut ödül sisteminde zaten uygulanır; burada ÇİFT uygulanmaz.
 *  Bir şampiyonluk için bir ana kutlama; küçük etkinlikler ayrı bekleme süresi ve sınırla. Maliyet önceden görünür, otomatik alınmaz. */
export type CelKind = 'meetup' | 'signing' | 'ceremony' | 'convoy' | 'festival';
export interface CelDef { kind: CelKind; cost: number; sat: number; main: boolean; cooldown: number; max: number; fans: number; morale: number }
export const CEL_DEFS: Record<CelKind, CelDef> = {
  meetup: { kind: 'meetup', cost: 2500, sat: 2, main: false, cooldown: 7, max: 2, fans: 0.1, morale: 0 }, signing: { kind: 'signing', cost: 5000, sat: 3, main: false, cooldown: 14, max: 1, fans: 0.15, morale: 1 },
  ceremony: { kind: 'ceremony', cost: 15000, sat: 5, main: true, cooldown: 0, max: 1, fans: 0.3, morale: 2 }, convoy: { kind: 'convoy', cost: 25000, sat: 7, main: true, cooldown: 0, max: 1, fans: 0.45, morale: 3 }, festival: { kind: 'festival', cost: 50000, sat: 10, main: true, cooldown: 0, max: 1, fans: 0.6, morale: 4 } };
export interface Occ { id: string; comp: string; season: number; name: string; day: number; main?: CelKind; used: Record<string, { n: number; last: number }> }
export interface CelState { list: Occ[] }
export const celOf = (s: Save): CelState => ((s as any).celeb ||= { list: [] } as CelState);
/** Gerçek şampiyonluk kayıtlarından (lig ve kupa sürümleri) kutlama fırsatlarını oluşturur. İdempotent. */
export function sync(s: Save): Occ[] {
  const st = celOf(s); const add = (comp: string, season: number, name: string) => { const id = `title:${season}:${comp}`; if (!st.list.some((o) => o.id === id)) st.list.unshift({ id, comp, season, name, day: calRead(s).day, used: {} }); };
  for (const ed of cupsOf(s).eds) if (ed.champion === MY_ID) add(ed.cup, ed.season, CUP_NAME_TR[ed.cup as keyof typeof CUP_NAME_TR] || ed.cup);
  for (const h of ((s as any).leagueTitles || []) as number[]) add('league', h, 'Lig şampiyonluğu');
  if (st.list.length > 30) st.list.length = 30; return st.list;
}
export function noteLeagueTitle(s: Save) { const a = s as any; (a.leagueTitles ||= []); if (!a.leagueTitles.includes(s.season)) a.leagueTitles.push(s.season); sync(s); }
export function check(s: Save, occId: string, kind: CelKind, now = calRead(s).day): { ok: boolean; err?: 'no_occasion' | 'main_used' | 'cooldown' | 'limit' | 'no_money'; left?: number } {
  const o = celOf(s).list.find((x) => x.id === occId); if (!o) return { ok: false, err: 'no_occasion' }; const d = CEL_DEFS[kind]; const u = o.used[kind];
  if (d.main && o.main) return { ok: false, err: 'main_used' }; if (u && u.n >= d.max) return { ok: false, err: 'limit' }; if (u && !d.main && now - u.last < d.cooldown) return { ok: false, err: 'cooldown', left: d.cooldown - (now - u.last) };
  if (s.money < d.cost) return { ok: false, err: 'no_money' }; return { ok: true };
}
export function run(s: Save, occId: string, kind: CelKind, quotedCost?: number): { ok: boolean; err?: string; sat?: number } {
  const d = CEL_DEFS[kind]; if (quotedCost != null && quotedCost !== d.cost) return { ok: false, err: 'price_changed' }; const c = check(s, occId, kind); if (!c.ok) return c; const o = celOf(s).list.find((x) => x.id === occId)!; const e = C.ensureEco(s); const n = (o.used[kind]?.n || 0) + 1;
  if (!C.book(s, { cat: 'events', amt: -d.cost, key: `celeb:${occId}:${kind}:${n}`, note: kind } as any)) return { ok: false, err: 'duplicate' };
  const before = e.sat; S.raiseSat(e, d.sat); S.fansBump(e, d.fans, leagueOf(s.leagueId).tier); s.morale = Math.max(0, Math.min(100, s.morale + d.morale)); e.repParts.success = Math.min(100, e.repParts.success + (d.main ? 1 : 0));
  o.used[kind] = { n, last: calRead(s).day }; if (d.main) o.main = kind; S.pushNews(e, { tone: 'pos', icon: 'trophy', key: 'news.celebration', p: { kind, name: o.name } }, s.season, s.round, false); return { ok: true, sat: Math.round((e.sat - before) * 10) / 10 };
}
