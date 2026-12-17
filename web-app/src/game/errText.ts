import { getLang } from '../i18n';
import { t } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Oyuncuya HAM hata anahtarı (ör. transfer.windowClosed, no_money) gösterilmez: bilinen anahtar kısa, anlaşılır metne çevrilir; bilinmeyen anahtar genel mesaj olur. */
const SHORT: Record<string, [string, string]> = {
  'transfer.windowClosed': ['Transfer dönemi kapalı. Dönem açılınca tekrar dene.', 'The transfer window is closed. Try again when it opens.'],
  'transfer.noMoney': ['Yetersiz bakiye.', 'Not enough balance.'], 'transfer.squadFull': ['Kadro dolu.', 'Squad is full.'],
  'transfer.moved': ['Oyuncu başka bir kulübe geçti.', 'The player moved to another club.'], 'transfer.unknown': ['Futbolcu bulunamadı.', 'Player not found.'],
  'transfer.already': ['Oyuncu zaten kadronda.', 'The player is already in your squad.'], 'transfer.notFree': ['Oyuncu serbest değil.', 'The player is not a free agent.'],
  'transfer.freeAfterClose': ['Bu oyuncu dönem kapandıktan sonra serbest kaldı; sonraki dönemde alınabilir.', 'This player became free after the window closed; sign him next window.'],
  'transfer.freeQuota': ['Kapalı dönemdeki serbest oyuncu hakkın doldu.', 'The closed-window free-agent quota is full.'],
  'transfer.listedLocked': ['Futbolcu online pazarda satışta; satış bitene ya da süre dolana kadar kullanılamaz.', 'Player is listed on the online market; unavailable until sold or expired.'],
  'transfer.offerExpired': ['Teklifin süresi doldu.', 'The offer has expired.'], 'transfer.swapRefused': ['Takas teklifi reddedildi: değer yetersiz.', 'Swap refused: value too low.'],
};
export const friendlyErr = (e?: string | null): string => { const k = String(e || ''); if (SHORT[k]) return L(...SHORT[k]); if (/^[a-z]+(\.[A-Za-z]+)+$/.test(k)) { const v = t(k); if (v && v !== k) return v; } return L('İşlem şu an yapılamadı.', 'The action could not be completed.'); };
