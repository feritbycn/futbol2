// Ekonomi ayarları (yönetim paneli): TD fiyatları/satışı, paket para birimi, gözlemci reklam hızlandırma, genel ekonomi katsayıları.
// Tüm değerler doğrulanır ve sınırlanır; değişiklik gerekçeli, önce/sonra farkıyla ve denetim kaydıyla yapılır. Mevcut bakiyeleri/sözleşmeleri GERİYE DÖNÜK değiştirmez.
import type { Store } from './store';
import { sanitizeBalance, type Balance } from '@fi/shared';
export interface TdCfg { star: Record<'1' | '2' | '3' | '4' | '5', [number, number]>; specCoef: number; levelCoef: number; expCoef: number; salaryRate: number; severanceMatches: number; sellMinPct: number; sellMaxPct: number; sellFeePct: number; sellPerSeason: number }
export type Cur = 'money' | 'gold' | 'diamond';
export interface PackCfg { bronze: Cur; silver: Cur; gold: Cur; premium: Cur; special: Cur }
export interface ObsCfg { adEnabled: boolean; adReducePct: number; adsPerResearch: number; dailyAdLimit: number; minRemainingSec: number }
export interface GenCfg { startBudget: number; incomeMult: number; transferMult: number; wageMult: number; rewardMult: number; packMult: number; saleFeeMult: number; obsFeeMult: number; upgradeMult: number }
/** Futbolcu paketi açılış efektleri: 6 GEN kademesi (alt sınır = min), süre (sn), ışık ve parçacık yoğunluğu (0-100). Efekt yalnız GÖRSELDİR; olasılıkları/sonucu değiştirmez. */
export interface FxTierCfg { min: number; secs: number; light: number; particles: number }
export interface PackFxCfg { enabled: boolean; sound: boolean; stadium: boolean; fireworks: boolean; postFx: boolean; tiers: FxTierCfg[] }
export interface EcoCfg { v: number; td: TdCfg; packs: PackCfg; obs: ObsCfg; gen: GenCfg; packFx: PackFxCfg; balance?: Balance; updatedAt?: number; by?: string }
export const ECO_DEFAULTS: EcoCfg = {
  v: 1,
  td: { star: { '1': [10_000, 30_000], '2': [40_000, 100_000], '3': [150_000, 350_000], '4': [500_000, 1_500_000], '5': [2_500_000, 10_000_000] }, specCoef: 0.03, levelCoef: 0.01, expCoef: 0.1, salaryRate: 0.002, severanceMatches: 4, sellMinPct: 50, sellMaxPct: 70, sellFeePct: 5, sellPerSeason: 5 },
  packs: { bronze: 'money', silver: 'money', gold: 'money', premium: 'gold', special: 'gold' },
  obs: { adEnabled: true, adReducePct: 50, adsPerResearch: 1, dailyAdLimit: 5, minRemainingSec: 60 },
  gen: { startBudget: 250_000, incomeMult: 1, transferMult: 1, wageMult: 1, rewardMult: 1, packMult: 1, saleFeeMult: 1, obsFeeMult: 1, upgradeMult: 1 },
  packFx: { enabled: true, sound: true, stadium: true, fireworks: true, postFx: true, tiers: [{ min: 0, secs: 2, light: 30, particles: 25 }, { min: 60, secs: 2.5, light: 40, particles: 40 }, { min: 70, secs: 3.5, light: 60, particles: 60 }, { min: 80, secs: 4.5, light: 75, particles: 70 }, { min: 85, secs: 5.5, light: 85, particles: 80 }, { min: 90, secs: 7, light: 100, particles: 100 }] },
};
const num = (v: any, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
const int = (v: any, lo: number, hi: number, d: number) => Math.round(num(v, lo, hi, d));
const CUR: Cur[] = ['money', 'gold', 'diamond'];
export function mergeEco(base: EcoCfg, o: any): { ok: true; cfg: EcoCfg } | { ok: false; err: string } {
  const x = o || {}; const b = structuredClone(base); const out: EcoCfg = { ...b };
  if (x.td) { const t = { ...b.td, ...x.td }; const star = { ...b.td.star }; for (const k of ['1', '2', '3', '4', '5'] as const) { const r = x.td.star?.[k]; if (r) { const lo = int(r[0], 1_000, 100_000_000, b.td.star[k][0]), hi = int(r[1], 1_000, 100_000_000, b.td.star[k][1]); if (hi <= lo) return { ok: false, err: `td_star_${k}_range` }; star[k] = [lo, hi]; } }
    for (let k = 1; k < 5; k++) if (star[String(k + 1) as '2'][0] < star[String(k) as '1'][1] * 0.5) return { ok: false, err: 'td_star_order' }; // üst yıldızın tabanı alt yıldızın tavanının yarısından düşük olamaz (fiyat basamağı)
    out.td = { star, specCoef: num(t.specCoef, 0, 0.2, b.td.specCoef), levelCoef: num(t.levelCoef, 0, 0.1, b.td.levelCoef), expCoef: num(t.expCoef, 0, 0.5, b.td.expCoef), salaryRate: num(t.salaryRate, 0.0002, 0.02, b.td.salaryRate), severanceMatches: int(t.severanceMatches, 0, 20, b.td.severanceMatches), sellMinPct: int(t.sellMinPct, 10, 100, b.td.sellMinPct), sellMaxPct: int(t.sellMaxPct, 10, 100, b.td.sellMaxPct), sellFeePct: num(t.sellFeePct, 0, 50, b.td.sellFeePct), sellPerSeason: int(t.sellPerSeason, 0, 50, b.td.sellPerSeason) };
    if (out.td.sellMaxPct < out.td.sellMinPct) return { ok: false, err: 'td_sell_range' }; }
  if (x.packs) { const p = { ...b.packs } as PackCfg; for (const k of Object.keys(p) as (keyof PackCfg)[]) if (x.packs[k] != null) { if (!CUR.includes(x.packs[k])) return { ok: false, err: 'bad_currency' }; p[k] = x.packs[k]; } out.packs = p; }
  if (x.obs) { const t = { ...b.obs, ...x.obs }; out.obs = { adEnabled: typeof t.adEnabled === 'boolean' ? t.adEnabled : b.obs.adEnabled, adReducePct: int(t.adReducePct, 5, 90, b.obs.adReducePct), adsPerResearch: int(t.adsPerResearch, 0, 5, b.obs.adsPerResearch), dailyAdLimit: int(t.dailyAdLimit, 0, 50, b.obs.dailyAdLimit), minRemainingSec: int(t.minRemainingSec, 0, 3600, b.obs.minRemainingSec) }; }
  if (x.gen) { const t = { ...b.gen, ...x.gen }; const m = (k: keyof GenCfg) => num(t[k], 0.1, 10, b.gen[k]); out.gen = { startBudget: int(t.startBudget, 10_000, 100_000_000, b.gen.startBudget), incomeMult: m('incomeMult'), transferMult: m('transferMult'), wageMult: m('wageMult'), rewardMult: m('rewardMult'), packMult: m('packMult'), saleFeeMult: m('saleFeeMult'), obsFeeMult: m('obsFeeMult'), upgradeMult: m('upgradeMult') }; }
  if (x.packFx) { const f = x.packFx, b0 = b.packFx; const bool = (v: any, d: boolean) => (typeof v === 'boolean' ? v : d);
    let tiers = b0.tiers; if (f.tiers != null) { if (!Array.isArray(f.tiers) || f.tiers.length !== 6) return { ok: false, err: 'fx_tiers_count' }; tiers = f.tiers.map((r: any, i: number) => ({ min: i === 0 ? 0 : int(r?.min, 1, 99, b0.tiers[i].min), secs: num(r?.secs, 1, 12, b0.tiers[i].secs), light: int(r?.light, 0, 100, b0.tiers[i].light), particles: int(r?.particles, 0, 100, b0.tiers[i].particles) }));
      for (let i = 1; i < 6; i++) if (tiers[i].min <= tiers[i - 1].min) return { ok: false, err: 'fx_range_order' }; // GEN aralıkları çakışamaz, artan olmalı
    }
    out.packFx = { enabled: bool(f.enabled, b0.enabled), sound: bool(f.sound, b0.sound), stadium: bool(f.stadium, b0.stadium), fireworks: bool(f.fireworks, b0.fireworks), postFx: bool(f.postFx, b0.postFx), tiers }; }
  if (x.balance) out.balance = sanitizeBalance(x.balance);
  return { ok: true, cfg: out };
}
/** İki ayar arasındaki farkı düz listeye çevirir (önce/sonra önizlemesi). */
export function diffEco(a: any, b: any, path = ''): { path: string; before: any; after: any }[] {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return JSON.stringify(a) === JSON.stringify(b) ? [] : [{ path, before: a, after: b }];
  const out: { path: string; before: any; after: any }[] = []; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (['updatedAt', 'by', 'v'].includes(k) && !path) continue; out.push(...diffEco(a[k], b[k], path ? `${path}.${k}` : k)); } return out;
}
export class EcoCfgService {
  constructor(private store: Store, private now: () => number = Date.now, private audit: (e: any) => void = () => undefined) {}
  async cfg(): Promise<EcoCfg> { const o = await this.store.kvGet('eco:cfg'); if (!o) return structuredClone(ECO_DEFAULTS); const r = mergeEco(ECO_DEFAULTS, o); return r.ok ? { ...r.cfg, updatedAt: (o as any).updatedAt, by: (o as any).by } : structuredClone(ECO_DEFAULTS); }
  /** preview=true: yalnız fark döner, kaydetmez. */
  async set(o: any, actor: string, reason: string, preview = false): Promise<{ ok: true; cfg: EcoCfg; diff: { path: string; before: any; after: any }[]; saved: boolean } | { ok: false; err: string }> {
    const cur = await this.cfg(); const r = mergeEco(cur, o); if (!r.ok) return r; const diff = diffEco(cur, r.cfg); if (preview) return { ok: true, cfg: r.cfg, diff, saved: false };
    if (!reason || String(reason).trim().length < 3) return { ok: false, err: 'reason_required' }; if (!diff.length) return { ok: true, cfg: cur, diff, saved: false };
    const n: EcoCfg = { ...r.cfg, updatedAt: this.now(), by: actor }; await this.store.kvPut('eco:cfg', n); const h = ((await this.store.kvGet('eco:hist')) as any[]) || []; await this.store.kvPut('eco:hist', [{ at: n.updatedAt, by: actor, reason: String(reason).slice(0, 200), diff }, ...h].slice(0, 100));
    this.audit({ method: 'GAME', path: 'eco.cfg', admin: actor, before: Object.fromEntries(diff.map((d) => [d.path, d.before])), after: Object.fromEntries(diff.map((d) => [d.path, d.after])), reason: String(reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n, diff, saved: true };
  }
  async history() { return ((await this.store.kvGet('eco:hist')) as any[]) || []; }
}
