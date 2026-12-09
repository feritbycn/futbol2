import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID } from './state';
import * as C from './club';
import * as K from './careerHist';
import { calRead } from './calendar';

/**
 * 54/64 Kulüp efsaneleri.
 * - Efsane unvanı yalnızca kulüpteki GERÇEK kariyer kayıtlarından (careerHist) süre + sportif katkı eşiğiyle kazanılır; satın alınamaz, kalıcıdır.
 * - Rekor tabloları (maç/gol/asist/kupa, sezon rekorları) aynı kayıtlardan; "önceki toplam" (kulübü bilinmeyen) satırlar kulüp rekoruna SAYILMAZ.
 * - Jübile: emekli efsane için tören maçı. RESMİ DEĞİL: fikstür, puan tablosu, maç geçmişi, oyuncu/kariyer istatistiği değişmez. Geliri sınırlı (ortalama iç saha hasılatının yarısı).
 */
export const LEGEND = { seasons: 5, apps: 100, goals: 50, assists: 40, trophies: 3, trophyApps: 60 } as const;
export const TESTIMONIAL_RATE = 0.5, GATE_SAMPLE = 10, PLAN_LEAD_DAYS = 7;
export interface Prof { id: string; name: string; pos: string; portrait?: string; seasons: number; apps: number; goals: number; assists: number; trophies: number; awards: number; retired: boolean; active: boolean; firstSeason: number | null; lastSeason: number | null }
export interface Tribute { id: string; name: string; season: number; day: number; done?: { income: number; gate: number; day: number }; official: false }
export interface LState { v: 1; inducted: Record<string, { season: number }>; tributes: Tribute[] }
export const lof = (s: Save): LState => { const a = s as any; return (a.legends ||= { v: 1, inducted: {}, tributes: [] } as LState); };

