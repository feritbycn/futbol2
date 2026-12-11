// Oyuncu değişikliği bildirimi: motor olayından (sub) gösterim öğesi üretir; neden yalnız motor/TD verisinden gelir (uydurma yok).
import type { MatchEvent } from '@fi/match-engine';


const INJ_TR: Record<string, string> = { muscle: 'Adale sakatlığı', fatigue: 'Kramp / aşırı yüklenme', ankle: 'Ayak bileği sakatlığı', knee: 'Diz sakatlığı', contact: 'Darbe sakatlığı', long: 'Uzun süreli sakatlık' };
const INJ_EN: Record<string, string> = { muscle: 'Muscle injury', fatigue: 'Cramp / overload', ankle: 'Ankle injury', knee: 'Knee injury', contact: 'Contact injury', long: 'Long-term injury' };
const REASONS: Record<string, [string, string]> = {
  tactical: ['Taktiksel değişiklik', 'Tactical change'], fatigue: ['Yorgunluk', 'Fatigue'], injury: ['Sakatlık', 'Injury'], muscle: ['Adale atması', 'Muscle spasm'], cramp: ['Kramp', 'Cramp'],
  precaution: ['Tedbir amaçlı değişiklik', 'Precautionary change'], form: ['Düşük performans', 'Poor performance'], yellowRisk: ['İkinci sarı kart riski', 'Second-yellow risk'],
  protect: ['Skoru koruma', 'Protecting the lead'], attack: ['Hücum takviyesi', 'Attacking reinforcement'], youth: ['Genç oyuncuya şans verme', 'Chance for a youngster'], user: ['Kullanıcı tercihi', 'User choice'],
  redCard: ['Kırmızı kart sonrası düzenleme', 'Red-card reshape'],
};
export const reasonText = (key: string, tr: boolean, injuryType?: string) => { if (key === 'injury' && injuryType) return (tr ? INJ_TR : INJ_EN)[injuryType] || REASONS.injury[tr ? 0 : 1]; const r = REASONS[key] || REASONS.tactical; return r[tr ? 0 : 1]; };
export const injuryText = (type: string, tr: boolean) => (tr ? INJ_TR : INJ_EN)[type] || type;

/** Neden: motor kuralı (rule) veya komutla gelen reason; ikisi de yoksa ve çıkan oyuncunun sakatlık olayı varsa sakatlık; aksi halde kullanıcı tercihi. */
export function reasonOf(ev: MatchEvent, all: MatchEvent[], mine: boolean): { key: string; injuryType?: string } {
  const d: any = ev.data || {}; const outId = ev.otherId; const inj = all.find((e) => e.type === 'injury' && e.playerId === outId && e.tick <= ev.tick);
  if (d.rule === 'injurySub' || (inj && d.rule !== 'lowFitnessSub')) return { key: 'injury', injuryType: inj?.data?.type as string | undefined };
  if (d.rule === 'lowFitnessSub') return { key: 'fatigue' };
  if (d.rule === 'redCardReshape') return { key: 'redCard' };
  if (typeof d.reason === 'string' && REASONS[d.reason]) return { key: d.reason };
  if (d.auto) return { key: 'tactical' };
  return { key: mine ? 'user' : 'tactical' };
}
export const surname = (n: string) => { const p = n.trim().split(/\s+/); return p.length > 1 ? p.slice(1).join(' ') : p[0] || ''; };

