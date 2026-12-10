import { Position } from './types';

export interface FormationSlot { pos: Position; x: number; y: number } // x: yanal (0 sol-1 sağ), y: derinlik (0 kendi kale - 1 rakip kale)
export interface Formation { id: string; unlockLevel: number; slots: FormationSlot[] }

function spread(n: number, wide: Position[] = []): number[] {
  if (n === 1) return [0.5];
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(0.1 + (0.8 * i) / (n - 1));
  return out;
}
type Row = [number, Position[]]; // [derinlik, soldan sağa mevkiler]
function make(id: string, unlockLevel: number, rows: Row[]): Formation {
  const slots: FormationSlot[] = [{ pos: 'GK', x: 0.5, y: 0.04 }];
  for (const [y, ps] of rows) {
    const xs = ps.length <= 3 ? ps.map((_, i) => [0.22, 0.5, 0.78][ps.length === 1 ? 1 : ps.length === 2 ? i * 2 : i]) : spread(ps.length);
    ps.forEach((pos, i) => slots.push({ pos, x: ps.length === 2 ? [0.32, 0.68][i] : xs[i], y }));
  }
  if (slots.length !== 11) throw new Error(`Formation ${id} has ${slots.length} players`);
  return { id, unlockLevel, slots };
}

export const FORMATIONS: Formation[] = [
  make('4-4-2', 1, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.5, ['LM', 'CM', 'CM', 'RM']], [0.8, ['ST', 'ST']]]),
  make('4-3-3', 1, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.48, ['CM', 'CDM', 'CM']], [0.8, ['LW', 'ST', 'RW']]]),
  make('4-2-3-1', 3, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.4, ['CDM', 'CDM']], [0.62, ['LW', 'CAM', 'RW']], [0.84, ['ST']]]),
  make('4-5-1', 5, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.5, ['LM', 'CM', 'CDM', 'CM', 'RM']], [0.82, ['ST']]]),
  make('3-5-2', 7, [[0.2, ['CB', 'CB', 'CB']], [0.5, ['LWB', 'CM', 'CDM', 'CM', 'RWB']], [0.8, ['ST', 'ST']]]),
  make('3-4-3', 10, [[0.2, ['CB', 'CB', 'CB']], [0.48, ['LM', 'CM', 'CM', 'RM']], [0.8, ['LW', 'ST', 'RW']]]),
  make('4-1-4-1', 12, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.38, ['CDM']], [0.58, ['LM', 'CM', 'CM', 'RM']], [0.82, ['ST']]]),
  make('5-3-2', 15, [[0.22, ['LWB', 'CB', 'CB', 'CB', 'RWB']], [0.5, ['CM', 'CDM', 'CM']], [0.8, ['ST', 'ST']]]),
  make('4-3-2-1', 18, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.44, ['CM', 'CDM', 'CM']], [0.68, ['CAM', 'CAM']], [0.86, ['ST']]]),
  make('4-2-2-2', 20, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.4, ['CDM', 'CDM']], [0.64, ['CAM', 'CAM']], [0.84, ['ST', 'ST']]]),
  make('3-4-2-1', 25, [[0.2, ['CB', 'CB', 'CB']], [0.44, ['LWB', 'CM', 'CM', 'RWB']], [0.68, ['CAM', 'CAM']], [0.86, ['ST']]]),
  make('5-4-1', 22, [[0.22, ['LWB', 'CB', 'CB', 'CB', 'RWB']], [0.52, ['LM', 'CM', 'CM', 'RM']], [0.82, ['ST']]]),
  make('4-6-0', 30, [[0.22, ['LB', 'CB', 'CB', 'RB']], [0.5, ['LM', 'CM', 'CM', 'RM']], [0.76, ['CAM', 'CAM']]]),
];
export const CUSTOM_FORMATION_LEVEL = 35;
export const getFormation = (id: string): Formation => FORMATIONS.find((f) => f.id === id) || FORMATIONS[0];
export const isFormationUnlocked = (id: string, managerLevel: number) => managerLevel >= getFormation(id).unlockLevel;

/** Özel diziliş doğrulaması: tam 11 oyuncu, 1 kaleci, saha sınırları içinde, çakışma yok */
export function validateCustomFormation(slots: FormationSlot[]): { ok: boolean; error?: string } {
  if (slots.length !== 11) return { ok: false, error: 'exactly11' };
  if (slots.filter((s) => s.pos === 'GK').length !== 1) return { ok: false, error: 'oneGoalkeeper' };
  for (const s of slots) if (s.x < 0 || s.x > 1 || s.y < 0 || s.y > 1) return { ok: false, error: 'outOfBounds' };
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++)
      if (Math.hypot(slots[i].x - slots[j].x, (slots[i].y - slots[j].y) * 1.5) < 0.06) return { ok: false, error: 'overlap' };
  return { ok: true };
}

export function autoFormationSpecial(id: string, slots: FormationSlot[]): Formation {
  return { id, unlockLevel: CUSTOM_FORMATION_LEVEL, slots };
}
