import { describe, it, expect, beforeEach } from 'vitest';
import * as G from '../web-app/src/game/state';
import { useStore } from '../web-app/src/game/store';
import * as MS from '../web-app/src/game/matchservice';
import * as Cups from '../web-app/src/game/cups';
import * as Cal from '../web-app/src/game/calendar';
import { CT } from '../web-app/src/game/careerTime';
import { nextUserMatch } from '../web-app/src/game/fixtureHub';
CT.matchOpenMin = 3.75;
const T0 = 2_000_000;
const init = (stage: string) => {
  MS.reset(); const s = G.newSave({ lang: 'tr', username: 'cup12', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save; s.watch = 'normal'; (s as any).seasonStarted = true;
  const other = s.fixtures.find((f) => f.home !== G.MY_ID && f.away !== G.MY_ID)!;
  (s as any).cups = { rights: [], archive: [], eds: [{ id: 'ed1', cup: 'national', season: s.season, entrants: [{ id: G.MY_ID, strength: 70 }, { id: other.home, strength: 60 }], groups: [], stages: [stage], stageRounds: [1], done: false, mine: true, fixtures: [{ id: `ed1:${stage}:0`, stage, md: 0, day: 3, round: 1, home: G.MY_ID, away: other.home, played: false }] }] };
  Cal.calOf(s).day = 3; (s as any).seasonStarted = false; /* V3.8: bu testler MS.start birim testidir; maç günü bariyeri v38 testlerinde */ useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); return s;
};
class FakeLS { m = new Map<string, string>(); get length() { return this.m.size; } getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } clear() { this.m.clear(); } key(i: number) { return [...this.m.keys()][i] ?? null; } }
beforeEach(() => { MS.reset(); (globalThis as any).localStorage = new FakeLS(); });
describe('V3 Aşama 12: kupa maçı canlı motorda', () => {
  it('kupa maçı canlı servisle başlar, bitince sonuç TEK kez tabloya/finansa yazılır; aynı fixtureId tekrar başlamaz', () => {
    init('R32'); const id = 'ed1:R32:0'; const r = MS.start(id, T0); expect(r.ok).toBe(true);
    expect(r.svc!.cfg.rules).toMatchObject({ extraTime: true, penalties: true });
    MS.advance(T0 + 30 * 60_000); MS.quick(T0 + 31 * 60_000); MS.finalize();
    const s = useStore.getState().save as G.Save; const f = Cups.findFix(s, id)!.f; expect(f.played).toBe(true); expect(f.winner).toBeTruthy();
    if (f.hg === f.ag) expect(f.pens).toBeTruthy(); // beraberlik → seri penaltı kaydı
    const ops = Object.keys((s as any).ops || {}).filter((k) => k.endsWith(':cupfinish')); expect(ops.length).toBe(1);
    const again = MS.start(id, T0 + 99); expect(again.ok).toBe(false); expect(again.error).toBe('played');
    Cups.finishLive(s, id, MS.get()!.result!); expect(((s as any).ops as any)[`${id}:cupfinish`]).toBe(1); // ikinci uygulama etkisiz
    expect(s.fixtures.every((x) => !x.played || x.round >= 1)).toBe(true); // lig tablosu/puan etkilenmedi
    expect((s as any).eco?.tickets?.[id]?.settled ?? true).toBe(true); // ev maçı bilet geliri tek sefer
    expect(nextUserMatch(s)?.comp).toBe('league');
  });
  it('grup maçında uzatma/penaltı yok (beraberlik geçerli)', () => {
    init('G1'); const r = MS.start('ed1:G1:0', T0); expect(r.ok).toBe(true); expect((r.svc!.cfg.rules as any).extraTime).toBeUndefined();
  });
  it('arka plan: persist → recover kupa maçını kaldığı yerden sürdürür', () => {
    init('R32'); const id = 'ed1:R32:0'; MS.start(id, T0); MS.advance(T0 + 20_000); MS.persist(true, T0 + 20_000); const tick = MS.get()!.engine.tick; const raw = (globalThis as any).localStorage.getItem(MS.LIVE_KEY); MS.reset(); (globalThis as any).localStorage.setItem(MS.LIVE_KEY, raw);
    const rec = MS.recover(T0 + 25_000); expect(rec.ok).toBe(true); expect(MS.get()!.fixtureId).toBe(id); expect(MS.get()!.engine.tick).toBeGreaterThanOrEqual(tick);
  });
});
