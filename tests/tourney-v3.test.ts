import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { TourneyService } from '../server/src/tourney';

const H = 3_600_000, DAY = 24 * H;
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + H;
async function world(n: number, size: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const tn = new TourneyService(svc, war, () => clock.t);
  svc.setEligibility(async (cid, tour) => S.qualification(tour.kind, (await war.leagueOf(cid)).tier, ((await st.kvGet(`qual:${cid}`)) as string[] | undefined) || []));
  const clans: { id: number; users: number[] }[] = [];
  for (let k = 0; k < n; k++) {
    const users: number[] = []; for (let i = 0; i < size; i++) users.push(((await st.createUser({ username: `v${k}u${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(users[0], `v${k}u0`, { name: `VK${k}`, tag: `V${k}K`, joinMode: 'open' }); for (let i = 1; i < size; i++) await svc.join(users[i], `v${k}u${i}`, c.id);
    await (svc as any).post(await st.kvGet(`clan:${c.id}`), { dir: 'in', source: 'admin', amount: 100_000, actor: null, ref: 'seed', key: `seed:${c.id}` }); clans.push({ id: c.id, users });
  }
  return { st, svc, war, tn, clock, clans };
}
const bal = async (st: MemoryStore, id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
describe('12/64 klan turnuvaları', () => {
  it('sportif hak yoksa ücret alınmaz ve kayıt oluşmaz; hak varsa (lig kademesi) kayıt olur ve ücret bir kez düşer; uygunluk uçu nedeni söyler', async () => {
    const w = await world(1, 10); const c = w.clans[0]; const t: any = await w.svc.createTournament({ kind: 'rising', teamSize: 10, season: 's', opensAt: T0 - 1, locksAt: T0 + H }, 'a'); const before = await bal(w.st, c.id);
    expect(await w.svc.register(c.users[0], t.id, c.users)).toMatchObject({ error: 'not_qualified', need: 1, tier: 0 }); expect(await bal(w.st, c.id)).toBe(before); expect(Object.keys((await w.svc.tournament(t.id)).regs).length).toBe(0);
    expect(await w.svc.eligibility(c.users[0], t.id)).toMatchObject({ ok: false, needTier: 1, tier: 0, viaSeason: false });
    await w.st.kvPut(`warclan:${c.id}`, { ...(await w.war.leagueOf(c.id)), tier: 1 }); expect(await w.svc.register(c.users[0], t.id, c.users)).toMatchObject({ ok: true, fee: 10_000 }); expect(await bal(w.st, c.id)).toBe(before - 10_000 + 750); // +750 resmi katılım görevi
    expect(await w.svc.register(c.users[0], t.id, c.users)).toMatchObject({ error: 'already_registered' }); expect(await bal(w.st, c.id)).toBe(before - 10_000 + 750); // +750 resmi katılım görevi
  });
  it('ücretler ilan anında dondurulur (5k/10k/15k/30k/50k/75k) ve sezon 30 gerçek gündür; ilan sonrası ayar değişse de turnuva ücreti değişmez', async () => {
    const w = await world(1, 10); const fees: number[] = []; for (const k of S.TOURNAMENT_ORDER) { const t: any = await w.svc.createTournament({ kind: k, teamSize: 10, season: 's', opensAt: T0, locksAt: T0 + H }, 'a'); fees.push(t.fee); expect(t.seasonEndsAt).toBe(T0 + 30 * DAY); }
    expect(fees).toEqual([5000, 10000, 15000, 30000, 50000, 75000]); const t0: any = await w.svc.createTournament({ kind: 'amateur', teamSize: 5, season: 's', opensAt: T0, locksAt: T0 + H }, 'a'); await w.svc.setCfg({ fees: { amateur: 99_999 } } as any, 'a'); expect((await w.svc.tournament(t0.id)).fee).toBe(5000);
  });
  it('5v5 turnuva gerçek maçlarla baştan sona biter: grup/eleme, ilk 10 ödül bir kez, ikinci dağıtım yok; ilk 3 bir üst kademe hakkı kazanır', async () => {
    const w = await world(4, 5); const t: any = await w.svc.createTournament({ kind: 'amateur', teamSize: 5, season: 's', opensAt: T0 - 1, locksAt: T0 + H }, 'a'); for (const c of w.clans) expect(await w.svc.register(c.users[0], t.id, c.users)).toMatchObject({ ok: true });
    w.clock.t += H + 1; await w.svc.autoLock(w.clock.t); let g = 0; while ((await w.svc.tournament(t.id)).status !== 'done' && g++ < 80) { await w.tn.advance(); w.clock.t += H + 1; }
    const done = await w.svc.tournament(t.id); expect(done.status).toBe('done'); expect(done.run.ranking.length).toBe(4); expect(done.run.rounds.some((r: any) => r.results.length > 0)).toBe(true);
    const champ = done.run.ranking[0]; const paid = (await w.st.kvGet(`clan:${champ}`)).balance; await w.tn.advance(); expect((await w.st.kvGet(`clan:${champ}`)).balance).toBe(paid); // ödül tekrar dağıtılmaz
    for (const id of done.run.ranking.slice(0, S.QUALIFY_TOP)) expect(await w.st.kvGet(`qual:${id}`)).toContain('rising'); expect(await w.st.kvGet(`qual:${done.run.ranking[3]}`)).toBeUndefined();
    const t2: any = await w.svc.createTournament({ kind: 'rising', teamSize: 5, season: 's2', opensAt: w.clock.t - 1, locksAt: w.clock.t + H }, 'a'); const cu = w.clans.find((c) => c.id === champ)!; expect(await w.svc.register(cu.users[0], t2.id, cu.users)).toMatchObject({ ok: true });
    const last = w.clans.find((c) => c.id === done.run.ranking[3])!; expect(await w.svc.register(last.users[0], t2.id, last.users)).toMatchObject({ error: 'not_qualified' });
  });
  it('yetersiz katılım: tek klan kayıtlıysa turnuva iptal edilir ve ücret tam iade, bir kez', async () => {
    const w = await world(1, 5); const c = w.clans[0]; const t: any = await w.svc.createTournament({ kind: 'amateur', teamSize: 5, season: 's', opensAt: T0 - 1, locksAt: T0 + H }, 'a'); const before = await bal(w.st, c.id); await w.svc.register(c.users[0], t.id, c.users); expect(await bal(w.st, c.id)).toBe(before - 5000);
    w.clock.t += H + 1; await w.svc.autoLock(w.clock.t); await w.tn.advance(); expect(await bal(w.st, c.id)).toBe(before); await w.tn.advance(); expect(await bal(w.st, c.id)).toBe(before); expect((await w.svc.tournament(t.id)).status).toBe('done');
  });
});
