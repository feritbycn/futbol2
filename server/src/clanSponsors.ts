// 27/64 klan sponsorları: kurgusal markalar; teklif klan prestiji/üye/taraftar + tesis/personel çarpanına göre; haftalık sabit ödeme (hafta başına TEK, anahtarlı);
// sözleşme sonunda şart sağlandıysa tek prim, sağlanmadıysa yok. Sponsor SPOR GÜCÜ SATIN ALMAZ (savaş/turnuva reytingine dokunmaz).
import { createHash } from 'node:crypto';
import * as S from '@fi/shared';
import type { Store } from './store';
import { ClanService, type Clan } from './clan';

type Err = { error: string };
const WEEK = 7 * 86_400_000;
export const SPONSOR_MULT_MAX = 1.5;
export const CSLOTS = ['main', 'stadium', 'digital', 'tournament', 'broadcast', 'champion'] as const; export type CSlot = (typeof CSLOTS)[number];
const SLOT_W: Record<CSlot, number> = { main: 1, stadium: 0.7, digital: 0.4, tournament: 0.6, broadcast: 0.9, champion: 0.3 };
const BRANDS = ['Aksu Enerji', 'Mavi Kıyı Bank', 'Demirpars Çelik', 'Nova Telekom', 'Kuzey Sigorta', 'Atlas Lojistik', 'Orion Yazılım', 'Helios Solar', 'Meridyen Medya', 'Rüzgar Spor'];
export interface CCond { kind: 'members' | 'wins' | 'fans'; target: number }
export interface COffer { id: string; slot: CSlot; brand: string; weeks: number; weekly: number; bonus: number; cond: CCond | null; minPrestige: number }
interface Active extends COffer { startWeek: number; endWeek: number; paidWeek: number; base: { wins: number; fans: number }; bonusPaid: boolean; bonusMet: boolean | null }
interface Doc { v: 1; active: Active[]; log: any[] }
export const baseWeekly = (prestige: number, members: number, slot: CSlot) => Math.round((3_000 + prestige * 120 + members * 150) * SLOT_W[slot]);
export function offersOf(clan: Pick<Clan, 'id' | 'prestige' | 'members' | 'stats' | 'fans'>, wk: number, mult = 1, taken: string[] = []): COffer[] {
  const per = Math.floor(wk / 4), n = Object.keys(clan.members).length; const out: COffer[] = [];
  for (const slot of CSLOTS) {
    const h = createHash('sha256').update(`cspo:${clan.id}:${per}:${slot}`).digest(); const brand = BRANDS[h[0] % BRANDS.length]; if (taken.includes(brand)) continue;
    const weeks = [4, 8, 12][h[1] % 3], weekly = Math.round(baseWeekly(clan.prestige, n, slot) * mult * (0.9 + (h[2] % 21) / 100)); const kind = (['members', 'wins', 'fans'] as const)[h[3] % 3];
    const cond: CCond = kind === 'members' ? { kind, target: n + 2 } : kind === 'wins' ? { kind, target: Math.max(1, Math.round(weeks / 2)) } : { kind, target: Math.round(clan.fans * 1.05) + 5 };
    out.push({ id: `${per}-${slot}`, slot, brand, weeks, weekly, bonus: weekly * weeks, cond: slot === 'champion' ? { kind: 'wins', target: weeks } : cond, minPrestige: Math.max(0, Math.round(clan.prestige * 0.6) - 5) });
  }
  return out;
}
export class ClanSponsors {
  constructor(private clans: ClanService, private store: Store, private now: () => number = Date.now) {}
  private async doc(id: number): Promise<Doc> { return ((await this.store.kvGet(`cspond:${id}`)) as Doc | undefined) || { v: 1, active: [], log: [] }; }
  private wk() { return Math.floor(this.now() / WEEK); }
  private metOf(c: Clan, a: Active) { if (!a.cond) return true; const k = a.cond.kind; return k === 'members' ? Object.keys(c.members).length >= a.cond.target : k === 'wins' ? c.stats.wins - a.base.wins >= a.cond.target : c.fans >= a.cond.target; }
  /** Vadesi gelen haftalık ödemeler (hafta başına tek) + sözleşme sonu primi (şart sağlandıysa tek). */
  private async settle(c: Clan, d: Doc) {
    const wk = this.wk(); let ch = false;
    for (const a of d.active) {
      for (let w = a.paidWeek + 1; w <= Math.min(wk, a.endWeek); w++) { const r = await this.clans.creditPublic(c, a.weekly, `cspon:${c.id}:${a.id}:${w}`, `sponsor:${a.slot}`, `Sponsor ödemesi: ${a.brand}`, 'sponsor'); void r; a.paidWeek = w; ch = true; }
      if (wk >= a.endWeek && !a.bonusPaid) { a.bonusMet = this.metOf(c, a); a.bonusPaid = true; ch = true; if (a.bonusMet && a.bonus > 0) await this.clans.creditPublic(c, a.bonus, `csponb:${c.id}:${a.id}`, `sponsor:${a.slot}:bonus`, `Sponsor primi: ${a.brand}`, 'sponsor'); }
    }
    const before = d.active.length; d.active = d.active.filter((a) => !(a.bonusPaid && a.paidWeek >= a.endWeek) || wk < a.endWeek + 1); if (d.active.length !== before) ch = true; return ch;
  }
  /** Tesis + personel çarpanı: bugünkü en yüksek olağan değer (tesis 10, personel 5 yıldız) ≈1,495; bozuk/şişmiş veri bunu aşamaz. */
  private async mult(id: number) { const m = Number((await (this.clans as any).facilityFx?.(id))?.sponsor); return Number.isFinite(m) && m > 0 ? Math.min(SPONSOR_MULT_MAX, m) : 1; }
  /** Vadesi gelen ödemeler kilit içinde işlenir: aynı anda açılan iki sayfa aynı haftayı iki kez ödeyemez. */
  async settleClan(id: number): Promise<void> { await this.clans.run(async () => { const c = await this.clans.getPublic(id); if (!c) return; const d = await this.doc(id); if (await this.settle(c, d)) await this.store.kvPut(`cspond:${id}`, d); }); }
  async tick() { for (const e of await this.store.kvList('cspond:')) { const d = e.value as Doc; if (d?.active?.length) await this.settleClan(Number(String(e.key).split(':').pop())); } }
  async view(uid: number): Promise<any | Err> {
    const c0 = await this.clans.clanIdOf(uid); if (!c0) return { error: 'no_clan' }; await this.settleClan(c0); const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const d = await this.doc(c.id);
    const wk = this.wk(); const mult = await this.mult(c.id); const offers = offersOf(c, wk, mult, d.active.map((a) => a.brand)).filter((o) => !d.active.some((a) => a.slot === o.slot)).map((o) => ({ ...o, eligible: c.prestige >= o.minPrestige }));
    return { active: d.active.map((a) => ({ ...a, weeksLeft: Math.max(0, a.endWeek - wk), met: this.metOf(c, a) })), offers, multiplier: mult, canManage: this.clans.can(c, uid, 'facility'), note: 'Sponsorlar resmi spor gücü satın almaz.' };
  }
  async sign(uid: number, offerId: string): Promise<{ ok: true } | Err> {
    return this.clans.run(async () => { const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'facility')) return { error: 'forbidden' }; const d = await this.doc(c.id); const wk = this.wk();
      const o = offersOf(c, wk, await this.mult(c.id), d.active.map((a) => a.brand)).find((x) => x.id === offerId); if (!o) return { error: 'offer_not_found' }; if (d.active.some((a) => a.slot === o.slot)) return { error: 'slot_taken' }; if (c.prestige < o.minPrestige) return { error: 'not_eligible' };
      d.active.push({ ...o, startWeek: wk, endWeek: wk + o.weeks, paidWeek: wk, base: { wins: c.stats.wins, fans: c.fans }, bonusPaid: false, bonusMet: null }); d.log.push({ at: this.now(), op: 'sign', id: o.id, brand: o.brand });
      await this.store.kvPut(`cspond:${c.id}`, d); return { ok: true as const }; });
  }
  /** Sözleşmeyi erken bitir: kalan haftalık ödemeler ve prim iptal olur (yenileme: süre bitince aynı slot için yeni teklif sunulur). */
  async cancel(uid: number, slot: string): Promise<{ ok: true } | Err> {
    return this.clans.run(async () => { const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'facility')) return { error: 'forbidden' }; const d = await this.doc(c.id); const a = d.active.find((x) => x.slot === slot); if (!a) return { error: 'not_found' };
      d.active = d.active.filter((x) => x !== a); d.log.push({ at: this.now(), op: 'cancel', id: a.id }); await this.store.kvPut(`cspond:${c.id}`, d); return { ok: true as const }; });
  }
}
