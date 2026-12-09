// 29/64 klan kupa müzesi: gerçek biten turnuva kayıtlarından (sıralama/final/kadro/katılım). Yeni sezon eski başarıyı silmez (kayıtlar turnuvada kalıcıdır);
// kişisel kupalar istemci müzesinde ayrı tutulur.
import type { Store } from './store';
import { ClanService } from './clan';

type Err = { error: string };
const MEDAL = ['gold', 'silver', 'bronze'] as const;
export class ClanMuseum {
  constructor(private clans: ClanService, private store: Store) {}
  async view(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const out: any[] = [];
    for (const t of await this.clans.listTournaments()) {
      const run = t.run; if (!run || run.phase !== 'done' || !Array.isArray(run.ranking)) continue; const rank = run.ranking.indexOf(c.id) + 1; if (rank < 1) continue;
      const reg = t.regs?.[c.id]; const fin = run.rounds.find((r: any) => r.name === 'F')?.results?.[0]; const myFinal = fin && (fin.a === c.id || fin.b === c.id) ? fin : null; const opp = myFinal ? run.entrants.find((e: any) => e.id === (myFinal.a === c.id ? myFinal.b : myFinal.a))?.name : undefined;
      const names = (reg ? Object.keys(reg.played || {}).length ? Object.keys(reg.played) : (reg.roster || []).map(String) : []).map((k: string) => c.members[Number(k)]?.name).filter(Boolean);
      const last = run.rounds.filter((r: any) => r.at).map((r: any) => r.at as number); out.push({ tourId: t.id, name: t.name, kind: t.kind, season: t.season, rank, medal: MEDAL[rank - 1] || null, final: myFinal ? { opp, score: `${myFinal.a === c.id ? myFinal.ga : myFinal.gb}–${myFinal.a === c.id ? myFinal.gb : myFinal.ga}`, pens: myFinal.pa || myFinal.pb ? `${myFinal.a === c.id ? myFinal.pa : myFinal.pb}–${myFinal.a === c.id ? myFinal.pb : myFinal.pa}` : null } : null, roster: names, at: last.length ? Math.max(...last) : t.locksAt || 0 });
    }
    out.sort((a, b) => b.at - a.at); const gold = out.filter((x) => x.medal === 'gold').length, silver = out.filter((x) => x.medal === 'silver').length, bronze = out.filter((x) => x.medal === 'bronze').length;
    return { clan: { id: c.id, name: c.name }, trophies: out, totals: { gold, silver, bronze, entries: out.length }, stars: Math.min(5, gold), scope: 'clan' };
  }
}
