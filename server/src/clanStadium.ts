// 22/64 Klan stadyumu: ayrı mülkiyet (klan başına tek belge), klan kasasından bütçe, 10 model, sınırsız genel seviye, 22 sistem, takas, bakım.
// Kurallar: tek klan karşılaşması = TEK etkinlik geliri (20 bireysel maç 20 gelir değildir); final ev sahibi tarafsız seçilir; stadyum RESMİ SPORTİF AVANTAJ SATMAZ
// (savaş gücü/kadro/maç motoru hiç bu belgeyi okumaz). Büyük harcamalar mevcut kasa oylamasına gider.
import { createHash } from 'node:crypto';
import * as S from '@fi/shared';
import type { Store } from './store';
import { ClanService, type Clan, type Proposal, type StadEvCtx } from './clan';

type Err = { error: string };
export const CLAN_PRICE_MULT = 0.5; // klan ve takım fiyatları ayrı dengelenir (klan kasası aylık ~100 B TL gelir tavanıyla büyür)
export const FINAL_REQ = { capacity: 45_000, prestige: 75, satisfaction: 70, maint: 90, security: 3, broadcast: 1, camera: 1 } as const;
export interface CStad { v: 1; model: string; level: number; sys: Record<string, number>; invested: number; maint: number; job?: { sys: string; level: number; readyAt: number }; combined: number; traded: boolean; evKeys: string[]; revenue: number; events: number; log: any[] }
/** Sınırlı savaş geliri kayıtlarının referans öneki (V4.3.237 öncesi 'stadium:war:' kayıtları yeni sınırdan sayılmaz). */
export const WAR_REF = 'stadwar:';
const fresh = (): CStad => ({ v: 1, model: 'neighborhood', level: 0, sys: {}, invested: 0, maint: 100, combined: 0, traded: false, evKeys: [], revenue: 0, events: 0, log: [] });
const sha = (s: string) => createHash('sha256').update(s).digest();
export const jobMs = (lvl: number) => Math.min(48, S.sysHours(lvl) / 6) * 3_600_000; // klan işleri 1/6 süre, en çok 48 saat (çevrimdışı oyuncuyu beklemez)
export const clanPrice = (m: S.StadiumModel) => Math.round(m.price * CLAN_PRICE_MULT);
export const clanSysCost = (model: string, def: S.SysDef, lvl: number) => Math.round(S.sysCost(model, def, lvl) * CLAN_PRICE_MULT);
export const clanLevelCost = (model: string, lvl: number) => Math.round(S.upgradeCost(S.modelById(model) || S.STADIUM_MODELS[0], lvl) * CLAN_PRICE_MULT);

