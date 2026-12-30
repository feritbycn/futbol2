import { Formation, FormationSlot, getFormation } from './formations';
import { ovrAt, canPlayAt } from './ratings';
import { Player, Position, posGroupOf } from './types-helpers';
import { clamp } from './rng';

export interface Assigned { player: Player; slot: FormationSlot; slotIndex: number }

/** V4.3.47: Aynı futbolcunun (kimlik) birden çok bağımsız kartı olabilir; ama aktif maç kadrosunda kimlik başına yalnız bir kart oynar. */
export function identityKey(c: any): string {
  if (c?.pid) return String(c.pid);
  const k = `${c?.name || ''}|${c?.nationality || ''}|${c?.gender || ''}|${c?.heightCm ?? ''}|${c?.foot || ''}`; let h = 2166136261;
  for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return 'P' + h.toString(36);
}
/** Kimlik başına tek kart: sırayı koruyarak tekrarları eler (ilk gelen kalır). */
export function uniqueByIdentity<T>(items: T[], get: (t: T) => any): T[] { const seen = new Set<string>(); return items.filter((t) => { const k = identityKey(get(t)); if (seen.has(k)) return false; seen.add(k); return true; }); }

/** Tek uygunluk kuralı: sakat, cezalı veya (V3.5) devam eden antrenmandaki oyuncu maça çıkamaz. */
export const isAvailable = (p: Player) => !p.injury && p.suspension <= 0 && !(p as any).trainBusy;

export function slotScore(p: Player, slotPos: Position): number {
  return ovrAt(p, slotPos) * (0.9 + 0.1 * (p.fitness / 100)) * (isAvailable(p) ? 1 : 0.4);
}

/** Otomatik en iyi kadro: açgözlü atama + ikili takas iyileştirmesi. Aynı oyuncu iki kez kullanılmaz. */
export function autoLineup(players: Player[], formation: Formation): Assigned[] {
  const slots = formation.slots.map((s, i) => ({ s, i }));
  const order = [...slots].sort((a, b) => (a.s.pos === 'GK' ? -1 : b.s.pos === 'GK' ? 1 : 0));
  const used = new Set<string>(); const ids = new Set<string>();
  const result: (Assigned | null)[] = new Array(slots.length).fill(null);
  for (const { s, i } of order) {
    let best: Player | null = null, bs = -1; const keeperIn = s.pos === 'GK' && players.some((p) => p.position === 'GK'); // kalede yalnız kaleci; havuzda hiç kaleci yoksa acil durum
    for (const p of players) {
      if (keeperIn && p.position !== 'GK') continue;
      if (used.has(p.id) || ids.has(identityKey(p))) continue;
      if (s.pos === 'GK' !== (p.position === 'GK') && p.position === 'GK') continue; // kaleci sahaya çıkmasın
      const sc = slotScore(p, s.pos);
      if (sc > bs) { bs = sc; best = p; }
    }
    if (best) { used.add(best.id); ids.add(identityKey(best)); result[i] = { player: best, slot: s, slotIndex: i }; }
  }
  // iyileştirme
  let improved = true, guard = 0;
  while (improved && guard++ < 6) {
    improved = false;
    for (let a = 0; a < result.length; a++) for (let b = a + 1; b < result.length; b++) {
      const A = result[a], B = result[b];
      if (!A || !B || A.slot.pos === 'GK' || B.slot.pos === 'GK') continue;
      const cur = slotScore(A.player, A.slot.pos) + slotScore(B.player, B.slot.pos);
      const swp = slotScore(B.player, A.slot.pos) + slotScore(A.player, B.slot.pos);
      if (swp > cur + 0.01) { result[a] = { ...A, player: B.player }; result[b] = { ...B, player: A.player }; improved = true; }
    }
    // yedekten daha iyi oyuncu var mı
    for (let a = 0; a < result.length; a++) {
      const A = result[a]; if (!A || A.slot.pos === 'GK') continue;
      for (const p of players) {
        if (used.has(p.id) || p.position === 'GK') continue; if (ids.has(identityKey(p))) continue;
        if (slotScore(p, A.slot.pos) > slotScore(A.player, A.slot.pos) + 0.01) { used.delete(A.player.id); ids.delete(identityKey(A.player)); used.add(p.id); ids.add(identityKey(p)); result[a] = { ...A, player: p }; improved = true; }
      }
    }
  }
  return result.filter(Boolean) as Assigned[];
}

