import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Ln from '../web-app/src/game/loans';
import * as Cal from '../web-app/src/game/calendar';
import { loanPrice, commission, LOAN_LIMITS } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { FlagService } from '../server/src/flags';
import { mkSave } from './simlib';

const rich = () => { const s = mkSave('M-TR-1'); s.money = 1_000_000; return s; };
const playMatch = (s: G.Save, minutesFor?: string[]) => { const f = G.myFixture(s)!; const mine = f.home === G.MY_ID ? 'home' : 'away'; const base: any = { id: f.id, seed: 'x', score: [0, 0], events: [], injuries: [], suspensions: [], stats: { home: {}, away: {} }, players: [], heat: { ball: {}, players: {} }, shots: [], passLinks: {}, motm: '', ticks: 0, commands: [], subsUsed: { home: 0, away: 0 }, tacticChanges: { home: 0, away: 0 }, winner: 'draw', extraTime: false };
  const ids = [...s.lineupIds]; base.players = ids.map((id) => { const p = s.players.find((x) => x.id === id)!; return { id, name: p.name, side: mine, pos: p.position, minutes: minutesFor && !minutesFor.includes(id) ? 0 : 90, goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, tackles: 0, saves: 0, yellow: 0, red: 0, fouls: 0, rating: 6.5, fitnessEnd: 80, started: !minutesFor || minutesFor.includes(id), injured: false, xg: 0 }; });
  G.finishMyMatch(s, f, base); return f; };
