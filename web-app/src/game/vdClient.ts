// Sözlü ön anlaşma istemcisi: tüm risk/teklif hesapları SUNUCUDA; burada yalnız çağrı ve gösterim yardımcıları.
import { api } from './online';
export interface VdRival { id: string; club: string; status: string; at: number; own: boolean }
export interface VdOffer { fee: number; salary: number; seasons: number; signing: number }
export interface VdDeal { id: string; playerId: string; playerName: string; fromClub: string; periodId: string; state: string; offer: VdOffer; initialRisk: number; risk: number; adRights: number; adsUsed: number; rivals: VdRival[]; evalEndsAt?: number; decisions: { at: number; risk: number; stayProb: number; outcome: string }[]; hist: { at: number; ev: string; note: string }[] }
export interface VdEvent { id: string; dealId: string; playerId: string; type: string; text: string; at: number; read: boolean; link: string }
export interface VdWin { open: boolean; periodId: string; closeAt?: number }
export const STATE_TXT: Record<string, [string, string, string]> = { watch: ['Takipte', 'Watching', '#9ab'], verbal: ['Sözlü anlaşma sağlandı', 'Verbal deal', '#43e08a'], rival: ['Rakip teklif geldi', 'Rival offer', '#ff9f43'], ready: ['Transfer hazır', 'Ready', '#ffd24a'], chosen_other: ['Başka kulübü tercih etti', 'Chose another club', '#ff6b6b'], completed: ['Tamamlandı', 'Completed', '#43e08a'], cancelled: ['İptal', 'Cancelled', '#9ab'], expired: ['Süre doldu', 'Expired', '#9ab'] };
export const FILTERS: [string, string, string][] = [['all', 'Tümü', 'All'], ['watch', 'Takip', 'Watch'], ['offers', 'Teklifler', 'Offers'], ['verbal', 'Sözlü Anlaşma', 'Verbal'], ['rival', 'Rakip Teklif', 'Rival'], ['ready', 'Transfer Hazır', 'Ready'], ['done', 'Tamamlananlar', 'Done']];
export const stayProb = (risk: number) => Math.max(0, 100 - risk); // yalnız SIRADAKİ uygun değerlendirme için bağlı kalma olasılığı
export const ERR: Record<string, [string, string]> = { disabled: ['Sözlü anlaşma şu an kapalı.', 'Verbal deals are off.'], window_open: ['Transfer dönemi açık: normal satın al/teklif kullanılır.', 'Window is open: use normal buy/offer.'], max_active: ['Aktif anlaşma sınırına ulaştın.', 'Active deal limit reached.'], exists: ['Bu futbolcu için zaten aktif anlaşman var.', 'Already active.'], not_found: ['Anlaşma bulunamadı.', 'Not found.'], closed: ['Anlaşma kapandı.', 'Deal closed.'], no_rights: ['Reklam hakkın yok (her uygun rakip teklif 1 hak açar).', 'No ad rights.'], at_floor: ['Risk zaten en düşük seviyede; hak harcanmadı.', 'Risk at floor; right kept.'], ads_off: ['Reklam şu an kapalı.', 'Ads off.'], unverified: ['Reklam doğrulanamadı; ödül verilmedi.', 'Not verified.'], offline: ['Sunucuya ulaşılamadı.', 'Offline.'], bad_input: ['Geçersiz değer.', 'Invalid.'], self_rival: ['Kendi anlaşmana rakip olamazsın.', 'Invalid.'], not_better: ['Teklif yeterince avantajlı değil.', 'Not better.'] };
export const list = (f: string) => api<{ rows: any[]; unread: number; window: VdWin }>('GET', `/api/vd/mine?f=${encodeURIComponent(f)}`);
export const events = () => api<{ events: VdEvent[]; unread: number }>('GET', '/api/vd/events');
export const readEvent = (id: string) => api('POST', `/api/vd/events/${encodeURIComponent(id)}/read`);
export const deal = (id: string) => api<{ deal: VdDeal; window: VdWin; cfg: any }>('GET', `/api/vd/deal/${encodeURIComponent(id)}`);
export const open = (b: { playerId: string; playerName: string; fromClub: string; offer: VdOffer; gameClosed?: boolean }) => api<{ deal: VdDeal; error?: string }>('POST', '/api/vd/open', b);
export const updateOffer = (id: string, offer: VdOffer) => api('PUT', `/api/vd/deal/${id}/offer`, { offer });
export const withdraw = (id: string) => api('POST', `/api/vd/deal/${id}/withdraw`);
export const watch = (playerId: string, on: boolean) => api('POST', '/api/vd/watch', { playerId, on });
export const adStart = (id: string) => api<{ nonce: string; before: number; after: number }>('POST', `/api/vd/deal/${id}/ad/start`);
export const cfg = () => api<{ cfg: any; window: VdWin }>('GET', '/api/vd/cfg');
export const finalize = (id: string) => api<{ deal: VdDeal }>('POST', `/api/vd/deal/${id}/finalize`);
