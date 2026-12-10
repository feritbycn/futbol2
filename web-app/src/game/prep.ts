import type { Save } from './state';
import * as C from './club';
import { MY_ID, myFixture } from './state';
import { liveMatchId } from './live';

/** 32 (kötü performans analizi + destek) ve 33 (maç öncesi prim). Etkiler "bir maçlık geçici": maç bitince kalkar. Yalnız serbest kariyer; resmî klan maçında etki yok. */
export interface Temp { fid: string; moraleD: number; fit: Record<string, number>; reserve?: number; prime?: { amt: number; cond: boolean }; used: string[] }
export const tempOf = (s: Save): Temp | null => (s as any).prepTemp || null;
const ensureTemp = (s: Save, fid: string): Temp => { const a = s as any; if (!a.prepTemp || a.prepTemp.fid !== fid) a.prepTemp = { fid, moraleD: 0, fit: {}, used: [] }; return a.prepTemp; };
const XI = (s: Save) => s.players.filter((p) => s.lineupIds.includes(p.id));

/* ---- 32 ---- */
export type Cause = 'fitness' | 'morale' | 'defense' | 'chemistry' | 'opponent' | 'injury' | 'attack';
export interface Reason { kind: Cause; value: number; text: string }
export function slumpActive(s: Save): { active: boolean; why?: 'streak3' | 'lost4of5'; n?: number } {
  const h = s.history; if (h.length < 3) return { active: false }; let streak = 0; for (const x of h) { if (x.gf < x.ga) streak++; else break; } if (streak >= 3) return { active: true, why: 'streak3', n: streak };
  const l5 = h.slice(0, 5); if (l5.length === 5 && l5.filter((x) => x.gf < x.ga).length >= 4) return { active: true, why: 'lost4of5', n: 4 }; return { active: false };
}
/** Nedenler yalnız gerçek veriden: kondisyon/moral ortalaması, yenilen gol, uyum, sakat ilk 11, şut verimi. */
export function reasons(s: Save): Reason[] {
  const out: Reason[] = []; const xi = XI(s); const avg = (f: (p: any) => number) => (xi.length ? Math.round(xi.reduce((t, p) => t + f(p), 0) / xi.length) : 0); const l5 = s.history.slice(0, 5);
  const fit = avg((p) => p.fitness); if (fit < 70) out.push({ kind: 'fitness', value: fit, text: `Ortalama kondisyon ${fit}` }); const mor = avg((p) => p.morale); if (mor < 50) out.push({ kind: 'morale', value: mor, text: `Ortalama moral ${mor}` });
  const ga = l5.length ? Math.round((l5.reduce((t, x) => t + x.ga, 0) / l5.length) * 10) / 10 : 0; if (ga >= 2) out.push({ kind: 'defense', value: ga, text: `Maç başı ${ga} gol yendi` }); if (s.chemistry < 50) out.push({ kind: 'chemistry', value: Math.round(s.chemistry), text: `Takım uyumu ${Math.round(s.chemistry)}` });
  const inj = s.players.filter((p) => p.injury && (s.lineupIds.includes(p.id) || p.ovr >= 70)).length; if (inj >= 2) out.push({ kind: 'injury', value: inj, text: `${inj} önemli oyuncu sakat` });
  const sh = l5.filter((x) => x.st).reduce((a, x) => ({ on: a.on + (x.home ? x.st!.onT[0] : x.st!.onT[1]), g: a.g + x.gf }), { on: 0, g: 0 }); if (sh.on >= 8 && sh.g / sh.on < 0.2) out.push({ kind: 'attack', value: Math.round((sh.g / sh.on) * 100), text: `İsabetli şutların %${Math.round((sh.g / sh.on) * 100)}'i gol` });
  return out;
}
export function advice(s: Save) { const r = reasons(s).map((x) => x.kind); const a: string[] = []; if (r.includes('fitness')) a.push('rotation'); if (r.includes('morale')) a.push('rest'); if (r.includes('defense') || r.includes('chemistry')) a.push('tactic'); if (r.includes('injury')) a.push('staff'); if (!a.length) a.push('none'); return a; }
export const TEAM_SUPPORT = { morale: 3, fitness: 4 } as const;
/** Takım desteği (reklam doğrulaması çağıran tarafta yapılır): yalnız kötü seri varken, fikstür başına her türden bir kez; bir maçlık geçici. */
export function teamSupport(s: Save, kind: 'morale' | 'fitness'): { ok: boolean; err?: string; delta?: number } {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; if (!slumpActive(s).active) return { ok: false, err: 'no_slump' }; const f = myFixture(s); if (!f) return { ok: false, err: 'no_fixture' }; const t = ensureTemp(s, f.id); if (t.used.includes(`team:${kind}`)) return { ok: false, err: 'already_used' };
  if (kind === 'morale') { const before = s.morale; s.morale = Math.min(100, s.morale + TEAM_SUPPORT.morale); t.moraleD += s.morale - before; } else for (const p of XI(s)) { const b = p.fitness; p.fitness = Math.min(100, p.fitness + TEAM_SUPPORT.fitness); t.fit[p.id] = (t.fit[p.id] || 0) + (p.fitness - b); }
  t.used.push(`team:${kind}`); return { ok: true, delta: TEAM_SUPPORT[kind] };
}

