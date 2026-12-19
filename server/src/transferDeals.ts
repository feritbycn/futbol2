// V4.0.3 — Transfer işlemleri motoru (online kullanıcı ve klan için ORTAK). Tek motor: kullanıcı ve klan bir "taraf"tır (PartyKey: 'u:<id>' | 'c:<id>').
// Para: WalletPort (kullanıcı = global pazar bakiyesi, klan = klan kasası/transfer bütçesi). Hiçbir taraf diğerinin parasını harcayamaz.
// Her işlem: sunucu saatiyle dönem kapısı + rezerv (escrow) + tek atomik tamamlama (sahiplik + para + kayıt). Aynı istek/aynı rezerv ikinci kez işlenmez.
// Kapanıştan sonra tamamlanmamış her şey sona erer ve rezerv iade edilir; geriye dönük zaman damgası kabul edilmez (`now` sunucudan).
import * as S from '@fi/shared';
import type { Store } from './store';
import type { TransferWindows, Scope } from './transferWindows';

export type PartyKey = string;
export const uKey = (id: string | number): PartyKey => `u:${id}`;
export const cKey = (id: number): PartyKey => `c:${id}`;
export const isClan = (p: PartyKey) => p.startsWith('c:');
export type DealKind = 'offer' | 'auction' | 'preagree' | 'loan' | 'swap';
export type DealStatus = 'open' | 'countered' | 'accepted' | 'completed' | 'rejected' | 'withdrawn' | 'expired' | 'cancelled' | 'failed' | 'ended' | 'planned' | 'needs_reconfirm' | 'returned';
export type DErr = 'swap_disabled' | 'window_closed' | 'bad_input' | 'not_found' | 'forbidden' | 'not_owner' | 'own_asset' | 'no_funds' | 'price_out_of_band' | 'conflict' | 'locked' | 'expired' | 'not_open' | 'too_late' | 'ends_after_close' | 'already' | 'limit' | 'moved' | 'unauthorized' | 'bad_state' | 'not_eligible' | 'risk';
export interface AssetSnap { name: string; position: string; ovr: number; age: number; potential: number; nationality: string; gender: 'M' | 'F'; seasonsLeft?: number; salary?: number }
export interface Asset { id: string; snap: AssetSnap; owner: PartyKey; holder: PartyKey; loanId?: string; sellOn?: { to: PartyKey; pct: number; dealId: string; paid?: boolean }; at: number; source: string }
export interface Deal {
  id: string; kind: DealKind; scope: Scope; status: DealStatus; assetId: string; assetB?: string; listingId?: string; owner: PartyKey; counter: PartyKey; price: number; cash?: number; startPrice?: number;
  periodId: string; createdAt: number; updatedAt: number; expiresAt: number; endAt?: number; initiator: PartyKey; by?: string; // by: işlemi yapan kullanıcı (klan işlemlerinde yetkili)
  terms?: Record<string, any>; termsHash?: string; confirmed?: PartyKey[]; top?: { bidder: PartyKey; amount: number; ref: string }; bids?: number; ext?: number; sellOnPct?: number; note?: string; snap?: AssetSnap; snapB?: AssetSnap; settled?: { at: number; price: number; net: number; fee: number; share?: number }; err?: string;
}
export interface WalletPort { balance(p: PartyKey): Promise<number>; hold(p: PartyKey, amt: number, ref: string, by?: string): Promise<boolean | 'unauthorized'>; held(p: PartyKey, ref: string): Promise<number>; release(p: PartyKey, ref: string): Promise<number>; capture(p: PartyKey, ref: string): Promise<number>; credit(p: PartyKey, amt: number, ref: string, kind: 'sale' | 'sellon' | 'refund' | 'loan'): Promise<boolean> }
export const TD = { offerMs: 24 * 3600_000, minAuctionMs: 10 * 60_000, snipeMs: 5 * 60_000, snipeExtMs: 5 * 60_000, maxExt: 6, maxActive: 10, incPct: 0.02, minInc: 1_000, maxSellOn: 0.2, loanWeeksMax: 8, hourlyDeals: 30 } as const;
const hashTerms = (t: unknown) => { const s = JSON.stringify(t); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h >>> 0); };
export interface SusRec { id: string; kind: string; parties: PartyKey[]; assetId?: string; dealId?: string; amount?: number; detail: string; at: number; status: 'open' | 'reviewed' }

