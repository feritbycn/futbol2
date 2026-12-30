// 60/64 Kadro ve taktik şablonları + benzersiz forma numaraları (1–99).
// Şablon = diziliş + taktik + roller + ilk 11 + yedekler (oyuncu KİMLİKLERİ). Uygularken silinmiş/transfer edilmiş/sakat/cezalı oyuncular
// uyarı üretir ve (uygulama anında) aynı mevkideki en iyi uygun oyuncuyla değiştirilir. Aktif maç anlık görüntüsü (LIVE cfg) değişmez: değişiklik sonraki maça geçerlidir.
import * as S from '@fi/shared';
import type { Player, Tactics, RoleId } from '@fi/shared';
import type { Save } from './state';
import { LIVE } from './live';

export type Venue = 'any' | 'home' | 'away';
export interface Tpl { id: string; name: string; venue: Venue; formationId: string; tactics: Tactics; roles: Record<string, RoleId>; lineupIds: string[]; benchIds: string[]; season: number }
export interface TplState { list: Tpl[]; active: string | null; seq: number; autoRotate: boolean; autoVenue: boolean; numbers: Record<string, number>; log: { season: number; round: number; kind: string; n: number }[] }
export const MAX_TEMPLATES = 8; export const TIRED = 55; export const FRESH = 70; export const ROT_GAP = 6;
export const tOf = (s: Save): TplState => { const a = s as any; return (a.tpl ||= { list: [], active: null, seq: 0, autoRotate: false, autoVenue: false, numbers: {}, log: [] } as TplState); };
const squad = (s: Save) => s.players.filter((p) => !(p as any)._loanedOut);
export type WarnKind = 'missing' | 'injured' | 'suspended' | 'tired' | 'loaned' | 'formation_locked';
export interface Warn { id: string; name: string; kind: WarnKind }
/** Şablondaki sorunlar (kaydetmeden/uygulamadan önce otomatik uyarı). */
export function check(s: Save, t: Tpl): Warn[] {
  const out: Warn[] = []; const by = new Map(s.players.map((p) => [p.id, p]));
  for (const id of [...t.lineupIds, ...t.benchIds]) { const p = by.get(id); if (!p) { out.push({ id, name: id, kind: 'missing' }); continue; } if ((p as any)._loanedOut) out.push({ id, name: p.name, kind: 'loaned' }); else if (p.injury) out.push({ id, name: p.name, kind: 'injured' }); else if (p.suspension > 0) out.push({ id, name: p.name, kind: 'suspended' }); else if (t.lineupIds.includes(id) && p.fitness < TIRED) out.push({ id, name: p.name, kind: 'tired' }); }
  if (!S.FORMATIONS.some((f) => f.id === t.formationId && f.unlockLevel <= s.managerLevel)) out.push({ id: t.formationId, name: t.formationId, kind: 'formation_locked' });
  return out;
}
export function validNow(s: Save): { ok: boolean; err?: string } {
  const ids = new Set(s.players.map((p) => p.id)); if (s.lineupIds.length !== 11 || new Set(s.lineupIds).size !== 11) return { ok: false, err: 'lineup_size' }; if (s.lineupIds.some((id) => !ids.has(id))) return { ok: false, err: 'lineup_unknown' };
  if (!S.FORMATIONS.some((f) => f.id === s.formationId)) return { ok: false, err: 'formation' }; return { ok: true };
}
/** Mevcut diziliş/taktik/roller/ilk 11'i şablon olarak kaydeder (aynı ad güncellenir). */
export function save(s: Save, name: string, venue: Venue = 'any'): { ok: boolean; err?: string; tpl?: Tpl } {
  const t = tOf(s); const nm = name.trim().slice(0, 24); if (!nm) return { ok: false, err: 'name' }; const v = validNow(s); if (!v.ok) return v;
  const exist = t.list.find((x) => x.name.toLowerCase() === nm.toLowerCase()); if (!exist && t.list.length >= MAX_TEMPLATES) return { ok: false, err: 'limit' };
  const roles: Record<string, RoleId> = {}; for (const id of s.lineupIds) if (s.roles[id]) roles[id] = s.roles[id];
  const rec: Tpl = { id: exist?.id ?? `T${++t.seq}`, name: nm, venue, formationId: s.formationId, tactics: { ...s.tactics }, roles, lineupIds: [...s.lineupIds], benchIds: s.benchIds.filter((id) => !s.lineupIds.includes(id)), season: s.season };
  if (exist) t.list[t.list.indexOf(exist)] = rec; else t.list.push(rec); return { ok: true, tpl: rec };
}
export function remove(s: Save, id: string): boolean { const t = tOf(s); const n = t.list.length; t.list = t.list.filter((x) => x.id !== id); if (t.active === id) t.active = null; return t.list.length < n; }
export interface ApplyResult { ok: boolean; err?: string; replaced: { slot: number; from: string; to: string; why: WarnKind }[]; warnings: Warn[]; deferred: boolean }
/** Şablonu uygular. Geçersiz/uygun olmayan oyuncular aynı mevkideki en iyi uygun oyuncuyla değişir (kaç tane ve neden döner). Canlı maç sürüyorsa yalnız SONRAKİ maça geçer (deferred). */
export function apply(s: Save, id: string): ApplyResult {
  const t = tOf(s).list.find((x) => x.id === id); const R: ApplyResult = { ok: false, replaced: [], warnings: [], deferred: !!LIVE.id }; if (!t) return { ...R, err: 'unknown' };
  const f = S.FORMATIONS.find((x) => x.id === t.formationId); if (!f || f.unlockLevel > s.managerLevel) return { ...R, err: 'formation_locked', warnings: check(s, t) };
  R.warnings = check(s, t); const by = new Map(squad(s).map((p) => [p.id, p])); const used = new Set<string>(); const xi: (string | null)[] = t.lineupIds.map(() => null);
  const why = new Map(R.warnings.map((w) => [w.id, w.kind]));
  t.lineupIds.forEach((pid, i) => { const p = by.get(pid); if (p && S.isAvailable(p) && !used.has(pid)) { xi[i] = pid; used.add(pid); } });
  const pool = squad(s).filter((p) => S.isAvailable(p) && !used.has(p.id));
  xi.forEach((v, i) => { if (v) return; const slot = f.slots[i]; if (!slot) return; const best = [...pool].filter((p) => !used.has(p.id) && (S.canPlayAt(p, slot.pos) || (slot.pos === 'GK' && !pool.some((q) => q.position === 'GK' && !used.has(q.id))))).sort((a, b) => S.slotScore(b, slot.pos) - S.slotScore(a, slot.pos) || a.id.localeCompare(b.id))[0]; if (!best) return; used.add(best.id); xi[i] = best.id; R.replaced.push({ slot: i, from: t.lineupIds[i], to: best.id, why: (why.get(t.lineupIds[i]) as WarnKind) || 'missing' }); });
  if (xi.some((x) => !x)) return { ...R, err: 'not_enough_players' };
  s.formationId = t.formationId; s.tactics = { ...t.tactics }; s.lineupIds = S.enforceKeeper(squad(s), xi as string[], f.slots); const rs: Record<string, RoleId> = {}; for (const pid of s.lineupIds) if (t.roles[pid]) rs[pid] = t.roles[pid]; s.roles = rs;
  s.benchIds = t.benchIds.filter((b) => by.has(b) && !used.has(b) && !s.lineupIds.includes(b) && S.isAvailable(by.get(b)!)).slice(0, 7); for (const p of S.autoBench(squad(s).filter(S.isAvailable), S.autoLineup(squad(s).filter((p) => s.lineupIds.includes(p.id)), f)).map((p) => p.id)) if (s.benchIds.length < 7 && !s.benchIds.includes(p) && !s.lineupIds.includes(p)) s.benchIds.push(p);
  tOf(s).active = t.id; return { ...R, ok: true };
}
/** Otomatik rotasyon: yorgun (<55) ilk 11 oyuncusu, aynı mevki grubunda dinç (≥70) ve GEN farkı ≤6 olan yedekle değişir. */
export function rotate(s: Save): { slot: number; out: string; in: string }[] {
  const by = new Map(s.players.map((p) => [p.id, p])); const done: { slot: number; out: string; in: string }[] = [];
  s.lineupIds.forEach((pid, i) => { const p = by.get(pid); if (!p || p.fitness >= TIRED) return; const g = S.posGroup(p.position); const pos = S.getFormation(s.formationId).slots[i]?.pos || p.position;
    const cand = s.benchIds.map((b) => by.get(b)).filter((b): b is Player => !!b && S.isAvailable(b) && b.fitness >= FRESH && S.posGroup(b.position) === g && S.canPlayAt(b, pos) && S.ovrAt(p, pos) - S.ovrAt(b, pos) <= ROT_GAP).sort((a, b) => S.ovrAt(b, pos) - S.ovrAt(a, pos) || a.id.localeCompare(b.id))[0];
    if (!cand) return; s.lineupIds[i] = cand.id; s.benchIds = s.benchIds.map((x) => (x === cand.id ? pid : x)); done.push({ slot: i, out: pid, in: cand.id }); });
  return done;
}
/** Maç öncesi (matchservice.start ve otomatik oynatma): venue şablonu ve rotasyon, ayarlar açıksa. Aktif canlı maçı etkilemez (çağrı yeni maç başlamadan önce). */
export function beforeMatch(s: Save, venue: 'home' | 'away'): { applied: string | null; rotated: number } {
  const t = tOf(s); let applied: string | null = null; let rotated = 0;
  if (t.autoVenue) { const m = t.list.find((x) => x.venue === venue); if (m) { const r = apply(s, m.id); if (r.ok) applied = m.id; } }
  if (t.autoRotate) { rotated = rotate(s).length; if (rotated) t.log.push({ season: s.season, round: s.round, kind: 'rotate', n: rotated }); }
  return { applied, rotated };
}
export const setAuto = (s: Save, o: Partial<{ autoRotate: boolean; autoVenue: boolean }>) => Object.assign(tOf(s), o);

