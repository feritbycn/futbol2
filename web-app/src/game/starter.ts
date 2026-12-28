// V4.0.7 Aşama 30: yeni menajer takvimi/hediye — istemci uygulama. Ödül kimliği (rid) hem sunucuda hem burada tek sefer; sunucu onayından (ack) önce yerel uygulama yapılır, çift teslim yerel `applied` ile engellenir.
import { hintGain } from './earnLog';
import { createRng, generatePlayer, type StarterDay } from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as P from './packs';
export const stOf = (s: Save): { applied: Record<string, 1> } => ((s as any).starterApplied ||= { applied: {} });
export interface SState { loaded: boolean; enabled: boolean; days: StarterDay[]; claimed: number; done: boolean; canClaim: boolean; nextDay: number | null; missedDays: number; giftCan: boolean; giftMoney: number; resetAt: number; pending: { rid: string; day: number; reward: any }[] }
export const SS: SState = { loaded: false, enabled: true, days: [], claimed: 0, done: false, canClaim: false, nextDay: 1, missedDays: 0, giftCan: false, giftMoney: 0, resetAt: 0, pending: [] };
const subs = new Set<() => void>(); let ver = 0;
/** Başlık hediye düğmesi gibi dinleyiciler için: durum her güncellendiğinde sürüm artar. */
export const subSS = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const verSS = () => ver;
const bumpSS = () => { ver++; subs.forEach((f) => f()); };
/** Başlık düğmesinin durumu: takvim bitmediyse ilerleme "n/7", alınabilir ödül sayısı (takvim + günlük hediye) rozet olur. */
export function giftState(): { show: boolean; done: boolean; progress: string; badge: number } {
  if (!SS.loaded || !SS.enabled) return { show: false, done: false, progress: '', badge: 0 };
  return { show: true, done: SS.done, progress: SS.done ? '' : `${SS.claimed}/7`, badge: (!SS.done && SS.canClaim ? 1 : 0) + (SS.giftCan ? 1 : 0) };
}
export async function syncStarter(): Promise<void> { try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('GET', '/api/starter/state'); if (!r.ok) return; const d: any = r.data; Object.assign(SS, { loaded: true, enabled: d.enabled !== false, days: d.days || [], claimed: d.claimed || 0, done: !!d.done, canClaim: !!d.canClaim, nextDay: d.nextDay ?? null, missedDays: d.missedDays || 0, giftCan: !!d.gift?.canClaim, giftMoney: d.gift?.money || 0, resetAt: d.resetAt || 0, pending: d.pending || [] }); bumpSS(); const {useStore}=await import('./store'); const G=await import('./state'); for (const p of d.pending || []) { if (!p?.rid || !p.reward || !useStore.getState().save) continue; const a=useStore.getState().mutate((s:Save)=>applyReward(s,p.rid,p.reward)); const sv=useStore.getState().save; if (a?.ok && sv && G.persist(sv,true).ok) await api('POST','/api/starter/ack',{rid:p.rid}); } } catch { /* çevrimdışı */ } }
/** Ödülü kaydeder; aynı rid ikinci kez uygulanmaz. */
export function applyReward(s: Save, rid: string, r: StarterDay | { kind: 'money'; amount: number }): { ok: boolean; err?: string; text?: string } {
  const st = stOf(s); if (st.applied[rid]) return { ok: true, text: '' };
  if (r.kind === 'money') { if (!C.book(s, { cat: 'other', amt: r.amount!, key: `starter:${rid}`, note: 'starter' } as any)) return { ok: false, err: 'duplicate' }; st.applied[rid] = 1; return { ok: true, text: `${r.amount!.toLocaleString('en-US')} Altın` }; }
  if (r.kind === 'diamonds') { s.diamonds += r.amount!; hintGain('task', 0, r.amount!); st.applied[rid] = 1; return { ok: true, text: `${r.amount} 💎` }; }
  if (r.kind === 'pack') { P.grantPack(s, r.pack as any, 'starter'); st.applied[rid] = 1; return { ok: true, text: `${r.pack === 'silver' ? 'Gümüş' : r.pack === 'gold' ? 'Altın' : 'Bronz'} paket` }; }
  if (r.kind === 'player') { if (s.players.length >= 60) return { ok: false, err: 'squad_full' }; const rng = createRng(`starter:${s.username}:${rid}`); const ovr = (r.minOvr as number) + Math.floor(rng.next() * ((r.maxOvr as number) - (r.minOvr as number) + 1)); const pos = rng.pick(['ST', 'CM', 'CB', 'RB', 'LW', 'GK'] as const);
    const pl = generatePlayer(rng, { gender: s.club.gender, ovr, position: pos as any, age: 22, index: 900, seedKey: rid }); pl.id = `SC-${rid}`; (pl as any)._src = 'starter'; s.players.push(pl); st.applied[rid] = 1; return { ok: true, text: `${pl.name} (${pl.ovr})` }; }
  return { ok: false, err: 'unknown' };
}
export async function claimNext(mutate: (f: (s: Save) => any) => any): Promise<{ ok: boolean; err?: string; text?: string; day?: number }> {
  const { api } = await import('./online'); const r = await api('POST', '/api/starter/claim'); if (!r.ok) return { ok: false, err: (r.data as any)?.err || (r.data as any)?.error || 'offline' }; const d: any = r.data;
  const a = mutate((s: Save) => applyReward(s, d.rid, d.reward)) as { ok: boolean; err?: string; text?: string }; if (!a.ok) return { ok: false, err: a.err }; const { useStore } = await import('./store'); const save = useStore.getState().save; if (save && !(await import('./state')).persist(save,true).ok) return { ok:false, err:'save_failed' }; await api('POST', '/api/starter/ack', { rid: d.rid }); await syncStarter(); return { ok: true, text: a.text, day: d.day };
}
export async function claimGift(mutate: (f: (s: Save) => any) => any): Promise<{ ok: boolean; err?: string; text?: string }> {
  const { api } = await import('./online'); const r = await api('POST', '/api/starter/gift'); if (!r.ok) return { ok: false, err: (r.data as any)?.err || (r.data as any)?.error || 'offline' }; const d: any = r.data;
  const a = mutate((s: Save) => applyReward(s, d.rid, { kind: 'money', amount: d.money })) as { ok: boolean; err?: string; text?: string }; if (!a.ok) return { ok: false, err: a.err }; const { useStore } = await import('./store'); const save = useStore.getState().save; if (save && !(await import('./state')).persist(save,true).ok) return { ok:false, err:'save_failed' }; await api('POST', '/api/starter/ack', { rid: d.rid }); await syncStarter(); return { ok: true, text: a.text };
}
