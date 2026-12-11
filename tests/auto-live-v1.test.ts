import { describe, it, expect, beforeEach } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as TD from '../web-app/src/game/autoTd';
import * as CK from '../web-app/src/game/clockAcct';
import * as Cal from '../web-app/src/game/calendar';
import * as S from '@fi/shared';
import { LIVE } from '../web-app/src/game/live';
const T0 = 1_900_000_000_000;
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'al', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); s.seasonStarted = true; (s as any).cups = { rights: [], eds: [], archive: [] }; TD.start(s, 'season', undefined, T0); return s; };
beforeEach(() => { CK.resetClock(T0, true); G.LIVE_HOOK.enabled = false; });
describe('2/20: otomatik kariyerde maç gerçek akışa bağlanır', () => {
  it('kanca açıkken maç günü gelince maç ANINDA hesaplanmaz; liveReq ile canlı başlatma istenir', () => {
    G.LIVE_HOOK.enabled = true; const s = mk(); const c = Cal.calOf(s); c.day = S.matchDay(s.round) - 1; (s as any).calTick = { at: T0, seen: T0, prog: 0 };
    const r0 = s.round; G.autoCalendarTick(s, T0 + 3 * 60_000, 8, true); const n = G.autoCalendarTick(s, T0 + 3 * 60_000 + 1000, 8, true);
    expect(n).toBe(0); expect(s.round).toBe(r0); expect((s as any).liveReq).toBe(G.myFixture(s)!.id);
  });
  it('kanca kapalıyken (çevrimdışı/Node) eski anlık telafi korunur', () => {
    const s = mk(); const c = Cal.calOf(s); c.day = S.matchDay(s.round) - 1; (s as any).calTick = { at: T0, seen: T0, prog: 0 }; const r0 = s.round; G.autoCalendarTick(s, T0 + 3 * 60_000, 8, true); const n = G.autoCalendarTick(s, T0 + 3 * 60_000 + 1000, 8, true); expect(n).toBeGreaterThanOrEqual(1); expect(s.round).toBeGreaterThan(r0);
  });
  it('uzun çevrimdışı: zamanı geçmiş maçlar kronolojik telafi, sonuncu/yeni maç canlı; aynı maç iki kez oynanmaz', () => {
    G.LIVE_HOOK.enabled = true; const s = mk(); (s as any).calTick = { at: T0, seen: T0, prog: 0 }; const mine = (x: G.Save) => x.fixtures.filter((f) => f.played && (f.home === G.MY_ID || f.away === G.MY_ID)); const played0 = mine(s).length;
    const n = G.autoCalendarTick(s, T0 + 6 * 3_600_000, 8, true); const played1 = mine(s).length; expect(n).toBeGreaterThan(0); expect(played1 - played0).toBe(n);
    const ids = mine(s).map((f) => f.id); expect(new Set(ids).size).toBe(ids.length);
  });
  it('canlı maç sürerken takvim ilerlemez ve ikinci maç istenmez', () => {
    G.LIVE_HOOK.enabled = true; const s = mk(); (s as any).calTick = { at: T0, seen: T0, prog: 0 }; LIVE.id = 'x'; const d0 = Cal.calOf(s).day; expect(G.autoCalendarTick(s, T0 + 3_600_000, 8, true)).toBe(0); expect(Cal.calOf(s).day).toBe(d0); expect((s as any).liveReq).toBeUndefined(); LIVE.id = undefined;
  });
});
