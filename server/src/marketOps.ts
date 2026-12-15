// V4.0.7 Aşama 38: transfer güvenliği + ekonomi/analitik yönetimi. Otomatik kalıcı ban YOK: sinyaller kanıtla listelenir, karar insanda (inceleme/emanet/temiz) ve gerekçelidir.
import type { Store } from './store';
import type { CentralLedger } from './ledger';
export type RsStatus = 'open' | 'reviewing' | 'escrow' | 'cleared';
export interface RiskSignal { id: string; rule: 'pair_repeat' | 'price_outlier' | 'flip_chain'; level: 'low' | 'medium' | 'high'; why: string; evidence: Record<string, unknown>; at: number; status: RsStatus; note?: string; by?: string }
const dayMs = 86_400_000;
export class MarketOps {
  constructor(private store: Store, private now: () => number, private ledger: CentralLedger, private audit: (e: any) => void) {}
  /** Satılan ilanlardan kural tabanlı sinyaller (son 7 gün). Tek başına IP kullanılmaz. */
  async signals(): Promise<RiskSignal[]> {
    const now = this.now(), since = now - 7 * dayMs; const ls = (await this.store.kvList('gm:l:')).map((r) => r.value as any).filter((l) => l.status === 'sold' && (l.closedAt ?? 0) >= since); const out: RiskSignal[] = [];
    const add = async (id: string, rule: RiskSignal['rule'], level: RiskSignal['level'], why: string, evidence: Record<string, unknown>, at: number) => { const st = ((await this.store.kvGet(`mo:rs:${id}`)) as { status: RsStatus; note?: string; by?: string } | undefined) || { status: 'open' as RsStatus }; out.push({ id, rule, level, why, evidence, at, status: st.status, note: st.note, by: st.by }); };
    const pairs = new Map<string, any[]>(); for (const l of ls) { const k = [l.sellerId, l.buyerId].sort().join('|'); (pairs.get(k) || pairs.set(k, []).get(k)!).push(l); }
    for (const [k, arr] of pairs) if (arr.length >= 2) await add(`pr:${k}`, 'pair_repeat', arr.length >= 4 ? 'high' : 'medium', `Aynı iki hesap arasında ${arr.length} satış (7 gün)`, { pair: k, listings: arr.map((l) => ({ id: l.id, price: l.price, at: l.closedAt })) }, Math.max(...arr.map((l) => l.closedAt)));
    for (const l of ls) { const r = l.price / Math.max(1, l.ref); if (r >= 5 || r <= 0.2) await add(`po:${l.id}`, 'price_outlier', r >= 10 || r <= 0.1 ? 'high' : 'medium', `Fiyat referansın ${r.toFixed(1)}×'i`, { listing: l.id, price: l.price, ref: l.ref, seller: l.sellerId, buyer: l.buyerId }, l.closedAt); }
    const byAsset = new Map<string, any[]>(); for (const l of ls) (byAsset.get(l.assetId) || byAsset.set(l.assetId, []).get(l.assetId)!).push(l); for (const [a, arr] of byAsset) if (arr.length >= 3) await add(`fl:${a}`, 'flip_chain', 'medium', `Aynı oyuncu 7 günde ${arr.length} kez el değiştirdi`, { asset: a, chain: arr.map((l) => ({ id: l.id, seller: l.sellerId, buyer: l.buyerId, price: l.price })) }, Math.max(...arr.map((l) => l.closedAt)));
    return out.sort((a, b) => b.at - a.at);
  }
  /** İnceleme durumu: yalnız gerekçeyle; kalıcı ban/otomatik ceza YOK (emanet = ilgili tutarın incelemeye alınması işareti). */
  async review(id: string, status: RsStatus, reason: string, by: string): Promise<{ ok: true } | { ok: false; err: string }> {
    if (!/^(pr|po|fl):/.test(id)) return { ok: false, err: 'bad_input' }; if (!['open', 'reviewing', 'escrow', 'cleared'].includes(status)) return { ok: false, err: 'bad_input' }; if (!reason || reason.trim().length < 3) return { ok: false, err: 'reason_required' };
    const before = (await this.store.kvGet(`mo:rs:${id}`)) || { status: 'open' }; const after = { status, note: reason.trim().slice(0, 300), by, at: this.now() }; await this.store.kvPut(`mo:rs:${id}`, after); this.audit({ method: 'GAME', path: 'market.review', admin: by, before, after, reason: after.note }); return { ok: true };
  }
  /** Para birimi bazlı defter özeti (TL = oyun doları $ iç kodu). Kayıtlar merkezi yalnız-ekle defterden okunur. */
  async currencyLedger(): Promise<{ currency: string; label: string; entries: number; credit: number; debit: number }[]> {
    const LAB: Record<string, string> = { TL: 'Dolar ($) — iç kod TL', GOLD: 'Altın', DIAMOND: 'Elmas', CLAN: 'Kulüp/Klan parası', ESCROW: 'Emanet', SX: 'SX' }; const out: { currency: string; label: string; entries: number; credit: number; debit: number }[] = [];
    for (const cur of ['TL', 'GOLD', 'DIAMOND', 'CLAN', 'ESCROW', 'SX'] as const) { const q: any = await (this.ledger as any).query({ currency: cur, limit: 5000 }); const items: any[] = q.items || q.entries || []; let c = 0, d = 0; for (const e of items) if (e.amount > 0) c += e.amount; else d -= e.amount; out.push({ currency: cur, label: LAB[cur], entries: items.length, credit: c, debit: d }); } return out;
  }
  /** D1/D7/D30: "ilk görülmeden en az N gün sonra tekrar görülen hesap oranı" (yaklaşık — yalnız son görülme kaydı var). Örnek az ise veri yok. */
  async retention(): Promise<{ cohort: number; rows: { day: number; eligible: number; returned: number; pct: number | null }[]; note: string }> {
    const now = this.now(); const users = await this.store.listUsers(); const profs: { first: number; last: number }[] = []; for (const u of users) { if (u.guest) continue; const p = (await this.store.kvGet(`prof:${u.id}`)) as { firstSeen?: number; at?: number } | undefined; if (p?.firstSeen && p.at) profs.push({ first: p.firstSeen, last: p.at }); }
    const rows = [1, 7, 30].map((day) => { const el = profs.filter((p) => now - p.first >= day * dayMs); const ret = el.filter((p) => p.last - p.first >= day * dayMs).length; return { day, eligible: el.length, returned: ret, pct: el.length >= 20 ? Math.round((1000 * ret) / el.length) / 10 : null }; });
    return { cohort: profs.length, rows, note: 'Örnek 20 hesaptan azsa "veri yok" gösterilir. Tanım: ilk görülmeden en az N gün sonra son kez görülen hesap oranı (yaklaşık).' };
  }
}
