// V4.3.248 — Kayıt denetimi: elmas mutabakatı, paket fiyatı/adedi ve futbolcu gücü. Yeni bir ekonomi sistemi DEĞİLDİR; sonuçları mevcut "Şüpheliler" kayıtlarına yazar.
// Elmas ve futbolcular cihazda tutulur; sunucu burada kendi verdiği hakları (yönetici, hediye, satın alma, sıralama, reklam…) toplar ve bildirilen artışı onlarla karşılaştırır.
// Miktarın büyüklüğü tek başına suç değildir: kaydı olan artış ne kadar yüksek olursa olsun geçer. Oyuncunun bakiyesi silinmez; açıklanamayan kısım yalnız sunucudaki harcamalarda kullanılamaz.
import { campOf } from './gifts';
import * as S from '@fi/shared';
import type { Store } from './store';
import type { SecIn } from './adminOps';

const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const dayOf = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10); const DAY = 86_400_000;
interface DSt { bal: number; pool: number; used: Record<string, 1>; day: string; un: number; quar: number; hi: number; roll?: number; w: { b0: number; pu: number; un: number }; ps?: number; cs?: number; sp?: number; career?: number }
interface PSt { career: number; /** futbolcu → [güç, görüldüğü an] */ pl: Record<string, [number, number]>; ps: number }
export interface Grant { k: string; amt: number; at: number; src: string; by?: string; note?: string; set?: number }
export interface AuditDeps { sec: (e: SecIn) => Promise<unknown>; maxGain: () => Promise<number>; maxDay: () => Promise<number>; adDia?: () => Promise<number> }
export const diaKey = (uid: number) => `diaudit:${uid}`; export const capKey = (uid: number) => `ovrcap:${uid}`;
/** Sunucuda kaydı olan elmas yüklemeleri (alınmış ya da teslim bekleyen). */
export async function diamondGrants(store: Store, uid: number, adDia = 0): Promise<Grant[]> {
  const o: Grant[] = []; const add = (k: string, amt: unknown, at: unknown, src: string, x: Partial<Grant> = {}) => { const a = Math.floor(n0(amt)); if (a > 0) o.push({ k, amt: a, at: n0(at), src, ...x }); }; const rate = n0(((await store.kvGet('eco2:cfg')) as any)?.rate) || S.ECO2_DEFAULTS.rate;
  for (const d of ((await store.kvGet(`dir:${uid}`)) as any[]) || []) { if (d.status === 'failed') continue; const at = d.appliedAt || d.at, m = { by: String(d.by || ''), note: String(d.reason || '') }; if (d.type === 'patch') { if (d.params?.set?.diamonds !== undefined) add(`dir:${d.id}:s`, d.params.set.diamonds, at, 'adminGift', { ...m, set: d.params.set.diamonds }); add(`dir:${d.id}`, d.params?.add?.diamonds, at, 'adminGift', m); } else if (d.type === 'restore') add(`dir:${d.id}:r`, d.params?.summary?.diamonds, at, 'restore', { ...m, set: n0(d.params?.summary?.diamonds) }); }
  for (const g of ((await store.kvGet(`grants:${uid}`)) as any[]) || []) add(`g:${g.id}`, g.diamonds, g.claimedAt || g.t, String(g.reason).startsWith('iap:') ? 'purchase' : 'adminGift');
  for (const e of ((await store.kvGet(`promo:ent:${uid}`)) as any[]) || []) if (e.claimed) (e.rewards || []).forEach((r: any, i: number) => { if (r.type === 'diamonds') add(`promo:${e.id}:${i}`, r.amount, e.claimedAt || e.at, 'adminGift'); else if (r.type === 'gold') add(`promo:${e.id}:${i}`, S.diamondsFromGold(n0(r.amount), rate), e.claimedAt || e.at, 'adminGift'); });
  for (const g of ((await store.kvGet(`gift:u:${uid}`)) as any[]) || []) if (g.st === 'claimed') { const c = (await campOf(store, g)) as any; (c?.rewards || []).forEach((r: any, i: number) => { if (r.type === 'diamonds') add(`gift:${g.id}:${i}`, r.amount, g.claimedAt, 'adminGift', { by: c.by, note: c.title }); }); }
  for (const e of ((await store.kvGet(`wkrew:u:${uid}`)) as any[]) || []) if (e.claimedAt || e.state === 'claimed') add(`wk:${e.id}`, e.diamonds, e.claimedAt || e.at, 'ranking');
  for (const x of await store.kvList('fb:item:')) { const i = x.value as any; if (i?.uid === uid && i.rw && i.rw.state !== 'cancelled') add(`fb:${i.id}`, i.rw.dia, i.rw.claimedAt || i.rw.at, 'feedback'); }
  const sc = (await store.kvGet(`starter:acct:${uid}`)) as any; const sd = ((await store.kvGet('starter:cfg')) as any)?.days || S.STARTER_DEFAULTS.days; for (let d = 1; d <= n0(sc?.seq === undefined ? sc?.claimed : sc.legacyN); d++) { const w = sc.pending && Object.values(sc.pending as Record<string, any>).find((p: any) => p.day === d)?.reward; const r = w || sd[d - 1]; if (r?.kind === 'diamonds') add(`st:${d}`, r.amount, n0(sc.startedDay) * DAY, 'daily'); }
  for (const x of (sc?.log || []) as any[]) if (x?.reward?.kind === 'diamonds') add(`dg:${x.rid}`, x.reward.amount, x.at, 'daily'); /* V4.3.250: günlük hediye takvimi */
  if (adDia > 0) for (const l of ((await store.kvGet(`disc:${uid}`)) as any)?.log || []) if (l.cat === 'diamond' && l.verified) add(`ad:${l.id}`, adDia, l.t, 'ad');
  const ec = (await store.kvGet(`eco2:rep:${uid}`)) as any; if (ec) add('eco2', n0(ec.after?.diamonds) - n0(ec.before?.diamonds), ec.at, 'refund'); return o;
}