/** Kaleci kuralını kadroya uygular (tek kaynak: istemci kaydı, maç kurulumu ve sunucu aynı işlevi kullanır). Kaleci sahada, saha oyuncusu kaledeyse yer değiştirir; kadroda yoksa
 *  havuzdaki uygun kaleci girer. Hiç kaleci yoksa kadro aynen kalır (zorunlu acil durum). Kurala uyan kadro AYNI dizi olarak döner. */
export function enforceKeeper(players: Player[], lineupIds: string[], slots: Pick<FormationSlot, 'pos'>[]): string[] {
  const by = new Map(players.map((p) => [p.id, p])); const gi = slots.findIndex((s) => s.pos === 'GK'); if (gi < 0 || lineupIds.length !== slots.length) return lineupIds;
  const legal = (id: string, i: number) => { const p = by.get(id); return !p || canPlayAt(p, slots[i].pos); }; if (lineupIds.every(legal)) return lineupIds;
  const ids = [...lineupIds]; const spare = () => { const keys = new Set(ids.map((x) => by.get(x)).filter(Boolean).map(identityKey)); return players.filter((p) => isAvailable(p) && !(p as any)._loanedOut && !ids.includes(p.id) && !keys.has(identityKey(p))); };
  const pick = (list: Player[], pos: Position) => list.filter((p) => canPlayAt(p, pos)).sort((a, b) => slotScore(b, pos) - slotScore(a, pos))[0];
  if (!legal(ids[gi], gi)) {
    const inXi = ids.map((id, i) => ({ p: by.get(id), i })).filter((x) => x.i !== gi && x.p?.position === 'GK').sort((a, b) => slotScore(b.p!, 'GK') - slotScore(a.p!, 'GK'))[0];
    if (inXi) [ids[gi], ids[inXi.i]] = [ids[inXi.i], ids[gi]]; else { const k = pick(spare(), 'GK'); if (k) ids[gi] = k.id; }
  }
  ids.forEach((id, i) => { if (i === gi || legal(id, i)) return; const q = pick(spare(), slots[i].pos); if (q) ids[i] = q.id; });
  return ids;
}

const GROUP_ORDER = { GK: 0, DEF: 1, MID: 2, ATT: 3 } as const;
/** Yedek kulübesi sırası: Kaleci → Defans → Orta saha → Forvet; grup içinde GEN yüksekten düşüğe. Mevki verilirse uygun (sağlam, cezasız, kurala uyan) yedekler etkin GEN'e göre önde. */
export function sortBench<T extends Player>(bench: T[], slot?: Position | null): T[] {
  const byGroup = (a: T, b: T) => GROUP_ORDER[posGroupOf(a.position)] - GROUP_ORDER[posGroupOf(b.position)] || b.ovr - a.ovr || a.id.localeCompare(b.id);
  if (!slot) return [...bench].sort(byGroup); const ok = (p: T) => (!canPlayAt(p, slot) ? 0 : isAvailable(p) ? 2 : 1);
  return [...bench].sort((a, b) => ok(b) - ok(a) || ovrAt(b, slot) - ovrAt(a, slot) || byGroup(a, b));
}
/** İlk 11'in saha üzerindeki etkin GEN ortalaması (0,1 hassasiyet). */
export const xiPower = (xi: { player: Player; pos: Position }[]): number => (xi.length ? round1(avg(xi.map((a) => ovrAt(a.player, a.pos)))) : 0);

