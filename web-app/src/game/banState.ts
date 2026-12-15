/** Yasak durumu: sunucu herhangi bir istekte 403 {error:'banned'} dönerse uygulama yasak ekranını gösterir. */
export interface BanData { banned: boolean; reason?: string; until?: number | null; at?: number; sid?: string | null; caseNo?: string; category?: string }
let cur: BanData = { banned: false };
const subs = new Set<() => void>();
export const getBan = (): BanData => cur;
export const subscribeBan = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function setBanned(d: { ban?: { reason?: string; until?: number | null; at?: number; caseNo?: string; category?: string } | null; sid?: string | null } | null) {
  cur = d ? { banned: true, reason: d.ban?.reason, until: d.ban?.until ?? null, at: d.ban?.at, caseNo: d.ban?.caseNo, category: d.ban?.category, sid: d.sid ?? cur.sid } : { banned: false }; subs.forEach((f) => f());
}
export const clearBan = () => setBanned(null);
