import { getLang } from '../i18n';
import type { Player } from '@fi/shared';
export type CardView = 'ovr' | 'age' | 'fit' | 'goals' | 'value';
export const CARD_VIEWS: [CardView, string, string][] = [['ovr', 'GEN', 'OVR'], ['age', 'Yaş', 'Age'], ['fit', 'Kondisyon', 'Fitness'], ['goals', 'Gol', 'Goals'], ['value', 'Değer', 'Value']];
/** Kartın ikincil bilgisi: yalnız sunum; veri oyuncu kimliğinden okunur, eksik veri sıfır gibi gösterilmez. */
export function cardInfo(p: Player, v: CardView): { label: string; value: string } {
  const tr = getLang() === 'tr';
  if (v === 'age') return { label: tr ? 'Yaş' : 'Age', value: `${p.age}` };
  if (v === 'fit') return { label: tr ? 'Kond.' : 'Fit.', value: `%${Math.round(p.fitness)}` };
  if (v === 'value') return { label: tr ? 'Değer' : 'Value', value: `${Math.round(p.marketValue).toLocaleString('tr-TR')} Altın` };
  if (v === 'goals') { const st: any = (p as any).stats; const has = st && typeof st.goals === 'number' && st.apps > 0; return { label: tr ? 'Gol (kariyer, lig)' : 'Goals (career, league)', value: p.position === 'GK' || !has ? '—' : `${st.goals}` }; }
  return { label: 'GEN', value: `${p.ovr}` };
}
export const CardInfoChip = ({ p, v }: { p: Player; v: CardView }) => { if (v === 'ovr') return null; const i = cardInfo(p, v); return <div className="cinfo" title={`${i.label} ${i.value}`}><small>{i.label}</small><b>{i.value}</b></div>; };
