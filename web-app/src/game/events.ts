// V4.0.7 Aşama 35: günlük kariyer olayları — istemci. Olaylar oyun içi kurgusaldır; ödül sunucu tek seferliğiyle ($ yalnız defter anahtarıyla).
import type { Save } from './state';
import * as C from './club';
export interface Ev { id: string; type: string; state: string; expiresAt: number; params: any; outcome?: any; choice?: string }
export const EVS: { loaded: boolean; enabled: boolean; events: Ev[] } = { loaded: false, enabled: true, events: [] };
export const evOf = (s: Save): { at: Record<string, number> } => ((s as any).evState ||= { at: {} });
export function ctxOf(s: Save) { const bench = [...s.players].filter((p) => !(p as any).injured).sort((a, b) => b.ovr - a.ovr)[12]; return { level: Math.max(1, Math.min(100, ((s as any).level as number) || 1)), bench: bench ? { id: bench.id, name: bench.name } : null, youthOk: true }; }
export async function syncEvents(s: Save): Promise<void> { try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('POST', '/api/events/today', ctxOf(s)); if (!r.ok) return; const d: any = r.data; EVS.loaded = true; EVS.enabled = !!d.enabled; EVS.events = d.events || []; } catch { /* çevrimdışı: kart gizli */ } }
export async function choose(s: Save, mutate: (f: (s: Save) => any) => any, id: string, option: string): Promise<{ ok: boolean; err?: string; text?: string }> {
  const { api } = await import('./online'); const r = await api('POST', '/api/events/choose', { id, option }); if (!r.ok) return { ok: false, err: (r.data as any)?.err || 'offline' }; const e: Ev = (r.data as any).ev; let text = '';
  if (e.state === 'declined') text = '';
  else if (e.type === 'press') { const m = e.outcome.morale as number; mutate((x: Save) => { x.morale = Math.max(0, Math.min(100, x.morale + m)); }); text = m > 0 ? `+${m} moral` : `${m} moral`; }
  else if (e.type === 'playtime') { const m = e.outcome.playerMorale as number; text = e.outcome.note; mutate((x: Save) => { const p = x.players.find((q) => q.id === e.params.playerId); if (p) (p as any).moraleMod = ((p as any).moraleMod || 0) + m; }); }
  else if (e.state === 'active') { mutate((x: Save) => { evOf(x).at[e.id] = Date.now(); }); text = 'Hedef başladı'; }
  else if (e.type === 'youth') text = `Aday: OVR ${e.outcome.offer.ovr}, ${e.outcome.offer.age} yaş (akademide %${e.outcome.offer.discountPct} indirimle değerlendirilir)`;
  await syncEvents(s); return { ok: true, text };
}
export function progress(s: Save, e: Ev): { won: number; played: number } { const t = evOf(s).at[e.id] || 0; const r = ((s as any).evRes || []).filter((x: any) => x.at >= t).slice(0, e.params.window); return { won: r.filter((x: any) => x.won).length, played: r.length }; }
export async function claim(s: Save, mutate: (f: (s: Save) => any) => any, e: Ev): Promise<{ ok: boolean; err?: string; text?: string }> {
  const p = progress(s, e); const { api } = await import('./online'); const r = await api('POST', '/api/events/claim', { id: e.id, ...p }); if (!r.ok) return { ok: false, err: (r.data as any)?.err || 'offline' }; const amt = (r.data as any).reward as number;
  const ok = mutate((x: Save) => C.book(x, { cat: 'other', amt, key: `event:${e.id}`, note: 'event' } as any)); await syncEvents(s); return { ok: !!ok, text: `${amt.toLocaleString('en-US')} Altın` };
}
