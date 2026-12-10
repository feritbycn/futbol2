/** Maç olayı duraklaması: gol/kırmızı/penaltı/sakatlık/VAR/devre arası. Saf fonksiyonlar; süreler yönetim panelinden (VC.cfg.pause). Sarı kart, ofsayt, oyuncu değişikliği duraklatmaz. */
import { VC } from './varCfg';
export type HoldKind = 'goal' | 'red' | 'penalty' | 'injury' | 'var' | 'ht';
export interface HoldEv { type: string; data?: Record<string, any> | undefined }
const KIND: Record<string, HoldKind> = { goal: 'goal', penaltyScored: 'goal', red: 'red', secondYellow: 'red', penaltyAwarded: 'penalty', injury: 'injury', varReview: 'var', halftime: 'ht' };
export const kindOf = (e: HoldEv): HoldKind | null => KIND[e.type] || null;
export function msOf(k: HoldKind, e?: HoldEv): number {
  const c = VC.cfg; if (!c.pause.on) return 0; if (k === 'var') return !c.enabled || (e?.data?.subject && (c.types as any)[String(e.data.subject)] === false) ? 0 : c.reviewMs; if (k === 'ht') return c.pause.halftime; return c.pause[k];
}
/** Bir tick'in olaylarından en uzun duraklama (süreler toplanmaz: aynı pozisyondaki gol+penaltı tek duraklama). */
export function holdFor(evs: HoldEv[]): { ms: number; kind: HoldKind } | null {
  let best: { ms: number; kind: HoldKind } | null = null;
  for (const e of evs) { const k = kindOf(e); if (!k) continue; const ms = msOf(k, e); if (ms > 0 && (!best || ms > best.ms || (ms === best.ms && k === 'var'))) best = { ms, kind: k }; }
  return best;
}
/** Başlık ikonu durumu. */
export type LiveState = 'play' | 'pause' | 'var' | 'ht' | 'done';
export const stateOf = (kind: HoldKind | undefined): LiveState => (kind === 'var' ? 'var' : kind === 'ht' ? 'ht' : kind ? 'pause' : 'play');
