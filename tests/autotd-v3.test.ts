import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as T from '../web-app/src/game/autoTd';
import { mkSave } from './simlib';

describe('03/04 otomatik teknik ekip', () => {
  it('yasaklı eylemler (harcama, satış, paket, altın, kredi, klan kasası, reklam) her zaman reddedilir; yetkisiz iş reddedilir', () => {
    const s = mkSave('M-TR-4'); T.start(s, 'season'); for (const a of T.FORBIDDEN) expect(T.guard(s, a)).toMatchObject({ ok: false, err: 'forbidden' });
    expect(T.guard(s, 'lineup').ok).toBe(true); T.setPerm(s, 'lineup', false); expect(T.guard(s, 'lineup')).toMatchObject({ ok: false, err: 'no_permission' }); expect(T.setPerm(s, 'buy' as any, true)).toBe(false); T.stop(s); expect(T.guard(s, 'tactics')).toMatchObject({ err: 'inactive' });
  });
  it('sadece bu maç: maç bitince sona erer; başka maça uygulanmaz', () => {
    const s = mkSave('M-TR-4'); const f = G.myFixture(s)!; expect(T.start(s, 'match', f.id).ok).toBe(true); expect(T.start(s, 'match', f.id)).toMatchObject({ ok: false, err: 'already' });
    G.autoPick(s); G.finishMyMatch(s, f, simulateOnce(s, f)); expect(T.tdRead(s).mode).toBe('off'); expect(T.tdRead(s).played).toBe(1); expect(T.tdRead(s).ended).toBe('match_done');
  });
  it('sezon sonuna kadar: tüm sezon harcama yapmadan oynanır, sezon bitince kapanır ve yeni sezon BAŞLAMAZ; kayıt/yeniden yükleme modu iptal etmez', () => {
    const s = mkSave('M-TR-4'); const gold0 = (s as any).gold || 0; T.start(s, 'season'); const n = s.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).length; const season = s.season;
    const clone = JSON.parse(JSON.stringify(s)); expect(T.tdRead(clone).mode).toBe('season');
    for (let i = 0; i < n + 3 && !G.seasonOver(s); i++) { const f = G.myFixture(s)!; T.prepare(s, f); G.finishMyMatch(s, f, simulateOnce(s, f)); }
    const t = T.tdRead(s); expect(t.mode).toBe('off'); expect(t.awaitingNewSeason).toBe(true); expect(t.played).toBe(n); expect(t.w + t.d + t.l).toBe(n); expect(s.season).toBe(season); expect((s as any).gold || 0).toBe(gold0); expect(G.seasonOver(s)).toBe(true);
  });
  it('rotasyon: yorgun ilk 11 oyuncusu aynı mevkideki dinç yedekle değişir; olay günlüğe yazılır', () => {
    const s = mkSave('M-TR-4'); G.autoPick(s); const out = s.players.find((p) => p.id === s.lineupIds[5])!; out.fitness = 30; const cand = s.players.find((p) => s.benchIds.includes(p.id) && p.position === out.position); if (cand) cand.fitness = 95;
    T.start(s, 'until_back'); T.prepare(s, G.myFixture(s)!); if (cand) { expect(s.lineupIds).toContain(cand.id); expect(T.tdRead(s).log.some((l) => l.kind === 'rotation')).toBe(true); }
  });
  it('aynı maç için prepare iki kez uygulanmaz (idempotent)', () => {
    const s = mkSave('M-TR-4'); T.start(s, 'season'); const f = G.myFixture(s)!; T.prepare(s, f); const n = T.tdRead(s).log.length; T.prepare(s, f); expect(T.tdRead(s).log.length).toBe(n);
  });
});
import { simulateMatch } from '@fi/match-engine';
function simulateOnce(s: G.Save, f: G.Fixture) { return simulateMatch(G.matchConfig(s, f)); }
