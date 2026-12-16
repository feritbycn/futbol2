// V4.0.6 — Yönetim rolleri istemci deposu. Rol/etiket SUNUCUDAN gelir; istemci iddiası hiçbir yetki vermez (menü gizleme yalnız kolaylıktır).
import { create } from 'zustand';
import { api, getSess } from './online';
export interface Tag { role: string; label: string; color: string; chatColor?: string; icon?: string }
interface St { me: { role: string | null; label: string | null; color?: string | null; chatColor?: string | null; icon?: string | null; perms: string[]; founder: boolean; teamView?: boolean } | null; tags: Record<number, Tag | null>; loadedAt: number }
export interface BadgeCfg { sizeSm: number; sizeLg: number; glow: 'off' | 'low' | 'normal' | 'high'; hidden: string[]; chatColors?: boolean; glowOn?: boolean }
export const useStaff = create<St & { badge: BadgeCfg }>(() => ({ me: null, tags: {}, loadedAt: 0, badge: { sizeSm: 22, sizeLg: 64, glow: 'off', hidden: [] } }));
let seq = 0, pending = new Set<number>(), tm: any = null;
export async function refreshMe(): Promise<void> {
  if (!getSess()) { useStaff.setState({ me: null }); return; } const my = ++seq; const r = await api('GET', '/api/roles/me'); if (my !== seq) return;
  if (r.ok) { useStaff.setState({ me: r.data, loadedAt: Date.now() }); const b = await api('GET', '/api/roles/badge-cfg'); if (b.ok && (b.data as any)?.cfg) useStaff.setState({ badge: (b.data as any).cfg }); } else if (r.status === 401) useStaff.setState({ me: null });
}
/** Etiket toplu sorgu: aynı tick'teki id'ler tek istekte. */
export function wantTags(ids: number[]) { for (const i of ids) if (!(i in useStaff.getState().tags)) pending.add(i); if (!pending.size || tm) return; tm = setTimeout(async () => { tm = null; const ids2 = [...pending].slice(0, 200); pending = new Set([...pending].slice(200)); const r = await api('POST', '/api/roles/tags', { ids: ids2 }); if (r.ok) { const t = { ...useStaff.getState().tags }; for (const i of ids2) t[i] = r.data.tags?.[i] || null; useStaff.setState({ tags: t }); } }, 60); }
export const clearTags = () => useStaff.setState({ tags: {} });
export const hasPerm = (p: string) => !!useStaff.getState().me?.perms.includes(p);
