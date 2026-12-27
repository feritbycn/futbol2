import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank, CALC_MS } from '../server/src/globalRank';
import { RankFx } from '../server/src/rankFx';
const WEEK = 7 * 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS;
describe('V4.3.231 hesaplama sürerken Geçen Hafta', () => {
  it('önceki haftanın sonucu görünür; süre bitince yeni sonuç gelir; isim efektleri de aynı', async () => {
    const st = new MemoryStore() as any; const clock = { t: T0 + 3600_000 }; const now = () => clock.t; const svc = new ClanService(st, now), contrib = new ClanContrib(st, svc, now), gr = new GlobalRank(st, svc, contrib, { seats: async () => 5 }, now, 0), fx = new RankFx(st, gr, now, () => undefined, 0);
    const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false })).id as number; const a = await mk('ha'), b = await mk('hb');
    const ca: any = await svc.createClan(a, 'ha', { name: 'Birinci', tag: 'BRN', joinMode: 'open' }), cb: any = await svc.createClan(b, 'hb', { name: 'Ikinci', tag: 'IKN', joinMode: 'open' });
    const pts = async (x: number, y: number) => { const w = S.weekKey(clock.t); await st.kvPut(`warwk:${ca.id}:${w}`, { pts: x, played: 3 }); await st.kvPut(`warwk:${cb.id}:${w}`, { pts: y, played: 3 }); await st.kvPut(`warall:${ca.id}`, { pts: 100, played: 6 }); await st.kvPut(`warall:${cb.id}`, { pts: 100, played: 6 }); gr.invalidate(); }; await contrib.win(a, 'a1'); await contrib.win(b, 'b1');
    await pts(90, 10); clock.t = T0 + WEEK + 60_000; const ilk: any = await gr.lastWeekView(a, 'clan'); expect(ilk).toMatchObject({ rows: [], pending: true });
    clock.t = T0 + WEEK + CALC_MS + 1; const h1: any = await gr.lastWeekView(a, 'clan'); expect(h1.rows[0].id).toBe(ca.id); expect(h1.pending).toBeUndefined();
    await contrib.win(a, 'a2'); await contrib.win(b, 'b2'); await pts(10, 90);
    clock.t = T0 + 2 * WEEK + 105_000; gr.invalidate(); const sur: any = await gr.lastWeekView(a, 'clan'); expect(sur).toMatchObject({ week: h1.week, closedAt: h1.closedAt, pending: true, me: { rank: 1 } }); expect(sur.rows).toEqual(h1.rows); expect((await fx.view()).clan[ca.id]).toBe(1);
    expect((await gr.lastWeek())!.week).toBe(h1.week + 1); /* arşiv ve ödül zamanı değişmedi */
    clock.t = T0 + 2 * WEEK + CALC_MS; const h2: any = await gr.lastWeekView(a, 'clan'); expect(h2).toMatchObject({ week: h1.week + 1, me: { rank: 2 } }); expect(h2.rows[0].id).toBe(cb.id); expect((await fx.view()).clan[cb.id]).toBe(1);
  });
  it('parıltı logo biçimine maskelenir', () => { const c = readFileSync('web-app/src/ui/CalcArt.tsx', 'utf8'), s = readFileSync('web-app/src/styles.css', 'utf8'); expect(c).toContain('WebkitMaskImage: mask'); expect(s).not.toContain('.calc-logo::after'); });
});
