// İstemci ekonomi ayarları: sunucu (yönetim paneli) değerleri; sunucu yoksa güvenli varsayılanlar. Geçersiz değerler yok sayılır.
export type Cur = 'money' | 'gold' | 'diamond';
export const ECO = {
  td: { star: { '1': [10_000, 30_000], '2': [40_000, 100_000], '3': [150_000, 350_000], '4': [500_000, 1_500_000], '5': [2_500_000, 10_000_000] } as Record<string, [number, number]>, specCoef: 0.03, levelCoef: 0.01, expCoef: 0.1, salaryRate: 0.002, severanceMatches: 4, sellMinPct: 50, sellMaxPct: 70, sellFeePct: 5, sellPerSeason: 5 },
  packs: { bronze: 'money', silver: 'money', gold: 'money', premium: 'gold', special: 'gold' } as Record<string, Cur>,
  obs: { adEnabled: true, adReducePct: 50, adsPerResearch: 1, dailyAdLimit: 5, minRemainingSec: 60 },
  gen: { startBudget: 250_000, incomeMult: 1, transferMult: 1, wageMult: 1, rewardMult: 1, packMult: 1, saleFeeMult: 1, obsFeeMult: 1, upgradeMult: 1 },
};
const ok = (v: any) => typeof v === 'number' && Number.isFinite(v);
export function applyEcoCfg(o: any) {
  if (!o || typeof o !== 'object') return;
  if (o.td) { for (const k of ['1', '2', '3', '4', '5']) { const r = o.td.star?.[k]; if (Array.isArray(r) && ok(r[0]) && ok(r[1]) && r[1] > r[0]) ECO.td.star[k] = [r[0], r[1]]; } for (const k of ['specCoef', 'levelCoef', 'expCoef', 'salaryRate', 'severanceMatches', 'sellMinPct', 'sellMaxPct', 'sellFeePct', 'sellPerSeason'] as const) if (ok(o.td[k])) (ECO.td as any)[k] = o.td[k]; }
  if (o.packs) for (const k of Object.keys(ECO.packs)) if (['money', 'gold', 'diamond'].includes(o.packs[k])) ECO.packs[k] = o.packs[k];
  if (o.obs) { if (typeof o.obs.adEnabled === 'boolean') ECO.obs.adEnabled = o.obs.adEnabled; for (const k of ['adReducePct', 'adsPerResearch', 'dailyAdLimit', 'minRemainingSec'] as const) if (ok(o.obs[k])) ECO.obs[k] = o.obs[k]; }
  if (o.gen) for (const k of Object.keys(ECO.gen) as (keyof typeof ECO.gen)[]) if (ok(o.gen[k])) ECO.gen[k] = o.gen[k];
}
export async function syncEcoCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/eco/cfg'); if (r.ok && (r.data as any)?.cfg) applyEcoCfg((r.data as any).cfg); } catch { /* yerel: varsayılanlar */ } }
