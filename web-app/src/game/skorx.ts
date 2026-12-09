// 37/64 SkorX yardımcıları: tarih/rekabet/ülke/cinsiyet/favori/arama süzgeci, favori kulüpler, doğruluk grafiği, yaklaşan maç. Salt okunur + favori listesi; para/TP etkisi yok.
import type { Save } from './state';
import * as C from './club';
import { calRead } from './calendar';

export type DayF = 'all' | 'today' | 'tomorrow' | 'date';
export interface Filt { day: DayF; date: number; comp: string; country: string; gender: 'all' | 'M' | 'F'; fav: boolean; q: string }
export const newFilt = (): Filt => ({ day: 'all', date: 0, comp: 'all', country: 'all', gender: 'all', fav: false, q: '' });
export const favOf = (s: Save): string[] => (C.ensureEco(s).skx.fav ||= []);
export function toggleFav(s: Save, club: string): boolean { const f = favOf(s), i = f.indexOf(club); if (i >= 0) f.splice(i, 1); else if (f.length < 20) f.push(club); else return false; return true; }
export function applyFilter(s: Save, list: C.SkxMatch[], f: Filt): C.SkxMatch[] {
  const today = calRead(s).day, fav = favOf(s), q = f.q.trim().toLocaleLowerCase('tr');
  return list.filter((m) => (f.day === 'all' || (f.day === 'today' ? m.day <= today || (m.comp === 'league' && m.round === s.round) : f.day === 'tomorrow' ? m.day === today + 1 : m.day === f.date))
    && (f.comp === 'all' || (f.comp === 'cups' ? m.comp !== 'league' : m.comp === f.comp)) && (f.country === 'all' || m.country === f.country) && (f.gender === 'all' || m.gender === f.gender)
    && (!f.fav || fav.includes(m.home) || fav.includes(m.away)) && (!q || m.hn.toLocaleLowerCase('tr').includes(q) || m.an.toLocaleLowerCase('tr').includes(q) || m.compName.toLocaleLowerCase('tr').includes(q)));
}
export const countriesOf = (list: C.SkxMatch[]) => [...new Set(list.map((m) => m.country))].sort();
/** Doğruluk grafiği: son 7 günde sonuçlanan kupon bacaklarının doğru/toplam sayısı. */
export function dailyAccuracy(s: Save, days = 7, now = Date.now()) {
  const cps = C.ensureEco(s).skx.coupons || [], out: { day: string; ok: number; total: number }[] = [];
  for (let i = days - 1; i >= 0; i--) { const d = new Date(now - i * 86400000).toISOString().slice(0, 10); const legs = cps.filter((c) => new Date(c.at).toISOString().slice(0, 10) === d).flatMap((c) => c.legs).filter((l) => l.status === 'correct' || l.status === 'wrong'); out.push({ day: d, ok: legs.filter((l) => l.status === 'correct').length, total: legs.length }); }
  return out;
}
export const legTotals = (s: Save) => { const legs = (C.ensureEco(s).skx.coupons || []).flatMap((c) => c.legs); return { ok: legs.filter((l) => l.status === 'correct').length, wrong: legs.filter((l) => l.status === 'wrong').length, pending: legs.filter((l) => l.status === 'pending').length }; };
export const upcoming = (s: Save) => C.skxMatches(s)[0] || null;
