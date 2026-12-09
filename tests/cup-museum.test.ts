import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as Cups from '../web-app/src/game/cups';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { TourneyService } from '../server/src/tourney';
import { ClanMuseum } from '../server/src/clanMuseum';
import { mkSave, playRounds, type Policy } from './simlib';
import { tierOf, badgeOf } from '../web-app/src/screens/cupMuseum';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const H = 3_600_000, T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + H;
describe('29/64 kupa müzesi (takım)', () => {
  it('lig şampiyonluğu müzeye yazılır (sezon, puan, kadro, sezon gol/asist); yeni sezon eski kaydı silmez; ikinci kez yazılmaz', () => {
    const s = mkSave('M-TR-1'); const lg = G.leagueOf(s.leagueId); playRounds(s, lg.teams * 2 - 2, pol);
    for (const r of Object.values(s.table)) { r.points = r.id === 'ME' ? 999 : 1; r.gd = r.id === 'ME' ? 99 : 0; r.gf = r.id === 'ME' ? 99 : 0; } for (const f of s.fixtures) if (f.home === 'ME') { f.hg = 3; f.ag = 0; } else if (f.away === 'ME') { f.hg = 0; f.ag = 3; }
    const season = s.season; const sum = G.endSeason(s); const rec = Cups.cupsOf(s).archive.find((a) => a.id === `league:${season}`)!; expect(rec).toMatchObject({ cup: 'league', place: 'champion', season, rank: 1 }); expect(rec.squad!.length).toBe(11); expect(rec.league!.pts).toBe(999);
    expect(rec.scorers!.reduce((a, x) => a + x.goals, 0)).toBeLessThanOrEqual(s.players.reduce((a, p) => a + p.stats.goals, 0)); const n = Cups.cupsOf(s).archive.length; Cups.recordLeague(s, true); expect(Cups.cupsOf(s).archive.length).toBe(n);
    G.startNextSeason(s, sum); expect(Cups.cupsOf(s).archive.find((a) => a.id === `league:${season}`)).toEqual(rec); expect(s.titles).toBeGreaterThanOrEqual(1);
    const g = Cups.cupsOf(s).statBase; expect(g).toBeTruthy(); expect(Cups.seasonScorers(s).every((x) => x.goals >= 0)).toBe(true);
  });
  it('rozet/yıldız gerçek sonuçtan: şampiyon=altın, finalist=gümüş, yarı finalist=bronz, diğeri yok; rozet kademeleri', () => {
    expect([tierOf('champion'), tierOf('final'), tierOf('semi'), tierOf('group')]).toEqual(['gold', 'silver', 'bronze', null]); expect([0, 1, 3, 5, 10].map(badgeOf)).toEqual(['—', 'Bronz yıldız', 'Gümüş yıldız', 'Altın yıldız', 'Efsane']);
  });
});
describe('29/64 klan müzesi (gerçek turnuva sonucu)', () => {
  it('biten 4 klanlık turnuvadan: sıra/madalya/final skoru/kadro; üye olmayan klan görmez; tekrar okuma değişmez', async () => {
    const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const tn = new TourneyService(svc, war, () => clock.t); const mus = new ClanMuseum(svc, st);
    const clans: { id: number; users: number[] }[] = []; for (let k = 0; k < 4; k++) { const users: number[] = []; for (let i = 0; i < 10; i++) users.push(((await st.createUser({ username: `m${k}u${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(users[0], `m${k}u0`, { name: `MK${k}`, tag: `M${k}K`, joinMode: 'open' }); for (let i = 1; i < 10; i++) await svc.join(users[i], `m${k}u${i}`, c.id); await (svc as any).post(await st.kvGet(`clan:${c.id}`), { dir: 'in', source: 'admin', amount: 20_000, actor: null, ref: 'seed', key: `seed:${c.id}` }); clans.push({ id: c.id, users }); }
    const t: any = await svc.createTournament({ kind: 'amateur', teamSize: 10, season: 's1', opensAt: T0 - 1, locksAt: T0 + H }, 'admin'); for (const c of clans) await svc.register(c.users[0], t.id, c.users);
    clock.t += H + 1; await svc.autoLock(clock.t); let g = 0; while ((await svc.tournament(t.id)).status !== 'done' && g++ < 60) { await tn.advance(); clock.t += H + 1; }
    const run = (await svc.tournament(t.id)).run; const champ = clans.find((c) => c.id === run.ranking[0])!, second = clans.find((c) => c.id === run.ranking[1])!;
    const v: any = await mus.view(champ.users[2]); expect(v.scope).toBe('clan'); expect(v.trophies.length).toBe(1); expect(v.trophies[0]).toMatchObject({ rank: 1, medal: 'gold' }); expect(v.trophies[0].final.opp).toBeTruthy(); expect(v.trophies[0].final.score).toMatch(/^\d+–\d+$/); expect(v.trophies[0].roster.length).toBeGreaterThan(0); expect(v.totals).toMatchObject({ gold: 1, silver: 0 }); expect(v.stars).toBe(1);
    const v2: any = await mus.view(second.users[0]); expect(v2.trophies[0]).toMatchObject({ rank: 2, medal: 'silver' }); expect(await mus.view(champ.users[2])).toEqual(v); expect(await mus.view(999_999)).toEqual({ error: 'no_clan' });
  }, 120_000);
});
