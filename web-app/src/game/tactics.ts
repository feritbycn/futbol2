// Diziliş uygulama ve teknik direktör diziliş önerisi (gerçek kadro verisiyle; sahte öneri yok).
import { FORMATIONS, getFormation, autoLineup, autoBench, teamStrength, isAvailable, ovrAt, type Formation } from '@fi/shared';
import * as G from './state';
import * as KC from './coach';

export const isUnlocked = (s: G.Save, id: string) => getFormation(id).unlockLevel <= s.managerLevel;
/** Mevcut ilk 11'i (manuel dizilmiş olsa bile) KORUYARAK yeni dizilişin yuvalarına en uygun şekilde yerleştirir. Kimse kadrodan çıkmaz. */
export function slotOrder(s: G.Save, id: string): string[] {
  const f = getFormation(id); const cur = s.lineupIds.map((x) => s.players.find((p) => p.id === x)).filter(Boolean) as G.Save['players'];
  if (cur.length !== 11) return s.lineupIds;
  const a = autoLineup(cur, f); if (a.length !== 11) return s.lineupIds;
  const out: string[] = new Array(11).fill(''); for (const x of a) out[x.slotIndex] = x.player.id; return out.every(Boolean) ? out : s.lineupIds;
}
export function applyFormation(s: G.Save, id: string): { ok: boolean; err?: string } {
  if (!FORMATIONS.some((f) => f.id === id)) return { ok: false, err: 'unknown' }; if (!isUnlocked(s, id)) return { ok: false, err: 'locked' };
  const ids = slotOrder(s, id); if (s.lineupIds.length !== 11 && !ids.length) return { ok: false, err: 'lineup' };
  s.formationId = id; s.lineupIds = ids; s.benchIds = s.benchIds.filter((b) => !ids.includes(b)); return { ok: true };
}
export interface Suggestion { id: string; reason: 'wings' | 'mid' | 'twoST' | 'defense' | 'balanced'; gain: number }
const WIDE = ['LW', 'RW', 'LM', 'RM', 'LWB', 'RWB'];
/** Kadronun gerçek güçlerine göre öneri. Teknik direktör yıldızı düşükse küçük farklarda daha az isabetli (ikinci en iyiyi seçebilir). */
export function suggestFormation(s: G.Save): Suggestion | null {
  const pool = s.players.filter(isAvailable); if (pool.length < 11) return null;
  const rows = G.unlockedFormations(s).map((f: Formation) => { const xi = autoLineup(pool, f); const v = teamStrength(xi, autoBench(pool, xi), { chemistry: s.chemistry, morale: s.morale, tactical: s.tactical }).effective; return { f, xi, v }; }).sort((a, b) => b.v - a.v);
  if (!rows.length) return null; const cur = rows.find((r) => r.f.id === s.formationId); const stars = (KC.coachSt(s).cur as any)?.stars ?? 1;
  let pick = rows[0]; if (stars <= 2 && rows[1] && rows[0].v - rows[1].v < 1.5 && (s.season + s.round) % 2 === 0) pick = rows[1];
  const wide = pick.xi.filter((a) => WIDE.includes(a.slot.pos)); const wAvg = wide.length ? wide.reduce((x, a) => x + ovrAt(a.player, a.slot.pos), 0) / wide.length : 0; const all = pick.xi.reduce((x, a) => x + ovrAt(a.player, a.slot.pos), 0) / 11;
  const nST = pick.f.slots.filter((x) => x.pos === 'ST').length, nMid = pick.f.slots.filter((x) => ['CM', 'CDM', 'CAM'].includes(x.pos)).length, nCB = pick.f.slots.filter((x) => x.pos === 'CB').length;
  const reason: Suggestion['reason'] = wide.length >= 2 && wAvg >= all ? 'wings' : nMid >= 4 ? 'mid' : nST >= 2 ? 'twoST' : nCB >= 3 ? 'defense' : 'balanced';
  return { id: pick.f.id, reason, gain: Math.round((pick.v - (cur?.v ?? pick.v)) * 10) / 10 };
}
