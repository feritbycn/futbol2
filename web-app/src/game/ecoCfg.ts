// İstemci ekonomi ayarları: sunucu (yönetim paneli) değerleri; sunucu yoksa güvenli varsayılanlar. Geçersiz değerler yok sayılır.
import { setBalance } from '@fi/shared';
export type Cur = 'money' | 'gold' | 'diamond';
export const ECO = {
  td: { star: { '1': [10_000, 30_000], '2': [40_000, 100_000], '3': [150_000, 350_000], '4': [500_000, 1_500_000], '5': [2_500_000, 10_000_000] } as Record<string, [number, number]>, specCoef: 0.03, levelCoef: 0.01, expCoef: 0.1, salaryRate: 0.002, severanceMatches: 4, sellMinPct: 50, sellMaxPct: 70, sellFeePct: 5, sellPerSeason: 5 },
  packs: { bronze: 'money', silver: 'money', gold: 'money', premium: 'gold', special: 'gold' } as Record<string, Cur>,
  obs: { adEnabled: true, adReducePct: 50, adsPerResearch: 1, dailyAdLimit: 5, minRemainingSec: 60 },
  packFx: { enabled: true, sound: true, stadium: true, fireworks: true, postFx: true, tiers: [{ min: 0, secs: 2, light: 30, particles: 25 }, { min: 60, secs: 2.5, light: 40, particles: 40 }, { min: 70, secs: 3.5, light: 60, particles: 60 }, { min: 80, secs: 4.5, light: 75, particles: 70 }, { min: 85, secs: 5.5, light: 85, particles: 80 }, { min: 90, secs: 7, light: 100, particles: 100 }] as { min: number; secs: number; light: number; particles: number }[] },
  gen: { startBudget: 250_000, incomeMult: 1, transferMult: 1, wageMult: 1, rewardMult: 1, packMult: 1, saleFeeMult: 1, obsFeeMult: 1, upgradeMult: 1 },
};
const ok = (v: any) => typeof v === 'number' && Number.isFinite(v);
export function applyEcoCfg(o: any) {
  if (!o || typeof o !== 'object') return;
  if (o.td) { for (const k of ['1', '2', '3', '4', '5']) { const r = o.td.star?.[k]; if (Array.isArray(r) && ok(r[0]) && ok(r[1]) && r[1] > r[0]) ECO.td.star[k] = [r[0], r[1]]; } for (const k of ['specCoef', 'levelCoef', 'expCoef', 'salaryRate', 'severanceMatches', 'sellMinPct', 'sellMaxPct', 'sellFeePct', 'sellPerSeason'] as const) if (ok(o.td[k])) (ECO.td as any)[k] = o.td[k]; }
  if (o.packs) for (const k of Object.keys(ECO.packs)) if (['money', 'gold', 'diamond'].includes(o.packs[k])) ECO.packs[k] = o.packs[k];
  if (o.obs) { if (typeof o.obs.adEnabled === 'boolean') ECO.obs.adEnabled = o.obs.adEnabled; for (const k of ['adReducePct', 'adsPerResearch', 'dailyAdLimit', 'minRemainingSec'] as const) if (ok(o.obs[k])) ECO.obs[k] = o.obs[k]; }
  if (o.packFx && typeof o.packFx === 'object') { const f = o.packFx; for (const k of ['enabled', 'sound', 'stadium', 'fireworks', 'postFx'] as const) if (typeof f[k] === 'boolean') (ECO.packFx as any)[k] = f[k];
    if (Array.isArray(f.tiers) && f.tiers.length === 6 && f.tiers.every((r: any, i: number) => r && ok(r.min) && ok(r.secs) && ok(r.light) && ok(r.particles) && r.secs >= 1 && r.secs <= 12 && (i === 0 ? r.min === 0 : r.min > f.tiers[i - 1].min && r.min <= 99))) ECO.packFx.tiers = f.tiers.map((r: any) => ({ min: r.min, secs: r.secs, light: Math.max(0, Math.min(100, r.light)), particles: Math.max(0, Math.min(100, r.particles)) })); }
  if (o.balance && typeof o.balance === 'object') setBalance(o.balance); // V4.3.116: merkezi ekonomi dengesi (sunucu doğrulamalı)
  if (o.gen) for (const k of Object.keys(ECO.gen) as (keyof typeof ECO.gen)[]) if (ok(o.gen[k])) ECO.gen[k] = o.gen[k];
}
export async function syncEcoCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/eco/cfg'); if (r.ok && (r.data as any)?.cfg) applyEcoCfg((r.data as any).cfg); } catch { /* yerel: varsayılanlar */ } }
