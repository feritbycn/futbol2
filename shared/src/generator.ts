import { createRng, clamp, Rng } from './rng';
import { NAME_POOLS, NATIONALITIES } from './names';
import { ALL_ATTRS, AttrKey, Attrs, Gender, GK_ATTRS, OUTFIELD_ATTRS, Player, Position, PlayerSkill, emptyStats } from './types';
import { POSITION_WEIGHTS, computeOvr, posGroup } from './ratings';
import { marketValue, weeklySalary } from './economy';
import { SKILL_FOR_FIELD, SKILL_FOR_GK } from './roles';

const POS_FREQ: [Position, number][] = [
  ['GK', 8], ['CB', 14], ['LB', 5], ['RB', 5], ['LWB', 1.5], ['RWB', 1.5], ['CDM', 7], ['CM', 11], ['CAM', 6], ['LM', 3],
  ['RM', 3], ['LW', 4.5], ['RW', 4.5], ['CF', 2.5], ['ST', 9],
];
const ALT: Partial<Record<Position, Position[]>> = {
  CB: ['CDM'], LB: ['LWB', 'LM'], RB: ['RWB', 'RM'], LWB: ['LB', 'LM'], RWB: ['RB', 'RM'], CDM: ['CM', 'CB'], CM: ['CDM', 'CAM'], CAM: ['CM', 'CF'],
  LM: ['LW'], RM: ['RW'], LW: ['LM', 'ST'], RW: ['RM', 'ST'], CF: ['ST', 'CAM'], ST: ['CF'],
};

export const PORTRAITS_PER_GENDER = 100;
/** Portre havuzu: 0–99 eski set, 100+ yeni animasyon portreleri (erkek 100–119, kadın 100–124). Kayıtlı oyuncuların portre kimliği değişmez. */
export const PORTRAIT_COUNT: Record<string, number> = { m: 120, f: 125 };

export interface GenOptions {
  gender: Gender;
  nationality?: string;
  position?: Position;
  ovr?: number;
  age?: number;
  index?: number;
  seedKey?: string;
}

function styleOf(p: Player): string {
  const a = p.attrs;
  if (p.position === 'GK') return a.distribution > 70 ? 'sweeperKeeper' : 'shotStopper';
  const best = (['pace', 'finishing', 'vision', 'tackling', 'dribbling', 'strength', 'stamina', 'crossing'] as AttrKey[]).sort((x, y) => a[y] - a[x])[0];
  return best;
}

