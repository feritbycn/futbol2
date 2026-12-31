// V4.3.265 — Arena maçında canlı taktik önerisi. Hesap shared/arena.counterPlan'dadır; burada yalnız NE ZAMAN yeni öneri çıkacağı yönetilir.
// Durum = rakibin taktiği ve dizilişi, skor farkı, maç bölümü. Aynı durumda uygulanan öneriden sonra yeni öneri çıkmaz; durum değişince yeniden hesaplanır. Hiçbir şey kendiliğinden uygulanmaz.
import * as S from '@fi/shared';
export type PlanIn = Omit<S.PlanCtx, 'last'> & { /** sahadaki 11 (mevki uyumu değişince yeniden hesap) */ xi: string };
const BANDS = [30, 65, 70, 75, 80];
export const situation = (x: Pick<PlanIn, 'opp' | 'oppForm' | 'diff' | 'minute'>) => JSON.stringify([x.opp, x.oppForm, Math.max(-3, Math.min(3, x.diff)), BANDS.filter((b) => x.minute >= b).length]);
export class Planner {
  private sit = ''; private key = ''; private cur: S.CounterPlan | null = null; private last: string[] = []; private used = new Set<string>();
  next(x: PlanIn): S.CounterPlan | null {
    const sit = situation(x); if (sit !== this.sit) { this.sit = sit; if (this.cur) this.last = [this.cur.formationId, ...this.last].slice(0, 3); this.key = ''; }
    const key = JSON.stringify([x.me, x.myForm, x.my, x.op, x.xi]); if (key === this.key) return this.cur; this.key = key; if (this.used.has(sit)) return (this.cur = null);
    const p = S.counterPlan({ ...x, last: this.last }); return (this.cur = p.formationId === x.myForm && !Object.keys(p.patch).length ? null : p);
  }
  /** Öneri sunucuda kabul edildi: aynı maç durumunda yeniden önerilmez. */
  done(sit: string) { this.used.add(sit); this.key = ''; }
}
/** Tüm taktik özellikleri: [alan, etiket anahtarı, değer ön eki ('' = açık/kapalı)] */
export const TAC_ROWS: [keyof S.Tactics, string, string][] = [['mentality', 'tactic.mentality', 'mentality.'], ['press', 'tactic.press', 'press.'], ['defLine', 'tactic.line', 'line.'], ['passing', 'tactic.passing', 'passing.'], ['tempo', 'tactic.tempo', 'tempo.'], ['attackSide', 'tactic.side', 'side.'], ['counter', 'tactic.counter', ''], ['possession', 'tactic.possession', 'poss.'], ['marking', 'tactic.marking', 'marking.'], ['tackling', 'tactic.tackling', 'tackling.'], ['offsideTrap', 'tactic.offside', ''], ['timeWasting', 'tactic.timeWasting', ''], ['wingBacksForward', 'tactic.wbForward', ''], ['forwardDrops', 'tactic.fwDrop', ''], ['midfieldSupport', 'tactic.midSupport', ''], ['gkDistribution', 'tactic.gk', 'gk.']];
const D = new Set(['mentality.defensive', 'mentality.balanced', 'mentality.attacking', 'mentality.veryAttacking', 'passing.short', 'passing.long', 'passing.direct', 'press.high', 'defLine.deep', 'defLine.high', 'tempo.slow', 'tempo.fast', 'attackSide.both', 'attackSide.center', 'counter.on', 'timeWasting.on']);
const ORDER: (keyof S.Tactics)[] = ['mentality', 'tempo', 'passing', 'press', 'defLine', 'attackSide', 'counter', 'timeWasting', 'possession'];
type T = (k: string, p?: Record<string, string | number>) => string;
export const tacVal = (t: T, k: keyof S.Tactics, v: any): string => { const r = TAC_ROWS.find((x) => x[0] === k)!; return v === undefined || v === null ? '—' : r[2] ? t(r[2] + v) : t(v ? 'common.on' : 'common.off'); };
/** Önerinin kısa cümleleri. Anlamlı bir cümlesi olmayan ayar (ör. "Normal"e dönüş) "Etiket: değer" yazılır; hiçbir değişiklik gizlenmez. */
export function planLines(t: T, p: S.CounterPlan, myForm: string): string[] {
  const a: string[] = [], b: string[] = []; if (p.formationId !== myForm) a.push(t('arena.m.d.form', { f: p.formationId }));
  for (const k of ORDER) { if (!(k in p.patch)) continue; const v = (p.patch as any)[k]; const id = `${k}.${v === true ? 'on' : v}`; if (D.has(id)) a.push(t(`arena.m.d.${id}`)); else b.push(`${t(TAC_ROWS.find((x) => x[0] === k)![1])}: ${tacVal(t, k, v)}`); }
  return [...a, ...b];
}
/** Rakibin iki taktik kaydı arasındaki fark: en çok iki satır. */
export function oppChange(t: T, a: any, b: any, fa: string, fb: string): string[] {
  const l: string[] = []; const ch = (k: string) => a && b && a[k] !== b[k];
  if (ch('press') && ['high', 'full'].includes(b.press)) l.push(t('arena.m.w.press')); else if (ch('press')) l.push(`${t('tactic.press')}: ${tacVal(t, 'press', b.press)}`);
  if (ch('mentality')) l.push(['attacking', 'veryAttacking'].includes(b.mentality) ? t('arena.m.w.attack') : `${t('tactic.mentality')}: ${tacVal(t, 'mentality', b.mentality)}`);
  for (const [k, lab] of TAC_ROWS) if (k !== 'press' && k !== 'mentality' && ch(k)) l.push(`${t(lab)}: ${tacVal(t, k, b[k])}`);
  if (fa !== fb) l.splice(Math.min(1, l.length), 0, `${t('arena.m.form')}: ${fa} → ${fb}`); return l.slice(0, 2);
}
