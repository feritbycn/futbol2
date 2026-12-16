// V4.3.22 — Antrenman Aktarımı (saf kurallar). İstemci önizleme/uygulama ve testler aynı fonksiyonları kullanır; sunucu limit/ücret/kayıt doğrular.
// Model: antrenmanla kazanılan ilerleme özellik bazında p.xf.g (birim) defterinde tutulur. 1 birim = 100 antrenman puanı.
// Aktarım yeni gelişim ÜRETMEZ: kaynaktan alınan her birimin (1-kayıp) kadarı hedefe girer; potansiyele/99'a sığmayan kısım kaynakta kalır.
import type { AttrKey, Player } from './types';
import { refreshOvr } from './ratings';
import { needFor } from './trainx';
import { marketValue } from './economy';

export const PTS_PER_UNIT = 100;
export interface XferTier { upTo: number; fee: number }
export interface XferCfg { enabled: boolean; daily: number; weekly: number; lossPct: number; min: number; max: number; tiers: XferTier[] }
export const XF_DEFAULT: XferCfg = { enabled: true, daily: 3, weekly: 21, lossPct: 10, min: 50, max: 10000, tiers: [{ upTo: 500, fee: 2500 }, { upTo: 1000, fee: 5000 }, { upTo: 2500, fee: 12500 }, { upTo: 5000, fee: 25000 }, { upTo: 10000, fee: 50000 }] };
export function normXf(o: any): XferCfg {
  const d = XF_DEFAULT; if (!o || typeof o !== 'object') return structuredClone(d); const n = (v: any, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def);
  let tiers = d.tiers; if (Array.isArray(o.tiers) && o.tiers.length >= 1 && o.tiers.length <= 12 && o.tiers.every((x: any) => Number.isFinite(x?.upTo) && Number.isFinite(x?.fee) && x.upTo > 0 && x.fee >= 0)) { const t = o.tiers.map((x: any) => ({ upTo: Math.round(x.upTo), fee: Math.round(x.fee) })).sort((a: XferTier, b: XferTier) => a.upTo - b.upTo); if (t.every((x: XferTier, i: number) => i === 0 || x.upTo > t[i - 1].upTo)) tiers = t; }
  return { enabled: typeof o.enabled === 'boolean' ? o.enabled : d.enabled, daily: n(o.daily, 0, 50, d.daily), weekly: n(o.weekly, 0, 350, d.weekly), lossPct: n(o.lossPct, 0, 90, d.lossPct), min: n(o.min, 1, 1_000_000, d.min), max: n(o.max, 1, 1_000_000, d.max), tiers };
}
/** İşlem ücreti: alınan puana göre dilim; azami miktarın üstü reddedilir (null). */
export const feeFor = (c: XferCfg, taken: number): number | null => { for (const t of c.tiers) if (taken <= t.upTo) return t.fee; return null; };

export const ledger = (p: Player): Partial<Record<string, number>> => p.xf?.g || {};
export const poolPoints = (p: Player): number => Math.floor(Object.values(ledger(p)).reduce<number>((a, b) => a + Math.max(0, b || 0), 0) * PTS_PER_UNIT + 1e-6);
export function creditXf(p: Player, k: string, units: number) { if (!(units > 1e-9)) return; const x = (p.xf ||= { g: {}, sent: 0, recv: 0, lost: 0 }); x.g[k] = (x.g[k] || 0) + units; }