export class ClanStadiums {
  constructor(private clans: ClanService, private store: Store, private now: () => number = Date.now) {
    clans.stadiumHook = (c, p) => this.exec(c, p.payload.op, p.payload.arg, `prop:${p.id}`, p.by);
    clans.stadiumEvent = (id, key, ctx) => this.event(id, key, ctx);
    (clans as any).stadiumPickHost = (tid: string, excl: number[]) => this.pickHost(tid, excl);
  }
  private async doc(id: number): Promise<CStad> { const d = ((await this.store.kvGet(`cstad:${id}`)) as CStad | undefined) || fresh(); d.sys ||= {}; return d; }
  /** Global sıralama kaynağı: yalnız sunucu kaydı (seviye, kapasite, yatırılan değer). */
  async summary(clanId: number): Promise<{ level: number; capacity: number; value: number } | null> { const d = ((await this.store.kvGet(`cstad:${clanId}`)) as CStad | undefined); if (!d) return null; d.sys ||= {}; this.settleJob(d); return { level: d.level, capacity: this.capacity(d), value: d.invested || 0 }; }
  private put(id: number, d: CStad) { return this.store.kvPut(`cstad:${id}`, d); }
  /** Süreli iş zamanı geldiyse kalıcı seviyeye işlenir (tembel; tekrar uygulanmaz). */
  private settleJob(d: CStad) { if (d.job && this.now() >= d.job.readyAt) { d.sys[d.job.sys] = Math.max(d.sys[d.job.sys] || 0, d.job.level); delete d.job; return true; } return false; }
  capacity(d: CStad) { const m = S.modelById(d.model) || S.STADIUM_MODELS[0]; return Math.min(S.physicalCap(m), Math.round(S.capacityAt(m, d.level) * S.stadFx(d.sys).capacityMul)); }
  quality(d: CStad) { return S.stadiumQuality(S.qualityParts(d.model, d.sys, d.maint, this.capacity(d))); }
  finalChecks(c: Clan, d: CStad) {
    const fx = S.stadFx(d.sys); const checks = [{ key: 'capacity', need: FINAL_REQ.capacity, have: this.capacity(d) }, { key: 'prestige', need: FINAL_REQ.prestige, have: c.prestige }, { key: 'satisfaction', need: FINAL_REQ.satisfaction, have: c.motivation }, { key: 'maint', need: FINAL_REQ.maint, have: d.maint },
      { key: 'security', need: FINAL_REQ.security, have: d.sys.security || 0 }, { key: 'broadcast', need: FINAL_REQ.broadcast, have: d.sys.broadcast || 0 }, { key: 'camera', need: FINAL_REQ.camera, have: fx.cameras >= 8 ? 1 : 0 }].map((x) => ({ ...x, ok: x.have >= x.need })); return { ok: checks.every((x) => x.ok), checks };
  }
  async view(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const d = await this.doc(c.id); if (this.settleJob(d)) await this.put(c.id, d); const role = c.members[uid].role; const cap = this.capacity(d); const m = S.modelById(d.model)!; const q = this.quality(d);
    const combined = Math.min(d.combined, Math.floor(cap * 0.3)); const warToday = await this.clans.inToday(c.id, WAR_REF), warAiToday = await this.clans.inToday(c.id, `${WAR_REF}ai:`);
    return { model: d.model, name: m.name, level: d.level, capacity: cap, quality: q, stars: S.qualityStars(q), maint: d.maint, fans: c.fans, prestige: c.prestige, satisfaction: c.motivation, invested: d.invested, revenue: d.revenue, events: d.events, warIncome: { ...S.WAR_STADIUM_CAP, today: warToday, aiToday: warAiToday }, canManage: S.can(role, 'facility'),
      tickets: { capacity: cap, combined, single: cap - combined }, job: d.job || null, nextLevelCost: clanLevelCost(d.model, d.level), repairCost: this.repairCost(d, (await (this.clans as any).facilityFx?.(c.id))?.repair ?? 1),
      systems: S.STADIUM_SYSTEMS.map((def) => { const lv = Math.min(def.max, d.sys[def.id] || 0); return { id: def.id, level: lv, max: def.max, cost: lv < def.max ? clanSysCost(d.model, def, lv) : 0, ms: jobMs(lv), busy: d.job?.sys === def.id }; }),
      catalog: S.STADIUM_MODELS.map((x) => ({ id: x.id, name: x.name, capacity: x.capacity, stars: x.stars, price: clanPrice(x), owned: x.id === d.model })), final: this.finalChecks(c, d), log: d.log.slice(-20).reverse(), openProposal: c.proposals.some((p) => p.status === 'open' && p.payload?.stad) };
  }
  repairCost(d: CStad, mul = 1) { return Math.round(Math.max(0, 100 - d.maint) * this.capacity(d) * 0.2 * mul); }
  private cost(d: CStad, op: string, arg: any, mul = 1): { amount: number; err?: string } {
    if (op === 'level') return { amount: clanLevelCost(d.model, d.level) };
    if (op === 'system') { const def = S.sysById(String(arg)); if (!def) return { amount: 0, err: 'unknown_system' }; const lv = d.sys[def.id] || 0; if (lv >= def.max) return { amount: 0, err: 'max' }; if (d.job) return { amount: 0, err: 'job_exists' }; return { amount: clanSysCost(d.model, def, lv) }; }
    if (op === 'repair') { const a = this.repairCost(d, mul); return a > 0 ? { amount: a } : { amount: 0, err: 'nothing' }; }
    if (op === 'buy') { const m = S.modelById(String(arg)); if (!m) return { amount: 0, err: 'unknown_model' }; if (m.id === d.model) return { amount: 0, err: 'already_owned' }; if (d.job) return { amount: 0, err: 'job_exists' }; const credit = Math.floor(d.invested * S.TRADE_RATE); return { amount: Math.max(0, clanPrice(m) - Math.min(clanPrice(m), credit)) }; }
    return { amount: 0, err: 'invalid_op' };
  }
  /** Yetki + kontrol + (gerekirse) oylama. Küçük işlemler doğrudan, büyükler kasa oylamasıyla (48 saat). */
  async act(uid: number, op: string, arg?: any): Promise<{ ok: true; applied?: boolean; proposal?: string } | Err> {
    return this.clans.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'facility')) return { error: 'forbidden' };
      if (op === 'combined') { const d = await this.doc(c.id); const n = Math.floor(Number(arg)); if (!Number.isFinite(n) || n < 0 || n > Math.floor(this.capacity(d) * 0.3)) return { error: 'invalid_amount' }; d.combined = n; await this.put(c.id, d); return { ok: true as const, applied: true }; }
      const d = await this.doc(c.id); this.settleJob(d); const k = this.cost(d, op, arg, (await (this.clans as any).facilityFx?.(c.id))?.repair ?? 1); if (k.err) return { error: k.err };
      if (k.amount > 0 && c.balance - k.amount < Math.floor(c.balance * 0.1)) return { error: k.amount > c.balance ? 'insufficient' : 'reserve_floor' };
      if (k.amount > Math.max(100_000, Math.floor(c.balance * 0.3)) || op === 'buy') {
        if (c.proposals.some((p) => p.status === 'open' && p.payload?.stad)) return { error: 'proposal_open' }; const ts = this.now();
        const p: Proposal = { id: `P${c.id}-${ts}`, kind: 'stadium', amount: k.amount, note: `Stadyum: ${op}${arg ? ' ' + arg : ''}`.slice(0, 80), by: uid, ends: ts + 48 * 3600_000, yes: [uid], no: [], status: 'open', eligible: Object.keys(c.members).map(Number), payload: { stad: true, op, arg } };
        c.proposals.push(p); await this.clans.savePublic(c); return { ok: true as const, proposal: p.id };
      }
      const okx = await this.exec(c, op, arg, `st:${c.id}:${this.now()}:${op}`, uid); if (okx) await this.clans.savePublic(c); return okx ? { ok: true as const, applied: true } : { error: 'failed' };
    });
  }
  /** Uygulama: kasadan tek işlemde düşer + belge güncellenir; ödeme başarısızsa belge DEĞİŞMEZ. */
  private async exec(c: Clan, op: string, arg: any, key: string, actor: number): Promise<boolean> {
    const d = await this.doc(c.id); this.settleJob(d); const k = this.cost(d, op, arg, (await (this.clans as any).facilityFx?.(c.id))?.repair ?? 1); if (k.err) return false;
    if (k.amount > 0) { const r = await this.clans.debitPublic(c, k.amount, key, `stadium:${op}`, `Stadyum: ${op}`, { actor }); if (r !== 'ok') return false; }
    const ts = this.now(); const log = (x: any) => { d.log.push({ at: ts, op, by: actor, amount: k.amount, ...x }); if (d.log.length > 100) d.log.shift(); };
    if (op === 'level') { d.level++; d.invested += k.amount; log({ level: d.level }); }
    else if (op === 'system') { const def = S.sysById(String(arg))!; const lv = d.sys[def.id] || 0; if (!S.isPortable(def.id)) d.invested += k.amount; d.job = { sys: def.id, level: lv + 1, readyAt: ts + jobMs(lv) }; log({ sys: def.id, to: lv + 1 }); }
    else if (op === 'repair') { d.maint = 100; log({}); }
    else if (op === 'buy') { const m = S.modelById(String(arg))!; const keep: Record<string, number> = {}; for (const [id, v] of Object.entries(d.sys)) if (v > 0 && S.isPortable(id)) keep[id] = v; const from = d.model; const credit = Math.min(clanPrice(m), Math.floor(d.invested * S.TRADE_RATE)); d.model = m.id; d.sys = keep; d.invested = k.amount; d.traded = true; log({ from, to: m.id, credit, carried: Object.keys(keep) }); }
    await this.put(c.id, d); return true;
  }
  /** Bir savaşın ödeyebileceği en yüksek stadyum geliri. Çağıran, klan kilidi içindedir: aynı anda biten savaşlar sırayla işlenir ve ortak günlük sınırı aşamaz. */
  private async warRoom(clanId: number, k: 'real' | 'ai'): Promise<number> {
    const C = S.WAR_STADIUM_CAP; const day = C.daily - (await this.clans.inToday(clanId, WAR_REF)); const ai = k === 'ai' ? C.aiDaily - (await this.clans.inToday(clanId, `${WAR_REF}ai:`)) : Infinity;
    return Math.max(0, Math.min(k === 'ai' ? C.ai : C.real, day, ai));
  }
  /** Etkinlik geliri: bir klan karşılaşması veya final = BİR kayıt. Anahtar tekrarında 0 (idempotent). */
  async event(clanId: number, key: string, ctx: StadEvCtx): Promise<number> {
    const c = await this.clans.getPublic(clanId); if (!c) return 0; const d = await this.doc(clanId); this.settleJob(d); if (d.evKeys.includes(key)) return 0;
    const cap = this.capacity(d), fx = S.stadFx(d.sys), m = S.modelById(d.model)!; const combined = Math.min(d.combined, Math.floor(cap * 0.3)); const room = cap - combined; // kombine koltuklar tekil satışla çakışmaz
    const imp = Math.max(1, ctx.importance); const facDemand = ((await (this.clans as any).facilityFx?.(clanId))?.demand ?? 1); const demand = Math.min(1, (0.2 + c.fans / Math.max(1, cap * 4)) * fx.demandMul * facDemand * (0.7 + 0.3 * d.maint / 100) * (1 + 0.1 * (imp - 1))); const single = Math.min(room, Math.floor(room * demand));
    const vip = Math.floor(single * Math.min(0.25, 0.03 * fx.vipMul)); const price = Math.round(30 * (1 + 0.12 * m.stars) * (1 + 0.04 * (imp - 1))); const gross = (single - vip) * price + vip * price * 4; const op = Math.round(cap * 0.5 + S.sysUpkeep(d.model, d.sys) / 4); const calc = Math.max(0, gross - op); const net = ctx.war ? Math.min(calc, await this.warRoom(clanId, ctx.war)) : calc; // savaş geliri: hesaplanan tutar, savaş başı + günlük klan sınırını aşamaz
    d.evKeys.push(key); if (d.evKeys.length > 300) d.evKeys.shift(); d.maint = Math.max(0, Math.round((d.maint - 2 * fx.decayMul * (0.5 + single / Math.max(1, cap))) * 10) / 10); d.events++;
    let paid = 0; if (net > 0) paid = await this.clans.creditPublic(c, net, `stadev:${key}:${clanId}`, ctx.war ? `${WAR_REF}${ctx.war}:${key}` : `stadium:${key}`, `Stadyum etkinlik geliri (${single.toLocaleString('tr-TR')} seyirci)${net < calc ? ' · gelir sınırı uygulandı' : ''}`, 'ticket'); d.revenue += paid; d.log.push({ at: this.now(), op: 'event', key, sold: single, gross, net: paid, ...(net < calc ? { calc, capped: true } : {}) }); if (d.log.length > 100) d.log.shift();
    await this.put(clanId, d); if (paid) await this.clans.savePublic(c); return paid;
  }
  /** Tarafsız final ev sahibi: finalistler dışında, şartları sağlayan klanlar arasından turnuva kimliğiyle belirlenir (kimse seçimi etkileyemez). */
  async pickHost(tid: string, exclude: number[]): Promise<number | null> {
    const ok: number[] = []; for (const c of (await this.clans.listClans()).sort((a, b) => a.id - b.id)) { if (exclude.includes(c.id)) continue; const d = await this.doc(c.id); this.settleJob(d); if (this.finalChecks(c, d).ok) ok.push(c.id); }
    if (!ok.length) return null; return ok[sha(`final:${tid}`).readUInt32BE(0) % ok.length];
  }
}
