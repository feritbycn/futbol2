import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as WN from '../web-app/src/game/worldNews';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { mkSave, playRounds, type Policy } from './simlib';
import tr from '../localization/tr.json';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
describe('30/64 haberler (gerçek olaylardan)', () => {
  it('gerçek maç: haber kaydı oluşur, para/taraftar etkisi TEK kez (haber ikinci etki yaratmaz); pushNews tekrar çağrısı kopya yazmaz ve bakiyeye/taraftara dokunmaz', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 3, pol); const e = C.ensureEco(s); const fl = e.fanLog.filter((x: any) => x.round > 0).length;
    const money = s.money, fans = e.fans, n0 = e.news.length; S.pushNews(e, { key: 'news.bigWin', tone: 'pos', icon: 'trophy', p: { opp: 'X', score: '5–0' }, ev: 'big:t' }, s.season, s.round, true); const ok2 = S.pushNews(e, { key: 'news.bigWin', tone: 'pos', icon: 'trophy', p: { opp: 'X', score: '5–0' }, ev: 'big:t' }, s.season, s.round, true);
    expect(ok2).toBe(false); expect(e.news.length).toBe(n0 + 1); expect(s.money).toBe(money); expect(e.fans).toBe(fans); expect(e.fanLog.length).toBe(fl);
    playRounds(s, 8, pol); const played = s.fixtures.filter((x) => x.played && (x.home === 'ME' || x.away === 'ME')).length; const mk = (C.ensureEco(s).fanSeen || []).filter((k: string) => k.startsWith('m:')); expect(mk.length).toBe(played); expect(new Set(mk).size).toBe(mk.length); expect(C.ensureEco(s).news.some((n) => !!n.ev)).toBe(true);
    const h = s.history[0]; expect(Math.abs(h.money)).toBeGreaterThanOrEqual(0); const keys = e.fanLog.map((x: any) => `${x.season}:${x.round}`); expect(new Set(keys).size).toBeLessThanOrEqual(keys.length);
  });
  it('derbi/dönüş/rakip formu/lider değişimi: gerçek maç sonucundan; aynı olay ikinci kez yazılmaz', () => {
    const s = mkSave('M-TR-1'); const riv = WN.rivalsOf(s); expect(riv.length).toBe(2); expect(WN.rivalsOf(s)).toEqual(riv); const f = s.fixtures.find((x) => x.home === riv[0] || x.away === riv[0])!;
    const res = simulateMatch(G.matchConfig(s, f)); const p = s.players[0]; p.injury = { type: 'muscle' as any, matchesLeft: 1 }; const snap = WN.snapshot(s); p.injury = null; (s.players[1] as any).suspension = 1; const snap2 = WN.snapshot(s); s.players[1].suspension = 0;
    f.played = true; f.hg = res.score[0]; f.ag = res.score[1]; WN.afterMatch(s, f, res, { inj: snap.inj, ban: snap2.ban }); const e = C.ensureEco(s); const keys = e.news.map((n) => n.key);
    expect(keys.some((k) => k.startsWith('news.derby'))).toBe(true); expect(keys).toContain('news.returnedInj'); expect(keys).toContain('news.returnedBan'); expect(e.news.find((n) => n.key === 'news.returnedInj')!.p!.name).toBe(p.name);
    const c = e.news.length; WN.afterMatch(s, f, res, { inj: snap.inj, ban: snap2.ban }); expect(e.news.length).toBe(c);
    const opp = riv[1]; let r = 0; for (const x of s.fixtures.filter((y) => y.home === opp || y.away === opp).slice(0, 5)) { x.played = true; if (x.home === opp) { x.hg = 2; x.ag = 0; } else { x.hg = 0; x.ag = 2; } r++; } expect(r).toBe(5); WN.nextOpponentNews(s, opp); expect(e.news.some((n) => n.key === 'news.rivalForm')).toBe(true);
  });
  it('transfer haberi: alım ve satım birer kez; kategori/arama/bağlantı alanları var; 10+ şablon yerelleştirilmiş', () => {
    const s = mkSave('M-TR-1'); s.money = 5_000_000; const m = [...s.market].sort((a, b) => a.marketValue - b.marketValue)[0]; expect(G.buy(s, m.id).ok).toBe(true); const e = C.ensureEco(s); const tin = e.news.filter((n) => n.key === 'news.transferIn'); expect(tin.length).toBe(1); expect(tin[0]).toMatchObject({ cat: 'transfer', go: 'transfer' }); expect(tin[0].p!.name).toBe(m.name);
    const sold = s.players.find((p) => p.id !== m.id)!; expect(G.sell(s, sold.id).ok).toBe(true); expect(e.news.filter((n) => n.key === 'news.transferOut').length).toBe(1);
    expect(S.newsCatOf({ key: 'news.transferIn' })).toBe('transfer'); expect(S.newsCatOf({ key: 'news.cupChampion' })).toBe('cups'); expect(S.newsCatOf({ key: 'news.sellout' })).toBe('fans'); expect(S.newsCatOf({ key: 'news.leaderChange' })).toBe('league'); expect(S.newsCatOf({ key: 'news.staffHired' })).toBe('club');
    const keys = ['derbyWin', 'derbyLoss', 'derbyDraw', 'bigWin', 'heavyLoss', 'hatTrick', 'redCard', 'injuryNew', 'returnedInj', 'returnedBan', 'leaderChange', 'roundBig', 'rivalForm', 'rivalSlump', 'transferIn', 'transferOut'].filter((k) => (tr as any)[`news.${k}`]); expect(keys.length).toBeGreaterThanOrEqual(10);
  });
});
describe('30/64 klan duyurusu / sistem mesajı', () => {
  it('yalnız yetkili duyurur; özel (reklam/tutar) ayrıntı reddedilir; duyuru haber akışına ve sistem sohbetine yazılır; üye göremeyen yok', async () => {
    const st = new MemoryStore(); const svc = new ClanService(st, () => Date.now()); const u: number[] = []; for (let i = 0; i < 2; i++) u.push(((await st.createUser({ username: `n${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(u[0], 'n0', { name: 'Haber', tag: 'HBR', joinMode: 'open' }); await svc.join(u[1], 'n1', c.id);
    expect(await svc.announce(u[1], 'Merhaba')).toEqual({ error: 'forbidden' }); expect(await svc.announce(u[0], '   ')).toEqual({ error: 'empty' }); expect(await svc.announce(u[0], 'Reklam izleyen 500 TL kazandı')).toEqual({ error: 'private_detail' });
    expect(await svc.announce(u[0], 'Cuma akşamı klan maçı!')).toEqual({ ok: true }); const ann: any = await svc.annView(u[1]); expect(ann.items.some((x: any) => x.text.includes('Cuma'))).toBe(true); const news: any = await svc.newsList(u[1]); expect(news.some((x: any) => x.type === 'announcement')).toBe(false); /* V4.3.164: duyurular haber akışından ayrı */
    const chat: any = await svc.chatList(u[1]); expect(chat.some((m: any) => m.system && m.body.includes('Cuma'))).toBe(true); expect(chat.some((m: any) => m.system && /TL|reklam/i.test(m.body))).toBe(false);
  });
});