export class SaveAudit {
  constructor(private store: Store, private now: () => number, private d: AuditDeps) {}
  /** Karantinadaki elmas: sunucu üzerinden yapılan harcamalarda (Otomatik Savaş) kullanılamaz. */
  static async held(store: Store, uid: number) { return Math.max(0, n0(((await store.kvGet(diaKey(uid))) as DSt | undefined)?.quar)); }
  static async release(store: Store, uid: number, amt: number) { await store.kvUpdate<DSt>(diaKey(uid), (c) => (c ? { ...c, quar: Math.max(0, c.quar - amt) } : undefined)); }
  /** Yönetici "temiz" dedi: futbolcunun bugünkü gücü kabul edilir. */
  static async okPlayer(store: Store, uid: number, id: string) { await store.kvUpdate<Record<string, number>>(capKey(uid), (c) => { if (!c || !(id in c)) return undefined; const n = { ...c }; delete n[id]; return n; }); await store.kvUpdate<PSt>(`saud:${uid}`, (c) => (c?.pl[id] ? { ...c, pl: { ...c.pl, [id]: [99, c.pl[id][1]] } } : undefined)); }
  private async state(uid: number, cur: number, prev: { diamonds?: number; at?: number } | undefined, gr: Grant[]): Promise<{ st: DSt; first: boolean }> {
    const ex = (await this.store.kvGet(diaKey(uid))) as DSt | undefined; if (ex) return { st: structuredClone(ex), first: false }; const t = this.now(); const has = typeof prev?.diamonds === 'number'; const b = has ? prev!.diamonds! : 0;
    const used: Record<string, 1> = {}; if (has) for (const g of gr) if (g.at <= n0(prev!.at)) used[g.k] = 1; /* güncelleme öncesi bakiyeler ve teslim edilmiş haklar aynen korunur */
    return { st: { bal: b, pool: has ? 0 : S.DEFAULT_ECONOMY.startDiamonds, used, day: dayOf(t), un: 0, quar: 0, hi: b, w: { b0: b, pu: 0, un: 0 } }, first: !has };
  }
  private collect(st: DSt, gr: Grant[]) { for (const g of gr) { if (st.used[g.k]) continue; st.used[g.k] = 1; st.pool += g.set !== undefined ? Math.max(0, g.set - st.bal) : g.amt; } }
  /** need: açıklanması gereken artış. Önce sunucu haklarından karşılanır; kalan küçük miktarlar (görev, başarım) günlük sınır içinde kabul edilir. */
  private async explain(uid: number, st: DSt, need: number, cur: number, first: boolean, hidden: boolean): Promise<number> {
    if (need <= 0) return 0; const t = this.now(); const u = Math.min(need, st.pool); st.pool -= u; st.w.pu += u; const un = need - u; if (un <= 0) return 0; st.w.un += un; const day = dayOf(t); if (st.day !== day) { st.day = day; st.un = 0; }
    const lim = first ? await this.d.maxGain() : await this.d.maxDay(); const over0 = Math.max(0, st.un - lim); st.un += un; const over = Math.max(0, st.un - lim) - over0; if (over <= 0) return 0;
    if (!hidden && cur <= st.hi && t - n0(st.roll) > 7 * DAY) { st.roll = t; st.un = 0; await this.d.sec({ uid, kind: 'diamond_jump', op: 'Elmas bakiyesi', server: st.bal, client: cur, diff: over, reason: 'Daha önce görülen bakiyeye dönüldü (yedek yükleme veya cihaz değişimi olabilir)', src: 'Bakiye eşitleme', risk: 'low', result: 'review' }); return 0; }
    st.quar += over; await this.d.sec({ uid, kind: 'diamond_jump', op: 'Elmas bakiyesi', server: cur - over, client: cur, diff: over, reason: hidden ? 'Harcanan elmas, sunucuda kayıtlı bakiyeden fazla' : 'Elmas artışının sunucuda karşılığı yok', src: hidden ? 'Harcama mutabakatı' : 'Bakiye eşitleme', risk: over >= 5000 ? 'high' : 'medium', result: 'blocked', q: over, cur: 'diamond' }); return over;
  }
  /** Her profil eşitlemesinde. Dönen: bu eşitlemede karantinaya alınan elmas. */
  async sync(uid: number, cur: number, prev?: { diamonds?: number; at?: number }): Promise<number> {
    const ex = (await this.store.kvGet(diaKey(uid))) as DSt | undefined; const need = !ex || cur > ex.bal; const gr = need ? await diamondGrants(this.store, uid, n0(await this.d.adDia?.())) : []; const { st, first } = await this.state(uid, cur, prev, gr); this.collect(st, gr); const q = await this.explain(uid, st, cur - st.bal, cur, first, false); st.bal = cur; st.quar = Math.min(st.quar, cur); if (!q) st.hi = Math.max(st.hi, cur - st.quar); await this.store.kvPut(diaKey(uid), st); return q;
  }
  /** Sunucunun kendisi yatırdı (satın alma teslimi): bakiye kaydı hemen güncellenir. Eşitleme önce geldiyse ikinci kez eklenmez. */
  async credited(uid: number, k: string, amt: number): Promise<void> {
    const pr = (await this.store.kvGet(`prof:${uid}`)) as any; if (typeof pr?.diamonds !== 'number') return; const gr = await diamondGrants(this.store, uid); const { st } = await this.state(uid, pr.diamonds, pr, gr.filter((g) => g.k !== k)); if (st.used[k]) return; st.used[k] = 1; st.bal += amt; st.hi = Math.max(st.hi, st.bal); st.w.b0 += amt; await this.store.kvPut(diaKey(uid), st); await this.store.kvUpdate<any>(`prof:${uid}`, (c) => (c ? { ...c, diamonds: n0(c.diamonds) + amt } : undefined));
  }
  /** Tam kayıt geldiğinde: harcamalarla gizlenen artışlar, paketler ve futbolcu güçleri. */
  async backup(uid: number, save: any): Promise<void> {
    if (!save || typeof save !== 'object' || save.pendingClub) return; if (Number.isFinite(Number(save.diamonds))) await this.spends(uid, save); await this.squad(uid, save);
  }
  private packs(save: any) { const p = save.packs || {}; const l: any[] = [...(Array.isArray(p.inv) ? p.inv : []).map((x: any) => ({ id: String(x?.id || ''), type: x?.type, cost: n0(x?.cost), cur: x?.cur, source: String(x?.source || ''), gc: x?.gc, ad: x?.ad })), ...(Array.isArray(p.hist) ? p.hist : []).map((x: any) => ({ id: String(x?.packId || ''), type: x?.type, cost: n0(x?.cost), cur: x?.cur, source: String(x?.source || ''), ovr0: x?.ovr0, pid: x?.playerId }))]; const seq = (id: string) => (id.startsWith('PK-') ? Number(id.slice(id.lastIndexOf('-') + 1)) || 0 : 0); return l.slice(0, 1500).map((x) => ({ ...x, n: seq(x.id) })); }
  private async spends(uid: number, save: any) {
    const cur = Math.max(0, Math.floor(Number(save.diamonds))); const prof = (await this.store.kvGet(`prof:${uid}`)) as any; const gr = await diamondGrants(this.store, uid, n0(await this.d.adDia?.())); const { st, first } = await this.state(uid, cur, prof, gr); const rate = n0(((await this.store.kvGet('eco2:cfg')) as any)?.rate) || S.ECO2_DEFAULTS.rate;
    const L = this.packs(save), ps = Math.max(0, ...L.map((x) => x.n)); const cms = (Array.isArray(save.eco?.ledger) ? save.eco.ledger : []).filter((r: any) => typeof r?.key === 'string' && r.key.startsWith('cm:')); const cn = (r: any) => Number(String(r.key).slice(String(r.key).lastIndexOf(':') + 1)) || 0; const cs = Math.max(0, ...cms.map(cn)); const sp = n0(((await this.store.kvGet(`shop:${uid}`)) as any)?.spent); const career = n0(save.createdAt);
    const same = st.career === career && st.ps !== undefined; let spent = 0; if (same) { for (const x of L) if (x.n > st.ps! && x.source === 'store' && x.cur === 'diamond') spent += x.cost; for (const r of cms) if (cn(r) > n0(st.cs)) spent += S.priceToDiamond(n0(S.CLUB_MONEY.find((c) => c.money === r.amt)?.gold), rate); spent += Math.max(0, sp - n0(st.sp)); }
    let q = 0; const dd = cur - st.bal; this.collect(st, gr); if (dd > 0) q += await this.explain(uid, st, dd, cur, first, false); const hid = cur - st.w.b0 + spent - st.w.pu - st.w.un; if (same && hid > 0) q += await this.explain(uid, st, hid, cur, false, true);
    st.bal = cur; st.quar = Math.min(st.quar, cur); if (!q) st.hi = Math.max(st.hi, cur - st.quar); st.ps = ps; st.cs = cs; st.sp = sp; st.career = career; st.w = { b0: cur, pu: 0, un: 0 }; await this.store.kvPut(diaKey(uid), st);
  }
  /** Futbolcu gücü: artış, geçen gerçek süre ve sunucudaki geliştirme/aktarım kayıtlarıyla açıklanabilmeli. Paketler: fiyat ve adet sunucu kayıtlarıyla eşleşmeli. */
  private async squad(uid: number, save: any) {
    const k = `saud:${uid}`; const old = (await this.store.kvGet(k)) as PSt | undefined; const career = n0(save.createdAt), t = this.now(); const same = !!old && old.career === career; const pl: PSt['pl'] = {}; const caps: Record<string, number> = {}; const L = this.packs(save);
    for (const p of (Array.isArray(save.players) ? save.players : []).slice(0, 600)) {
      if (!p?.id) continue; const id = String(p.id).slice(0, 60), o = Math.min(99, Math.max(1, n0(p.ovr))); const a = same ? old!.pl[id] : undefined; if (!a) { pl[id] = [o, t]; continue; } const base = a[0], days = Math.max(0, t - a[1]) / DAY; const lim = 10 + days * (base < 60 ? 4 : base < 72 ? 2.5 : 1.5); pl[id] = days >= 7 && o - base <= lim ? [o, t] : a; let real = o; try { if (p.attrs && p.position) real = S.computeOvr(p.attrs, p.position); } catch { /* özellikler okunamadı */ }
      const up = Math.max(o, real) - base; if (up <= lim) continue; /* antrenman gerçek zamanla ilerler: kesintisiz yoğun antrenmanın 2 katından fazlası + yıldız/kart payı */ let ev = 0; for (const x of await this.store.kvList('upg:h:')) { const h = x.value as any; if (String(h?.uid) === String(uid) && h.playerId === p.id) ev += n0(h.pts); } for (const h of ((await this.store.kvGet(`txf:u:${uid}`)) as any[]) || []) if (h?.tgtId === p.id && h.status === 'ok') ev = Math.max(ev, n0(h.tgtGen) - base + 2);
      if (up <= lim + ev) continue; caps[id] = Math.floor(base + Math.min(up, lim)); pl[id] = a; await this.d.sec({ uid, kind: 'player_ovr', op: 'Futbolcu gücü', server: base, client: o, diff: o - base, tx: id, src: 'Kayıt denetimi', reason: `${String(p.name || 'Futbolcu').slice(0, 40)}: güç artışının sunucuda antrenman/geliştirme karşılığı yok${Math.abs(real - o) > 3 ? '; güç, özelliklerle de uyuşmuyor' : ''}`, risk: 'high', result: 'blocked', pid: id });
    }
    if (Object.keys(caps).length) await this.store.kvUpdate<Record<string, number>>(capKey(uid), (c) => ({ ...(c || {}), ...caps })); const ps = Math.max(0, ...L.map((x) => x.n)); if (same) await this.packCheck(uid, L.filter((x) => x.n > old!.ps || !x.n)); await this.store.kvPut(k, { career, pl, ps } satisfies PSt);
  }
  private async packCheck(uid: number, l: any[]) {
    if (!l.length) return; const rate = n0(((await this.store.kvGet('eco2:cfg')) as any)?.rate) || S.ECO2_DEFAULTS.rate; const extra = new Map<string, { got: number; real: number; ids: string[] }>(); const gifts = ((await this.store.kvGet(`gift:u:${uid}`)) as any[]) || [], promos = ((await this.store.kvGet(`promo:ent:${uid}`)) as any[]) || []; const cnt = new Map<string, number>();
    for (const x of l) {
      const d = (S.PACKS as any)[x.type]; if (!d) continue;
      if (x.n && x.source === 'store' && (x.cur === 'money' || x.cur === 'diamond')) { const want = x.cur === 'money' ? S.PACK_MONEY[x.type as S.PackType] : S.priceToDiamond(d.cost, rate); if (x.cost < want) await this.d.sec({ uid, kind: 'price_manip', op: 'Paket satın alma', product: x.type, server: want, client: x.cost, diff: x.cost - want, tx: x.id, src: 'Kayıt denetimi', reason: 'Paket, sunucudaki fiyatın altında alınmış görünüyor', risk: 'high', result: 'review' }); }
      const mx = Math.max(...d.table.map((r: number[]) => r[1])); if (n0(x.ovr0) > mx + 3 && !x.id.startsWith('ADP-')) { await this.d.sec({ uid, kind: 'pack_result', op: 'Paket açma', product: x.type, server: mx, client: x.ovr0, diff: x.ovr0 - mx, tx: x.id, src: 'Kayıt denetimi', reason: 'Paketten çıkan futbolcu, paketin üst sınırından güçlü', risk: 'high', result: 'blocked', pid: x.pid }); if (x.pid) await this.store.kvUpdate<Record<string, number>>(capKey(uid), (c) => ({ ...(c || {}), [String(x.pid)]: mx })); }
      const gm = /^GF-(.+)-(\d+)$/.exec(x.id); const pm = /^promo:(.+)$/.exec(x.source); const key = gm ? `g:${gm[1]}` : pm ? `p:${pm[1]}` : ''; if (!key) continue; cnt.set(key, (cnt.get(key) || 0) + 1);
      if (!extra.has(key)) { let real = 0; if (gm && gm[1].startsWith('sc-')) { const tx = (await this.store.kvGet(`starter:rid:${gm[1]}`)) as any; real = tx?.uid === uid && tx.reward?.kind === 'pack' ? 1 : 0; } else if (gm) { const g = gifts.find((e) => e.id === gm[1] && e.st === 'claimed'); const c = g && ((await campOf(this.store, g)) as any); real = (c?.rewards || []).filter((r: any) => r.type === 'pack').reduce((a: number, r: any) => a + n0(r.amount), 0); } else real = (promos.find((e) => e.id === pm![1] && e.claimed)?.rewards || []).filter((r: any) => r.type === 'pack').reduce((a: number, r: any) => a + (r.amount ?? 1), 0); extra.set(key, { got: 0, real, ids: [] }); }
    }
    for (const [key, e] of extra) { const got = cnt.get(key) || 0; if (got > e.real) await this.d.sec({ uid, kind: 'reward_count', op: 'Hediye paketi', server: e.real, client: got, diff: got - e.real, tx: key.slice(2), src: 'Kayıt denetimi', reason: 'Kayıttaki hediye paketi sayısı, verilen haktan fazla', risk: 'high', result: 'review' }); }
  }
}