export function generatePlayer(rngIn: Rng, o: GenOptions): Player {
  const rng = rngIn;
  const gender = o.gender;
  const nationality = o.nationality || rng.pick(NATIONALITIES);
  const pool = NAME_POOLS[nationality];
  const position = o.position || rng.weighted(POS_FREQ.map((x) => x[0]), POS_FREQ.map((x) => x[1]));
  const target = clamp(o.ovr ?? Math.round(rng.normal(61, 10.5)), 38, 99);
  const age = o.age ?? clamp(Math.round(rng.normal(25.5, 4.2)), 18, 38);

  // Özellikler: mevkinin ağırlıklarına göre yüksek, diğerleri düşük
  const w = POSITION_WEIGHTS[position];
  const wMax = Math.max(...Object.values(w).map((v) => v || 0));
  const attrs = {} as Attrs;
  const isGK = position === 'GK';
  for (const k of ALL_ATTRS) {
    const isGkAttr = (GK_ATTRS as readonly string[]).includes(k);
    let base: number;
    if (isGK) base = isGkAttr ? target + ((w[k] || 0) / wMax - 0.7) * 10 : target - 32 + (k === 'strength' || k === 'balance' || k === 'agility' ? 8 : 0);
    else if (isGkAttr) base = rng.int(6, 22);
    else {
      const rel = (w[k] || 0) / wMax; // 0..1
      base = target + (rel - 0.45) * 26 - (rel === 0 ? 6 : 0);
    }
    attrs[k] = clamp(Math.round(base + rng.normal(0, isGkAttr && !isGK ? 3 : 5.5)), 5, 99);
  }
  // Hedef genel güce oturt
  for (let i = 0; i < 6; i++) {
    const diff = target - computeOvr(attrs, position);
    if (diff === 0) break;
    const keys = isGK ? GK_ATTRS : OUTFIELD_ATTRS;
    for (const k of keys) if ((w[k] || 0) > 0 || isGK) attrs[k] = clamp(attrs[k] + Math.sign(diff) * Math.min(Math.abs(diff), 3), 5, 99);
  }
  const ovr = computeOvr(attrs, position);

  // Potansiyel
  let gap: number;
  if (age <= 21) gap = Math.round(Math.abs(rng.normal(8, 6)));
  else if (age <= 25) gap = Math.round(Math.abs(rng.normal(4.5, 3.5)));
  else if (age <= 29) gap = Math.round(Math.abs(rng.normal(1.5, 1.8)));
  else gap = rng.chance(0.2) ? 1 : 0;
  const potential = clamp(ovr + gap, ovr, 99);

  const stars = ovr >= 92 ? 7 : ovr >= 86 ? 6 : ovr >= 79 ? 5 : ovr >= 71 ? 4 : ovr >= 62 ? 3 : ovr >= 53 ? 2 : 1;
  const adj = clamp(stars + (potential - ovr >= 12 ? 1 : 0) - (potential - ovr <= 1 && age >= 31 ? 1 : 0), 1, 7);

  const skills: PlayerSkill[] = [];
  const skillCount = ovr >= 90 ? 3 : ovr >= 80 ? 2 : ovr >= 68 ? (rng.chance(0.6) ? 1 : 0) : rng.chance(0.12) ? 1 : 0;
  const pickFrom = isGK ? SKILL_FOR_GK : SKILL_FOR_FIELD;
  for (let i = 0; i < skillCount; i++) {
    const id = rng.pick(pickFrom);
    if (!skills.find((s) => s.id === id)) skills.push({ id, tier: (ovr >= 92 ? rng.int(3, 4) : ovr >= 82 ? rng.int(2, 3) : rng.int(1, 2)) as 1 | 2 | 3 | 4 });
  }

  const alt = (ALT[position] || []).filter(() => rng.chance(0.55));
  const contractSeasons = rng.int(1, 4);
  const val = marketValue(ovr, age, potential, contractSeasons, 50);
  const first = rng.pick(gender === 'F' ? pool.f : pool.m);
  const last = rng.pick(pool.s);
  const idx = o.index ?? rng.int(0, 999999);
  const heightBase = gender === 'F' ? 168 : 180;
  const height = clamp(Math.round(heightBase + rng.normal(0, 6) + (isGK ? 6 : 0) + (position === 'CB' ? 3 : 0) - (['LW', 'RW', 'CAM'].includes(position) ? 3 : 0)), 150, 205);
  const bmi = 22.2 + rng.normal(0, 1);
  const p: Player = {
    id: `${gender}${String(idx).padStart(5, '0')}`,
    name: `${first} ${last}`,
    gender, age, nationality,
    heightCm: height,
    weightKg: Math.round(bmi * Math.pow(height / 100, 2)),
    foot: rng.chance(0.27) ? 'L' : 'R',
    weakFoot: clamp(Math.round(rng.normal(3, 1)), 1, 5),
    position, altPositions: alt, attrs, ovr, potential, stars: adj,
    level: clamp(Math.round(10 + (ovr - 40) * 0.9 + rng.normal(0, 8)), 1, 100),
    xp: 0, devPoints: rng.int(0, 3),
    form: rng.int(40, 70), fitness: rng.int(88, 100), morale: rng.int(50, 80),
    injury: null, suspension: 0,
    contract: { salary: weeklySalary(val), seasonsLeft: contractSeasons },
    skills,
    portrait: `${gender.toLowerCase()}_${String(Math.abs(idx * 7 + rng.int(0, 239)) % (PORTRAIT_COUNT[gender.toLowerCase()] || PORTRAITS_PER_GENDER)).padStart(3, '0')}`,
    marketValue: val,
    style: '',
    stats: emptyStats(),
  };
  p.style = styleOf(p);
  return p;
}

/** Oyun evrenini tohumdan deterministik üretir: aynı tohum → aynı futbolcular ve aynı kimlikler. */
export function generateWorldPlayers(seed: string, perGender = 5000): Player[] {
  const out: Player[] = [];
  for (const gender of ['M', 'F'] as Gender[]) {
    const rng = createRng(`${seed}:${gender}`);
    // Güç dağılımı: iki "İmparatorluk" ve birkaç efsane için sabit dilimler
    for (let i = 0; i < perGender; i++) {
      const pr = createRng(`${seed}:${gender}:${i}`);
      let ovr: number | undefined;
      if (i === 0 || i === 1) ovr = i === 0 ? 99 : 98;
      else if (i < 8) ovr = pr.int(95, 97);
      else if (i < 40) ovr = pr.int(90, 94);
      void rng;
      const player = generatePlayer(pr, { gender, index: i, ovr, age: ovr && ovr >= 95 ? pr.int(24, 31) : undefined });
      out.push(player);
    }
  }
  return out;
}
export { posGroup };
