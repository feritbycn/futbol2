// V4.3.145: Ayarlar'daki Hesap paneli bir hesap çakışması (başka kulüp kayıtlı) yakalarsa karşılaştırma ekranına (Hesabım) devreder.
// Hiçbir kayıt burada silinmez/ezilmez; seçim Hesabım'daki karşılaştırma kartında kullanıcıdandır.
import type { Provider, Summary } from './oauthClient';
export type PendingConflict = { provider: Provider; poll: string; other: Summary; mine: Summary };
let pending: PendingConflict | null = null;
export const setPendingConflict = (c: PendingConflict | null) => { pending = c; };
export const takePendingConflict = (): PendingConflict | null => { const c = pending; pending = null; return c; };
