// 25/64 Klan tesisleri: 8 tesis (merkez mevcut 15/64 sistemi; diğer 7 burada). Kasadan tek işlem, yetki/oylama, KALICI zamanlayıcı (readyAt; tembel ve idempotent tamamlanır:
// seviye "hedefe eşitlenir", artırılmaz → yeniden başlatmada iki kez uygulanmaz), haftalık bakım. Faydalar ekonomik/hizmet niteliğindedir; resmi sportif güç SATILMAZ.
import * as S from '@fi/shared';
import type { Store } from './store';
import { ClanService, type Clan, type Proposal } from './clan';

type Err = { error: string };
export const FACILITIES = ['center', 'training', 'medical', 'analysis', 'media', 'hall', 'fan', 'sponsor'] as const; export type FacId = (typeof FACILITIES)[number];
export const FAC_MAX = 10; export const FAC_BASE = 60_000; const WEEK = 7 * 86_400_000;
export const facCost = (lvl: number) => Math.round(FAC_BASE * Math.pow(1.7, lvl)); // lvl → lvl+1
export const facMs = (lvl: number) => Math.min(72, 6 + 6 * lvl) * 3_600_000; export const upkeepOf = (levels: Record<string, number>) => { let t = 0; for (const [k, v] of Object.entries(levels)) if (k !== 'center') for (let i = 0; i < v; i++) t += facCost(i); return Math.round(t * 0.004); };
/** Seviye başına fayda (mevcut/sonraki kataloğu bunlardan üretilir). */
export const BENEFIT: Record<Exclude<FacId, 'center'>, { per: number; unit: string }> = { training: { per: 0.04, unit: 'practice_reward' }, medical: { per: 0.03, unit: 'repair_discount' }, analysis: { per: 1, unit: 'analysis_depth' }, media: { per: 0.05, unit: 'news_reach' }, hall: { per: 0.5, unit: 'showcase_slots' }, fan: { per: 0.02, unit: 'stadium_demand' }, sponsor: { per: 0.03, unit: 'sponsor_income' } };
export interface CFac { v: 1; levels: Record<string, number>; job?: { fac: string; level: number; readyAt: number }; paidWeek: number; unpaid: number; invested: number; log: any[] }
const fresh = (): CFac => ({ v: 1, levels: {}, paidWeek: 0, unpaid: 0, invested: 0, log: [] });