export class TransferDeals {
  private chain: Promise<unknown> = Promise.resolve(); private seq = 0;
  /** The legacy stand-alone registry is not proof of a real player. Production uses verified Global Market listings. */
  verifiedListingsOnly = false;
  constructor(private store: Store, private now: () => number, private win: TransferWindows, private wallet: WalletPort, private cfg: { sellOnMax?: () => number } = {}) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('td', fn); const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  private nid(p: string) { return `${p}${this.now().toString(36)}${(++this.seq).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`; }
  // ---------------------------------------------------------------- kayıt / sahiplik
  async asset(id: string): Promise<Asset | undefined> { return this.store.kvGet(`td:a:${id}`); }
  /** Varlığı sisteme kaydet (tek sahip). Zaten kayıtlıysa sahibi aynı olmalı: aynı futbolcu iki sahipte olamaz. */
  async register(owner: PartyKey, id: string, snap: AssetSnap, source: string): Promise<{ ok: true; asset: Asset } | { ok: false; err: DErr }> {
    if (!id || !snap || !snap.name || !(snap.ovr > 0)) return { ok: false, err: 'bad_input' }; const ex = await this.asset(id); if (ex) return ex.owner === owner ? { ok: true, asset: ex } : { ok: false, err: 'not_owner' };
    const a: Asset = { id, snap, owner, holder: owner, at: this.now(), source }; if (!(await this.store.kvPutIfAbsent(`td:a:${id}`, a))) { const r = await this.asset(id); return r && r.owner === owner ? { ok: true, asset: r } : { ok: false, err: 'not_owner' }; } await this.store.kvPut(`td:own:${owner}:${id}`, 1); return { ok: true, asset: a };
  }
  async squadOf(party: PartyKey): Promise<Asset[]> { const ids = (await this.store.kvList(`td:own:${party}:`)).map((r) => r.key.split(':').slice(-1)[0]); const out: Asset[] = []; for (const id of ids) { const a = await this.asset(id); if (a && a.owner === party) out.push(a); } return out; }
  private async setOwner(a: Asset, to: PartyKey) { await this.store.kvDel(`td:own:${a.owner}:${a.id}`); a.owner = to; a.holder = to; a.loanId = undefined; await this.store.kvPut(`td:a:${a.id}`, a); await this.store.kvPut(`td:own:${to}:${a.id}`, 1); }
  /** Varlığı kilitleyen açık işlem (aynı oyuncu iki yerde bağlanamaz). */
  private async activeOn(assetId: string): Promise<Deal | undefined> { return (await this.all()).find((d) => (d.assetId === assetId || d.assetB === assetId) && ((d.kind === 'auction' && d.status === 'open') || (d.kind === 'swap' && d.status === 'open') || (d.kind === 'preagree' && d.status === 'accepted') || (d.kind === 'loan' && ['open', 'accepted'].includes(d.status)))); }
  // ---------------------------------------------------------------- kayıt/günlük/şüpheli
  private async txlog(d: { party: PartyKey; assetId?: string; dealId?: string; periodId: string; source: string; amount: number; before: number; after: number; result: 'ok' | 'fail'; err?: string }) { const at = this.now(); const id = `${String(at).padStart(15, '0')}:${String(++this.seq).padStart(5, '0')}`; await this.store.kvPut(`td:tx:${id}`, { txId: id, ...d, at }); }
  async txs(f: { party?: PartyKey; limit?: number } = {}) { const r = (await this.store.kvList('td:tx:')).map((x) => x.value as any).sort((a, b) => (a.txId < b.txId ? 1 : -1)); return r.filter((x) => !f.party || x.party === f.party).slice(0, f.limit || 100); }
  async flag(kind: string, parties: PartyKey[], detail: string, x: { assetId?: string; dealId?: string; amount?: number } = {}) { const id = `${String(this.now()).padStart(15, '0')}:${++this.seq}`; await this.store.kvPut(`td:sus:${id}`, { id, kind, parties, detail, at: this.now(), status: 'open', ...x } as SusRec); }
  async suspicious(limit = 100): Promise<SusRec[]> { return (await this.store.kvList('td:sus:')).map((r) => r.value as SusRec).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, limit); }
  async all(): Promise<Deal[]> { return (await this.store.kvList('td:d:')).map((r) => r.value as Deal); }
  async deal(id: string): Promise<Deal | undefined> { return this.store.kvGet(`td:d:${id}`); }
  /** Bildirim kancası: yalnız GERÇEK durum değişiminde (yeni kayıt ya da durum farkı) bir kez çağrılır. */
  onEvent?: (d: Deal, prev: DealStatus | undefined) => void;
  private async put(d: Deal) { const prev = ((await this.store.kvGet(`td:d:${d.id}`)) as Deal | undefined)?.status; d.updatedAt = this.now(); await this.store.kvPut(`td:d:${d.id}`, d); if (prev !== d.status || prev === undefined) { try { this.onEvent?.({ ...d }, prev); } catch { /* bildirim hatası işlemi bozmaz */ } } }
  async dealsOf(party: PartyKey, f: { kind?: DealKind; status?: DealStatus } = {}): Promise<Deal[]> { await this.sweep(); const rows = (await this.all()).filter((d) => (d.owner === party || d.counter === party || d.initiator === party) && (!f.kind || d.kind === f.kind) && (!f.status || d.status === f.status)).sort((a, b) => b.createdAt - a.createdAt); for (const d of rows) { d.snap = (await this.asset(d.assetId))?.snap; if (d.assetB) d.snapB = (await this.asset(d.assetB))?.snap; } return rows; }
  private async rate(party: PartyKey): Promise<boolean> { const k = `td:rate:${party}:${Math.floor(this.now() / 3600_000)}`; const n = ((await this.store.kvGet(k)) ?? 0) as number; if (n >= TD.hourlyDeals) return false; await this.store.kvPut(k, n + 1); return true; }
  /** Fiyat/ilişki denetimi: şüpheli ise kayıt düşer ama işlemi tek başına durdurmaz (yalnız net kural ihlali engellenir). */
  private async scan(kind: string, a: PartyKey, b: PartyKey, assetId: string, price: number, snap: AssetSnap) {
    const ref = S.refValue(snap as any); const band = S.priceBand(ref); if (price > band.max * 1.0 + 0 && kind !== 'swap') await this.flag('price_inflation', [a, b], `fiyat ${price} > bant üst ${band.max}`, { assetId, amount: price });
    const pair = [a, b].sort().join('|'); const rows = (await this.store.kvList(`td:rel:${pair}:`)).filter((r) => this.now() - (r.value as any).at < 24 * 3600_000).length; if (rows >= 2) await this.flag('repeat_pair', [a, b], `24 saatte ${rows + 1}. işlem`, { assetId, amount: price });
    const back = (await this.store.kvList(`td:mirror:${assetId}:`)).find((r) => (r.value as any).from === b && (r.value as any).to === a && this.now() - (r.value as any).at < 7 * 86400_000); if (back) await this.flag('mirror_sale', [a, b], 'aynı oyuncu 7 gün içinde geri satıldı', { assetId, amount: price });
  }
  // ---------------------------------------------------------------- ortak tamamlama (tek atomik adım)
  /** Satış tamamlama: rezerv alıcıdan harcanır, satıcıya net ödenir, (varsa) sonraki satıştan pay bir kez ödenir, sahiplik değişir. Hata → rezerv iade, hiçbir parça tek başına kalmaz. */
  private async settleSale(d: Deal, buyer: PartyKey, seller: PartyKey, price: number, holdRef: string, kind: string): Promise<{ ok: true } | { ok: false; err: DErr }> {
    const a = await this.asset(d.assetId); if (!a || a.owner !== seller || a.holder !== seller) return { ok: false, err: 'moved' };
    if ((await this.wallet.held(buyer, holdRef)) < price) return { ok: false, err: 'no_funds' };
    if (!(await this.store.kvPutIfAbsent(`td:settled:${d.id}`, { at: this.now() }))) return { ok: false, err: 'already' }; // çift satış/çift ödeme engeli
    const before = await this.wallet.balance(seller); const fee = S.commissionOf(price); let net = S.netOf(price); let share = 0;
    if (a.sellOn && !a.sellOn.paid && a.sellOn.to !== seller && a.sellOn.to !== buyer) { share = Math.min(net, Math.floor(price * a.sellOn.pct)); if (share > 0) { net -= share; await this.wallet.credit(a.sellOn.to, share, `${d.id}:sellon`, 'sellon'); a.sellOn.paid = true; } }
    else if (a.sellOn && !a.sellOn.paid) { await this.flag('sellon_self', [seller, buyer, a.sellOn.to], 'pay alıcısı işlemin tarafı: ödenmedi', { assetId: a.id, dealId: d.id }); }
    await this.wallet.capture(buyer, holdRef); await this.wallet.credit(seller, net, `${d.id}:sale`, 'sale');
    await this.setOwner(a, buyer); a.sellOn = a.sellOn?.paid ? undefined : a.sellOn; if (d.sellOnPct && d.sellOnPct > 0) a.sellOn = { to: seller, pct: d.sellOnPct, dealId: d.id }; await this.store.kvPut(`td:a:${a.id}`, a);
    await this.scan(kind, buyer, seller, a.id, price, a.snap); d.status = 'completed'; d.settled = { at: this.now(), price, net, fee, share: share || undefined }; await this.put(d);
    await this.store.kvPut(`td:hist:${String(this.now()).padStart(15, '0')}:${d.id}`, { dealId: d.id, kind, scope: d.scope, periodId: d.periodId, assetId: a.id, snap: a.snap, from: seller, to: buyer, price, at: this.now(), flagged: false });
    await this.store.kvPut(`td:rel:${[buyer, seller].sort().join('|')}:${this.now()}:${d.id}`, { at: this.now() }); await this.store.kvPut(`td:mirror:${a.id}:${d.id}`, { from: seller, to: buyer, at: this.now() });
    await this.txlog({ party: buyer, assetId: a.id, dealId: d.id, periodId: d.periodId, source: kind, amount: -price, before: 0, after: 0, result: 'ok' }); await this.txlog({ party: seller, assetId: a.id, dealId: d.id, periodId: d.periodId, source: kind, amount: net, before, after: await this.wallet.balance(seller), result: 'ok' });
    return { ok: true };
  }
  private async clampSellOn(p?: number): Promise<number> { const mx = Math.min(TD.maxSellOn, this.cfg.sellOnMax?.() ?? TD.maxSellOn); const v = Number(p); return Number.isFinite(v) && v > 0 ? Math.min(mx, Math.round(v * 1000) / 1000) : 0; }
  // ---------------------------------------------------------------- teklif (sabit fiyatlı ilana)
  /** Alıcı, pazardaki bir ilana pazarlık teklifi verir; para rezerv edilir. Teklif süresi dönem kapanışını geçemez. */
  async placeOffer(scope: Scope, buyer: PartyKey, by: string, o: { listingId: string; assetId: string; sellerParty: PartyKey; snap: AssetSnap; listPrice: number; price: number }): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    return this.lock(async () => {
      const g = await this.win.gate(scope); if (!g.ok) return { ok: false, err: 'window_closed' }; if (!(await this.rate(buyer))) return { ok: false, err: 'limit' };
      const price = Math.round(o.price); if (!(price > 0) || buyer === o.sellerParty) return { ok: false, err: 'bad_input' }; const band = S.priceBand(S.refValue(o.snap as any)); if (price < band.min || price > band.max) return { ok: false, err: 'price_out_of_band' };
      const reg = await this.register(o.sellerParty, o.assetId, o.snap, 'listing'); if (!reg.ok) return { ok: false, err: reg.err };
      const open = (await this.all()).filter((d) => d.kind === 'offer' && d.initiator === buyer && ['open', 'countered'].includes(d.status)); if (open.length >= TD.maxActive) return { ok: false, err: 'limit' }; if (open.some((d) => d.listingId === o.listingId)) return { ok: false, err: 'already' };
      const id = this.nid('O'); const close = g.status.closeAt!; const now = this.now(); const d: Deal = { id, kind: 'offer', scope, status: 'open', assetId: o.assetId, listingId: o.listingId, owner: o.sellerParty, counter: buyer, initiator: buyer, by, price, periodId: g.periodId, createdAt: now, updatedAt: now, expiresAt: Math.min(now + TD.offerMs, close) };
      const h = await this.wallet.hold(buyer, price, id, by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) { await this.txlog({ party: buyer, assetId: o.assetId, dealId: id, periodId: g.periodId, source: 'offer', amount: -price, before: await this.wallet.balance(buyer), after: await this.wallet.balance(buyer), result: 'fail', err: 'no_funds' }); return { ok: false, err: 'no_funds' }; }
      await this.put(d); return { ok: true, deal: d };
    });
  }
  /** Satıcı yanıtı: kabul (atomik tamamlama), ret, karşı teklif. Kabul yalnız dönem AÇIKKEN ve teklif süresi dolmadan. */
  async respondOffer(seller: PartyKey, by: string, dealId: string, action: 'accept' | 'reject' | 'counter', counter?: number, hooks: { closeListing?: (d: Deal, buyer: PartyKey, price: number) => Promise<boolean> } = {}): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    return this.lock(async () => {
      const d = await this.deal(dealId); if (!d || d.kind !== 'offer') return { ok: false, err: 'not_found' }; if (d.owner !== seller) return { ok: false, err: 'forbidden' }; if (!['open'].includes(d.status)) return { ok: false, err: 'bad_state' };
      if (this.now() >= d.expiresAt) { await this.expireOne(d); return { ok: false, err: 'expired' }; }
      if (action === 'reject') { d.status = 'rejected'; await this.wallet.release(d.counter, d.id); await this.put(d); return { ok: true, deal: d }; }
      const g = await this.win.gate(d.scope); if (!g.ok) return { ok: false, err: 'window_closed' };
      if (action === 'counter') { const c = Math.round(Number(counter)); const band = S.priceBand(S.refValue((await this.asset(d.assetId))!.snap as any)); if (!(c > 0) || c < band.min || c > band.max || c <= d.price) return { ok: false, err: 'price_out_of_band' }; d.status = 'countered'; d.terms = { counter: c }; d.expiresAt = Math.min(this.now() + TD.offerMs, g.status.closeAt!); await this.put(d); return { ok: true, deal: d }; }
      if ((await this.asset(d.assetId))?.owner !== d.owner) { d.status = 'failed'; d.err = 'asset_moved'; await this.wallet.release(d.counter, d.id); await this.put(d); return { ok: false, err: 'moved' }; } /* oyuncu başka alıcıya geçti: rezerv iade */
      if ((await this.wallet.held(d.counter,d.id)) < d.price) return {ok:false,err:'no_funds'};
      if (hooks.closeListing && !(await hooks.closeListing(d, d.counter, d.price))) { return { ok: false, err: 'moved' }; }
      const r = await this.settleSale(d, d.counter, d.owner, d.price, d.id, 'offer'); if (!r.ok) { if (r.err === 'moved' || r.err === 'no_funds') { d.status = 'failed'; d.err = r.err; await this.wallet.release(d.counter, d.id); await this.put(d); } return r; } return { ok: true, deal: d };
    });
  }
  /** Alıcı karşı teklife yanıt verir: kabulde fark ek rezerv edilir (tutar sunucuda hesaplanır), tamamlanır. */
  async answerCounter(buyer: PartyKey, by: string, dealId: string, accept: boolean, hooks: { closeListing?: (d: Deal, buyer: PartyKey, price: number) => Promise<boolean> } = {}): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    return this.lock(async () => {
      const d = await this.deal(dealId); if (!d || d.kind !== 'offer' || d.counter !== buyer) return { ok: false, err: 'not_found' }; if (d.status !== 'countered') return { ok: false, err: 'bad_state' }; if (this.now() >= d.expiresAt) { await this.expireOne(d); return { ok: false, err: 'expired' }; }
      if (!accept) { d.status = 'rejected'; await this.wallet.release(buyer, d.id); await this.put(d); return { ok: true, deal: d }; }
      const g = await this.win.gate(d.scope); if (!g.ok) return { ok: false, err: 'window_closed' }; const c = Number(d.terms?.counter); if (!(c > 0)) return { ok: false, err: 'bad_state' };
      await this.wallet.release(buyer, d.id); const h = await this.wallet.hold(buyer, c, d.id + ':c', by); if (h === 'unauthorized') { await this.wallet.hold(buyer, d.price, d.id, by); return { ok: false, err: 'unauthorized' }; } if (!h) { await this.wallet.hold(buyer, d.price, d.id, by); return { ok: false, err: 'no_funds' }; }
      if ((await this.wallet.held(buyer,d.id + ':c')) < c || (await this.asset(d.assetId))?.owner !== d.owner) return {ok:false,err:'no_funds'};
      if (hooks.closeListing && !(await hooks.closeListing(d, buyer, c))) { await this.wallet.release(buyer, d.id + ':c'); return { ok: false, err: 'moved' }; }
      d.price = c; const r = await this.settleSale(d, buyer, d.owner, c, d.id + ':c', 'offer'); if (!r.ok) { await this.wallet.release(buyer, d.id + ':c'); d.status = 'failed'; d.err = r.err; await this.put(d); return r; } return { ok: true, deal: d };
    });
  }
  async withdraw(party: PartyKey, dealId: string): Promise<{ ok: true } | { ok: false; err: DErr }> {
    return this.lock(async () => { const d = await this.deal(dealId); if (!d) return { ok: false, err: 'not_found' }; if (d.initiator !== party) return { ok: false, err: 'forbidden' }; if (!['open', 'countered', 'accepted', 'planned', 'needs_reconfirm'].includes(d.status)) return { ok: false, err: 'bad_state' }; if (d.kind === 'auction') return { ok: false, err: 'bad_state' };
      d.status = 'withdrawn'; for (const r of [d.id, d.id + ':c', d.id + ':opt']) await this.wallet.release(d.initiator, r); await this.put(d); return { ok: true }; });
  }
  private async expireOne(d: Deal) { for (const p of new Set([d.counter, d.initiator])) { await this.wallet.release(p, d.id); await this.wallet.release(p, d.id + ':c'); } if (d.top) await this.wallet.release(d.top.bidder, d.top.ref); d.status = d.kind === 'auction' ? 'ended' : 'expired'; await this.put(d); }
  // ---------------------------------------------------------------- açık artırma
  async createAuction(scope: Scope, seller: PartyKey, by: string, o: { assetId: string; snap: AssetSnap; source: string; startPrice: number; endAt: number; sellOnPct?: number }): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => {
      const g = await this.win.gate(scope); if (!g.ok) return { ok: false, err: 'window_closed' }; if (S.eligibility(o.source as any) !== 'eligible') return { ok: false, err: 'not_eligible' }; if (!(await this.rate(seller))) return { ok: false, err: 'limit' };
      const now = this.now(); const close = g.status.closeAt!; if (!(o.endAt >= now + TD.minAuctionMs)) return { ok: false, err: 'bad_input' }; if (o.endAt > close) return { ok: false, err: 'ends_after_close' };
      const sp = Math.round(o.startPrice); const band = S.priceBand(S.refValue(o.snap as any)); if (!(sp >= band.min) || sp > band.max) return { ok: false, err: 'price_out_of_band' };
      const reg = await this.register(seller, o.assetId, o.snap, o.source); if (!reg.ok) return { ok: false, err: reg.err }; if (reg.asset.holder !== seller) return { ok: false, err: 'locked' }; if (await this.activeOn(o.assetId)) return { ok: false, err: 'locked' };
      const act = (await this.all()).filter((d) => d.kind === 'auction' && d.initiator === seller && d.status === 'open').length; if (act >= TD.maxActive) return { ok: false, err: 'limit' };
      const id = this.nid('A'); const d: Deal = { id, kind: 'auction', scope, status: 'open', assetId: o.assetId, owner: seller, counter: seller, initiator: seller, by, price: sp, startPrice: sp, periodId: g.periodId, createdAt: now, updatedAt: now, expiresAt: o.endAt, endAt: o.endAt, bids: 0, ext: 0, sellOnPct: await this.clampSellOn(o.sellOnPct) }; await this.put(d); return { ok: true, deal: d };
    });
  }
  /** Teklif kuralları önceden: minimum artış, son 5 dakikada uzatma (en çok maxExt kez ve kapanışı GEÇMEZ). */
  static rules(d: Deal, closeAt: number) { const cur = d.top ? d.top.amount : d.startPrice!; const min = d.top ? cur + Math.max(TD.minInc, Math.ceil(cur * TD.incPct)) : cur; return { minBid: min, snipeWindowMs: TD.snipeMs, extensionMs: TD.snipeExtMs, maxExtensions: TD.maxExt, hardCloseAt: closeAt, extensionsLeft: TD.maxExt - (d.ext || 0) }; }
  async bid(scope: Scope, bidder: PartyKey, by: string, auctionId: string, amount: number): Promise<{ ok: true; deal: Deal; extended: boolean } | { ok: false; err: DErr; minBid?: number }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => {
      const d = await this.deal(auctionId); if (!d || d.kind !== 'auction') return { ok: false, err: 'not_found' }; if (d.status !== 'open') return { ok: false, err: 'not_open' }; if (bidder === d.owner) return { ok: false, err: 'own_asset' };
      const g = await this.win.gate(d.scope); if (!g.ok) return { ok: false, err: 'window_closed' }; const now = this.now(); if (now >= d.endAt!) return { ok: false, err: 'too_late' }; if (!(await this.rate(bidder))) return { ok: false, err: 'limit' };
      const rules = TransferDeals.rules(d, g.status.closeAt!); const amt = Math.round(amount); if (!(amt >= rules.minBid)) return { ok: false, err: 'bad_input', minBid: rules.minBid };
      const ref = `${d.id}:b${(d.bids || 0) + 1}`; const h = await this.wallet.hold(bidder, amt, ref, by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) return { ok: false, err: 'no_funds' };
      if (d.top) await this.wallet.release(d.top.bidder, d.top.ref); // öncekinin rezervi iade
      d.top = { bidder, amount: amt, ref }; d.price = amt; d.bids = (d.bids || 0) + 1; let extended = false;
      if (d.endAt! - now <= TD.snipeMs && (d.ext || 0) < TD.maxExt) { const ne = Math.min(d.endAt! + TD.snipeExtMs, g.status.closeAt!); if (ne > d.endAt!) { d.endAt = ne; d.expiresAt = ne; d.ext = (d.ext || 0) + 1; extended = true; } }
      await this.put(d); return { ok: true, deal: d, extended };
    });
  }
  private async settleAuction(d: Deal) {
    if (d.status !== 'open' || this.now() < d.endAt!) return; const g = await this.win.gate(d.scope);
    // kapanış sınırı: bitişten sonra pencere kapandıysa ya da dönem değiştiyse TAMAMLANAMAZ → bitir, rezerv iade
    const sameWindow = g.ok && g.periodId === d.periodId; if (!d.top) { d.status = 'ended'; await this.put(d); return; }
    if (!sameWindow) { await this.wallet.release(d.top.bidder, d.top.ref); d.status = 'ended'; d.err = 'window_closed_before_settle'; await this.put(d); await this.txlog({ party: d.top.bidder, assetId: d.assetId, dealId: d.id, periodId: d.periodId, source: 'auction', amount: 0, before: 0, after: 0, result: 'fail', err: 'window_closed' }); return; }
    const r = await this.settleSale(d, d.top.bidder, d.owner, d.top.amount, d.top.ref, 'auction'); if (!r.ok) { await this.wallet.release(d.top.bidder, d.top.ref); d.status = 'failed'; d.err = r.err; await this.put(d); }
  }
  // ---------------------------------------------------------------- ön anlaşma
  /** Dönem KAPALIYKEN de oluşturulabilir. Bağlayıcı (kabul edilmiş) ön anlaşma varken aynı futbolcuya ikinci bağlayıcı anlaşma yapılamaz. Rezerv alıcıdan ayrıca tutulur ve iptalde iade edilir. */
  async preAgree(scope: Scope, buyer: PartyKey, by: string, o: { assetId: string; owner: PartyKey; snap: AssetSnap; price: number; validDays?: number; sellOnPct?: number; salary?: number; seasons?: number }): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => {
      const price = Math.round(o.price); if (!(price > 0) || buyer === o.owner) return { ok: false, err: 'bad_input' }; const band = S.priceBand(S.refValue(o.snap as any)); if (price < band.min || price > band.max) return { ok: false, err: 'price_out_of_band' }; if (!(await this.rate(buyer))) return { ok: false, err: 'limit' };
      const reg = await this.register(o.owner, o.assetId, o.snap, 'preagree'); if (!reg.ok) return { ok: false, err: reg.err }; if (await this.activeOn(o.assetId)) return { ok: false, err: 'conflict' };
      const st = await this.win.status(scope); const now = this.now(); const vd = Math.min(60, Math.max(1, Math.floor(o.validDays || 14))); const id = this.nid('P');
      const terms = { price, salary: o.salary ?? o.snap.salary ?? 0, seasons: o.seasons ?? 2, sellOnPct: await this.clampSellOn(o.sellOnPct), startsAfterPeriod: st.periodId }; const d: Deal = { id, kind: 'preagree', scope, status: 'open', assetId: o.assetId, owner: o.owner, counter: buyer, initiator: buyer, by, price, periodId: st.periodId, createdAt: now, updatedAt: now, expiresAt: now + vd * 86400_000, terms, termsHash: hashTerms(terms), confirmed: [buyer], sellOnPct: terms.sellOnPct };
      const h = await this.wallet.hold(buyer, price, id, by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) return { ok: false, err: 'no_funds' }; await this.put(d); return { ok: true, deal: d };
    });
  }
  /** Satıcı onaylar: iki taraf da onayladıysa bağlayıcı (accepted). Sonraki AÇIK dönemde otomatik tamamlanır; koşullar değişmişse yeniden onay ister. */
  async confirmPre(owner: PartyKey, by: string, dealId: string, accept: boolean): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => { const d = await this.deal(dealId); if (!d || d.kind !== 'preagree') return { ok: false, err: 'not_found' }; if (d.owner !== owner) return { ok: false, err: 'forbidden' }; if (!['open', 'needs_reconfirm'].includes(d.status)) return { ok: false, err: 'bad_state' }; if (this.now() >= d.expiresAt) { await this.expireOne(d); return { ok: false, err: 'expired' }; }
      if (!accept) { d.status = 'rejected'; await this.wallet.release(d.counter, d.id); await this.put(d); return { ok: true, deal: d }; }
      if ((await this.all()).some((x) => x.id !== d.id && x.kind === 'preagree' && x.assetId === d.assetId && x.status === 'accepted')) return { ok: false, err: 'conflict' };
      d.confirmed = [...new Set([...(d.confirmed || []), owner])]; d.status = 'accepted'; d.termsHash = hashTerms(d.terms); await this.put(d); return { ok: true, deal: d }; });
  }
  /** Şartları değiştir (sadece alıcı): onaylar sıfırlanır → satıcıdan yeniden onay gerekir (eski onay yeni şarta uygulanmaz). */
  async amendPre(buyer: PartyKey, by: string, dealId: string, patch: { price?: number; salary?: number; seasons?: number }): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => { const d = await this.deal(dealId); if (!d || d.kind !== 'preagree' || d.initiator !== buyer) return { ok: false, err: 'not_found' }; if (!['open', 'accepted', 'needs_reconfirm'].includes(d.status)) return { ok: false, err: 'bad_state' };
      const np = patch.price != null ? Math.round(patch.price) : d.price; const band = S.priceBand(S.refValue((await this.asset(d.assetId))!.snap as any)); if (np < band.min || np > band.max) return { ok: false, err: 'price_out_of_band' };
      if (np !== d.price) { await this.wallet.release(buyer, d.id); const h = await this.wallet.hold(buyer, np, d.id, by); if (h !== true) { await this.wallet.hold(buyer, d.price, d.id, by); return { ok: false, err: h === 'unauthorized' ? 'unauthorized' : 'no_funds' }; } d.price = np; }
      d.terms = { ...d.terms, price: d.price, salary: patch.salary ?? d.terms?.salary, seasons: patch.seasons ?? d.terms?.seasons }; d.termsHash = hashTerms(d.terms); d.confirmed = [buyer]; d.status = 'open'; await this.put(d); return { ok: true, deal: d }; });
  }
  private async activatePre(d: Deal) {
    if (d.status !== 'accepted') return; const g = await this.win.gate(d.scope); if (!g.ok || g.periodId === d.terms?.startsAfterPeriod) return; // yalnız SONRAKİ açık dönemde
    const a = await this.asset(d.assetId); const stale = !a || a.owner !== d.owner || a.holder !== d.owner || hashTerms(d.terms) !== d.termsHash || (await this.wallet.held(d.counter, d.id)) < d.price;
    if (stale) { d.status = 'needs_reconfirm'; d.err = 'conditions_changed'; await this.put(d); return; }
    const r = await this.settleSale(d, d.counter, d.owner, d.price, d.id, 'preagree'); if (!r.ok) { if (r.err === 'moved' || r.err === 'no_funds') { d.status = 'needs_reconfirm'; d.err = r.err; await this.put(d); } }
  }
  // ---------------------------------------------------------------- kiralık + satın alma opsiyonu
  async proposeLoan(scope: Scope, lender: PartyKey, by: string, o: { assetId: string; snap: AssetSnap; borrower: PartyKey; fee: number; wagePct: number; weeks: number; optionPrice?: number }): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => {
      const g = await this.win.gate(scope); if (!g.ok) return { ok: false, err: 'window_closed' }; const fee = Math.round(o.fee), wp = Math.round(o.wagePct), wk = Math.floor(o.weeks); if (!(fee >= 0) || !(wp >= 0 && wp <= 100) || !(wk >= 1 && wk <= TD.loanWeeksMax) || o.borrower === lender) return { ok: false, err: 'bad_input' };
      const ref = S.refValue(o.snap as any); if (fee > Math.round(ref * 0.5)) return { ok: false, err: 'price_out_of_band' }; let opt = o.optionPrice != null ? Math.round(o.optionPrice) : undefined; if (opt != null) { const b = S.priceBand(ref); if (opt < b.min || opt > b.max) return { ok: false, err: 'price_out_of_band' }; }
      const reg = await this.register(lender, o.assetId, o.snap, 'loan'); if (!reg.ok) return { ok: false, err: reg.err }; if (reg.asset.holder !== lender || reg.asset.loanId) return { ok: false, err: 'locked' }; if (await this.activeOn(o.assetId)) return { ok: false, err: 'locked' };
      const id = this.nid('L'); const now = this.now(); const d: Deal = { id, kind: 'loan', scope, status: 'open', assetId: o.assetId, owner: lender, counter: o.borrower, initiator: lender, by, price: fee, periodId: g.periodId, createdAt: now, updatedAt: now, expiresAt: Math.min(now + TD.offerMs, g.status.closeAt!), terms: { fee, wagePct: wp, weeks: wk, optionPrice: opt, returnTo: lender } }; await this.put(d); return { ok: true, deal: d };
    });
  }
  async answerLoan(borrower: PartyKey, by: string, dealId: string, accept: boolean): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => {
      const d = await this.deal(dealId); if (!d || d.kind !== 'loan' || d.counter !== borrower) return { ok: false, err: 'not_found' }; if (d.status !== 'open') return { ok: false, err: 'bad_state' }; if (this.now() >= d.expiresAt) { d.status = 'expired'; await this.put(d); return { ok: false, err: 'expired' }; }
      if (!accept) { d.status = 'rejected'; await this.put(d); return { ok: true, deal: d }; } const g = await this.win.gate(d.scope); if (!g.ok) return { ok: false, err: 'window_closed' };
      const a = await this.asset(d.assetId); if (!a || a.owner !== d.owner || a.holder !== d.owner || a.loanId) return { ok: false, err: 'moved' }; const fee = d.terms!.fee as number;
      if (fee > 0) { const h = await this.wallet.hold(borrower, fee, d.id, by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) return { ok: false, err: 'no_funds' }; await this.wallet.capture(borrower, d.id); await this.wallet.credit(d.owner, fee, `${d.id}:loanfee`, 'loan'); }
      a.holder = borrower; a.loanId = d.id; await this.store.kvPut(`td:a:${a.id}`, a); d.status = 'accepted'; d.endAt = this.now() + (d.terms!.weeks as number) * 7 * 86400_000; d.expiresAt = d.endAt; await this.put(d);
      await this.txlog({ party: borrower, assetId: a.id, dealId: d.id, periodId: d.periodId, source: 'loan', amount: -fee, before: 0, after: 0, result: 'ok' }); return { ok: true, deal: d };
    });
  }
  /** Satın alma opsiyonu: kiracı kullanır. Dönem açıksa hemen tescil; KAPALIYSA doğrudan tescil OLUŞMAZ, sonraki açık dönem için planlanır (rezerv ayrılır). */
  async exerciseOption(borrower: PartyKey, by: string, loanId: string): Promise<{ ok: true; deal: Deal; planned: boolean } | { ok: false; err: DErr }> {
    if (this.verifiedListingsOnly) return { ok: false, err: 'not_eligible' };
    return this.lock(async () => {
      const d = await this.deal(loanId); if (!d || d.kind !== 'loan' || d.counter !== borrower) return { ok: false, err: 'not_found' }; if (d.status !== 'accepted' || !d.terms?.optionPrice || d.terms.optionDone) return { ok: false, err: 'bad_state' }; const price = d.terms.optionPrice as number; const ref = `${d.id}:opt`;
      if ((await this.wallet.held(borrower, ref)) < price) { const h = await this.wallet.hold(borrower, price, ref, by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) return { ok: false, err: 'no_funds' }; }
      const g = await this.win.gate(d.scope); if (!g.ok) { d.terms = { ...d.terms, optionPlanned: true }; await this.put(d); return { ok: true, deal: d, planned: true }; } return this.finishOption(d, borrower, price, ref);
    });
  }
  private async finishOption(d: Deal, borrower: PartyKey, price: number, ref: string): Promise<{ ok: true; deal: Deal; planned: boolean } | { ok: false; err: DErr }> {
    const a = await this.asset(d.assetId); if (!a || a.owner !== d.owner || a.loanId !== d.id) { await this.wallet.release(borrower, ref); return { ok: false, err: 'moved' }; }
    const g = await this.win.gate(d.scope); const sd: Deal = { ...d, id: `${d.id}:opt`, kind: 'offer', scope: d.scope, status: 'open', periodId: g.ok ? g.periodId : d.periodId, price }; a.holder = a.owner; await this.store.kvPut(`td:a:${a.id}`, a); // satış için sahibe dönüş (sahip=elde)
    const r = await this.settleSale(sd, borrower, d.owner, price, ref, 'loan_option'); if (!r.ok) { a.holder = borrower; await this.store.kvPut(`td:a:${a.id}`, a); await this.wallet.release(borrower, ref); return { ok: false, err: r.err }; }
    d.terms = { ...d.terms, optionDone: true }; d.status = 'completed'; await this.put(d); return { ok: true, deal: d, planned: false };
  }
  // ---------------------------------------------------------------- takas
  /** İki oyuncu takası (+ isteğe bağlı nakit). Başlatan onaylı sayılır; karşı taraf da onaylayınca TEK atomik adımda iki mülkiyet ve nakit birlikte değişir. */
  async proposeSwap(scope: Scope, a: PartyKey, by: string, o: { assetA: string; snapA: AssetSnap; b: PartyKey; assetB: string; snapB: AssetSnap; cash?: number }): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    return { ok: false, err: 'swap_disabled' }; // takas kaldırıldı: yalnız altın karşılığı alım-satım
    // eslint-disable-next-line no-unreachable
    return this.lock(async () => {
      const g = await this.win.gate(scope); if (!g.ok) return { ok: false, err: 'window_closed' }; if (a === o.b || o.assetA === o.assetB) return { ok: false, err: 'bad_input' }; const cash = Math.round(o.cash || 0); const ra = await this.register(a, o.assetA, o.snapA, 'swap'); if (!ra.ok) return { ok: false, err: ra.err }; const rb = await this.register(o.b, o.assetB, o.snapB, 'swap'); if (!rb.ok) return { ok: false, err: rb.err };
      if (ra.asset.holder !== a || rb.asset.holder !== o.b) return { ok: false, err: 'locked' }; if ((await this.activeOn(o.assetA)) || (await this.activeOn(o.assetB))) return { ok: false, err: 'locked' };
      if (Math.abs(cash) > Math.round(Math.max(S.refValue(o.snapA as any), S.refValue(o.snapB as any)))) return { ok: false, err: 'price_out_of_band' };
      const id = this.nid('W'); const now = this.now(); const d: Deal = { id, kind: 'swap', scope, status: 'open', assetId: o.assetA, assetB: o.assetB, owner: a, counter: o.b, initiator: a, by, price: 0, cash, periodId: g.periodId, createdAt: now, updatedAt: now, expiresAt: Math.min(now + TD.offerMs, g.status.closeAt!), confirmed: [a] };
      if (cash > 0) { const h = await this.wallet.hold(a, cash, id, by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) return { ok: false, err: 'no_funds' }; } await this.put(d); return { ok: true, deal: d };
    });
  }
  async confirmSwap(b: PartyKey, by: string, dealId: string, accept: boolean): Promise<{ ok: true; deal: Deal } | { ok: false; err: DErr }> {
    if (accept) return { ok: false, err: 'swap_disabled' };
    return this.lock(async () => {
      const d = await this.deal(dealId); if (!d || d.kind !== 'swap' || d.counter !== b) return { ok: false, err: 'not_found' }; if (d.status !== 'open') return { ok: false, err: 'bad_state' }; if (this.now() >= d.expiresAt) { await this.expireOne(d); return { ok: false, err: 'expired' }; }
      if (!accept) { d.status = 'rejected'; await this.wallet.release(d.owner, d.id); await this.put(d); return { ok: true, deal: d }; } const g = await this.win.gate(d.scope); if (!g.ok) return { ok: false, err: 'window_closed' };
      const A = await this.asset(d.assetId), B = await this.asset(d.assetB!); if (!A || !B || A.owner !== d.owner || B.owner !== b || A.holder !== d.owner || B.holder !== b) { d.status = 'failed'; d.err = 'moved'; await this.wallet.release(d.owner, d.id); await this.put(d); return { ok: false, err: 'moved' }; }
      const cash = d.cash || 0; const payer = cash > 0 ? d.owner : b; const amt = Math.abs(cash); let href = d.id; if (cash < 0) { const h = await this.wallet.hold(b, amt, d.id + ':b', by); if (h === 'unauthorized') return { ok: false, err: 'unauthorized' }; if (!h) return { ok: false, err: 'no_funds' }; href = d.id + ':b'; }
      if (!(await this.store.kvPutIfAbsent(`td:settled:${d.id}`, { at: this.now() }))) return { ok: false, err: 'already' };
      if (amt > 0) { await this.wallet.capture(payer, href); await this.wallet.credit(payer === d.owner ? b : d.owner, amt, `${d.id}:cash`, 'sale'); }
      await this.setOwner(A, b); await this.setOwner(B, d.owner); // iki mülkiyet birlikte
      d.status = 'completed'; d.confirmed = [d.owner, b]; d.settled = { at: this.now(), price: amt, net: amt, fee: 0 }; await this.put(d);
      await this.store.kvPut(`td:hist:${String(this.now()).padStart(15, '0')}:${d.id}`, { dealId: d.id, kind: 'swap', scope: d.scope, periodId: d.periodId, assetId: A.id, assetB: B.id, snap: A.snap, snapB: B.snap, from: d.owner, to: b, price: 0, cash, at: this.now(), flagged: false }); // takasta sahte satış bedeli YOK: nakit ayrı alan
      await this.store.kvPut(`td:rel:${[d.owner, b].sort().join('|')}:${this.now()}:${d.id}`, { at: this.now() }); await this.scan('swap', d.owner, b, A.id, 0, A.snap); return { ok: true, deal: d };
    });
  }
  // ---------------------------------------------------------------- zaman geçişleri (sweep): süre dolumu, açık artırma bitişi, ön anlaşma etkinleşmesi, kiralık dönüşü
  /** Takas kaldırıldı: açık takas tekliflerini güvenle iptal eder, rezerve nakdi iade eder; tamamlanmış geçmiş kayıtlara dokunmaz. */
  async cancelOpenSwaps(): Promise<number> { return this.lock(async () => { let n = 0; for (const d of await this.all()) if (d.kind === 'swap' && ['open', 'countered', 'needs_reconfirm'].includes(d.status)) { d.status = 'cancelled'; d.err = 'swap_removed'; try { await this.wallet.release(d.owner, d.id); } catch { /* bakiye zaten serbest */ } await this.put(d); n++; } return n; }); }
  /** Varlık aktif bir işlemde mi (açık artırma, ön anlaşma, kiralık)? */
  async assetBusy(assetId: string): Promise<boolean> { return !!(await this.activeOn(assetId)); }
  async sweep(): Promise<void> {
    await this.cancelOpenSwaps();
    await this.lock(async () => {
      const now = this.now();
      for (const d of await this.all()) {
        if (this.verifiedListingsOnly && !d.listingId && ['open','countered','needs_reconfirm','planned'].includes(d.status)) { await this.expireOne(d); continue; }
        if (this.verifiedListingsOnly && d.kind === 'preagree' && d.status === 'accepted') { await this.expireOne(d); continue; }
        if (this.verifiedListingsOnly && d.kind === 'loan' && d.status === 'accepted' && d.terms?.optionPlanned && !d.terms.optionDone) { await this.wallet.release(d.counter, `${d.id}:opt`); d.terms.optionPlanned = false; await this.put(d); }
        if (d.kind === 'auction' && d.status === 'open' && now >= d.endAt!) { await this.settleAuction(d); continue; }
        if (['open', 'countered'].includes(d.status) && d.kind !== 'auction' && now >= d.expiresAt) { await this.expireOne(d); continue; }
        if (d.kind === 'preagree' && ['open', 'needs_reconfirm'].includes(d.status) && now >= d.expiresAt) { await this.expireOne(d); continue; }
        if (d.kind === 'preagree' && d.status === 'accepted') { if (now >= d.expiresAt) { await this.wallet.release(d.counter, d.id); d.status = 'expired'; await this.put(d); } else await this.activatePre(d); continue; }
        if (d.kind === 'loan' && d.status === 'accepted') {
          if (d.terms?.optionPlanned && !d.terms.optionDone) { const g = await this.win.gate(d.scope); if (g.ok && now < d.endAt!) { await this.finishOption(d, d.counter, d.terms.optionPrice as number, `${d.id}:opt`); continue; } }
          if (now >= d.endAt!) { const a = await this.asset(d.assetId); if (a && a.loanId === d.id) { a.holder = a.owner; a.loanId = undefined; await this.store.kvPut(`td:a:${a.id}`, a); } if (d.terms?.optionPlanned && !d.terms.optionDone) await this.wallet.release(d.counter, `${d.id}:opt`); d.status = 'returned'; await this.put(d); } // sözleşme bitince OTOMATİK ve BİR KEZ döner
        }
      }
    });
  }
  // ---------------------------------------------------------------- geçmiş / sıralama
  async history(f: { party?: PartyKey; scope?: Scope; periodId?: string; assetId?: string; limit?: number } = {}) { return (await this.store.kvList('td:hist:')).map((r) => r.value as any).filter((h) => !h.flagged && (!f.party || h.from === f.party || h.to === f.party) && (!f.scope || h.scope === f.scope) && (!f.periodId || h.periodId === f.periodId) && (!f.assetId || h.assetId === f.assetId || h.assetB === f.assetId)).sort((a, b) => b.at - a.at).slice(0, f.limit || 100); }
  /** En pahalı transferler: yalnız tamamlanmış ve doğrulanmış (bayraklanmamış) işlemler; takas/kiralık gibi bedelsizler dahil edilmez. */
  async topTransfers(f: { scope?: Scope; periodId?: string; kind?: string; limit?: number } = {}) { return (await this.history({ scope: f.scope, periodId: f.periodId, limit: 5000 })).filter((h) => h.price > 0 && (!f.kind || h.kind === f.kind)).sort((a, b) => b.price - a.price).slice(0, f.limit || 10).map((h) => ({ dealId: h.dealId, kind: h.kind, scope: h.scope, periodId: h.periodId, price: h.price, snap: h.snap, at: h.at })); }
  async flagHist(dealId: string, actor: string, reason: string): Promise<boolean> { const rows = (await this.store.kvList('td:hist:')).filter((r) => (r.value as any).dealId === dealId); if (!rows.length || !actor || !reason) return false; for (const r of rows) await this.store.kvPut(r.key, { ...(r.value as any), flagged: true, flaggedBy: actor, flagReason: reason }); return true; }
}
