import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AutoWar } from '../server/src/autoWar';
const MIN = 60_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000;
const SIMS = Array.from({ length: 8 }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 2, members: 12 }));
const op = () => 'op' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
async function setup(members: number, pack = 'p5', diamonds = 500) {
  const store = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(store, () => clock.t); const war = new WarService(svc, store, () => clock.t); war.sims = { list: async () => SIMS.slice() };
  const aw = new AutoWar(store, svc as any, () => clock.t); war.paidHook = { active: () => aw.activeClans(), consume: (c, w) => aw.consume(c, w), rights: (c) => aw.rights(c), status: (c, k, e) => aw.setWhy(c, k, e) };
  const us: number[] = []; for (let i = 0; i < members; i++) us.push(((await store.createUser({ username: `ek${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'ek0', { name: 'Ekip Klan', tag: 'EKP', joinMode: 'open' }); for (const u of us.slice(1)) await svc.join(u, `ek${us.indexOf(u)}`, c.id);
  await store.kvPut(`prof:${us[0]}`, { uid: us[0], at: clock.t, diamonds }); await aw.buy(us[0], { packId: pack, opId: op(), renew: false, maxRenew: 0 });
  return { store, clock, svc, war, aw, us, c };
}
const queued = async (x: any) => (await x.war.wc(x.c.id)).queues || [];
describe('V4.3.198 Otomatik Savaş: ortak ekip kurma, bağımsız ekipler, hak rezervi, durum nedenleri', () => {
  it('ekip sayısı manuel kuralla aynı: 5→1, 8→1 (3 bekleyen), 10→2, 12→2', async () => {
    for (const [n, teams] of [[5, 1], [8, 1], [10, 2], [12, 2]] as const) { const x = await setup(n); await x.war.paidTick(); const q = await queued(x); expect(q.length, `n=${n}`).toBe(teams); expect(q.every((e: any) => e.paid && e.roster.length === 5)).toBe(true); const all = q.flatMap((e: any) => e.roster); expect(new Set(all).size).toBe(all.length); }
  }, 60_000);
  it('ekip sayısı kalan haklarla sınırlı; arama sırasında hak rezerve, düşüm savaş kurulunca bir kez; maç simülasyonu başlamaz', async () => {
    const x = await setup(12, 'p1', 100); await x.war.paidTick(); expect((await queued(x)).length).toBe(1); expect((await x.aw.state(x.c.id))!.left).toBe(1); // 2 ekip kurulabilirdi ama 1 hak var
    expect(await x.war.paidTick()).toHaveLength(0); expect((await queued(x)).length).toBe(1); // tekrar çağrı çift rezerv yapmaz
    let wid = ''; for (let i = 0; i < 40 && !wid; i++) { x.clock.t += MIN; await x.war.matchmake(); const a = await x.war.log.active(x.c.id); if (a.length) wid = a[0].id; }
    expect(wid).not.toBe(''); const w = (await x.war.getWar(wid))!; expect(w.matches.length).toBe(0); expect(w.status).not.toBe('done'); expect((await x.aw.state(x.c.id))!.left).toBe(0);
    await x.aw.consume(x.c.id, wid); expect((await x.aw.state(x.c.id))!.left).toBe(0); // çift düşüm yok
    expect(await x.war.paidTick()).toHaveLength(0); await x.aw.tick(); expect((await x.aw.whyOf(x.c.id))!.code).toBe('no_rights');
  }, 60_000);
  it('bir ekip savaştayken hazır ikinci ekip bağımsız arar; aynı üye iki ekipte olmaz', async () => {
    const x = await setup(12, 'p5'); await x.war.paidTick(); const q0 = await queued(x); expect(q0.length).toBe(2);
    let wid = ''; for (let i = 0; i < 40 && !wid; i++) { x.clock.t += MIN; await x.war.matchmake(); const a = await x.war.log.active(x.c.id); if (a.length) wid = a[0].id; }
    expect(wid).not.toBe(''); await x.war.paidTick(); const w = (await x.war.getWar(wid))!; const inWar = new Set(w.a === x.c.id ? w.rosterA : w.rosterB); const rest = await queued(x); for (const e of rest) for (const u of e.roster) expect(inWar.has(u)).toBe(false);
    expect((await x.aw.state(x.c.id))!.left).toBeLessThanOrEqual(4);
  }, 60_000);
  it('durum nedenleri: üye bekleniyor, rakip aranıyor, günlük limit, duraklatıldı — kullanıcıya ve yönetim loguna', async () => {
    const a = await setup(4); await a.war.paidTick(); expect((await a.aw.whyOf(a.c.id))!.code).toBe('waiting_members'); expect((await a.aw.view(a.us[0]) as any).why.text).toContain('Uygun üye bekleniyor');
    const b = await setup(5); await b.war.paidTick(); expect((await b.aw.whyOf(b.c.id))!.code).toBe('searching');
    const c = await setup(5); await c.store.kvPut('cfg:clan', { war: { perDay: 10 } }); const v = await c.war.wc(c.c.id); v.dayCount = 999; await c.store.kvPut(`warclan:${c.c.id}`, v); await c.war.paidTick(); const w = (await c.aw.whyOf(c.c.id))!; expect(w.code).toBe('daily_limit');
    await b.aw.setPaused(b.us[0], true); await b.aw.tick(); expect((await b.aw.whyOf(b.c.id))!.code).toBe('paused');
    const logs = await b.aw.logOf(b.c.id); expect(logs.some((l) => l.kind === 'status' && String(l.detail).includes('Rakip aranıyor'))).toBe(true); expect(logs.some((l) => l.kind === 'status' && String(l.detail).includes('duraklatıldı'))).toBe(true);
  }, 60_000);
});
