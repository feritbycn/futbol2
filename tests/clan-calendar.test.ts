import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { ClanCalendar } from '../server/src/clanCal';
import { createApp } from '../server/src/app';

const H = 3600_000, DAY = 24 * H;
const T0 = Date.UTC(2026, 11, 9, 9, 0, 0); // 9 Aralık 2026 12:00 TSİ
async function setup() {
  const st = new MemoryStore(); const clock = { t: T0 }; const now = () => clock.t; const svc = new ClanService(st, now); const war = new WarService(svc, st, now); const cal = new ClanCalendar(svc, war, now);
  const mk = async (n: string) => ((await st.createUser({ username: n, passHash: 'x', guest: false })) as any).id as number;
  const [u1, u2, u3, lone] = [await mk('a1'), await mk('b1'), await mk('c1'), await mk('lone')];
  const c1: any = await svc.createClan(u1, 'a1', { name: 'Alfa', tag: 'ALF', joinMode: 'open' }), c2: any = await svc.createClan(u2, 'b1', { name: 'Beta', tag: 'BET', joinMode: 'open' }), c3: any = await svc.createClan(u3, 'c1', { name: 'Gama', tag: 'GAM', joinMode: 'open' });
  await st.kvPut('war:w1', { id: 'w1', size: 10, a: c1.id, b: c2.id, rosterA: [], rosterB: [], strengthA: 60, strengthB: 60, status: 'scheduled', createdAt: T0, lockAt: T0 + 1 * H, startAt: T0 + 2 * H, matches: [] });
  const kinds = Object.keys(S.TOURNAMENT_NAMES); const tour: any = await svc.createTournament({ kind: kinds[0] as any, teamSize: 10, season: '2026', opensAt: T0 - H, locksAt: T0 + 30 * H }, 'admin'); expect(tour.id).toBeTruthy();
  return { st, svc, war, cal, clock, u1, u2, u3, lone, c1, c2, c3, tourId: tour.id as string };
}
describe('7/64 klan takvimi', () => {
  it('olaylar gerçek kayıtlardan ve UTC zamanlı: savaş + kadro kilidi, turnuva açılış/kapanış/kura, İstanbul 00:00 görev yenileme, haftalık kapanış; sıralı', async () => {
    const { cal, u1 } = await setup(); const r: any = await cal.events(u1, T0 - 2 * H, T0 + 8 * DAY); expect(r.tz).toBe('Europe/Istanbul'); const e = r.events as any[];
    const w = e.find((x) => x.kind === 'war'); expect(w.ts).toBe(T0 + 2 * H); expect(w.title.args).toMatchObject({ size: 10, opp: 'Beta' }); expect(e.find((x) => x.kind === 'war_lock').ts).toBe(T0 + H);
    expect(e.find((x) => x.kind === 'tour_open').ts).toBe(T0 - H); const close = e.find((x) => x.kind === 'tour_close'); expect(close.ts).toBe(T0 + 30 * H); expect(e.find((x) => x.kind === 'tour_draw').ts).toBe(close.ts);
    const resets = e.filter((x) => x.kind === 'task_reset'); expect(resets.length).toBeGreaterThanOrEqual(8); for (const x of resets) expect((x.ts + S.TZ_OFFSET_MS) % DAY).toBe(0); // her biri İstanbul 00:00
    const wk = e.filter((x) => x.kind === 'week_close'); expect(wk.length).toBeGreaterThanOrEqual(1); for (const x of wk) expect(new Date(x.ts + S.TZ_OFFSET_MS).getUTCDay()).toBe(1); // Pazartesi 00:00 TSİ
    for (let i = 1; i < e.length; i++) expect(e[i].ts).toBeGreaterThanOrEqual(e[i - 1].ts);
  });
  it('başka klanın savaşı görünmez; klansız kullanıcı takvim alamaz; aralık sınırı (62 gün) ve geçersiz aralık reddedilir', async () => {
    const { cal, u3, lone, u1 } = await setup(); const r3: any = await cal.events(u3, T0 - 2 * H, T0 + 3 * DAY); expect(r3.events.some((x: any) => x.kind === 'war')).toBe(false);
    expect(await cal.events(lone, T0, T0 + DAY)).toEqual({ error: 'no_clan' }); expect(await cal.events(u1, T0, T0 + 63 * DAY)).toEqual({ error: 'invalid_range' }); expect(await cal.events(u1, T0 + DAY, T0)).toEqual({ error: 'invalid_range' });
  });
  it('sunucu saati ilerleyince canlı işareti değişir ama zamanlar sabit kalır; kayıtlı turnuva turları nextAt+roundMs ile listelenir', async () => {
    const { cal, clock, u1, st, tourId } = await setup(); const a: any = await cal.events(u1, T0 - 2 * H, T0 + 2 * DAY); const wa = a.events.find((x: any) => x.kind === 'war'); expect(wa.live).toBe(false);
    clock.t = T0 + 3 * H; const b: any = await cal.events(u1, T0 - 2 * H, T0 + 2 * DAY); const wb = b.events.find((x: any) => x.kind === 'war'); expect(wb.ts).toBe(wa.ts); expect(wb.live).toBe(true);
    const t: any = await st.kvGet(`tour:${tourId}`); t.status = 'locked'; t.run = { phase: 'groups', entrants: [], draw: null, rounds: [{ name: 'G1', kind: 'group', fixtures: [], results: [] }, { name: 'G2', kind: 'group', fixtures: [], results: [] }], idx: 0, nextAt: T0 + 5 * H, bracket: [], eliminated: [], ranking: [], tables: {} }; t.regs = { ...(t.regs || {}), [(await st.kvGet('userclan:' + u1))]: { clanId: await st.kvGet('userclan:' + u1) } }; await st.kvPut(`tour:${tourId}`, t);
    const c: any = await cal.events(u1, T0, T0 + 2 * DAY); const rounds = c.events.filter((x: any) => x.kind === 'tour_round'); expect(rounds.map((x: any) => x.ts)).toEqual([T0 + 5 * H, T0 + 6 * H]); expect(rounds[0].title.args.round).toBe('G1');
  });
  it('HTTP: istemci saati/tz/now parametreleri yok sayılır (telefon saati değişse sonuç aynı); oturumsuz 401', async () => {
    const st = new MemoryStore(); const app = createApp(st, { jwtSecret: 's', adminToken: 'a', now: () => T0 }); await new Promise<void>((r) => app.server.listen(0, r)); const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const reg = await (await fetch(base + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Takvim1', password: 'secret1' }) })).json(); const me = await (await fetch(base + '/api/me', { headers: { authorization: `Bearer ${reg.token}` } })).json();
    await app.clans.createClan(me.id, 'Takvim1', { name: 'Takvim Klan', tag: 'TKV', joinMode: 'open' }); const q = `from=${encodeURIComponent(new Date(T0).toISOString())}&to=${encodeURIComponent(new Date(T0 + 3 * DAY).toISOString())}`;
    const h = { authorization: `Bearer ${reg.token}` }; const a = await (await fetch(`${base}/api/clan/calendar?${q}`, { headers: h })).json(); const b = await (await fetch(`${base}/api/clan/calendar?${q}&now=1&tz=America/New_York`, { headers: { ...h, 'x-client-time': '1999-01-01', date: 'Mon, 01 Jan 1990 00:00:00 GMT' } })).json();
    expect(b).toEqual(a); expect(a.now).toBe(T0); expect(a.events.filter((x: any) => x.kind === 'task_reset').length).toBeGreaterThanOrEqual(3);
    expect((await fetch(`${base}/api/clan/calendar?${q}`)).status).toBe(401); expect((await fetch(`${base}/api/clan/calendar?from=x&to=y`, { headers: h })).status).toBe(400); app.stop(); app.server.close();
  });
});
