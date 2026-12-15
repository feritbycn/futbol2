// V4.0.7 Aşama 28: maç hazırlığı kiralama (istemci). Kiralık oyuncu s.players'a GİRMEZ → satılamaz/takas/antrenman/kredi akışına ulaşamaz;
// yalnız lig (YZ) maçı kurulumunda ilk 11'de asıl oyuncunun yerine geçer. Geri yükleme = kaydı silmek (ilk 11 hiç değişmediği için atomik ve tekrar edilebilir).
import { shiftPlayers, type RentalOffer } from '@fi/shared';
import type { Save } from './state';
export interface LocalRental { id: string; offerId: string; matches: number; left: number; boost: number; origId: string; origName: string; slot: number; player: any; via: 'free' | 'ad'; startedAt: number }
export interface RState { loaded: boolean; enabled: boolean; offers: RentalOffer[]; freeAvailable: boolean; adLeft: number; cap: number; resetAt: number; serverActive: string | null }
export const RS: RState = { loaded: false, enabled: true, offers: [], freeAvailable: false, adLeft: 0, cap: 95, resetAt: 0, serverActive: null };
export const rentalOf = (s: Save): LocalRental | null => (s as any).rental || null;
/** Maçta fiilen uygulanacak kiralık: asıl oyuncu hâlâ ilk 11'de ve oynayabilir olmalı. */
export function activeRental(s: Save, lineupIds: string[] = s.lineupIds): { r: LocalRental; idx: number } | null {
  const r = rentalOf(s); if (!r) return null; const idx = lineupIds.indexOf(r.origId); if (idx < 0) return null; const o = s.players.find((p) => p.id === r.origId); if (!o || (o as any)._loanedOut) return null; return { r, idx };
}
export function why(s: Save): 'none' | 'ok' | 'orig_out' { const r = rentalOf(s); if (!r) return 'none'; return activeRental(s) ? 'ok' : 'orig_out'; }
export function makePlayer(orig: any, boost: number, cap: number, rid: string): any | null {
  const d = Math.min(boost, cap - orig.ovr); if (d <= 0) return null; const p: any = { ...shiftPlayers([orig], d)[0] }; p.id = `rent-${rid}`; p.name = `Kiralık ${orig.position}`; p.injury = 0; p.suspension = 0; p.fitness = 100; p.fatigue = 0; p.rental = true; p.trainBusy = false; return p;
}
export function canRent(s: Save, origId: string): string | null {
  if (rentalOf(s)) return 'already_active'; const o = s.players.find((p) => p.id === origId); if (!o || !s.lineupIds.includes(origId)) return 'not_in_xi'; if ((o as any).injury || (o as any).suspension > 0 || (o as any).trainBusy) return 'unavailable'; return null;
}
export function applyRental(s: Save, rec: { id: string; offerId: string; matches: number; boost: number; left: number; via: 'free' | 'ad'; startedAt: number }, origId: string): { ok: boolean; err?: string } {
  const e = canRent(s, origId); if (e) return { ok: false, err: e }; const o = s.players.find((p) => p.id === origId)!; const pl = makePlayer(o, rec.boost, RS.cap, rec.id); if (!pl) return { ok: false, err: 'no_gain' };
  (s as any).rental = { id: rec.id, offerId: rec.offerId, matches: rec.matches, left: rec.left, boost: rec.boost, origId, origName: o.name, slot: s.lineupIds.indexOf(origId), player: pl, via: rec.via, startedAt: rec.startedAt } as LocalRental; return { ok: true };
}
/** Kaydı sil = eski oyuncu geri (ilk 11 hiç değişmedi). Tekrar çağrı zararsız. */
export function restore(s: Save): boolean { const had = !!(s as any).rental; delete (s as any).rental; return had; }
/** Maç sonu: kiralık gerçekten oynadıysa 1 maç düşer. Biterse kayıt silinir ve true döner. */
export function countPlayed(s: Save, playedIds: string[], matchId: string): { counted: boolean; ended: boolean; id?: string } {
  const r = rentalOf(s); if (!r || !playedIds.includes(r.player.id)) return { counted: false, ended: false }; r.left = Math.max(0, r.left - 1); const ended = r.left === 0; const id = r.id; if (ended) restore(s); void matchId; return { counted: true, ended, id };
}
export async function syncRental(s: Save | null): Promise<void> {
  try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('GET', '/api/rental/state'); if (!r.ok) return; const d: any = r.data; RS.loaded = true; RS.enabled = d.cfg?.enabled !== false; RS.offers = d.offers || []; RS.freeAvailable = !!d.freeAvailable; RS.adLeft = d.adLeft ?? 0; RS.cap = d.cfg?.cap ?? 95; RS.resetAt = d.resetAt || 0; RS.serverActive = d.active?.id || null;
    const loc = s ? rentalOf(s) : null; if (RS.serverActive && !loc) { await api('POST', '/api/rental/end', { id: RS.serverActive }); RS.serverActive = null; await syncRental(s); } } catch { /* çevrimdışı: ilk yüklemede sunucu doğrular */ }
}
export async function reportPlayed(id: string, matchId: string) { try { const { api, getSess } = await import('./online'); if (!getSess()) return; await api('POST', '/api/rental/played', { id, matchId }); } catch { /* sunucu bir sonraki eşitlemede düzeltir */ } }
