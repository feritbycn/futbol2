import { Formation, FormationSlot, Player, RoleId, Tactics, DEFAULT_TACTICS, Gender, autoLineup, autoBench, getFormation, Assigned, ovrAt, enforceKeeper } from '@fi/shared';
import { LineupEntry, ManageMode, SetPieceTakers, TeamSetup } from './types';

export interface BuildSetupOpts {
  clubId: string; name: string; short: string; color: string; gender: Gender; players: Player[];
  formationId?: string; customSlots?: FormationSlot[]; tactics?: Partial<Tactics>;
  lineupIds?: string[]; // slot sırasına göre oyuncu kimlikleri
  benchIds?: string[]; roles?: Record<string, RoleId>;
  chemistry?: number; morale?: number; tactical?: number; staffBonus?: number; mode?: ManageMode; isBot?: boolean;
  setPieces?: Partial<SetPieceTakers>;
}

export function buildSetup(o: BuildSetupOpts): TeamSetup {
  const formation: Formation = o.customSlots ? { id: o.formationId || 'custom', unlockLevel: 35, slots: o.customSlots } : getFormation(o.formationId || '4-4-2');
  const byId = new Map(o.players.map((p) => [p.id, p]));
  let assigned: Assigned[];
  if (o.lineupIds && o.lineupIds.length === 11 && o.lineupIds.every((id) => byId.has(id))) {
    const ids = enforceKeeper(o.players, o.lineupIds, formation.slots); // V4.3.254: kaleci kuralı tüm maç türlerinde kurulumda da zorlanır
    assigned = ids.map((id, i) => ({ player: byId.get(id) as Player, slot: formation.slots[i], slotIndex: i }));
  } else assigned = autoLineup(o.players, formation);
  const lineup: LineupEntry[] = assigned.map((a) => ({ player: a.player, pos: a.slot.pos, x: a.slot.x, y: a.slot.y, role: o.roles?.[a.player.id] || 'none' }));
  const inXI = new Set(lineup.map((l) => l.player.id));
  const bench = o.benchIds ? (o.benchIds.map((id) => byId.get(id)).filter((p): p is Player => !!p && !inXI.has(p.id))) : autoBench(o.players, assigned, 7);
  const field = lineup.filter((l) => l.pos !== 'GK').map((l) => l.player);
  const best = (key: keyof Player['attrs']) => [...field].sort((a, b) => b.attrs[key] - a.attrs[key])[0]?.id || lineup[0].player.id;
  const sp: SetPieceTakers = {
    captain: best('leadership'), penalty: best('penalties'), freeKick: best('freeKick'), cornerLeft: best('crossing'), cornerRight: best('crossing'), ...(o.setPieces || {}),
  };
  return {
    clubId: o.clubId, name: o.name, short: o.short, color: o.color, gender: o.gender, formationId: formation.id, lineup, bench,
    tactics: { ...DEFAULT_TACTICS, ...(o.tactics || {}) }, setPieces: sp,
    chemistry: o.chemistry ?? 55, morale: o.morale ?? 60, tactical: o.tactical ?? 55, staffBonus: o.staffBonus ?? 0, isBot: o.isBot, mode: o.mode ?? 'auto',
  };
}
export { ovrAt };
