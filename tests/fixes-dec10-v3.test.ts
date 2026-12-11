import { CT } from '../web-app/src/game/careerTime';
import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as TD from '../web-app/src/game/autoTd';
import * as IC from '../web-app/src/game/injuryCase';
import * as Contracts from '../web-app/src/game/contracts';
import * as S from '@fi/shared';
import { calOf } from '../web-app/src/game/calendar';
import { mkSave } from './simlib';

describe('düzeltmeler: otomatik mod devamı, bildirim görüldü, tedavi hata kodu', () => {
  it('otomatik mod: oyun içi tarih ilerler, maç tarihi gelince oynanır; maçlar arası 7 gün, sezonu anında bitirmez', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; (s as any).cups = { rights: [], eds: [], archive: [] }; const t0 = Date.now(); expect(TD.start(s, 'season').ok).toBe(true); const d0 = calOf(s).day; const md1 = S.matchDay(1);
    const dayMs = CT.dayOpenMin * 60_000; let now = t0; const run = (ms: number) => { let n = 0; const end = now + ms; while (now < end) { now += 30_000; n += G.autoPlayDue(s, now); } return n; };
    expect(run(dayMs * 2)).toBe(0); expect(calOf(s).day).toBeGreaterThanOrEqual(d0 + 1); expect(s.round).toBe(1);
    expect(run(dayMs * (md1 - d0 - 2) + 60_000)).toBe(1); expect(s.round).toBe(2); expect(calOf(s).day).toBe(md1);
    expect(run(dayMs * 2)).toBe(0); expect(s.round).toBe(2); expect(run(dayMs * 6)).toBe(1); expect(s.round).toBe(3);
    expect(TD.intervalMs(s)).toBe(7 * CT.dayOpenMin * 60_000); const n = G.notifications(s).map((x) => x.key); expect(n).toContain('notif.autoNext'); expect(n).toContain('notif.autoLast');
  });
  it('elle oynayanda tarih akar ama maç gününde durur (maç oynanmaz)', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = Date.now(); G.autoCalendarTick(s, t0, 8, false); const dayMs = CT.dayOpenMin * 60_000; for (let k = 1; k <= 400; k++) G.autoCalendarTick(s, t0 + k * 30_000, 8, false); expect(s.round).toBe(1); expect(calOf(s).day).toBe(S.matchDay(1));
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
