// V4.3.250 — 7 günlük hediye takvimi (istemci). Hak, gün ve ödül SUNUCUDA belirlenir; burada yalnız sunucunun verdiği ödül oyun kaydına bir kez işlenir.
// Sıra: sunucu hakkı yazar (rid) → kayda işlenir → kayıt diske yazılır → onay (ack). Yarıda kalırsa sonraki eşitlemede aynı rid ile tamamlanır; `applied` çift teslimi engeller.
import { hintGain } from './earnLog';
import { DAILY_SOURCE, createRng, generatePlayer, type DailyReward } from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as P from './packs';
export const stOf = (s: Save): { applied: Record<string, 1> } => ((s as any).starterApplied ||= { applied: {} });
export interface SState { loaded: boolean; enabled: boolean; days: DailyReward[]; claimed: number; canClaim: boolean; nextDay: number; resetAt: number; pending: { rid: string; day: number; reward: any; seed?: string }[] }
export const SS: SState = { loaded: false, enabled: true, days: [], claimed: 0, canClaim: false, nextDay: 1, resetAt: 0, pending: [] };
const subs = new Set<() => void>(); let ver = 0;
/** Başlık hediye düğmesi gibi dinleyiciler için: durum her güncellendiğinde sürüm artar. */
export const subSS = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const verSS = () => ver;
const bumpSS = () => { ver++; subs.forEach((f) => f()); };
/** Başlık düğmesi: döngü ilerlemesi "n/7"; bugünün hediyesi alınmadıysa rozet 1. */
export function giftState(): { show: boolean; progress: string; badge: number } { return !SS.loaded || !SS.enabled ? { show: false, progress: '', badge: 0 } : { show: true, progress: `${SS.claimed}/7`, badge: SS.canClaim ? 1 : 0 }; }
/** Sonraki hediyeye kalan süre: sunucu saati + geçen süre sayacı (telefon saati değiştirilse de etkilenmez). */
const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()); let srv = 0, srvAt = 0;
export const leftMs = () => (srv ? Math.max(0, SS.resetAt - (srv + mono() - srvAt)) : 0);
export const hms = (ms: number): [string, string, string] => { const t = Math.ceil(ms / 1000); return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map((x) => String(x).padStart(2, '0')) as [string, string, string]; };
export function setServer(d: any) { srv = Number(d.now) || 0; srvAt = mono(); Object.assign(SS, { loaded: true, enabled: d.enabled !== false, days: Array.isArray(d.days) ? d.days : [], claimed: d.claimed || 0, canClaim: !!d.canClaim, nextDay: d.nextDay || 1, resetAt: d.resetAt || 0, pending: d.pending || [] }); bumpSS(); }
export async function syncStarter(): Promise<void> {
  try {
    const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('GET', '/api/starter/daily'); if (!r.ok || !Array.isArray((r.data as any)?.days)) return; setServer(r.data);
    const { useStore } = await import('./store'); for (const p of SS.pending) { if (!p?.rid || !p.reward || !useStore.getState().save) continue; await deliver(p.rid, p.reward, p.seed, useStore.getState().mutate); }
  } catch { /* çevrimdışı */ }
}
/** Takvim paketinin envanter kimliği: işlem kimliğinden türer (aynı ödül ikinci paket üretemez). */
export const packIdOf = (rid: string) => `GF-${rid}-0`;
/** Ödülü kaydeder; aynı rid ikinci kez uygulanmaz. ('player' ve tohumsuz paket: V4.3.249 ve öncesinde kazanılmış, teslim bekleyen ödüller.) */
export function applyReward(s: Save, rid: string, r: any, seed?: string, vip = false): { ok: boolean; err?: string; text?: string } {
  const st = stOf(s); if (st.applied[rid]) return { ok: true, text: '' };
  if (r.kind === 'money') { if (!C.book(s, { cat: 'other', amt: r.amount!, key: `starter:${rid}`, note: 'starter' } as any)) return { ok: false, err: 'duplicate' }; st.applied[rid] = 1; return { ok: true, text: `${r.amount!.toLocaleString('tr-TR')} Altın` }; }
  if (r.kind === 'diamonds') { s.diamonds += r.amount!; hintGain('daily', 0, r.amount!); st.applied[rid] = 1; return { ok: true, text: `${r.amount} Elmas` }; }
  if (r.kind === 'bundle') { st.applied[rid] = 1; return { ok: true, text: '' }; } /* takviyeler sunucuda envantere eklendi */
  if (r.kind === 'pack') { if (seed) P.grantGiftPack(s, r.pack, { gift: rid, n: 0, seed, ...(vip ? { vip: true } : {}) }, DAILY_SOURCE); else P.grantPack(s, r.pack as any, 'starter'); st.applied[rid] = 1; return { ok: true, text: 'Futbolcu paketi' }; }
  if (r.kind === 'player') { if (s.players.length >= 60) return { ok: false, err: 'squad_full' }; const rng = createRng(`starter:${s.username}:${rid}`); const ovr = (r.minOvr as number) + Math.floor(rng.next() * ((r.maxOvr as number) - (r.minOvr as number) + 1)); const pos = rng.pick(['ST', 'CM', 'CB', 'RB', 'LW', 'GK'] as const);
    const pl = generatePlayer(rng, { gender: s.club.gender, ovr, position: pos as any, age: 22, index: 900, seedKey: rid }); pl.id = `SC-${rid}`; (pl as any)._src = 'starter'; s.players.push(pl); st.applied[rid] = 1; return { ok: true, text: `${pl.name} (${pl.ovr})` }; }
  return { ok: false, err: 'unknown' };
}
type Mut = (f: (s: Save) => any) => any;
async function deliver(rid: string, reward: any, seed: string | undefined, mutate: Mut): Promise<{ ok: boolean; err?: string; text?: string }> {
  const day = SS.pending.find((p) => p.rid === rid)?.day; const a = mutate((s: Save) => applyReward(s, rid, reward, seed, day === 7)) as { ok: boolean; err?: string; text?: string }; if (!a?.ok) return { ok: false, err: a?.err };
  const { useStore } = await import('./store'); const save = useStore.getState().save; if (save && !(await import('./state')).persist(save, true).ok) return { ok: false, err: 'save_failed' }; const { api } = await import('./online'); await api('POST', '/api/starter/ack', { rid }); return a;
}
export interface Claimed { ok: true; day: number; reward: DailyReward; packId?: string }
export async function claimDaily(mutate: Mut): Promise<Claimed | { ok: false; err: string }> {
  const { api } = await import('./online'); const r = await api('POST', '/api/starter/daily/claim'); if (!r.ok) { const e = (r.data as any)?.err || (r.data as any)?.error || 'offline'; await syncStarter(); return { ok: false, err: e }; } const d: any = r.data;
  SS.pending = [...SS.pending.filter((p) => p.rid !== d.rid), { rid: d.rid, day: d.day, reward: d.reward, seed: d.seed }]; const a = await deliver(d.rid, d.reward, d.seed, mutate); if (!a.ok) return { ok: false, err: a.err || 'offline' };
  if (d.reward.kind === 'bundle') await (await import('./discipline')).syncInventory().catch(() => false); await syncStarter(); return { ok: true, day: d.day, reward: d.reward, ...(d.reward.kind === 'pack' ? { packId: packIdOf(d.rid) } : {}) };
}
