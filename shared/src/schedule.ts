import { Rng } from './rng';

export interface Fixture { round: number; home: string; away: string; played: boolean; hg?: number; ag?: number; id: string }

/** Çift devreli lig fikstürü (daire yöntemi). */
export function roundRobin(teamIds: string[], rng?: Rng): Fixture[] {
  const ids = [...teamIds];
  if (rng) rng.shuffle(ids);
  if (ids.length % 2) ids.push('__bye__');
  const n = ids.length, rounds = n - 1, half = n / 2;
  const first: Fixture[] = [];
  const arr = [...ids];
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < half; i++) {
      let h = arr[i], a = arr[n - 1 - i];
      if (h === '__bye__' || a === '__bye__') continue;
      // Berger: sabit takım (i=0) tur boyu dönüşümlü; diğer çiftlerde ev sahibi dönüşümlü → art arda iç/dış saha en aza iner (takım başına ~1 kırılma)
      if (i === 0 ? r % 2 === 1 : r % 2 === 0) [h, a] = [a, h];
      first.push({ round: r + 1, home: h, away: a, played: false, id: `r${r + 1}_${h}_${a}` });
    }
    arr.splice(1, 0, arr.pop() as string);
  }
  const second = first.map((f) => ({ round: f.round + rounds, home: f.away, away: f.home, played: false, id: `r${f.round + rounds}_${f.away}_${f.home}` }));
  return [...first, ...second];
}

export interface Row {
  id: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; gd: number; points: number; form: ('W' | 'D' | 'L')[]; fairplay: number;
}
export function emptyRow(id: string): Row { return { id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0, form: [], fairplay: 0 }; }

export function applyResult(table: Record<string, Row>, home: string, away: string, hg: number, ag: number, cards?: { home: number; away: number }) {
  const h = (table[home] ||= emptyRow(home)), a = (table[away] ||= emptyRow(away));
  h.played++; a.played++;
  h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
  h.gd = h.gf - h.ga; a.gd = a.gf - a.ga;
  if (hg > ag) { h.won++; a.lost++; h.points += 3; h.form.push('W'); a.form.push('L'); }
  else if (hg < ag) { a.won++; h.lost++; a.points += 3; a.form.push('W'); h.form.push('L'); }
  else { h.drawn++; a.drawn++; h.points++; a.points++; h.form.push('D'); a.form.push('D'); }
  h.form = h.form.slice(-5); a.form = a.form.slice(-5);
  if (cards) { h.fairplay += cards.home; a.fairplay += cards.away; }
}

/** Puan eşitliği: averaj → atılan gol → ikili averaj → fair play (az kart iyi) */
export function sortTable(rows: Row[], fixtures: Fixture[] = []): Row[] {
  const h2h = (a: string, b: string) => {
    let pa = 0, pb = 0, ga = 0, gb = 0;
    for (const f of fixtures) {
      if (!f.played || f.hg == null || f.ag == null) continue;
      if (f.home === a && f.away === b) { ga += f.hg; gb += f.ag; if (f.hg > f.ag) pa += 3; else if (f.hg < f.ag) pb += 3; else { pa++; pb++; } }
      if (f.home === b && f.away === a) { gb += f.hg; ga += f.ag; if (f.hg > f.ag) pb += 3; else if (f.hg < f.ag) pa += 3; else { pa++; pb++; } }
    }
    return pa !== pb ? pb - pa : gb - ga;
  };
  return [...rows].sort((x, y) =>
    y.points - x.points || y.gd - x.gd || y.gf - x.gf || (rows.length === 2 ? 0 : h2h(x.id, y.id)) || x.fairplay - y.fairplay || x.id.localeCompare(y.id));
}

export function promotionRelegation(count: number, tierIndex: number, tiers: number, up = 3, down = 3) {
  const canUp = tierIndex > 0, canDown = tierIndex < tiers - 1;
  return { up: canUp ? up : 0, down: canDown ? down : 0, count };
}
