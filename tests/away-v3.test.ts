import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as Cups from '../web-app/src/game/cups';
import * as A from '../web-app/src/game/away';
import * as P from '../web-app/src/game/press';
import { calOf } from '../web-app/src/game/calendar';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { AwayService } from '../server/src/away';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
describe('32/64 sen yokken (sunucu)', () => {
  it('imleç kullanıcı bazlı: yalnız gerçek kayıtlar; okundu sonrası tekrar yok; imleç gerçek maksimumu aşmaz; yeni üye eski olayı görmez; özel (bağış) olay gösterilmez', async () => {
    const st = new MemoryStore(); const clock = { t: Date.now() }; const svc = new ClanService(st, () => clock.t); const away = new AwayService(svc, st); const u: number[] = [];
    for (let i = 0; i < 2; i++) u.push(((await st.createUser({ username: `a${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(u[0], 'a0', { name: 'Yok', tag: 'YOK', joinMode: 'open' }); expect(((await away.digest(u[0])) as any).events.length).toBeGreaterThanOrEqual(0); await away.read(u[0]); expect(((await away.digest(u[0])) as any).events).toEqual([]);
    clock.t += 1000; await svc.news(c.id, 'war_result', { warId: 'w1', result: 'win', mine: 20, theirs: 8, opponent: 'Kara Kurtlar' }); await svc.news(c.id, 'big_donation', { amount: 99999 }); const x = (await svc.getPublic(c.id))!; await svc.creditPublic(x, 12_500, 'sp:1', 'sponsor:main', 'Sponsor', 'sponsor'); await svc.savePublic(x);
    const d: any = await away.digest(u[0]); const types = d.events.map((e: any) => e.type); expect(types).toContain('war_result'); expect(types).toContain('sponsor'); expect(types).not.toContain('big_donation'); const fin = d.events.find((e: any) => e.kind === 'finance'); expect(fin.data.amount).toBe(12_500);
    const war = d.events.find((e: any) => e.type === 'war_result'); expect(war.data).toMatchObject({ mine: 20, theirs: 8, opponent: 'Kara Kurtlar' }); expect(JSON.stringify(d.events)).not.toContain('99999');
    const r1: any = await away.read(u[0], { news: 9999, ledger: 9999 }); expect(r1.cursor.news).toBe(d.max.news); expect(r1.cursor.ledger).toBe(d.max.ledger); expect(((await away.digest(u[0])) as any).events).toEqual([]); const again: any = await away.read(u[0], { news: 0, ledger: 0 }); expect(again.cursor.news).toBe(d.max.news);
    clock.t += 1000; await svc.news(c.id, 'announcement', { text: 'Yarın maç' }); const d2: any = await away.digest(u[0]); expect(d2.events.length).toBe(1); expect(d2.events[0].type).toBe('announcement');
    clock.t += 5000; await svc.join(u[1], 'a1', c.id); const nu: any = await away.digest(u[1]); expect(nu.events.every((e: any) => e.ts >= clock.t)).toBe(true); expect(nu.events.some((e: any) => e.type === 'war_result')).toBe(false);
    const solo = ((await st.createUser({ username: 'solo', passHash: 'x', guest: false })) as any).id; expect(((await away.digest(solo)) as any).events).toEqual([]);
  });
});
describe('32/64 sen yokken (yerel)', () => {
  it('oynamadıysan boş (sahte maç/kazanç yok); otomatik oynanan kupa maçı ve süresi dolan söz görünür; okundu sonrası tekrar yok; kendi oynadığın maçın haberi burada tekrarlanmaz', () => {
    const s = mkSave('M-TR-1'); const name = (k: string) => k; expect(A.localDigest(s, name)).toEqual([]); const ed = Cups.cupsOf(s).eds.find((e) => e.cup === 'national')!;
    for (let i = 0; i < 14 && !Cups.myNext(ed); i++) playRounds(s, 1, pol); const my = Cups.myNext(ed)!; while (s.round <= my.round + 1 && !G.seasonOver(s)) playRounds(s, 1, pol);
    const d = A.localDigest(s, name); expect(d.some((e) => e.title === 'news.cupAuto')).toBe(true); expect(d.every((e) => A.AWAY_NEWS.has(e.title) || e.kind === 'job')).toBe(true); expect(d.some((e) => e.title === 'news.bigWin')).toBe(false);
    A.markRead(s); expect(A.localDigest(s, name)).toEqual([]); const cur = JSON.stringify(A.awayOf(s)); A.markRead(s); expect(JSON.parse(JSON.stringify(A.awayOf(s))).news).toBe(JSON.parse(cur).news);
    P.pressOf(s).qs.unshift({ id: 'qs', kind: 'staff', season: s.season, round: s.round, day: calOf(s).day, status: 'open' }); const pr = P.answer(s, 'qs', 'promise').promise!; calOf(s).day = pr.deadlineDay; P.tick(s); const d2 = A.localDigest(s, name); expect(d2.filter((e) => e.title === 'news.press.broken').length).toBe(1); A.markRead(s); P.tick(s); expect(A.localDigest(s, name)).toEqual([]);
    expect(C.ensureEco(s).news.length).toBeGreaterThan(0);
  });
});
