/** Teknik direktörün devre arası önerileri: gerçek ilk yarı istatistikleri + TD yıldızı/uzmanlığı; aynı maçta aynı, farklı maçlarda farklı (tohumlu). Saf fonksiyon. */
export interface AdvStats { possessionTicks: number; shots: number; onTarget: number; xg: number; passes: number; passesOk: number; fouls: number; tackles: number; dangerous: number; attacks: number; yellow: number; red: number; offsides: number }
export interface AdviceIn { mine: AdvStats; opp: AdvStats; myGoals: number; oppGoals: number; fits: number[]; stars: number; spec: string[]; seed: string; wingOpp?: boolean }
export interface Advice { id: string; tr: string; en: string; w: number }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };
export function halftimeAdvice(i: AdviceIn): Advice[] {
  const tot = Math.max(1, i.mine.possessionTicks + i.opp.possessionTicks), poss = i.mine.possessionTicks / tot, diff = i.myGoals - i.oppGoals;
  const low = i.fits.filter((f) => f < 55).length; const c: Advice[] = [];
  const add = (id: string, tr: string, en: string, w: number, sp?: string[]) => { const bonus = sp && sp.some((x) => i.spec.includes(x)) ? 0.35 : 0; c.push({ id, tr, en, w: w + bonus }); };
  if (i.opp.dangerous - i.mine.dangerous >= 3 || i.opp.xg - i.mine.xg >= 0.5) add('wings', 'Rakip kanatlardan etkili geliyor; kanat savunmasına dikkat etmeliyiz.', 'The opposition is hurting us down the flanks; we must protect the wings.', 1.2, ['defense', 'analysis']);
  if (i.opp.xg > i.mine.xg + 0.3 || i.opp.onTarget > i.mine.onTarget + 2) add('defend', 'Savunmayı güçlendirmeliyiz.', 'We should strengthen the defence.', 1.1, ['defense']);
  if (low >= 2) add('fitness', 'Kondisyonu düşük oyuncularımız bulunuyor; değişiklik düşünmeliyiz.', 'Several players are tiring; consider substitutions.', 1.15, ['fitness']);
  if (poss < 0.45) add('midfield', 'Orta saha kontrolünü artırmalıyız.', 'We need to gain control of midfield.', 1, ['possession', 'press']);
  if (diff < 0 || (diff === 0 && i.mine.xg > i.opp.xg + 0.2 && i.mine.shots >= 6)) add('attack', 'Hücum ağırlıklı taktiğe geçmeliyiz.', 'We should switch to a more attacking approach.', diff < 0 ? 1.2 : 0.8, ['attack', 'counter']);
  if (diff > 0 && i.mine.xg >= i.opp.xg) add('keep', 'Mevcut taktiğimizi korumamızı öneriyorum.', 'I suggest we keep our current tactic.', 1.1, ['bigMatch']);
  if (diff > 0) add('protect', 'Skoru korumak için daha derin bir savunma bloğu kurabiliriz.', 'We can drop deeper to protect the lead.', 0.7, ['defense']);
  if (i.mine.fouls >= 9 || i.mine.yellow >= 2) add('calm', 'Kart riski yüksek; sert müdahalelerden kaçınalım.', 'Card risk is high; avoid hard challenges.', 0.8);
  if (!c.length) add('keep', 'Mevcut taktiğimizi korumamızı öneriyorum.', 'I suggest we keep our current tactic.', 1);
  // Yıldız: yüksek yıldızlı TD daha çok ve daha isabetli öneri; düşük yıldızlı genel kalır. Tohum: maçlar arası çeşitlilik.
  const n = i.stars >= 4 ? 3 : i.stars >= 2 ? 2 : 1;
  const scored = c.map((a) => ({ a, k: a.w * (0.85 + 0.3 * hash(i.seed + a.id)) * (i.stars <= 1 && a.id !== 'keep' ? 0.9 : 1) })).sort((x, y) => y.k - x.k);
  return scored.slice(0, n).map((x) => x.a);
}