export function autoBench(players: Player[], xi: Assigned[], size = 7): Player[] {
  const inXI = new Set(xi.map((a) => a.player.id));
  const xiKeys = new Set(xi.map((a) => identityKey(a.player)));
  const rest = uniqueByIdentity(players.filter((p) => !inXI.has(p.id) && !xiKeys.has(identityKey(p)) && isAvailable(p)).sort((a, b) => b.ovr - a.ovr), (p) => p); // aynı kimlikten yalnız en iyi kart yedeğe girer
  const out: Player[] = [];
  const gk = rest.filter((p) => p.position === 'GK').sort((a, b) => b.ovr - a.ovr)[0];
  if (gk) out.push(gk);
  const others = rest.filter((p) => p !== gk).sort((a, b) => b.ovr - a.ovr);
  // her grup için en az bir oyuncu
  for (const g of ['DEF', 'MID', 'ATT'] as const) {
    const c = others.find((p) => posGroupOf(p.position) === g && !out.includes(p));
    if (c) out.push(c);
  }
  for (const p of others) { if (out.length >= size) break; if (!out.includes(p)) out.push(p); }
  return out.slice(0, size);
}

export interface TeamStrength {
  base: number; // temel güç = ilk 11 ort. %85 + yedek ort. %15
  effective: number; // maç günü etkin güç (sınırlı değişim)
  attack: number; midfield: number; defense: number; keeper: number;
  total: number; // toplam kadro gücü
  avgFit: number; stars: number;
}
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function teamStrength(xi: Assigned[], bench: Player[], opts: { chemistry?: number; morale?: number; tactical?: number; squad?: Player[]; cap?: number } = {}): TeamStrength {
  const cap = opts.cap ?? 99;
  const xiOvr = xi.map((a) => ovrAt(a.player, a.slot.pos));
  const base = clamp(0.85 * avg(xiOvr) + 0.15 * avg(bench.map((p) => p.ovr).concat(bench.length ? [] : [avg(xiOvr) - 8])), 1, cap);
  const grp = (f: (pos: Position) => number) => {
    let s = 0, w = 0;
    xi.forEach((a, i) => { const k = f(a.slot.pos); s += xiOvr[i] * k; w += k; });
    return w ? s / w : 0;
  };
  const attack = grp((p) => (['ST', 'CF', 'LW', 'RW'].includes(p) ? 1 : ['CAM', 'LM', 'RM'].includes(p) ? 0.5 : 0));
  const midfield = grp((p) => (['CM', 'CDM', 'CAM', 'LM', 'RM'].includes(p) ? 1 : ['LWB', 'RWB'].includes(p) ? 0.3 : 0));
  const defense = grp((p) => (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p) ? 1 : p === 'CDM' ? 0.5 : 0));
  const keeper = grp((p) => (p === 'GK' ? 1 : 0));
  const chem = opts.chemistry ?? 60, mor = opts.morale ?? 60, tac = opts.tactical ?? 60;
  const avgFit = avg(xi.map((a) => a.player.fitness));
  // Etkin güç: kondisyon, kimya, taktik ve moral ile sınırlı (±%4) değişir
  const mod = ((chem - 50) / 50) * 0.018 + ((tac - 50) / 50) * 0.01 + ((mor - 50) / 50) * 0.01 + ((avgFit - 80) / 80) * 0.02;
  const effective = clamp(base * (1 + clamp(mod, -0.04, 0.04)), 1, cap);
  const total = Math.round((opts.squad ?? [...xi.map((a) => a.player), ...bench]).reduce((s, p) => s + p.ovr, 0) * 1);
  return { base: round1(base), effective: round1(effective), attack: round1(attack), midfield: round1(midfield), defense: round1(defense), keeper: round1(keeper), total, avgFit: round1(avgFit), stars: teamStars(base) };
}
const round1 = (v: number) => Math.round(v * 10) / 10;
export const teamStars = (base: number) => clamp(Math.round((base - 40) / 10 * 2) / 2, 0.5, 5);

export { getFormation };
