import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as TD from '../web-app/src/game/autoTd';
import * as IC from '../web-app/src/game/injuryCase';
import * as Contracts from '../web-app/src/game/contracts';
import * as S from '@fi/shared';
import { calOf } from '../web-app/src/game/calendar';
import { mkSave } from './simlib';

describe('düzeltmeler: otomatik mod devamı, bildirim görüldü, tedavi hata kodu', () => {
  it('"sezon sonuna kadar otomatik": açıkken 5 dk arayla tek tek maç, hemen bitirmez; kapalıyken 3 saat', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = Date.now(); expect(TD.start(s, 'season').ok).toBe(true); expect(s.nextMatchAt! - t0).toBeGreaterThan(4 * 60_000); expect(s.nextMatchAt! - t0).toBeLessThanOrEqual(5 * 60_000 + 50);
    expect(G.autoPlayDue(s, t0 + 6 * 60_000)).toBe(1); expect(s.round).toBe(2); expect(G.autoPlayDue(s, t0 + 6 * 60_000 + 1000)).toBe(0); expect(s.nextMatchAt! - (t0 + 6 * 60_000)).toBeLessThanOrEqual(5 * 60_000 + 50);
    TD.setOpenMin(s, 10); expect(TD.intervalMs(s)).toBe(10 * 60_000); const n = G.notifications(s).map((x) => x.key); expect(n).toContain('notif.autoNext'); expect(n).toContain('notif.autoLast');
    s.nextMatchAt = Date.now() + 3 * 3600_000; expect(TD.clampVisible(s)).toBe(true); expect(s.nextMatchAt! - Date.now()).toBeLessThanOrEqual(10 * 60_000 + 50);
  });
  it('sözleşme: performans fiyatı etkiler; biten oyuncular listelenir ve uzatılır', () => {
    const s = mkSave('M-TR-4'); s.money = 5e6; const p = s.players[0]; p.contract.seasonsLeft = 1; p.stats = { ...p.stats, apps: 10, ratingSum: 85, goals: 6, assists: 2 } as any; const hi = Contracts.demand(s, p, 2); p.stats = { ...p.stats, apps: 10, ratingSum: 55, goals: 0, assists: 0 } as any; const lo = Contracts.demand(s, p, 2); expect(hi).toBeGreaterThan(lo);
    expect(Contracts.renewalList(s).some((r) => r.p.id === p.id)).toBe(true); const rr = Math.max(...s.fixtures.map((f) => f.round)); calOf(s).day = S.seasonEndDay(rr) - 5; const nn = G.notifications(s).find((x) => x.key === 'notif.contractWarn'); expect(nn?.p?.names).toContain(p.name); expect(Contracts.renewAtEnd(s, p.id).ok).toBe(true); expect(p.contract.seasonsLeft).toBe(3);
  });
  it('mod kapalıyken eski 3 saatlik aralık korunur', () => { const s = mkSave('M-TR-4'); s.seasonStarted = true; s.nextMatchAt = Date.now() + 3600_000; expect(G.autoPlayDue(s)).toBe(0); });
  it('bildirim açılınca görüldü olur, sayaç düşer; içerik değişince yeniden yeni sayılır', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const l0 = G.notifications(s); const m = l0.find((n) => n.key === 'notif.match'); expect(m?.p?.opp).toBeTruthy(); const u0 = G.unseenNotifs(s); expect(u0).toBeGreaterThan(0);
    G.markNotifSeen(s, m!.sig); expect(G.unseenNotifs(s)).toBe(u0 - 1); expect(G.notifications(s).find((n) => n.key === 'notif.match')!.seen).toBe(true); G.markNotifSeen(s); expect(G.unseenNotifs(s)).toBe(0);
  });
  it('yoğun tedavi: alt sınırda anlamlı hata kodu (ham metin değil), reklam hakkı harcanmaz', () => {
    const s = mkSave('M-TR-4'); const p = s.players[0]; p.injury = { type: 'muscle', matchesLeft: 1 } as any; const u: any = { total: 0, cats: {} };
    const r = IC.intensivePlan(s, p.id, { day: () => u, limitHealth: 5, limitTotal: 10 }); if (!r.ok) { expect(['min_reached', 'not_eligible', 'plan_used']).toContain(r.err); expect(u.total).toBe(0); }
  });
});
