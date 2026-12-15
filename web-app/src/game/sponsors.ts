// V4.0.8 Aşama 47–49: gerçek sponsorluk — istemci. Yalnız herkese açık alanlar gelir (ad, logo, görsel, şablon). Sahte gösterim yok; kayıtlar sunucuya gider.
import { setLeagueOverride } from '@fi/shared';
export interface SpItem { id: string; sponsor: string; company: string; logo: string | null; adImg: string | null; title: string; slots: string[]; country: string | null; league: string | null; season: string | null; weight: number; priority: number; rotateSec: number; presentText: string | null; slogan: string | null; presentSec: number; endsAt: number }
export const SP: { loaded: boolean; items: SpItem[]; at: number } = { loaded: false, items: [], at: 0 };
const base = () => ((import.meta as any).env?.VITE_SERVER_URL as string | undefined) || '';
export const imgUrl = (u: string | null) => (u ? (u.startsWith('http') ? u : base() + u) : '');
let timer: ReturnType<typeof setTimeout> | null = null;
export async function syncSponsors(): Promise<void> {
  try { const { api } = await import('./online'); const r = await api('GET', '/api/sponsors/public'); if (!r.ok) return; const d: any = r.data; SP.items = Array.isArray(d.items) ? d.items : []; SP.loaded = true; SP.at = Date.now(); applyNames(); if (timer) clearTimeout(timer); const next = Math.min(...SP.items.map((x) => x.endsAt).filter((e) => e > Date.now()), Date.now() + 300_000); timer = setTimeout(() => void syncSponsors(), Math.max(5_000, Math.min(300_000, next - Date.now() + 1000))); } catch { /* çevrimdışı: sponsor yok */ }
}
const active = (x: SpItem) => x.endsAt > Date.now();
export const forSlot = (slot: string) => SP.items.filter((x) => active(x) && x.slots.includes(slot)).sort((a, b) => b.priority - a.priority);
/** Dönüşümlü alan: öncelik en yüksek grup içinde ağırlıklı, zamana bağlı seçim (rastgele sahte değil, deterministik). */
export function pick(slot: string, t = Date.now()): SpItem | null { const l = forSlot(slot); if (!l.length) return null; const top = l.filter((x) => x.priority === l[0].priority); if (top.length === 1) return top[0]; const tot = top.reduce((a, x) => a + x.weight, 0); const step = Math.max(5, top[0].rotateSec || 30) * 1000; let r = Math.floor(t / step) % Math.max(1, tot); for (const x of top) { if (r < x.weight) return x; r -= x.weight; } return top[0]; }
/** Lig ismi sponsoru: orijinal kimlik değişmez; bitince override kalkar ve eski ad otomatik geri gelir. */
export function applyNames() { const it = forSlot('league')[0]; setLeagueOverride(it ? { tpl: '{sponsor} {league}', sponsor: it.sponsor, league: it.league || undefined } : null); }
export function seasonText(season: number | string): string { const it = forSlot('season')[0]; return it ? `${it.sponsor} ${season}. Sezon` : ''; }
export async function record(it: SpItem, slot: string, kind: 'show' | 'click' | 'skip' | 'complete', ms = 0): Promise<{ allowed: boolean }> { try { const { api, getSess } = await import('./online'); if (!getSess()) return { allowed: true }; const r = await api('POST', '/api/sponsors/event', { deal: it.id, slot, kind, ms: Math.round(ms) }); return { allowed: !r.ok || (r.data as any)?.allowed !== false }; } catch { return { allowed: true }; } }