export function profile(s: Save, id: string): Prof | null {
  const c = K.careerOf(s, id); if (!c) return null; const rows = c.rows.filter((r) => r.club === MY_ID && r.comp !== 'prior'); const seasons = new Set(rows.filter((r) => r.apps > 0).map((r) => r.season));
  const ho = K.honours(s, id); const active = s.players.some((p) => p.id === id);
  return { id, name: c.name, pos: c.pos, portrait: c.portrait, seasons: seasons.size, apps: rows.reduce((t, r) => t + r.apps, 0), goals: rows.reduce((t, r) => t + r.goals, 0), assists: rows.reduce((t, r) => t + r.assists, 0), trophies: ho.filter((h) => h.kind !== 'award').length, awards: ho.filter((h) => h.kind === 'award').length, retired: !active && c.end?.kind === 'retired', active,
    firstSeason: seasons.size ? Math.min(...[...seasons].map(Number)) : null, lastSeason: seasons.size ? Math.max(...[...seasons].map(Number)) : null };
}
/** Süre + sportif katkı eşiği (kulüpte kayıtlı sezon ≥ 5 ve [≥100 maç | ≥50 gol | ≥40 asist | ≥3 kupa & ≥60 maç]). */
export const qualifies = (p: Prof) => p.seasons >= LEGEND.seasons && (p.apps >= LEGEND.apps || p.goals >= LEGEND.goals || p.assists >= LEGEND.assists || (p.trophies >= LEGEND.trophies && p.apps >= LEGEND.trophyApps));
/** Sezon sonu: yeni efsaneleri onurlandırır (bir kez, kalıcı). */
export function refresh(s: Save): string[] {
  const st = lof(s), added: string[] = [];
  for (const r of K.roster(s)) { if (st.inducted[r.id]) continue; const p = profile(s, r.id); if (p && qualifies(p)) { st.inducted[r.id] = { season: s.season }; added.push(r.id); S.pushNews(C.ensureEco(s), { tone: 'pos', icon: 'star', key: 'news.legend', p: { name: p.name } }, s.season, s.round, false); } }
  return added;
}
export const isLegend = (s: Save, id: string) => !!lof(s).inducted[id];
export function hallOfFame(s: Save): (Prof & { since: number; tribute?: Tribute })[] {
  const st = lof(s); return Object.entries(st.inducted).map(([id, v]) => ({ p: profile(s, id), v })).filter((x) => x.p).map((x) => ({ ...x.p!, since: x.v.season, tribute: st.tributes.find((t) => t.id === x.p!.id) })).sort((a, b) => b.apps - a.apps || a.name.localeCompare(b.name));
}
export interface RecRow { id: string; name: string; value: number; season?: number }
const top = (rows: RecRow[], n = 5) => rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value || (a.season ?? 0) - (b.season ?? 0) || (a.id < b.id ? -1 : 1)).slice(0, n);
/** Kulüp rekorları: yalnız kulübü bilinen gerçek kayıtlar (önceki toplam hariç). */
export function records(s: Save) {
  const all = K.roster(s).map((r) => profile(s, r.id)).filter(Boolean) as Prof[]; const rows: { id: string; name: string; season: number; goals: number; assists: number; apps: number }[] = [];
  for (const r of K.roster(s)) { const c = K.careerOf(s, r.id); if (!c) continue; const by = new Map<number, { goals: number; assists: number; apps: number }>(); for (const x of c.rows) { if (x.club !== MY_ID || x.comp === 'prior' || x.season == null) continue; const t = by.get(x.season) || { goals: 0, assists: 0, apps: 0 }; t.goals += x.goals; t.assists += x.assists; t.apps += x.apps; by.set(x.season, t); } for (const [season, t] of by) rows.push({ id: r.id, name: c.name, season, ...t }); }
  return {
    apps: top(all.map((p) => ({ id: p.id, name: p.name, value: p.apps }))), goals: top(all.map((p) => ({ id: p.id, name: p.name, value: p.goals }))), assists: top(all.map((p) => ({ id: p.id, name: p.name, value: p.assists }))), trophies: top(all.map((p) => ({ id: p.id, name: p.name, value: p.trophies }))),
    seasonGoals: top(rows.map((r) => ({ id: r.id, name: r.name, value: r.goals, season: r.season }))), seasonAssists: top(rows.map((r) => ({ id: r.id, name: r.name, value: r.assists, season: r.season }))), seasonApps: top(rows.map((r) => ({ id: r.id, name: r.name, value: r.apps, season: r.season }))),
  };
}
const avgGate = (s: Save): number => { const e = C.ensureEco(s); const g = e.ledger.filter((x) => x.cat === 'tickets' && x.amt > 0).slice(-GATE_SAMPLE).map((x) => x.amt); return g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0; };
export const estimate = (s: Save) => Math.round(avgGate(s) * TESTIMONIAL_RATE);
/** Rakipsiz bir gün: lig maçı (matchDay) ve kupa günü (matchDay+3) hariç. */
export function freeDay(s: Save, from: number): number { const rounds = Math.max(1, ...s.fixtures.map((f) => f.round)); const busy = new Set<number>(); for (let r = 1; r <= rounds; r++) { busy.add(S.matchDay(r)); busy.add(S.matchDay(r) + 3); } let d = from; while (busy.has(d)) d++; return d; }
export type PlanErr = 'not_legend' | 'not_retired' | 'already' | 'pending' | 'season_over';
export function canPlan(s: Save, id: string): { ok: true } | { ok: false; err: PlanErr } {
  const st = lof(s); if (!st.inducted[id]) return { ok: false, err: 'not_legend' }; const p = profile(s, id); if (!p || !p.retired) return { ok: false, err: 'not_retired' };
  if (st.tributes.some((t) => t.id === id)) return { ok: false, err: st.tributes.find((t) => t.id === id)!.done ? 'already' : 'pending' }; if (st.tributes.some((t) => !t.done)) return { ok: false, err: 'pending' };
  const rounds = Math.max(1, ...s.fixtures.map((f) => f.round)); if (calRead(s).day + PLAN_LEAD_DAYS >= S.seasonEndDay(rounds)) return { ok: false, err: 'season_over' }; return { ok: true };
}
export function plan(s: Save, id: string): { ok: true; day: number } | { ok: false; err: PlanErr } {
  const g = canPlan(s, id); if (!g.ok) return g; const day = freeDay(s, calRead(s).day + PLAN_LEAD_DAYS); lof(s).tributes.push({ id, name: K.careerOf(s, id)!.name, season: s.season, day, official: false }); return { ok: true, day };
}
/** Günü gelen jübile yapılır: gelir bir kez (anahtarlı); resmi kayıtlara dokunulmaz. */
export function settleDue(s: Save) {
  const st = lof(s); const today = calRead(s).day;
  for (const t of st.tributes) { if (t.done || !(t.season < s.season || (t.season === s.season && today >= t.day))) continue; const gate = Math.round(avgGate(s)), income = Math.round(gate * TESTIMONIAL_RATE);
    if (income > 0) C.book(s, { cat: 'events', amt: income, key: `testimonial:${t.id}`, note: 'testimonial' }); t.done = { income, gate, day: t.day }; S.pushNews(C.ensureEco(s), { tone: 'pos', icon: 'star', key: 'news.testimonial', p: { name: t.name, income } }, s.season, s.round, false); }
}
