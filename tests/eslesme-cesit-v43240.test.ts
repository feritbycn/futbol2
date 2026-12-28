import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; const H = 3600_000;
const P = 55; /* yapay zekâ klanlarının güç aralığının (52–58) ortası */
async function world(real: number, sims: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); war.sims = { list: async () => Array.from({ length: sims }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 1 + (i % 4), members: 20 })) };
  const base = war.rating.bind(war); war.rating = async (u: number) => (u > 0 ? P : base(u)); const clans: { id: number; l: number }[] = [];
  for (let k = 0; k < real; k++) { const us: number[] = []; for (let i = 0; i < 5; i++) us.push(((await st.createUser({ username: `c${k}u${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], `c${k}u0`, { name: `Gerçek ${k}`, tag: `G${k}K`, joinMode: 'open' }); for (let i = 1; i < 5; i++) await svc.join(us[i], `c${k}u${i}`, c.id); clans.push({ id: c.id, l: us[0] }); }
  const find = async (k: number) => expect(((await war.findWars(clans[k].l)) as any).ok).toBe(true); const opp = async (k: number) => { const w = (await war.log.active(clans[k].id)).find((x) => x.status !== 'done'); return w ? (w.a === clans[k].id ? w.b : w.a) : null; };
  const end = async () => { clock.t += H + 1; await war.advance(); clock.t += 1000; await war.advance(); }; return { st, clock, svc, war, clans, find, opp, end };
}
describe('V4.3.240 eşleştirme: önce gerçek klan, sonra çeşitli yapay zekâ klanları', () => {
  it('iki gerçek klan aramadaysa seviye farkına ve aramadaki yapay zekâ klanlarına rağmen birbirleriyle hemen eşleşir', async () => {
    const w = await world(2, 12); const c = (await w.svc.getPublic(w.clans[1].id))!; c.centerLevel = 12; await w.svc.savePublic(c); w.clock.t += 60_000; for (let i = 0; i < 40; i++) { w.clock.t += 60_000; await w.war.autoTick({ enabled: true, minMin: 1, maxMin: 2, size: 5, perDay: 50, selectReal: false } as any); } await w.find(0); await w.find(1); await w.war.matchmake(); expect(await w.opp(0)).toBe(w.clans[1].id);
  });
  it('gerçek rakip yoksa bekleme süresi aynı: elle aramada boştaki yapay zekâ klanı 10 dk dolmadan gelmez, dolunca gelir', async () => {
    const w = await world(1, 12); await w.find(0); w.clock.t += 15_000; await w.war.matchmake(); expect(await w.opp(0)).toBeNull(); w.clock.t += 590_000; await w.war.matchmake(); expect((await w.opp(0))!).toBeLessThan(0);
  });
  it('24 savaşta aynı isimler dönmez', async () => {
    const w = await world(1, 20); const l: number[] = []; for (let i = 0; i < 24; i++) { await w.find(0); for (let k = 0; k < 60 && (await w.opp(0)) == null; k++) { w.clock.t += 20_000; await w.war.matchmake(); } l.push((await w.opp(0))!); await w.end(); } console.log('FARKLI', new Set(l).size, 'EN COK', Math.max(...[...new Set(l)].map((x) => l.filter((y) => y === x).length)), l.join(',')); expect(new Set(l).size).toBeGreaterThanOrEqual(12); for (let i = 1; i < l.length; i++) expect(l.slice(Math.max(0, i - 6), i)).not.toContain(l[i]);
  }, 120_000);
  it('yalnız iki gerçek klan varsa hep birbirleriyle oynamazlar; yapay zekâ kapalıysa yine de eşleşirler', async () => {
    const w = await world(2, 12); const l: number[] = []; for (let i = 0; i < 8; i++) { await w.find(0); await w.find(1); for (let k = 0; k < 60 && ((await w.opp(0)) == null || (await w.opp(1)) == null); k++) { w.clock.t += 20_000; await w.war.matchmake(); } l.push((await w.opp(0))!); await w.end(); } const r = l.map((x) => x > 0); expect(r[0]).toBe(true); expect(r.filter(Boolean).length).toBeGreaterThanOrEqual(2); expect(r.filter((x) => !x).length).toBeGreaterThanOrEqual(3);
    const y = await world(2, 0); for (let i = 0; i < 2; i++) { await y.find(0); await y.find(1); await y.war.matchmake(); expect(await y.opp(0)).toBe(y.clans[1].id); await y.end(); }
  }, 120_000);
});
