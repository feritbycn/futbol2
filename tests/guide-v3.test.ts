import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Gd from '../web-app/src/game/guide';
import * as T from '../web-app/src/game/teams';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const led = (s: G.Save) => (s as any).eco.ledger.filter((x: any) => x.note === 'guide');
describe('58/64 menajer eğitimi', () => {
  it('ZORUNLU: eğitim atlanır, sonra kaldığı yerden açılır; ilerleme gerçek işlemlerden; ödül tekrar yok', () => {
    const s = mkSave('M-TR-1'); const v0 = Gd.view(s); expect(v0.steps[0].done).toBe(true); expect(v0.next!.id).toBe('lineup'); expect(Gd.shouldPrompt(s)).toBe(true);
    Gd.skip(s); expect(Gd.shouldPrompt(s)).toBe(false); expect(Gd.view(s).skipped).toBe(true); Gd.reopen(s); expect(Gd.shouldPrompt(s)).toBe(true); expect(Gd.view(s).next!.id).toBe('lineup');
    const m0 = s.money; const r1 = Gd.sync(s); expect(r1.paid).toEqual(['club']); expect(s.money).toBe(m0 + 500); expect(Gd.sync(s)).toEqual({ paid: [], total: 0 }); expect(s.money).toBe(m0 + 500);
    Gd.mark(s, 'lineup'); Gd.mark(s, 'tactics'); Gd.mark(s, 'nonsense'); Gd.mark(s, 'club'); expect(Gd.view(s).next!.id).toBe('match'); Gd.skip(s); expect(Gd.view(s).n).toBe(3);
    Gd.sync(s); Gd.sync(s); expect(led(s).length).toBe(3); expect(new Set(led(s).map((x: any) => x.amt)).size).toBe(1);
    playRounds(s, 1, POL); expect(Gd.view(s).steps.find((x) => x.id === 'match')!.done).toBe(true);
  });
  it('adım sıralaması ve kaynakları: ekran ziyareti, klan ve transfer gerçek durumdan; tamamlanınca rozet ve bonus bir kez', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 1, POL); Gd.mark(s, 'lineup'); Gd.mark(s, 'tactics'); Gd.visit(s, 'calendar'); Gd.visit(s, 'shop'); Gd.visit(s, 'saveSafety'); Gd.visit(s, 'news'); const v = Gd.view(s); expect(v.next!.id).toBe('transfer'); expect(v.complete).toBe(false);
    s.watchlist = [s.players[0].id]; (s as any).clan = { id: 'c1', name: 'K' }; const m0 = s.money; expect(Gd.view(s).complete).toBe(true); const r = Gd.sync(s); expect(r.paid).toContain('complete'); expect(r.total).toBe(500 * 9 + Gd.COMPLETE_BONUS); expect(s.money).toBe(m0 + r.total);
    expect(s.claimed.filter((c) => c === Gd.BADGE).length).toBe(1); expect(Gd.sync(s)).toEqual({ paid: [], total: 0 }); expect(s.claimed.filter((c) => c === Gd.BADGE).length).toBe(1); expect(Gd.shouldPrompt(s)).toBe(false);
    delete (s as any).clan; expect(Gd.view(s).steps.find((x) => x.id === 'clan')!.done).toBe(true); expect(Gd.gOf(s).done.clan).toBe(1);
  });
  it('takımsız giriş: ödül takım kurulana kadar bekler, sonra bir kez ödenir; yeni takım eski ödülü tekrar vermez', () => {
    const s = mkSave('M-TR-1'); (s as any).pendingClub = { name: 'X' }; expect(Gd.view(s).steps[0].done).toBe(false); expect(Gd.view(s).next!.id).toBe('club'); const m = s.money; expect(Gd.sync(s)).toEqual({ paid: [], total: 0 }); expect(s.money).toBe(m);
    delete (s as any).pendingClub; expect(Gd.sync(s).paid).toEqual(['club']); expect(T.MANAGER_KEYS.has('guide')).toBe(true); Gd.gOf(s); const keep = JSON.stringify(Gd.gOf(s));
    const s2 = mkSave('M-TR-1'); (s2 as any).guide = JSON.parse(keep); const m2 = s2.money; expect(Gd.sync(s2).paid).toEqual([]); expect(s2.money).toBe(m2);
  });
});
