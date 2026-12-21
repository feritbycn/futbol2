import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank } from '../server/src/globalRank';
import { RankFx } from '../server/src/rankFx';
const WEEK = 7 * 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS; // pazartesi 00:00 İstanbul
describe('Aşama 8: sade haftalık sıralama', () => {
  it('hafta sınırı pazartesi 00:00 İstanbul; kapanış arşivler, tek sefer; yeni hafta sıfırdan; efekt canlı haftanın ilk üçü, hafta dönünce kalkar', async () => {
    const st = new MemoryStore() as any; const clock = { t: T0 + 3 * 3600_000 }; const now = () => clock.t; const svc = new ClanService(st, now); const contrib = new ClanContrib(st, svc, now); const gr = new GlobalRank(st, svc, contrib, { seats: async () => 5 }, now, 0);
    const mkU = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false })).id as number; const ids = [await mkU('wa'), await mkU('wb'), await mkU('wc'), await mkU('wd')];
    const c: any = await svc.createClan(ids[0], 'wa', { name: 'Haftalik', tag: 'HFT', joinMode: 'open' }); for (const i of [1, 2, 3]) await svc.join(ids[i], 'w' + i, c.id);
    const wins = async (u: number, n: number, tag: string) => { for (let i = 0; i < n; i++) await contrib.win(u, `${tag}${u}-${i}`); };
    await wins(ids[0], 5, 'a'); await wins(ids[1], 3, 'a'); await wins(ids[2], 2, 'a'); await wins(ids[3], 1, 'a');
    { const wk0 = (await import('@fi/shared')).weekKey(clock.t); await st.kvPut(`warwk:${c.id}:${wk0}`, { pts: 4, played: 1 }); await st.kvPut(`warall:${c.id}`, { pts: 4, played: 1 }); } const info = gr.weekInfo(); expect(info.endsAt).toBe(T0 + WEEK); expect(info.endsAt - info.serverNow).toBeGreaterThan(0);
    const cur: any = await gr.board(ids[0], { scope: 'user', cat: 'sport', period: 'wk' }); expect(cur.rows.map((r: any) => r.id)).toEqual(ids); expect(cur.rows[0].score).toBeGreaterThan(cur.rows[1].score);
    expect((await gr.lastWeek())!.users).toEqual([]); // tamamlanan hafta boş → efekt yok
    const fx = new RankFx(st, gr, now, () => undefined, 0); const v = await fx.view(); expect(v.user).toEqual({}); expect(v.clan).toEqual({}); /* V4.3.164: canlı haftanın ilk üçü efekt ALMAZ; yalnız tamamlanan haftanın şampiyonları */
    clock.t = T0 + WEEK + 5000; { const cw: any = await gr.board(ids[0], { scope: 'user', cat: 'sport', period: 'wk' }); expect(cw).toMatchObject({ calculating: true, total: 0, rows: [] }); expect(await gr.closeWeek()).toBeNull(); expect((await fx.view()).user).toEqual({}); /* puanlar hesaplanıyor: liste boş, arşiv bekler */ } clock.t = T0 + WEEK + 2 * 3600_000; // yeni hafta const closed = await gr.closeWeek(); expect(closed).toMatchObject({ users: 4, clans: 1 }); expect(await gr.closeWeek()).toBeNull();
    const v1 = await fx.view(); expect(v1.user).toEqual({ [ids[0]]: 1, [ids[1]]: 2, [ids[2]]: 3 }); expect(v1.user[ids[3]]).toBeUndefined(); expect(v1.clan[c.id]).toBe(1); // hafta tamamlandı: geçen haftanın şampiyonları efekt alır
    const fresh: any = await gr.board(ids[0], { scope: 'user', cat: 'sport', period: 'wk' }); expect(fresh.total).toBe(0); // yeni dönem sıfırdan
    const arch = await gr.lastWeek(); expect(arch!.users[0].score).toBeGreaterThan(0); expect(arch!.users.length).toBe(4); expect((await gr.weekHistory()).length).toBe(2);
    await wins(ids[3], 9, 'b'); const v2 = await fx.view(); expect(v2.user[ids[3]]).toBeUndefined(); expect(v2.user[ids[0]]).toBe(1); // yeni haftada anlık lider efekt almaz; geçen haftanın şampiyonu efekti korur
  });
});
