// V4.3.148: Giriş / hesap bağlama başarı bildirimi (kompakt, 3 sn, kendiliğinden kapanır; ekranı kilitlemez).
// Yalnız SUNUCUDA doğrulanmış sonuç için gösterilir: bağlantı, /api/me/identities ile geri okunup onaylanır; e-posta sunucudan gelen maskeli değerdir.
import { create } from 'zustand';
import * as O from './oauthClient';
import { showResult } from './resultMgr';

export type AuthToastData = { id: number; kind: 'login' | 'link'; provider: O.Provider; email?: string };
export const useAuthToast = create<{ t: AuthToastData | null; show: (d: Omit<AuthToastData, 'id'>) => void; hide: () => void }>((set) => ({ t: null, show: (d) => set({ t: { ...d, id: Date.now() } }), hide: () => set({ t: null }) }));
export const AUTH_TOAST_MS = 3000;

/** Sunucu doğrulaması tamamlandıysa bildirimi gösterir; doğrulanamazsa başarı DEMEZ. Dönüş: gösterildi mi. */
export async function announceAuth(provider: O.Provider, kind: 'login' | 'link'): Promise<boolean> {
  const idn = await O.identities().catch(() => null);
  const mine = idn?.identities.find((i) => i.provider === provider);
  if (mine) { void import('./accountFlow').then((m) => m.reconcileGuest()).catch(() => undefined); useAuthToast.getState().show({ kind, provider, email: mine.email }); return true; }
  const pn = provider === 'google' ? 'Google' : 'Facebook';
  showResult(idn
    ? { tone: 'warning', icon: 'info', title: 'Bağlantı doğrulanamadı', action: `${pn} bağlantısı sunucuda görünmüyor.`, reason: { text: 'Hesabım sayfasından bağlı hesapları kontrol edip tekrar dene.' } }
    : { tone: 'warning', icon: 'info', title: 'Bağlantı doğrulanamadı', action: 'Sunucuya ulaşılamadı.', reason: { text: 'İnternet bağlantını kontrol et; Hesabım sayfasından bağlı hesabı görebilirsin.' } });
  return false;
}
