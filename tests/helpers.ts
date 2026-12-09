import { createRng, generatePlayer, getFormation, Player, Tactics, Gender, Position } from '@fi/shared';
import { buildSetup, TeamSetup } from '@fi/match-engine';

export function squadFor(ovr: number, seed: string, gender: Gender = 'M', spread = 3): Player[] {
  const rng = createRng(seed);
  const positions: Position[] = ['GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM', 'LM', 'RM', 'ST', 'ST', 'CM', 'LW', 'RW', 'CB', 'CAM', 'ST', 'LB', 'RB', 'CDM'];
  return positions.map((pos, i) => {
    const o = Math.round(ovr + rng.normal(i < 11 ? 0 : -4, spread));
    const p = generatePlayer(rng.fork(`s${i}`), { gender, position: pos, ovr: o, index: i, age: 26 });
    p.id = `${seed}-${i}`; p.fitness = 100; p.injury = null; return p;
  });
}
export function team(ovr: number, seed: string, o: { formation?: string; tactics?: Partial<Tactics>; chemistry?: number; morale?: number; mode?: 'auto' | 'manual' | 'mixed'; gender?: Gender; name?: string } = {}): TeamSetup {
  const players = squadFor(ovr, seed, o.gender || 'M');
  return buildSetup({ clubId: seed, name: o.name || seed, short: seed.slice(0, 3).toUpperCase(), color: '#fff', gender: o.gender || 'M', players, formationId: o.formation || '4-4-2', tactics: o.tactics, chemistry: o.chemistry, morale: o.morale, mode: o.mode });
}
export { getFormation };
