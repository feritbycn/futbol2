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

/** 21: haftalık gün seçimi — kariyer takviminden (gerçek sunucu zamanına bağlı kariyer günü) bugün+offset. */
export const dayOffset = (s: Save, o: number) => ((s as any).cal?.day ?? 0) + o;
export function byDay(s: Save, list: C.SkxMatch[], key: string): C.SkxMatch[] {
  const today = (s as any).cal?.day ?? 0; if (key === 'all') return list; if (key === 'today') return list.filter((m) => m.day <= today + 0 && m.day >= today); if (key === 'tomorrow') return list.filter((m) => m.day === today + 1);
  const m = /^d(\d)$/.exec(key); return m ? list.filter((x) => x.day === today + Number(m[1])) : list;
}

/** 23: Akıllı maç analizi. Girdi yalnız GEÇMİŞ ve açık veri (form, güç, gol ortalaması, sıra, iç saha, karşılaşma geçmişi). Seed/gelecek sonuç/RNG durumu ASLA girmez. */
export interface Analysis { probs: Record<'1' | 'X' | '2', number>; margin: number; quality: 'low' | 'mid' | 'high'; samples: number; factors: { key: string; h: string | number; a: string | number }[]; scenarios: { score: string; pct: number }[]; avgGoals: { h: number; a: number } }
const played = (s: Save, id: string, n: number) => s.fixtures.filter((f) => f.played && (f.home === id || f.away === id)).sort((a, b) => b.round - a.round).slice(0, n);
const gfga = (id: string, fx: Save['fixtures']) => { let gf = 0, ga = 0; for (const f of fx) { const h = f.home === id; gf += (h ? f.hg : f.ag) ?? 0; ga += (h ? f.ag : f.hg) ?? 0; } return { gf, ga, n: fx.length }; };
const pts = (id: string, fx: Save['fixtures']) => fx.reduce((t, f) => { const h = f.home === id, a = (h ? f.hg : f.ag) ?? 0, b = (h ? f.ag : f.hg) ?? 0; return t + (a > b ? 3 : a === b ? 1 : 0); }, 0);
const poisson = (l: number, k: number) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return (Math.exp(-l) * l ** k) / f; };
export function analyze(s: Save, m: C.SkxMatch, last = 5): Analysis {
  const hf = played(s, m.home, last), af = played(s, m.away, last); const base = C.winProbs(m.hp, m.ap);
  const fh = hf.length ? pts(m.home, hf) / (hf.length * 3) : 0.5, fa = af.length ? pts(m.away, af) / (af.length * 3) : 0.5; const rank = (id: string) => Object.values(s.table).sort((a: any, b: any) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga)).findIndex((r: any) => r.id === id) + 1; const rh = rank(m.home), ra = rank(m.away), nT = Math.max(2, Object.keys(s.table).length);
  const adj = Math.round((fh - fa) * 8 + (rh && ra ? ((ra - rh) / nT) * 6 : 0)); let h = Math.max(3, Math.min(90, base['1'] + adj)), x = base.X, a = Math.max(3, Math.min(90, base['2'] - adj)); const sum = h + x + a; h = Math.round((h / sum) * 100); x = Math.round((x / sum) * 100); a = 100 - h - x;
  const g1 = gfga(m.home, hf), g2 = gfga(m.away, af); const samples = hf.length + af.length; const lh = Math.max(0.3, ((g1.n ? g1.gf / g1.n : 1.3) + (g2.n ? g2.ga / g2.n : 1.3)) / 2 * 1.08), la = Math.max(0.3, ((g2.n ? g2.gf / g2.n : 1.3) + (g1.n ? g1.ga / g1.n : 1.3)) / 2 * 0.95);
  const sc: { score: string; pct: number }[] = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) sc.push({ score: `${i}-${j}`, pct: Math.round(poisson(lh, i) * poisson(la, j) * 1000) / 10 });
  const h2h = s.fixtures.filter((f) => f.played && ((f.home === m.home && f.away === m.away) || (f.home === m.away && f.away === m.home))).length;
  return { probs: { '1': h, X: x, '2': a }, margin: Math.max(5, Math.min(14, 14 - samples)), quality: samples >= 8 ? 'high' : samples >= 4 ? 'mid' : 'low', samples, avgGoals: { h: Math.round(lh * 10) / 10, a: Math.round(la * 10) / 10 },
    factors: [{ key: 'power', h: m.hp, a: m.ap }, { key: 'form', h: `${Math.round(fh * 100)}%`, a: `${Math.round(fa * 100)}%` }, { key: 'rank', h: rh || '-', a: ra || '-' }, { key: 'goals', h: g1.n ? (g1.gf / g1.n).toFixed(1) : '-', a: g2.n ? (g2.gf / g2.n).toFixed(1) : '-' }, { key: 'conceded', h: g1.n ? (g1.ga / g1.n).toFixed(1) : '-', a: g2.n ? (g2.ga / g2.n).toFixed(1) : '-' }, { key: 'h2h', h: h2h, a: h2h }, { key: 'home', h: '+', a: '' }],
    scenarios: sc.sort((p, q) => q.pct - p.pct).slice(0, 4) };
}
