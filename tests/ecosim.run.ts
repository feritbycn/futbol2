// Ekonomi simülasyon koşucusu (elle): ECOSIM_OUT=/tmp/x.json ECOSIM_VAR=v1,v2 npx vitest run --config vitest.ecosim.config.ts
import { it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
vi.mock('@fi/match-engine', async (orig) => { const m: any = await orig(); const { fastSim } = await import('./ecosimstate'); return { ...m, simulateMatch: fastSim(m.simulateMatch) }; });
import { run, type Sc, type Rank } from './ecosimlib';
import { sim } from './ecosimstate';
const GENS = (process.env.ECOSIM_GENS || '45,55,65,75,85,90,95,99').split(',').map(Number); const RANKS = (process.env.ECOSIM_RANKS || 'first,second,third,mid,last').split(',') as Rank[]; const SEASONS = Number(process.env.ECOSIM_SEASONS || 10);
const VARS: Record<string, Partial<Sc>> = {
  v1: { tier: 1, squad: 22, legacySalaries: true }, v2: { tier: 1, squad: 34, legacySalaries: true }, v3: { tier: 3, squad: 22, legacySalaries: false, invest: true, mgr: 25 }, v4: { tier: 2, squad: 22, legacySalaries: true, mgr: 40 },
  v5: { tier: 4, squad: 22, legacySalaries: false },
};
it('ecosim', () => {
  const out: Record<string, any> = {}; sim.real = false;
  for (const v of (process.env.ECOSIM_VAR || 'v1').split(',')) for (const gen of GENS) for (const rank of RANKS) { const sc = { gen, rank, seasons: SEASONS, ...VARS[v] } as Sc; out[`${v}|${gen}|${rank}`] = { sc, rows: run(sc) }; }
  writeFileSync(process.env.ECOSIM_OUT || '/tmp/ecosim.json', JSON.stringify(out));
}, 3_000_000);
