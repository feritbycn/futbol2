import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank } from '../server/src/globalRank';
import { RankFx } from '../server/src/rankFx';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const WEEK = 7 * 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS;
describe('V4.3.165 Geçen Hafta sekmesi ve hesaplama penceresi', () => {
  it('geçen hafta arşivden: kesinleşir, yeni hafta puanlarından etkilenmez; kendi klanın sırası/puanı; hesaplama penceresinde boş + bekle', async () => {
    const st = new MemoryStore() as any; const clock = { t: T0 + 3 * 3600_000 }; const now = () => clock.t; const svc = new ClanService(st, now); const contrib = new ClanContrib(st, svc, now); const gr = new GlobalRank(st, svc, contrib, { seats: async () => 5 }, now, 0);
    const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false })).id as number; const a = await mk('la'), b = await mk('lb');
    const ca: any = await svc.createClan(a, 'la', { name: 'Birinci', tag: 'BRN', joinMode: 'open' }); const cb: any = await svc.createClan(b, 'lb', { name: 'Ikinci', tag: 'IKN', joinMode: 'open' });
    for (let i = 0; i < 5; i++) await contrib.win(a, `a${i}`); for (let i = 0; i < 2; i++) await contrib.win(b, `b${i}`);
    { const wk0 = S.weekKey(clock.t); await st.kvPut(`warwk:${ca.id}:${wk0}`, { pts: 9, played: 2 }); await st.kvPut(`warall:${ca.id}`, { pts: 9, played: 2 }); await st.kvPut(`warwk:${cb.id}:${wk0}`, { pts: 3, played: 1 }); await st.kvPut(`warall:${cb.id}`, { pts: 3, played: 1 }); }
    clock.t = T0 + WEEK + 600_000; /* hafta döndü, 10 dk: hesaplanıyor */ expect(await gr.lastWeekView(a, 'clan')).toMatchObject({ calculating: true, rows: [] }); expect(await gr.board(a, { scope: 'clan', cat: 'sport', period: 'wk' })).toMatchObject({ calculating: true, rows: [] });
    clock.t = T0 + WEEK + 3 * 3600_000; const lw: any = await gr.lastWeekView(b, 'clan'); expect(lw.calculating).toBe(false); expect(lw.rows[0]).toMatchObject({ rank: 1, id: ca.id }); expect(lw.me).toMatchObject({ rank: 2, id: cb.id }); expect(lw.me.score).toBeGreaterThan(0);
    { const wk1 = S.weekKey(clock.t); await st.kvPut(`warwk:${cb.id}:${wk1}`, { pts: 90, played: 9 }); gr.invalidate(); } /* yeni hafta: b şimdi önde */ const lw2: any = await gr.lastWeekView(b, 'clan'); expect(lw2.rows.map((r: any) => [r.rank, r.id, r.score])).toEqual(lw.rows.map((r: any) => [r.rank, r.id, r.score]));
    const fx = new RankFx(st, gr, now, () => undefined, 0); const v = await fx.view(); expect(v.clan[ca.id]).toBe(1); expect(v.clan[cb.id]).toBe(2);
  });
  it('arayüz: Bu Hafta varsayılan, Geçen Hafta sekmesi, üst panelde geçen hafta sırası; savaşta kulüp adı + güç + klan gücü + klan efekti', () => {
    const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).toContain("useState<'cur' | 'last'>('cur')"); for (const x of ['Bu Hafta', 'Geçen Hafta', 'Puanlar hesaplanıyor', '/api/rank/lastweek']) expect(g).toContain(x);
    const w = rd('web-app/src/screens/clanWars.tsx'); for (const x of ['Klan gücü', 'w.pw?.[mine2]', 'FxName kind="clan"']) expect(w).toContain(x); const sv = rd('server/src/war.ts'); expect(sv).toContain('clubName(u, fb)'); expect(sv).toContain('power: w.strengthA');
  });
});
