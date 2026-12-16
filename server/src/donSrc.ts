/** V4.3.35: Klan bağışına açık MEŞRU oyun geliri kategorileri (istemci profil eşitlemesindeki `earn` kırılımı).
 *  Yönetici/test/başlangıç/hediye/geri bildirim/diğer-belirsiz kaynaklar bağışlanamaz. */
export const DON_LEGIT = new Set(['match', 'league', 'cups', 'prizes', 'tickets', 'sponsor', 'sales', 'transfer', 'transfers', 'broadcast', 'tv', 'merch', 'jerseys', 'events', 'task']);
export const isLegitSrc = (k: string) => DON_LEGIT.has(String(k || '').toLowerCase());
export interface DonBank { legit: number; used: number }