export class ClanFacilities {
  constructor(private clans: ClanService, private store: Store, private now: () => number = Date.now) {
    clans.facilityHook = (c, p) => this.exec(c, p.payload.fac, `prop:${p.id}`, p.by);
    (clans as any).facilityFx = (id: number) => this.fx(id);
  }
  private async doc(id: number): Promise<CFac> { const d = ((await this.store.kvGet(`cfac:${id}`)) as CFac | undefined) || fresh(); d.levels ||= {}; return d; }
  private put(id: number, d: CFac) { return this.store.kvPut(`cfac:${id}`, d); }
  /** Tamamlanma: hedef seviyeye EŞİTLER (max) — tekrar çağrılsa/yeniden başlatılsa değişmez. */
  private settleJob(d: CFac) { if (d.job && this.now() >= d.job.readyAt) { d.levels[d.job.fac] = Math.max(d.levels[d.job.fac] || 0, d.job.level); delete d.job; return true; } return false; }
  /** Haftalık bakım: kasa karşılıyorsa tek ödeme (hafta anahtarı idempotent); karşılamazsa faydalar askıya alınır. */
  private async upkeep(c: Clan, d: CFac) {
    const wk = Math.floor(this.now() / WEEK); let changed = false; if (d.paidWeek === 0) { d.paidWeek = wk; changed = true; /* başlangıç haftası kaydedilmezse bakım hiç tahsil edilmeyebiliyordu */ }
    for (let w = d.paidWeek + 1; w <= wk && w <= d.paidWeek + 8; w++) { const due = upkeepOf(d.levels); if (due <= 0) { d.paidWeek = w; changed = true; continue; } const r = await this.clans.debitPublic(c, due, `facupk:${c.id}:${w}`, 'facility:upkeep', 'Tesis bakım gideri', { reserve: false }); if (r === 'ok' || r === 'dup') { d.paidWeek = w; d.unpaid = 0; changed = true; } else { d.unpaid = wk - d.paidWeek; changed = true; break; } }
    if (wk - d.paidWeek > 8) d.paidWeek = wk - 8; return changed;
  }
  async fx(clanId: number): Promise<{ practice: number; repair: number; analysis: number; media: number; slots: number; demand: number; sponsor: number; suspended: boolean }> {
    const d = await this.doc(clanId); this.settleJob(d); const L = (k: string) => (d.unpaid > 0 ? 0 : d.levels[k] || 0); const st: Record<string, number> = (await (this.clans as any).staffStars?.(clanId)) || {}; // personel: yıldız başına küçük ekonomik/hizmet çarpanı
    return { practice: 1 + 0.04 * L('training'), repair: (1 - 0.03 * L('medical')) * (1 - 0.04 * (st.stadium || 0)), analysis: L('analysis') + (st.analysis || 0), media: 1 + 0.05 * L('media') + 0.03 * (st.press || 0), slots: 3 + Math.floor(L('hall') / 2), demand: (1 + 0.02 * L('fan')) * (1 + 0.02 * (st.fan || 0)), sponsor: (1 + 0.03 * L('sponsor')) * (1 + 0.03 * (st.sponsor || 0)), suspended: d.unpaid > 0 };
  }
  /** Haftalık bakım + biten iş, klan kilidi içinde (sayfa açılışı ve saatlik görev aynı haftayı iki kez tahsil edemez). */
  async settleClan(id: number): Promise<void> { await this.clans.run(async () => { const c = await this.clans.getPublic(id); if (!c) return; const d = await this.doc(id); const a = this.settleJob(d); const b = await this.upkeep(c, d); if (a || b) await this.put(id, d); }); }
  async tick() { for (const e of await this.store.kvList('cfac:')) await this.settleClan(Number(String(e.key).split(':').pop())); }
  async view(uid: number): Promise<any | Err> {
    const c0 = await this.clans.clanIdOf(uid); if (!c0) return { error: 'no_clan' }; await this.settleClan(c0); const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const d = await this.doc(c.id);
    const ci = await this.clans.centerInfo(c); const role = c.members[uid].role;
    const rows = FACILITIES.map((id) => { if (id === 'center') return { id, level: ci.level, max: ci.maxLevel, cost: ci.cost, ms: 0, busy: false, benefit: `Üye kapasitesi ${ci.cap}${ci.nextCap ? ` → ${ci.nextCap}` : ''}` }; const lv = d.levels[id] || 0; const bn = BENEFIT[id]; return { id, level: lv, max: FAC_MAX, cost: lv < FAC_MAX ? facCost(lv) : null, ms: facMs(lv), busy: d.job?.fac === id, now: +(lv * bn.per).toFixed(3), next: lv < FAC_MAX ? +((lv + 1) * bn.per).toFixed(3) : null, unit: bn.unit }; });
    return { facilities: rows, job: d.job || null, upkeepWeekly: upkeepOf(d.levels), suspended: d.unpaid > 0, canManage: S.can(role, 'facility'), log: d.log.slice(-15).reverse(), openProposal: c.proposals.some((p) => p.status === 'open' && p.payload?.fac), note: 'Faydalar ekonomik/hizmet niteliğindedir; resmi sportif güç satılmaz.' };
  }
  async act(uid: number, fac: string): Promise<{ ok: true; applied?: boolean; proposal?: string } | Err> {
    return this.clans.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'facility')) return { error: 'forbidden' };
      if (!(FACILITIES as readonly string[]).includes(fac) || fac === 'center') return { error: 'invalid_facility' };
      const d = await this.doc(c.id); this.settleJob(d); const lv = d.levels[fac] || 0; if (lv >= FAC_MAX) return { error: 'max' }; if (d.job) return { error: 'job_exists' }; const amount = facCost(lv);
      if (c.balance - amount < Math.floor(c.balance * 0.1)) return { error: amount > c.balance ? 'insufficient' : 'reserve_floor' };
      if (amount > Math.max(100_000, Math.floor(c.balance * 0.3))) { if (c.proposals.some((p) => p.status === 'open' && p.payload?.fac)) return { error: 'proposal_open' }; const ts = this.now();
        const p: Proposal = { id: `P${c.id}-${ts}`, kind: 'facility', amount, note: `Tesis: ${fac} ${lv + 1}`, by: uid, ends: ts + 48 * 3600_000, yes: [uid], no: [], status: 'open', eligible: Object.keys(c.members).map(Number), payload: { fac } }; c.proposals.push(p); await this.clans.savePublic(c); return { ok: true as const, proposal: p.id }; }
      const okx = await this.exec(c, fac, `fac:${c.id}:${fac}:${lv + 1}`, uid); if (okx) await this.clans.savePublic(c); return okx ? { ok: true as const, applied: true } : { error: 'failed' };
    });
  }
  private async exec(c: Clan, fac: string, key: string, actor: number): Promise<boolean> {
    const d = await this.doc(c.id); this.settleJob(d); const lv = d.levels[fac] || 0; if (lv >= FAC_MAX || d.job) return false; const amount = facCost(lv);
    const r = await this.clans.debitPublic(c, amount, key, `facility:${fac}`, `Tesis: ${fac} seviye ${lv + 1}`, { actor }); if (r !== 'ok') return false; // idempotent anahtar: aynı seviye iki kez ödenmez
    d.job = { fac, level: lv + 1, readyAt: this.now() + facMs(lv) }; d.invested += amount; d.log.push({ at: this.now(), fac, to: lv + 1, amount, by: actor }); if (d.log.length > 60) d.log.shift(); await this.put(c.id, d); return true;
  }
}
