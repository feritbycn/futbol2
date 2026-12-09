import * as S from '@fi/shared';
import * as SH from '@fi/shared';
import type { Save, StaffMember } from './state';
import { crewOf, staffSalary, STAFF_ROLES } from './state';
import * as C from './club';

/** 26/64 personel pazarı: sezon+rol+kulüp tohumundan belirlenimli 3 aday; portre, yaş, deneyim, yıldız, maaş. */
export interface Candidate { id: string; role: string; name: string; age: number; exp: number; stars: number; salary: number; portrait: number; fee: number }
export const SEVERANCE_ROUNDS = 4; export const CONTRACT_SEASONS = 2; export const SIGN_ROUNDS = 4;
export function marketFor(s: Save, role: string): Candidate[] {
  if (!(STAFF_ROLES as readonly string[]).includes(role)) return []; const rng = S.createRng(`staff:${s.season}:${role}:${s.club.name}`); const out: Candidate[] = [];
  for (let i = 0; i < 3; i++) { const r = rng.fork(`c${i}`); const p: any = S.generatePlayer(r, { gender: s.club.gender, ovr: 60 }); const stars = 1 + Math.min(4, Math.floor(r.next() * 5)); const exp = Math.floor(r.next() * 12); const salary = staffSalary(stars, exp);
    out.push({ id: `${s.season}-${role}-${i}`, role, name: p.name, age: 33 + Math.floor(r.next() * 30), exp, stars, salary, portrait: Math.floor(r.next() * 12), fee: salary * SIGN_ROUNDS }); }
  return out;
}
export function hire(s: Save, role: string, candId: string): { ok: true } | { ok: false; err: string } {
  const c = marketFor(s, role).find((x) => x.id === candId); if (!c) return { ok: false, err: 'unknown' }; const crew = crewOf(s); if (crew.some((m) => m.role === role)) return { ok: false, err: 'role_filled' }; if (s.money < c.fee) return { ok: false, err: 'transfer.noMoney' };
  C.book(s, { cat: 'staff', amt: -c.fee, key: `staffhire:${c.id}`, note: role }); crew.push({ id: c.id, role, name: c.name, age: c.age, exp: c.exp, stars: c.stars, salary: c.salary, seasonsLeft: CONTRACT_SEASONS, portrait: c.portrait, hiredSeason: s.season } as StaffMember); s.staff[role] = c.stars;
  SH.pushNews(C.ensureEco(s), { tone: 'pos', icon: 'staff', key: 'news.staffHired', p: { name: c.name, role } }, s.season, s.round, false); return { ok: true };
}
export const severance = (m: StaffMember) => m.salary * SEVERANCE_ROUNDS;
/** Ayrılık tazminatı kasadan düşer; rol boşalır, etkisi hemen biter. */
export function release(s: Save, id: string): { ok: true; paid: number } | { ok: false; err: string } {
  const crew = crewOf(s); const m = crew.find((x) => x.id === id); if (!m) return { ok: false, err: 'unknown' }; const fee = severance(m); if (s.money < fee) return { ok: false, err: 'transfer.noMoney' };
  C.book(s, { cat: 'staff', amt: -fee, key: `staffrel:${id}:${s.season}:${s.round}`, note: m.role }); s.crew = crew.filter((x) => x !== m); s.staff[m.role] = 0; return { ok: true, paid: fee };
}