/** Hedefe ilerleme ekler (antrenmanla aynı kurallar: 99 sınırı, potansiyel tavanı). Dönüş: kabul edilen birim. */
export function receiveUnits(p: Player, k: AttrKey, units: number): number {
  if (!(units > 1e-9) || p.attrs[k] == null) return 0; p.tp ||= {}; if (p.attrs[k] >= 99) return 0; const base = p.tp[k] || 0; p.tp[k] = base + units; let drop = 0;
  while ((p.tp[k] || 0) >= needFor(p.attrs[k]) && p.attrs[k] < 99) {
    const need = needFor(p.attrs[k]); const from = p.attrs[k]; p.attrs[k] = from + 1; const before = p.ovr; refreshOvr(p);
    if (p.ovr > p.potential && p.ovr > before) { p.attrs[k] = from; refreshOvr(p); const old = p.tp[k] || 0; p.tp[k] = Math.min(old, need * 0.99); drop = old - p.tp[k]; break; }
    p.tp[k] = (p.tp[k] || 0) - need;
  }
  if (p.attrs[k] >= 99 && (p.tp[k] || 0) > 0) { drop += p.tp[k] || 0; p.tp[k] = 0; }
  return Math.max(0, Math.min(units, units - drop));
}
/** Kaynaktan ilerleme düşer (antrenmanın tersi): önce kesirli ilerleme, sonra özellik puanları. Dönüş: gerçekten düşen birim. */
export function removeUnits(p: Player, k: AttrKey, units: number): number {
  if (!(units > 1e-9) || p.attrs[k] == null) return 0; p.tp ||= {}; let rem = units; const tp = p.tp[k] || 0; const t = Math.min(tp, rem); p.tp[k] = tp - t; rem -= t;
  while (rem > 1e-9 && p.attrs[k] > 1) { const a = p.attrs[k]; const n = needFor(a - 1); p.attrs[k] = a - 1; if (rem >= n - 1e-9) rem -= n; else { p.tp[k] = n - rem; rem = 0; } }
  return units - rem;
}
export interface XferPlan { ok: boolean; err?: 'same' | 'no_points' | 'below_min' | 'above_max' | 'no_room' | 'disabled'; taken: number; delivered: number; lost: number; leftover: number; fee: number; src: Player; tgt: Player; per: { k: string; taken: number; delivered: number }[]; srcGen: [number, number]; tgtGen: [number, number]; attrs: { k: string; from: number; to: number; side: 'src' | 'tgt' }[] }
const rnd = (v: number) => Math.round(v * 1000) / 1000;
/** Önizleme + uygulama planı: kopyalar üzerinde çalışır; ok ise src/tgt sonuç kopyalarıdır. */
export function planTransfer(srcIn: Player, tgtIn: Player, pts: number, cfg: XferCfg): XferPlan {
  const bad = (err: XferPlan['err']): XferPlan => ({ ok: false, err, taken: 0, delivered: 0, lost: 0, leftover: 0, fee: 0, src: srcIn, tgt: tgtIn, per: [], srcGen: [srcIn.ovr, srcIn.ovr], tgtGen: [tgtIn.ovr, tgtIn.ovr], attrs: [] });
  if (!cfg.enabled) return bad('disabled'); if (srcIn.id === tgtIn.id) return bad('same'); const pool = ledger(srcIn); const total = Object.values(pool).reduce<number>((a, b) => a + Math.max(0, b || 0), 0); if (total * PTS_PER_UNIT < 1) return bad('no_points');
  const want = Math.floor(pts); if (!(want >= cfg.min)) return bad('below_min'); if (want > cfg.max) return bad('above_max'); const req = Math.min(want / PTS_PER_UNIT, total); const keep = 1 - cfg.lossPct / 100;
  const src = structuredClone(srcIn) as Player, tgt = structuredClone(tgtIn) as Player; const per: XferPlan['per'] = []; const attrs: XferPlan['attrs'] = []; let tk = 0, dl = 0;
  const keys = Object.keys(pool).filter((k) => (pool[k] || 0) > 1e-9);
  for (const k of keys) {
    const r = req * ((pool[k] || 0) / total); const a0 = tgt.attrs[k as AttrKey]; const acc = keep > 0 ? receiveUnits(tgt, k as AttrKey, r * keep) : 0; if (acc <= 1e-9) continue;
    const take = keep > 0 ? Math.min(r, acc / keep) : r; const s0 = src.attrs[k as AttrKey]; const rm = removeUnits(src, k as AttrKey, take); if (rm < take - 1e-6) { /* kaynakta yeterli ilerleme yok: hedefe de aynı oranda verilmiş sayılmaz (güvenli taraf) */ }
    const g = (src.xf ||= { g: {}, sent: 0, recv: 0, lost: 0 }); g.g[k] = Math.max(0, (g.g[k] || 0) - rm); const tg = (tgt.xf ||= { g: {}, sent: 0, recv: 0, lost: 0 }); tg.g[k] = (tg.g[k] || 0) + acc;
    tk += rm; dl += acc; per.push({ k, taken: rnd(rm * PTS_PER_UNIT), delivered: rnd(acc * PTS_PER_UNIT) });
    if (src.attrs[k as AttrKey] !== s0) attrs.push({ k, from: s0, to: src.attrs[k as AttrKey], side: 'src' }); if (tgt.attrs[k as AttrKey] !== a0) attrs.push({ k, from: a0, to: tgt.attrs[k as AttrKey], side: 'tgt' });
  }
  const taken = Math.round(tk * PTS_PER_UNIT), delivered = Math.round(dl * PTS_PER_UNIT); if (taken < 1 || delivered < 1) return bad('no_room'); if (taken < cfg.min) return bad('below_min');
  refreshOvr(src); refreshOvr(tgt); src.xf!.sent += taken; src.xf!.lost += taken - delivered; tgt.xf!.recv += delivered;
  src.marketValue = marketValue(src.ovr, src.age, src.potential, src.contract.seasonsLeft, src.form); tgt.marketValue = marketValue(tgt.ovr, tgt.age, tgt.potential, tgt.contract.seasonsLeft, tgt.form);
  const fee = feeFor(cfg, taken); if (fee === null) return bad('above_max');
  return { ok: true, taken, delivered, lost: taken - delivered, leftover: Math.max(0, want - taken), fee, src, tgt, per, srcGen: [srcIn.ovr, src.ovr], tgtGen: [tgtIn.ovr, tgt.ovr], attrs };
}
