// V4.0.7 Aşama 28: maç hazırlığı kiralama (istemci). Kiralık oyuncu s.players'a GİRMEZ → satılamaz/takas/antrenman/kredi akışına ulaşamaz;
// yalnız lig (YZ) maçı kurulumunda ilk 11'de asıl oyuncunun yerine geçer. Geri yükleme = kaydı silmek (ilk 11 hiç değişmediği için atomik ve tekrar edilebilir).
import { shiftPlayers, generatePlayer, createRng, type RentalOffer } from '@fi/shared';
import type { Save } from './state';
export interface LocalRental { id: string; offerId: string; matches: number; left: number; boost: number; origId: string; origName: string; slot: number; player: any; via: 'free' | 'ad'; startedAt: number }
export interface RState { loaded: boolean; enabled: boolean; offers: RentalOffer[]; freeAvailable: boolean; adLeft: number; cap: number; resetAt: number; serverActive: string | null; /** sunucu şu an kiralama reklamı kabul ediyor mu (günlük toplam reklam sınırı dahil); eski sunucuda true */ adOk: boolean }
export const RS: RState = { loaded: false, enabled: true, offers: [], freeAvailable: false, adLeft: 0, cap: 95, resetAt: 0, serverActive: null, adOk: true };
export const rentalOf = (s: Save): LocalRental | null => (s as any).rental || null;
/** Maçta fiilen uygulanacak kiralık: asıl oyuncu hâlâ ilk 11'de ve oynayabilir olmalı. */
export function activeRental(s: Save, lineupIds: string[] = s.lineupIds): { r: LocalRental; idx: number } | null {
  const r = rentalOf(s); if (!r) return null; const idx = lineupIds.indexOf(r.origId); if (idx < 0) return null; const o = s.players.find((p) => p.id === r.origId); if (!o || (o as any)._loanedOut) return null; return { r, idx };
}
export function why(s: Save): 'none' | 'ok' | 'orig_out' { const r = rentalOf(s); if (!r) return 'none'; return activeRental(s) ? 'ok' : 'orig_out'; }
/** Aşama 61: kiralık oyuncu GERÇEK bir futbolcu gibi üretilir (isim, uyruk, portre, yıldız, mevki); GEN = min(tavan, asıl + artış). Tohum (teklif+asıl oyuncu) sabit → önizleme = uygulanan. */
export function makePlayer(orig: any, boost: number, cap: number, seed: string, rid?: string): any | null {
  const gen = Math.min(cap, orig.ovr + boost); if (gen - orig.ovr <= 0) return null;
  const rng = createRng(`rent:${seed}:${orig.id}`); let p: any = generatePlayer(rng, { gender: orig.gender, position: orig.position, ovr: gen, age: 22 + (Math.abs(boost) % 9), index: 900000 + (Math.abs(boost * 977 + gen * 31) % 99999) });
  for (let i = 0; i < 4 && p.ovr !== gen; i++) p = shiftPlayers([p], gen - p.ovr)[0];
  p.id = `rent-${rid || seed}`; p.injury = null; p.suspension = 0; p.fitness = 100; p.fatigue = 0; p.rental = true; p.trainBusy = false; p.stars = Math.max(p.stars || 1, Math.min(7, Math.round((gen - 40) / 8))); return p;
}
export interface RCand { offer: RentalOffer; player: any; gen: number; gain: number; matches: number }
/** Anlamlı adaylar: asıl oyuncudan zayıf/eşit olamaz (kazanç ≥ 2); aynı GEN'e düşenlerden en uzun süreli kalır; tavan (cap) aşılmaz. */
export function candidates(s: Save, origId: string, offers: RentalOffer[] = RS.offers, cap = RS.cap): RCand[] {
  const o: any = s.players.find((p) => p.id === origId); if (!o) return []; const out: RCand[] = [];
  for (const off of offers) { const gen = Math.min(cap, Math.round(o.ovr) + off.boost); const gain = gen - Math.round(o.ovr); if (gain < 2) continue; const player = makePlayer(o, off.boost, cap, off.id); if (!player || player.ovr <= o.ovr) continue; out.push({ offer: off, player, gen: player.ovr, gain, matches: off.matches }); }
  const by = new Map<number, RCand>(); for (const c of out) { const e = by.get(c.gen); if (!e || c.matches > e.matches) by.set(c.gen, c); }
  return [...by.values()].sort((a, b) => b.matches - a.matches);
}
/** Önerilen mevki: ilk 11'in (kaleci dahil) kiralıkla en çok güçlenecek en zayıf oyuncusu. */
export function suggestSlot(s: Save): string { const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as any[]; let best = '', gain = -1; for (const p of xi.slice().sort((a, b) => a.ovr - b.ovr)) { if (p.injury || p.suspension > 0) continue; const c = candidates(s, p.id); const g = c.length ? Math.max(...c.map((x) => x.gain)) : 0; if (g > gain) { gain = g; best = p.id; } if (gain > 0) break; } return best || xi[0]?.id || ''; }
export function canRent(s: Save, origId: string): string | null {
  if (rentalOf(s)) return 'already_active'; const o = s.players.find((p) => p.id === origId); if (!o || !s.lineupIds.includes(origId)) return 'not_in_xi'; if ((o as any).injury || (o as any).suspension > 0 || (o as any).trainBusy) return 'unavailable'; return null;
}
export function applyRental(s: Save, rec: { id: string; offerId: string; matches: number; boost: number; left: number; via: 'free' | 'ad'; startedAt: number }, origId: string): { ok: boolean; err?: string } {
  const e = canRent(s, origId); if (e) return { ok: false, err: e }; const o = s.players.find((p) => p.id === origId)!; const pl = makePlayer(o, rec.boost, RS.cap, rec.offerId, rec.id); if (!pl) return { ok: false, err: 'no_gain' };
  (s as any).rental = { id: rec.id, offerId: rec.offerId, matches: rec.matches, left: rec.left, boost: rec.boost, origId, origName: o.name, slot: s.lineupIds.indexOf(origId), player: pl, via: rec.via, startedAt: rec.startedAt } as LocalRental; return { ok: true };
}
/** V4.3.220: kiralanan futbolcu aynı mevkideki başka bir ilk 11 oyuncusunun yerine alınabilir; futbolcu, GEN ve kalan maç değişmez. */
export function movable(s: Save): Save['players'] { const r = rentalOf(s); if (!r) return []; return s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter((p) => p && (p.id === r.origId || (p.position === r.player.position && !p.injury && !(p.suspension > 0) && !(p as any)._loanedOut && !(p as any).trainBusy && p.ovr < r.player.ovr))) as Save['players']; }
export function moveRental(s: Save, origId: string): boolean { const r = rentalOf(s); const p = movable(s).find((x) => x.id === origId); if (!r || !p) return false; r.origId = p.id; r.origName = p.name; r.slot = s.lineupIds.indexOf(p.id); return true; }
/** Kaydı sil = eski oyuncu geri (ilk 11 hiç değişmedi). Tekrar çağrı zararsız. */
export function restore(s: Save): boolean { const had = !!(s as any).rental; delete (s as any).rental; return had; }
/** Maç sonu: kiralık gerçekten oynadıysa 1 maç düşer. Biterse kayıt silinir ve true döner. */
export function countPlayed(s: Save, playedIds: string[], matchId: string): { counted: boolean; ended: boolean; id?: string } {
  const r = rentalOf(s); if (!r || !playedIds.includes(r.player.id)) return { counted: false, ended: false }; r.left = Math.max(0, r.left - 1); const ended = r.left === 0; const id = r.id; if (ended) restore(s); void matchId; return { counted: true, ended, id };
}
export async function syncRental(s: Save | null): Promise<void> {
  try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('GET', '/api/rental/state'); if (!r.ok) return; const d: any = r.data; RS.loaded = true; RS.enabled = d.cfg?.enabled !== false; RS.offers = d.offers || []; RS.freeAvailable = !!d.freeAvailable; RS.adLeft = d.adLeft ?? 0; RS.cap = d.cfg?.cap ?? 95; RS.resetAt = d.resetAt || 0; RS.serverActive = d.active?.id || null; RS.adOk = d.adOk !== false;
    const loc = s ? rentalOf(s) : null; const RF = RS.serverActive && !loc ? await import('./rentFlow') : null; if (RF && !RF.renting() && !(await RF.recover(d.active))) { await api('POST', '/api/rental/end', { id: RS.serverActive! }); RS.serverActive = null; await syncRental(s); } } catch { /* çevrimdışı: ilk yüklemede sunucu doğrular */ }
}
export async function reportPlayed(id: string, matchId: string) { try { const { api, getSess } = await import('./online'); if (!getSess()) return; await api('POST', '/api/rental/played', { id, matchId }); } catch { /* sunucu bir sonraki eşitlemede düzeltir */ } }
