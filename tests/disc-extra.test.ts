import { describe, it, expect, vi } from 'vitest';
import * as G from '../web-app/src/game/state';

const mk = () => G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } });
const pen = (D: any, s: any, id: string, kind = 'redNormal', total = 2) => D.recordPenalty(s, id, { kind, total, matchId: 'm' + id, opponent: 'X', comp: 'league', round: 1, minute: 40, reason: 'r' });

describe('disiplin: eksik kapsam testleri', () => {
  it('cezalı oyuncu otomatik kadroya girmez; ceza bitince yeniden seçilebilir', () => {
    const s = mk(); const star = s.players.find((p) => s.lineupIds.includes(p.id))!; star.suspension = 2; G.autoPick(s);
    expect(s.lineupIds.includes(star.id)).toBe(false); expect(s.benchIds.includes(star.id)).toBe(false);
    for (const id of s.lineupIds) expect(s.players.find((p) => p.id === id)!.suspension).toBe(0);
    star.suspension = 0; G.autoPick(s); expect(s.lineupIds.length).toBe(11);
  });
  it('takvim/maç ilerlemesi reklam haklarını yenilemez; yalnız İstanbul günü değişince yenilenir', async () => {
    const D = await import('../web-app/src/game/discipline'); const SH = await import('@fi/shared'); const s = mk();
    const [a, b, c] = s.players.slice(0, 3); for (const p of [a, b]) { p.suspension = 1; pen(D, s, p.id, 'yellowAcc', 1); }
    const t0 = Date.UTC(2026, 5, 10, 12, 0, 0); expect(D.adWatched(s, a.id, t0).ok).toBe(true); expect(D.adWatched(s, b.id, t0 + 1000).ok).toBe(true);
    c.suspension = 1; pen(D, s, c.id, 'yellowAcc', 1); expect(D.adWatched(s, c.id, t0 + 2000)).toMatchObject({ ok: false, err: 'player_limit' });
    // maç haftası ilerlemesi (oyun içi gün) hak yenilemez
    s.round = (s.round || 1) + 3; expect(D.adWatched(s, c.id, t0 + 3000)).toMatchObject({ ok: false, err: 'player_limit' }); expect(D.todayUse(s, t0 + 4000).total).toBe(2);
    // aynı İstanbul gününde 23:59'da hâlâ dolu; ertesi gün 00:00'dan sonra yenilenir
    const endDay = Date.UTC(2026, 5, 10, 20, 59, 0); expect(SH.istDay(endDay)).toBe(SH.istDay(t0)); expect(D.todayUse(s, endDay).total).toBe(2);
    const next = Date.UTC(2026, 5, 10, 21, 1, 0); expect(SH.istDay(next)).not.toBe(SH.istDay(t0)); expect(D.todayUse(s, next).total).toBe(0); expect(D.adWatched(s, c.id, next).ok).toBe(true);
  });
  it('başarısız işlemde kayıp yok: sahibi olunmayan ürün, yetersiz elmas, geçersiz oyuncu, aktif cezası olmayan oyuncu', async () => {
    const D = await import('../web-app/src/game/discipline'); const s = mk(); const p = s.players[5]; s.diamonds = 5; const before = JSON.stringify([s.diamonds, D.disc(s).inv, D.disc(s).use]);
    expect(D.buyProduct(s, 'redReduce').ok).toBe(false); expect(D.useProduct(s, 'redReduce', p.id).ok).toBe(false); expect(D.useProduct(s, 'redReduce', 'yok').ok).toBe(false);
    expect(D.adWatched(s, p.id).ok).toBe(false); expect(JSON.stringify([s.diamonds, D.disc(s).inv, D.disc(s).use])).toBe(before);
    // ürün cezasız oyuncuya harcanmaz
    s.diamonds = 500; D.buyProduct(s, 'redReduce'); const inv = D.disc(s).inv.redReduce; expect(D.useProduct(s, 'redReduce', p.id).ok).toBe(false); expect(D.disc(s).inv.redReduce).toBe(inv);
  });
  it('cihaz değişimi: sunucu yedeği yerelden yeniyse envanter/geçmiş geri gelir, eskiyse yerel ezilmez', async () => {
    vi.resetModules(); let backup: any = { seq: 7, inv: { redReduce: 3 }, hist: [{ id: 'T00007', ty: 'buy', msg: 'x', t: 1 }], appealsUsed: { a: 1 } };
    vi.doMock('../web-app/src/game/online', () => ({ getSess: () => ({ token: 't' }), api: async () => ({ ok: true, data: backup }) }));
    const { useStore } = await import('../web-app/src/game/store'); const D = await import('../web-app/src/game/discipline'); const s = mk(); (s as any).disc = D.newDisc(); useStore.setState({ save: s } as any);
    expect(await D.restoreBackup()).toBe(true); const d = D.disc(useStore.getState().save as any); expect(d.inv.redReduce).toBe(3); expect(d.seq).toBe(7); expect(d.appealsUsed).toEqual({ a: 1 });
    backup = { seq: 2, inv: { redReduce: 0 }, hist: [], appealsUsed: {} }; expect(await D.restoreBackup()).toBe(false); expect(D.disc(useStore.getState().save as any).inv.redReduce).toBe(3);
    vi.doUnmock('../web-app/src/game/online');
  });
});
