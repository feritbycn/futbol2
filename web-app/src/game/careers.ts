// 62/64 Kariyer slotları. Hesap tek otoriter kimliktir (menajer alanları ortak); her kariyer/takım kendi verisini taşır.
// Kariyer değiştirmek eski kaydı ASLA silmez (switchTeam saklar). Silme iki adımdır: önce arşive (geri alınabilir, yuva dolu kalır), sonra kalıcı silme —
// her ikisi de takım adını yazarak onay ister; aktif takım ve canlı maç sırasında silinemez. Kalıcı silmeden sonra yeni takım kurmak ücretini yeniden alır (suistimal önleme).
import type { Save } from './state';
import { LIVE } from './live';
import { ensureTeams, switchTeam, teamData, TEAM_FEE_DIAMONDS, type TeamRef } from './teams';

export interface Slot { id: string; name: string; short: string; gender: 'M' | 'F'; season: number; country: string; active: boolean; state: 'active' | 'saved' | 'archived' }
export type CErr = 'pending' | 'live_match' | 'unknown' | 'active' | 'confirm' | 'not_archived' | 'slot_taken';
type Trash = Record<string, { ref: TeamRef; data: Record<string, any>; at: number }>;
const tr = (s: Save): Trash => ((s as any).trash ||= {});
export function slots(s: Save): Slot[] {
  const t = ensureTeams(s); if (!t) return []; const out: Slot[] = t.list.map((r) => ({ id: r.id, name: r.name, short: r.short, gender: r.gender, season: r.season, country: r.country, active: r.id === t.active, state: r.id === t.active ? 'active' : 'saved' }));
  for (const [id, x] of Object.entries(tr(s))) out.push({ id, name: x.ref.name, short: x.ref.short, gender: x.ref.gender, season: x.ref.season, country: x.ref.country, active: false, state: 'archived' }); return out;
}
export const open = (s: Save, id: string): { ok: boolean; err?: string } => { const r = switchTeam(s, id); return r.ok ? { ok: true } : { ok: false, err: r.err }; };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Arşive al: aktif olmayan takım; takım adı yazılarak onaylanır. Veri silinmez, geri alınabilir. */
export function archive(s: Save, id: string, confirm: string): { ok: boolean; err?: CErr } {
  const t = ensureTeams(s); if (!t) return { ok: false, err: 'pending' }; if (LIVE.id) return { ok: false, err: 'live_match' }; if (id === t.active) return { ok: false, err: 'active' };
  const ref = t.list.find((r) => r.id === id); const data = t.stash[id]; if (!ref || !data) return { ok: false, err: 'unknown' }; if (!same(confirm, ref.name)) return { ok: false, err: 'confirm' };
  tr(s)[id] = { ref, data, at: s.season }; delete t.stash[id]; t.list = t.list.filter((r) => r.id !== id); return { ok: true };
}
export function restore(s: Save, id: string): { ok: boolean; err?: CErr } {
  const t = ensureTeams(s); if (!t) return { ok: false, err: 'pending' }; const x = tr(s)[id]; if (!x) return { ok: false, err: 'not_archived' }; if (t.list.length >= 2 || t.list.some((r) => r.gender === x.ref.gender)) return { ok: false, err: 'slot_taken' };
  t.list.push(x.ref); t.stash[id] = x.data; delete tr(s)[id]; return { ok: true };
}
/** Kalıcı silme: yalnız arşivdekiler, takım adıyla onay. Sonrasında yeni takım ücreti tekrar alınır. */
export function purge(s: Save, id: string, confirm: string): { ok: boolean; err?: CErr } {
  const x = tr(s)[id]; if (!x) return { ok: false, err: 'not_archived' }; if (LIVE.id) return { ok: false, err: 'live_match' }; if (!same(confirm, x.ref.name)) return { ok: false, err: 'confirm' };
  delete tr(s)[id]; const t = ensureTeams(s); if (t) t.feePaid = false; return { ok: true };
}
export const purgeFee = TEAM_FEE_DIAMONDS;
/** Dışa aktarma: yalnız takım verisi (hesap/jeton/e-posta yok). */
export function exportSlot(s: Save, id: string): string | null {
  const x = tr(s)[id]; const ref = x ? x.ref : ensureTeams(s)?.list.find((r) => r.id === id); const data = x ? x.data : teamData(s, id); if (!ref || !data) return null;
  return JSON.stringify({ kind: 'career-export', v: 1, team: ref, exportedSeason: s.season, data });
}
