import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as C from '../web-app/src/game/club';
import * as E from '../web-app/src/game/emergency';
import * as WR from '../web-app/src/game/wageReq';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank, USER_CATS } from '../server/src/globalRank';
import { buildPhase } from '../web-app/src/game/stadium';
import * as Sfx from '../web-app/src/ui/sfx';

describe('37-38 haber arşivi ve acil yönetim', () => {
  it('haberler 150 sınırında kaybolmaz (1000), okundu durumu korunur, dedup sürer, tümünü okundu işaretle', () => {
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); for (let i = 0; i < 400; i++) S.pushNews(e, { tone: 'neu', icon: 'bell', key: 'news.test', p: { i } }, 1, i, false);
    expect(e.news.length).toBeGreaterThanOrEqual(400); expect(S.pushNews(e, { tone: 'neu', icon: 'bell', key: 'news.once', ev: 'x' }, 1, 1)).toBe(true); expect(S.pushNews(e, { tone: 'neu', icon: 'bell', key: 'news.once', ev: 'x' }, 1, 1)).toBe(false);
    const un = S.newsUnread(e); expect(un).toBe(e.news.length); expect(S.markNewsRead(e, [e.news[0].id])).toBe(1); expect(S.newsUnread(e)).toBe(un - 1); expect(S.markNewsRead(e, [e.news[0].id])).toBe(0); S.markNewsRead(e); expect(S.newsUnread(e)).toBe(0);
    const copy = structuredClone(s); expect(S.newsUnread(C.ensureEco(copy))).toBe(0); for (let i = 0; i < 1200; i++) S.pushNews(e, { tone: 'neu', icon: 'bell', key: 'news.t2', p: { i } }, 2, i, false); expect(e.news.length).toBe(S.NEWS_MAX);
  });
  it('okunmamış haber bildirimi çıkar', () => { const s = mkSave('M-TR-4'); const e = C.ensureEco(s); S.pushNews(e, { tone: 'neu', icon: 'bell', key: 'news.test' }, 1, 1, false); expect(G.notifications(s).some((n) => n.key === 'notif.newsUnread')).toBe(true); S.markNewsRead(e); expect(G.notifications(s).some((n) => n.key === 'notif.newsUnread')).toBe(false); });
  it('acil merkez: yalnız işlem gerekenler, filtre, son tarih ve otomatik ekip notu', () => {
    const s = mkSave('M-TR-4'); const p = s.players.find((x) => s.lineupIds.includes(x.id))!; p.injury = { type: 'muscle', matchesLeft: 3 } as any; const q = s.players[2]; q.stats = { ...q.stats, apps: 12, goals: 15, assists: 2, ratingSum: 90 } as any; q.contract.salary = 30; WR.scan(s);
    const all = E.items(s); expect(all.some((i) => i.kind === 'injury')).toBe(true); expect(all.some((i) => i.kind === 'wage' && i.auto)).toBe(true); expect(E.filterBy(all, 'injury').every((i) => i.kind === 'injury')).toBe(true);
    s.money = -100; expect(E.items(s).some((i) => i.kind === 'budget')).toBe(true); const due = E.items(s).filter((i) => i.due != null).map((i) => i.due!); expect(due).toEqual([...due].sort((a, b) => a - b));
  });
  it('destekçi sıralaması ayrı kategori: yalnız görev/klan katkısı, sportif puanla karışmaz', async () => {
    const st = new MemoryStore(); const T = 1_700_000_000_000; const clans = new ClanService(st, () => T); const contrib = new ClanContrib(st, clans, () => T); contrib.attach(); const g = new GlobalRank(st, clans, contrib, {}, () => T, 0);
    const a = (await st.createUser({ username: 'a', passHash: 'x' }) as any).id as number; const b = (await st.createUser({ username: 'b', passHash: 'x' }) as any).id as number; expect(USER_CATS).toContain('support');
    await contrib.checkin(a, 'd1'); await contrib.practice(a, 'd1'); await contrib.checkin(a, 'd1'); await contrib.win(b, 'm1');
    const sup: any = await g.board(a, { scope: 'user', cat: 'support', period: 'all' }); expect(sup.rows.map((r: any) => r.id)).toEqual([a]); expect(sup.rows[0].score).toBe(3); const sp: any = await g.board(a, { scope: 'user', cat: 'sport', period: 'all' }); expect(sp.rows.map((r: any) => r.id)).toEqual([b]);
  });
  it('stadyum inşaat aşamaları ve ses sistemi: gerçek ilerleme, ayrı seviyeler, kaynak listesi sentez', () => {
    expect(buildPhase({ total: 100, left: 90 }).phase).toBe('plan'); expect(buildPhase({ total: 100, left: 50 }).phase).toBe('crane'); expect(buildPhase({ total: 100, left: 10 }).phase).toBe('finish'); expect(buildPhase({ total: 100, left: 0 }).phase).toBe('done');
    expect(Sfx.SOUND_CREDITS.every((c) => c.kind === 'sentez')).toBe(true); expect(Sfx.SOUND_CREDITS.map((c) => c.id)).toEqual(expect.arrayContaining(['whistle', 'crowd', 'chant', 'boo', 'cupMusic'])); expect(() => { Sfx.setVolumes({ master: 0.3, crowd: 0.5 }); Sfx.setOccupancy(2); Sfx.playEvent('goal'); }).not.toThrow();
  });
});
