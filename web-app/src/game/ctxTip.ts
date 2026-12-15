// V4.0.7 Aşama 26: bağlamsal kısa rehber — ilgili ekran İLK açıldığında tek küçük satır (açılır pencere değil). Atla → tümü kapanır, Ayarlar/rehberden yeniden açılır.
import type { Save } from './state';
import { gOf, skip as skipGuide } from './guide';
export const TIPS: Record<string, [string, string]> = {
  transfer: ['Transfer: pencere açıkken oyuncu alıp satabilirsin; sözleşme ve maaşı onaydan önce kontrol et.', 'Transfers: buy and sell while the window is open; check contract and wage before confirming.'],
  worldMarket: ['Kariyer Pazarı: oyuncuyu detaylı incele, bütçene ve kadro ihtiyacına bak.', 'Career market: inspect the player, then check your budget and squad needs.'],
  training: ['Antrenman: futbolcuyu seç, plan ve süre belirle. Antrenmandaki oyuncu o sürede maça çıkamaz.', 'Training: pick a player and plan. Players in training cannot play meanwhile.'],
  tactics: ['Taktik: diziliş ve oyun tarzı maç motorunu gerçekten etkiler; önce önerilene bak, sonra kendin değiştir.', 'Tactics: formation and style really affect the match engine; check the suggestion first.'],
  prematch: ['Maç hazırlığı: ilk 11, taktik ve kondisyonu kontrol et; hazırsan maçı başlat.', 'Match prep: check lineup, tactics and fitness, then start the match.'],
  club: ['Kulüp geliştirme: stadyum ve işletmeler uzun vadeli gelir sağlar; bütçeni gözet.', 'Club development: stadium and businesses give long-term income; mind your budget.'],
  store: ['Market: paketler ve takviyeler burada; satın almadan önce içerik ve fiyatı oku.', 'Market: packs and boosts are here; read contents and price before buying.'],
};
const seenOf = (s: Save): Record<string, 1> => ((s as any).ctxTip ||= {});
/** Gösterilecek ipucu (yoksa null): rehber atlanmadıysa ve bu ekran için daha önce kapatılmadıysa. */
export function tipFor(s: Save | null | undefined, screen: string): { id: string; tr: string; en: string } | null {
  if (!s || !TIPS[screen] || gOf(s).skipped || seenOf(s)[screen]) return null; return { id: screen, tr: TIPS[screen][0], en: TIPS[screen][1] };
}
export const dismissTip = (s: Save, screen: string) => { seenOf(s)[screen] = 1; };
export const skipAllTips = (s: Save) => { skipGuide(s); };