describe('NPC kiralama pazarı', () => {
  it('fiyat matrisi: 90 GEN 5 maç 60.000; 70–90 GEN havuzu; komisyon 60.000 → 54.000/6.000', () => {
    expect(loanPrice(90, 5, 26, 90)).toBe(60000); expect(loanPrice(70, 1, 26, 70)).toBe(1000); expect(loanPrice(85, 10, 26, 85)).toBe(75000); expect(commission(60000)).toEqual({ fee: 6000, net: 54000 });
    const s = rich(); const o = Ln.offers(s); expect(o.length).toBeGreaterThanOrEqual(12); for (const x of o) { expect(x.player.ovr).toBeGreaterThanOrEqual(70); expect(x.player.ovr).toBeLessThanOrEqual(90); }
  });
  it('kiralama: bakiye düşer, ledger kaydı, sahiplik/transfer yok; yetersiz bakiyede hiçbir şey değişmez', () => {
    const s = rich(); const o = Ln.offers(s).find((x) => x.player.ovr >= 80)!; const q = Ln.quote(s, o.id, 3); expect(q.ok).toBe(true); const m0 = s.money, n0 = s.players.length;
    const r = Ln.rent(s, o.id, 3, 'bench', q.price); expect(r.ok).toBe(true); expect(s.money).toBe(m0 - q.price); expect(s.players.length).toBe(n0 + 1);
    const t = mkSave('M-TR-1'); t.money = 10; const o2 = Ln.offers(t)[0]; const before = JSON.stringify([t.money, t.players.length]); expect(Ln.rent(t, o2.id, 10).ok).toBe(false); expect(JSON.stringify([t.money, t.players.length])).toBe(before);
    expect(Ln.rent(s, o.id, 3, 'bench', q.price + 1)).toMatchObject({ ok: false }); // istemci fiyatı kabul edilmez
  });
  it('kiralık satılamaz; en fazla 3 aktif ve en fazla 1 adet 90 GEN', () => {
    const s = rich(); const all = Ln.offers(s); const first = all[0]; expect(Ln.rent(s, first.id, 1).ok).toBe(true); expect(G.sell(s, first.id).ok).toBe(false);
    const nineties = Ln.trials(s).filter((x) => x.player.ovr >= 90); expect(Ln.rent(s, nineties[0].id, 1).ok).toBe(true); const other90 = all.find((x) => x.player.ovr >= 90); if (other90) expect(Ln.quote(s, other90.id, 1)).toMatchObject({ ok: false, err: 'loan.limit90' });
    const rest = all.filter((x) => x.player.ovr < 90 && x.id !== first.id); expect(Ln.rent(s, rest[0].id, 1).ok).toBe(true); expect(Ln.quote(s, rest[1].id, 1)).toMatchObject({ ok: false, err: 'loan.limit' }); expect(LOAN_LIMITS.active).toBe(3);
  });
  it('hak: oynadı → 1 azalır; yedekte kalan/oynamayan → değişmez; aynı matchId ikinci hak düşürmez; son hakta bitişte iade', () => {
    const s = rich(); const o = Ln.offers(s).find((x) => x.player.ovr < 90)!; Ln.rent(s, o.id, 3, 'xi'); const c = Ln.mine(s)[0]; expect(s.lineupIds).toContain(o.id);
    const f1 = playMatch(s, s.lineupIds.filter((id) => id !== o.id)); expect(Ln.mine(s)[0].left).toBe(3); // oynamadı
    const f2 = playMatch(s); expect(Ln.mine(s)[0].left).toBe(2); expect(Ln.mine(s)[0].played).toBe(1); void f1; void f2;
    Ln.onMatchFinal(s, f2.id, new Set([o.id]), true); expect(Ln.mine(s)[0].left).toBe(2); // aynı matchId tekrar → çift hak yok
    Ln.onMatchFinal(s, 'friendly-1', new Set([o.id]), false); expect(Ln.mine(s)[0].left).toBe(2); // hazırlık maçı hak tüketmez
    playMatch(s); playMatch(s); expect(Ln.mine(s).length).toBe(0); expect(s.players.some((p) => p.id === o.id)).toBe(false); expect(Ln.history(s)[0]).toMatchObject({ status: 'returned', played: 3 }); void c;
    expect(s.lineupIds.length).toBe(11); expect(new Set(s.lineupIds).size).toBe(11);
  });
  it('gün sınırı: 1 maçlık kiralama 10 oyun günü sonunda iade; canlı maç varken iade edilmez; çift iade yok', () => {
    const s = rich(); const o = Ln.offers(s).find((x) => x.player.ovr < 90)!; Ln.rent(s, o.id, 1, 'bench'); const c = Ln.mine(s)[0]; const cal = Cal.calOf(s);
    cal.day = c.endDay; expect(Ln.process(s)).toBe(0); cal.day = c.endDay + 1; Ln.hooks.live = () => true; expect(Ln.process(s)).toBe(0); expect(Ln.mine(s).length).toBe(1); Ln.hooks.live = () => false; expect(Ln.process(s)).toBe(1); expect(Ln.process(s)).toBe(0); expect(Ln.mine(s).length).toBe(0); expect(Ln.history(s)[0].reason).toBe('days');
  });
  it('erken iade: bedel geri ödenmez; iade sonrası kadro düzgün', () => {
    const s = rich(); const o = Ln.offers(s).find((x) => x.player.ovr < 90)!; Ln.rent(s, o.id, 5, 'xi'); const m = s.money; const r = Ln.returnEarly(s, Ln.mine(s)[0].id); expect(r.ok).toBe(true); expect(s.money).toBe(m); expect(Ln.returnEarly(s, 'L1-1').ok).toBe(false); expect(new Set(s.lineupIds).size).toBe(s.lineupIds.length);
  });
  it('haftalık deneme: sabit oyuncular (85 GK/88 OS/90 FW), ücretsiz, haftada bir; slot/90 GEN sınırına tabi', () => {
    const s = rich(); const t = Ln.trials(s); expect(t.map((x) => x.player.ovr)).toEqual([85, 88, 90]); expect(t[0].player.position).toBe('GK'); const m = s.money; expect(Ln.rent(s, t[2].id, 1).ok).toBe(true); expect(s.money).toBe(m); expect(Ln.rent(s, t[2].id, 1)).toMatchObject({ ok: false });
  });
});
describe('bayraklar', () => {
  it('kullanıcı kiralaması varsayılan KAPALI ve önkoşulsuz açılamaz; NPC açık; değişiklik denetim kaydı', async () => {
    const f = new FlagService(new MemoryStore(), {} as any, () => 1700000000000); const a = await f.all(); expect(a.userLoanMarket).toBe(false); expect(a.npcLoanMarket).toBe(true); expect(a.liveScore).toBe(false);
    expect(await f.set('userLoanMarket', true, 'adm')).toMatchObject({ error: 'prereq:risk_checks_not_verified' }); expect(await f.get('userLoanMarket')).toBe(false); expect(await f.set('nope', true, 'a')).toMatchObject({ error: 'unknown_flag' });
    expect((await f.set('npcLoanMarket', false, 'adm', 'bakım') as any).flags.npcLoanMarket).toBe(false); expect((await f.log())[0]).toMatchObject({ key: 'npcLoanMarket', on: false, by: 'adm' });
    const g = new FlagService(new MemoryStore(), { USER_LOAN_RISK_VERIFIED: '1' } as any); expect((await g.set('userLoanMarket', true, 'adm') as any).flags.userLoanMarket).toBe(true);
  });
});
