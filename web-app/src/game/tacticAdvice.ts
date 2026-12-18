/** V4.3.111: Canlı maçta "Önerilen taktik". Saf fonksiyon; yalnızca motorun gerçek taktik alanlarını önerir (sunucu/motor aynı komutla doğrular). Kazanmayı garanti etmez. */
import type { Tactics } from '@fi/shared';
export type TPatch = Partial<Pick<Tactics, 'mentality' | 'attackSide' | 'tempo' | 'press' | 'passing' | 'defLine' | 'counter'>>;
export interface TAdvice { id: string; patch: TPatch; tr: string; en: string; warn: { tr: string; en: string }[]; sig: string }
export const ADVICE_MIN_MINUTE = 50;

const KEYS: (keyof TPatch)[] = ['mentality', 'attackSide', 'tempo', 'press', 'passing', 'defLine', 'counter'];
const oppSig = (o: Tactics) => `${o.mentality}|${o.defLine}|${o.press}|${o.offsideTrap ? 1 : 0}|${o.counter ? 1 : 0}`;

export function adviseTactic(me: Tactics, opp: Tactics, minute: number, myGoals: number, oppGoals: number): TAdvice | null {
  if (minute < ADVICE_MIN_MINUTE || minute > 88 || myGoals > oppGoals) return null; // yalnızca berabere/geride, maçın ilerleyen dakikalarında
  const oppHigh = opp.defLine === 'high' || opp.offsideTrap;
  const oppDeep = opp.defLine === 'deep' || opp.mentality === 'veryDefensive' || opp.mentality === 'defensive';
  const oppAtt = opp.mentality === 'attacking' || opp.mentality === 'veryAttacking';
  const oppPress = opp.press === 'high' || opp.press === 'full';
  let id: string, patch: TPatch, tr: string, en: string;
  if (oppHigh) { id = 'behind'; patch = { mentality: 'attacking', passing: 'direct', tempo: 'fast', counter: true }; tr = 'Rakip savunma hattını yüksek tutuyor. Arkasına uzun toplarla koşu fırsatı var.'; en = 'The opponent holds a high line. Long balls in behind can pay off.'; }
  else if (oppAtt) { id = 'counter'; patch = { mentality: 'balanced', counter: true, defLine: 'balanced', tempo: 'normal' }; tr = 'Rakip öne çıkıyor ve arkasında boşluk bırakıyor. Dengeli kalıp kontra ara.'; en = 'The opponent pushes forward and leaves space behind. Stay balanced and counter.'; }
  else if (oppPress) { id = 'press'; patch = { passing: 'long', tempo: 'normal', mentality: 'attacking' }; tr = 'Rakip yüksek pres yapıyor. Kısa paslar top kaybettirir; uzun oyna, presi aş.'; en = 'The opponent presses high. Short passes get lost; play long to beat the press.'; }
  else if (oppDeep) { id = 'wings'; patch = { mentality: 'attacking', attackSide: 'both', tempo: 'fast', press: 'high' }; tr = 'Rakibin savunması güçlü. Kanatlardan hücum etmeyi deneyebilirsin.'; en = 'The opponent defends deep. Try attacking down the wings.'; }
  else { id = 'push'; patch = { mentality: 'attacking', attackSide: 'both', tempo: 'normal' }; tr = 'Maç dengede. Hücum ağırlığını artırıp iki kanadı kullan.'; en = 'The match is level. Push forward and use both wings.'; }
  const changed: TPatch = {}; for (const k of KEYS) if (patch[k] !== undefined && patch[k] !== (me as any)[k]) (changed as any)[k] = patch[k];
  if (!Object.keys(changed).length) return null; // zaten önerilen taktikteyiz
  const warn: { tr: string; en: string }[] = [];
  if (changed.press === 'high' || changed.press === 'full') warn.push({ tr: 'Yüksek pres oyuncuların daha hızlı yorulmasına neden olabilir.', en: 'High pressing tires players faster.' });
  if (changed.tempo === 'fast') warn.push({ tr: 'Hızlı tempo pas hatalarını artırabilir.', en: 'A fast tempo can raise passing errors.' });
  if (changed.passing === 'direct' || changed.passing === 'long') warn.push({ tr: 'Uzun ve direkt paslar isabet oranını düşürür.', en: 'Long and direct passes are less accurate.' });
  if (changed.mentality === 'attacking') warn.push({ tr: 'Hücum zihniyeti savunmada boşluk bırakır.', en: 'An attacking mentality leaves gaps at the back.' });
  return { id, patch: changed, tr, en, warn, sig: `${id}:${oppSig(opp)}:${Object.entries(changed).map(([k, v]) => k + v).join(',')}` };
}
