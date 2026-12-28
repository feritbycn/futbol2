// 26/64 klan personeli: 8 rol; haftalık maaş klan kasasından TEK ödeme (hafta anahtarı idempotent); işe alım/ayrılış tazminatı; etkiler ClanFacilities.fx üzerinden gerçek işlemlere.
import { createHash } from 'node:crypto';
import * as S from '@fi/shared';
import type { Store } from './store';
import { ClanService, type Clan } from './clan';

type Err = { error: string };
export const CLAN_ROLES = ['stadium', 'marketing', 'fan', 'finance', 'sponsor', 'press', 'analysis', 'health'] as const;
const WEEK = 7 * 86_400_000; export const SIGN_WEEKS = 4, SEV_WEEKS = 4, CONTRACT_WEEKS = 8;
export const salaryOf = (stars: number, exp: number) => Math.round(2_000 * stars * (1 + Math.min(10, exp) * 0.02));
export interface CStaffMember { id: string; role: string; name: string; age: number; exp: number; stars: number; salary: number; endsWeek: number; portrait: number }
interface Doc { v: 1; crew: CStaffMember[]; paidWeek: number; unpaid: number; log: any[] }
const NAMES = ['Kerem', 'Aylin', 'Mert', 'Selin', 'Baran', 'Derya', 'Onur', 'Ece', 'Tolga', 'Naz', 'Cem', 'Işıl']; const SUR = ['Aksoy', 'Demir', 'Kaya', 'Yıldız', 'Çelik', 'Arslan', 'Şahin', 'Koç'];
export function marketOf(clanId: number, wk: number, role: string) {
  const h = createHash('sha256').update(`cstaff:${clanId}:${wk}:${role}`).digest(); return [0, 1, 2].map((i) => { const b = h.subarray(i * 5, i * 5 + 5); const stars = 1 + (b[0] % 5), exp = b[1] % 12; const salary = salaryOf(stars, exp);
    return { id: `${wk}-${role}-${i}`, role, name: `${NAMES[b[2] % NAMES.length]} ${SUR[b[3] % SUR.length]}`, age: 30 + (b[4] % 30), exp, stars, salary, portrait: b[2] % 12, fee: salary * SIGN_WEEKS }; });
}
export class ClanStaff {
  constructor(private clans: ClanService, private store: Store, private now: () => number = Date.now) { (clans as any).staffStars = (id: number) => this.stars(id); }
  private async doc(id: number): Promise<Doc> { return ((await this.store.kvGet(`cstaffd:${id}`)) as Doc | undefined) || { v: 1, crew: [], paidWeek: 0, unpaid: 0, log: [] }; }
  private wk() { return Math.floor(this.now() / WEEK); }
  /** Rol → yıldız (maaş ödenmeyen/askıdaki personel etkisizdir). */
  async stars(id: number): Promise<Record<string, number>> { const d = await this.doc(id); const o: Record<string, number> = {}; if (d.unpaid > 0) return o; for (const m of d.crew) if (m.endsWeek > this.wk()) o[m.role] = m.stars; return o; }
  private async payroll(c: Clan, d: Doc) {
    const wk = this.wk(); if (d.paidWeek === 0) d.paidWeek = wk; let ch = false;
    for (let w = d.paidWeek + 1; w <= wk && w <= d.paidWeek + 8; w++) { const active = d.crew.filter((m) => m.endsWeek >= w); const due = active.reduce((a, m) => a + m.salary, 0); if (due <= 0) { d.paidWeek = w; ch = true; continue; }
      const r = await this.clans.debitPublic(c, due, `cstaffpay:${c.id}:${w}`, 'staff:payroll', 'Personel maaşları', { reserve: false }); if (r === 'ok' || r === 'dup') { d.paidWeek = w; d.unpaid = 0; ch = true; } else { d.unpaid = wk - d.paidWeek; ch = true; break; } }
    const before = d.crew.length; d.crew = d.crew.filter((m) => m.endsWeek > wk); if (d.crew.length !== before) ch = true; if (wk - d.paidWeek > 8) d.paidWeek = wk - 8; return ch;
  }
  async settleClan(id: number): Promise<void> { await this.clans.run(async () => { const c = await this.clans.getPublic(id); if (!c) return; const d = await this.doc(id); if (await this.payroll(c, d)) await this.store.kvPut(`cstaffd:${id}`, d); }); }
  async tick() { for (const e of await this.store.kvList('cstaffd:')) await this.settleClan(Number(String(e.key).split(':').pop())); }
  async view(uid: number): Promise<any | Err> {
    const c0 = await this.clans.clanIdOf(uid); if (!c0) return { error: 'no_clan' }; await this.settleClan(c0); const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const d = await this.doc(c.id); const wk = this.wk();
    return { roles: CLAN_ROLES.map((r) => ({ role: r, member: d.crew.find((m) => m.role === r) || null, market: d.crew.some((m) => m.role === r) ? [] : marketOf(c.id, wk, r) })), weeklyPayroll: d.crew.reduce((a, m) => a + m.salary, 0), suspended: d.unpaid > 0, canManage: this.clans.can(c, uid, 'facility'), log: d.log.slice(-15).reverse() };
  }
  async hire(uid: number, role: string, candId: string): Promise<{ ok: true } | Err> {
    return this.clans.run(async () => { const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'facility')) return { error: 'forbidden' }; const d = await this.doc(c.id); const wk = this.wk();
      if (!(CLAN_ROLES as readonly string[]).includes(role)) return { error: 'invalid_role' }; if (d.crew.some((m) => m.role === role)) return { error: 'role_filled' }; const cand = marketOf(c.id, wk, role).find((x) => x.id === candId); if (!cand) return { error: 'unknown' };
      const r = await this.clans.debitPublic(c, cand.fee, `cstaffhire:${c.id}:${cand.id}`, 'staff:hire', `Personel işe alım: ${role}`, { actor: uid }); if (r !== 'ok') return { error: r === 'dup' ? 'already_hired' : r };
      if (d.paidWeek === 0) d.paidWeek = wk; d.crew.push({ id: cand.id, role, name: cand.name, age: cand.age, exp: cand.exp, stars: cand.stars, salary: cand.salary, endsWeek: wk + CONTRACT_WEEKS, portrait: cand.portrait }); d.log.push({ at: this.now(), op: 'hire', role, name: cand.name, amount: cand.fee });
      await this.store.kvPut(`cstaffd:${c.id}`, d); await this.clans.savePublic(c); return { ok: true as const }; });
  }
  async release(uid: number, role: string): Promise<{ ok: true; paid: number } | Err> {
    return this.clans.run(async () => { const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'facility')) return { error: 'forbidden' }; const d = await this.doc(c.id); const m = d.crew.find((x) => x.role === role); if (!m) return { error: 'unknown' };
      const fee = m.salary * SEV_WEEKS; const r = await this.clans.debitPublic(c, fee, `cstaffrel:${c.id}:${m.id}`, 'staff:severance', `Personel ayrılış tazminatı: ${role}`, { actor: uid, reserve: false }); if (r !== 'ok') return { error: r };
      d.crew = d.crew.filter((x) => x !== m); d.log.push({ at: this.now(), op: 'release', role, name: m.name, amount: fee }); await this.store.kvPut(`cstaffd:${c.id}`, d); await this.clans.savePublic(c); return { ok: true as const, paid: fee }; });
  }
}
