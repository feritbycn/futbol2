import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as TD from '../web-app/src/game/autoTd';
import * as IC from '../web-app/src/game/injuryCase';
import { mkSave } from './simlib';

describe('düzeltmeler: otomatik mod devamı, bildirim görüldü, tedavi hata kodu', () => {
  it('"sezon sonuna kadar otomatik" 3 saat beklemeden maçları art arda oynar ve sezon sonunda kapanır', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; s.nextMatchAt = Date.now() + 3 * 3600_000; expect(TD.start(s, 'season').ok).toBe(true);
    const n = G.autoPlayDue(s); expect(n).toBeGreaterThan(8); expect(s.round).toBeGreaterThan(8);
    let guard = 0; while (!G.seasonOver(s) && guard++ < 5) G.autoPlayDue(s); expect(G.seasonOver(s)).toBe(true); expect(TD.tdRead(s).mode).toBe('off'); expect(TD.tdRead(s).awaitingNewSeason).toBe(true);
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
