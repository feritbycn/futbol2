// Şartname 18–19: takım kupaları — katılım bölgeleri, grup formatı ve kura.
import { createRng } from '../rng';
export type CupId = 'champions' | 'europe' | 'continents';
/** Üst lig varsayılanı: 1–3 Şampiyonlar Arenası, 4–5 Avrupa Elit, 6–7 Kıtalar. Küçük/alt ligde kontenjan ölçeklenir. */
export function qualificationZone(position: number, teams: number, tier: number, coefficient = 1): CupId | null {
  if (position < 1 || position > teams) return null;
  const scale = Math.min(1, Math.max(0.34, (teams / 20) * (tier === 1 ? 1 : 0.5) * Math.min(1.5, Math.max(0.5, coefficient))));
  const c = Math.max(tier === 1 ? 1 : 0, Math.round(3 * scale)), e = Math.round(2 * scale), k = Math.round(2 * scale);
  if (position <= c) return 'champions'; if (position <= c + e) return 'europe'; if (position <= c + e + k) return 'continents'; return null;
}
export interface CupFormat { groups: number; perGroup: number; rounds: string[]; matchesPerGroupTeam: number }
export function cupFormat(entrants: number): CupFormat {
  if (entrants >= 32) return { groups: 8, perGroup: 4, rounds: ['R16', 'QF', 'SF', 'F'], matchesPerGroupTeam: 6 };
  if (entrants >= 16) return { groups: 4, perGroup: 4, rounds: ['QF', 'SF', 'F'], matchesPerGroupTeam: 6 };
  if (entrants >= 8) return { groups: 2, perGroup: 4, rounds: ['SF', 'F'], matchesPerGroupTeam: 6 };
  return { groups: 0, perGroup: 0, rounds: entrants > 4 ? ['QF', 'SF', 'F'] : ['SF', 'F'], matchesPerGroupTeam: 0 };
}
export interface Seeded { id: string; strength: number; country?: string }
/** Sportif kriterli torbalar (güce göre), aynı ülke aynı grupta olmamaya çalışır; tohumlu → sunucuda yeniden üretilebilir/kesinleşmiş. */
export function drawGroups(teams: Seeded[], seed: string): string[][] {
  const f = cupFormat(teams.length); if (!f.groups) return []; const rng = createRng(seed);
  const sorted = [...teams].sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id)).slice(0, f.groups * f.perGroup);
  const groups: Seeded[][] = Array.from({ length: f.groups }, () => []);
  for (let pot = 0; pot < f.perGroup; pot++) {
    const potTeams = sorted.slice(pot * f.groups, (pot + 1) * f.groups); const order = rng.shuffle([...potTeams]);
    for (const t of order) { const open = groups.map((g, i) => ({ g, i })).filter(({ g }) => g.length === pot); const ok = open.filter(({ g }) => !t.country || !g.some((x) => x.country === t.country)); const pick = (ok.length ? ok : open)[0]; pick.g.push(t); }
  }
  return groups.map((g) => g.map((t) => t.id));
}
/** Çift devre round-robin fikstürü: 4 takımda her takım 6 maç. */
export function groupFixtures(ids: string[]): [string, string][][] {
  const n = ids.length; const a = [...ids]; const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) { const m: [string, string][] = []; for (let i = 0; i < n / 2; i++) m.push([a[i], a[n - 1 - i]]); rounds.push(m); a.splice(1, 0, a.pop()!); }
  return [...rounds, ...rounds.map((r) => r.map(([h, aw]) => [aw, h] as [string, string]))];
}
export const KNOCKOUT_RULES = 'Eşitlikte: toplam skor, deplasman golü yok, uzatma, ardından penaltı atışları.';