// ---- forma numaraları ----
export const NUM_MIN = 1, NUM_MAX = 99;
const PREF: Record<string, number[]> = { GK: [1, 12, 13, 22, 25], DEF: [2, 3, 4, 5, 15, 16, 20, 23], MID: [6, 8, 10, 14, 17, 18, 21, 24], ATT: [7, 9, 11, 19, 26, 27] };
/** Mevcut kadrodaki numaralar (ayrılan oyuncuların numaraları otomatik serbest kalır). */
export function numbers(s: Save): Record<string, number> { const t = tOf(s); const cur = new Set(s.players.map((p) => p.id)); const out: Record<string, number> = {}; for (const [id, n] of Object.entries(t.numbers)) if (cur.has(id)) out[id] = n; return out; }
export function setNumber(s: Save, id: string, n: number): { ok: boolean; err?: string } {
  if (!s.players.some((p) => p.id === id)) return { ok: false, err: 'unknown' }; if (!Number.isInteger(n) || n < NUM_MIN || n > NUM_MAX) return { ok: false, err: 'range' };
  const cur = numbers(s); const clash = Object.entries(cur).find(([pid, v]) => v === n && pid !== id); if (clash) return { ok: false, err: 'duplicate' }; tOf(s).numbers[id] = n; return { ok: true };
}
/** Numarası olmayanlara mevkiye göre tercihli, boş numara verir; ayrılanların kaydını temizler. Dönüş: yeni atanan sayısı. */
export function ensureNumbers(s: Save): number {
  const t = tOf(s); t.numbers = numbers(s); const taken = new Set(Object.values(t.numbers)); let n = 0;
  for (const p of [...s.players].sort((a, b) => b.ovr - a.ovr || a.id.localeCompare(b.id))) { if (t.numbers[p.id]) continue; const g = S.posGroup(p.position); let pick = (PREF[g] || []).find((x) => !taken.has(x)); if (!pick) for (let x = 28; x <= NUM_MAX; x++) if (!taken.has(x)) { pick = x; break; } if (!pick) for (let x = NUM_MIN; x <= NUM_MAX; x++) if (!taken.has(x)) { pick = x; break; } if (!pick) continue; t.numbers[p.id] = pick; taken.add(pick); n++; }
  return n;
}
export const numberOf = (s: Save, id: string) => numbers(s)[id] ?? null;
