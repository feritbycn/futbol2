import { createRng, clamp } from './rng';
import { generatePlayer } from './generator';
import { ClubDef } from './leagues';
import { Player, Position } from './types';
import { NAME_POOLS, NATIONALITIES } from './names';

const SQUAD_POSITIONS: Position[] = ['GK', 'GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST', 'ST', 'CF'];

/** Bot kulüp kadrosu: kulüp tohumundan deterministik üretilir (aynı sezon → aynı kadro). Transfer edilemez. */
export function generateBotSquad(club: ClubDef, season = 1, strengthBoost = 0): Player[] {
  const rng = createRng(`bot:${club.id}:s${season}`);
  const hasPool = !!NAME_POOLS[club.country];
  return SQUAD_POSITIONS.map((pos, i) => {
    const starter = i % 3 === 0 || i < 12;
    const ovr = clamp(Math.round(club.baseOvr + strengthBoost + rng.normal(starter ? 1.5 : -4.5, 3.2)), 38, 95);
    const nat = hasPool && rng.chance(0.7) ? club.country : rng.pick(NATIONALITIES);
    const p = generatePlayer(rng.fork(`p${i}`), { gender: club.gender, nationality: nat, position: pos, ovr, index: i });
    p.id = `B${club.id}-${i}`;
    p.fitness = 100;
    return p;
  });
}