/* ---- 33 ---- */
export const PRIME_TIERS = [{ amt: 0, pts: 0 }, { amt: 1000, pts: 2 }, { amt: 5000, pts: 5 }, { amt: 10000, pts: 8 }, { amt: 25000, pts: 10 }] as const;
export type PrimeCtx = 'derby' | 'league_critical' | 'cup' | 'promotion' | 'title' | 'normal';
export const CTX_BONUS: Record<PrimeCtx, number> = { derby: 2, league_critical: 1, cup: 1, promotion: 1, title: 2, normal: 0 };
export function ctxOf(s: Save, f: { home: string; away: string; id: string; round: number }): PrimeCtx { const opp = f.home === MY_ID ? f.away : f.home; if (C.isDerby(s, opp)) return 'derby'; const left = ((s as any).fixtures.filter((x: any) => x.home === MY_ID || x.away === MY_ID).length) - f.round; if (left <= 3) return 'title'; return 'normal'; }
/** Diminishing returns: moral yükseldikçe etki azalır, 100 üst sınır; rakip gücü/taktik etkisi korunur (yalnız moral puanı eklenir). */
export function primeGain(morale: number, pts: number) { return Math.max(0, Math.min(100 - morale, Math.round(pts * Math.max(0.2, 1 - morale / 110) * 10) / 10)); }
export function setPrime(s: Save, tier: number, conditional: boolean, quotedAmt?: number): { ok: boolean; err?: string } {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; const f = myFixture(s); if (!f) return { ok: false, err: 'no_fixture' }; const T = PRIME_TIERS[tier]; if (!T) return { ok: false, err: 'bad_tier' }; if (quotedAmt != null && quotedAmt !== T.amt) return { ok: false, err: 'price_changed' };
  const t = ensureTemp(s, f.id); if (t.prime) return { ok: false, err: 'already_set' }; if (!T.amt) { t.prime = { amt: 0, cond: false }; return { ok: true }; } if (s.money < T.amt) return { ok: false, err: 'no_money' };
  if (!C.book(s, { cat: 'staff', amt: -T.amt, key: `prime:${f.id}`, note: conditional ? 'prime-reserve' : 'prime' } as any)) return { ok: false, err: 'duplicate' };
  t.prime = { amt: T.amt, cond: conditional }; if (conditional) t.reserve = T.amt; const gain = primeGain(s.morale, T.pts + CTX_BONUS[ctxOf(s, f)]); s.morale += gain; t.moraleD += gain; return { ok: true };
}
/** Maç bitince: geçici etkiler kalkar; şartlı prim — galibiyette tek ödeme (rezerv kalır), değilse iade. */
export function afterMatch(s: Save, f: { id: string }, won: boolean) {
  const t = tempOf(s); if (!t || t.fid !== f.id) return; s.morale = Math.max(0, Math.min(100, s.morale - t.moraleD)); for (const p of s.players) if (t.fit[p.id]) p.fitness = Math.max(0, p.fitness - t.fit[p.id]);
  if (t.reserve && !won) C.book(s, { cat: 'staff', amt: t.reserve, key: `primeref:${f.id}`, note: 'prime-refund' } as any); (s as any).prepTemp = null;
}
/** Şampiyonluk primi: sezon sözleşmesine bağlı, kutlama bütçesinden ayrı; gerçekleşince bir kez ödenir. */
export const CHAMP_PRIME_MAX = 100000;
export function setChampPrime(s: Save, amt: number): { ok: boolean; err?: string } { const a = s as any; if (amt < 0 || amt > CHAMP_PRIME_MAX) return { ok: false, err: 'out_of_range' }; if (liveMatchId()) return { ok: false, err: 'in_match' }; (a.champPrime ||= {})[s.season] = Math.round(amt); return { ok: true }; }
export function payChampPrime(s: Save): number { const a = s as any; const amt = a.champPrime?.[s.season] || 0; if (!amt) return 0; if (!C.book(s, { cat: 'staff', amt: -amt, key: `champprime:${s.season}`, note: 'champ-prime' } as any)) return 0; return amt; }
