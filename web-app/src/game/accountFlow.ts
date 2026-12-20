// V4.3.145: Ayarlar'daki Hesap paneli bir hesap çakışması (başka kulüp kayıtlı) yakalarsa karşılaştırma ekranına (Hesabım) devreder.
// Hiçbir kayıt burada silinmez/ezilmez; seçim Hesabım'daki karşılaştırma kartında kullanıcıdandır.
import type { Provider, Summary } from './oauthClient';
export type PendingConflict = { provider: Provider; poll: string; other: Summary; mine: Summary };
let pending: PendingConflict | null = null;
export const setPendingConflict = (c: PendingConflict | null) => { pending = c; };
export const takePendingConflict = (): PendingConflict | null => { const c = pending; pending = null; return c; };

/** V4.3.152: Hesap sunucuda artık misafir değilse (Google/Facebook bağlı) yerel kaydın "misafir" bayrağını kaldırır; arkadaşlar, hediye kodu, topluluk vb. açılır.
 *  Yalnız SUNUCU özeti `guest === false` diyorsa çalışır; çevrimdışıysa/hata varsa hiçbir şey değiştirmez. Dönüş: bayrak değişti mi. */
export async function reconcileGuest(): Promise<boolean> {
  const { useStore } = await import('./store'); const { getSess } = await import('./online'); const O = await import('./oauthClient');
  const s: any = useStore.getState().save; if (!s?.guest || !getSess()) return false;
  const idn = await O.identities().catch(() => null); if (!idn || idn.summary.guest !== false) return false;
  if (!(useStore.getState().save as any)?.guest) return false;
  useStore.getState().mutate((x: any) => { x.guest = false; }); return true;
}
