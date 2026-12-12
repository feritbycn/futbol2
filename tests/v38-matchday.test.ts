import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as MD from '../web-app/src/game/matchday';
import { nextUserMatch } from '../web-app/src/game/fixtureHub';
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'md' + Math.random().toString(36).slice(2, 6), guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffffff'] } } as any); (s as any).seasonStarted = true; return s; };
const T0 = 1_800_000_000_000, MIN = 60_000;
const entry = (s: G.Save, now: number) => MD.tick(s, now)!;
describe('V3.8 maç günü bariyeri', () => {
  it('kayıt oluşur: kickoff>=hazırlık+0; publishAt=kickoff-60dk; remindAt=kickoff-10dk', () => {
    const s = mk(); s.nextMatchAt = T0 + 120 * MIN; const e = entry(s, T0); expect(e.status).toBe('DRAFT'); expect(e.kickoffAt - e.remindAt).toBe(10 * MIN); expect(e.kickoffAt - e.publishAt).toBeLessThanOrEqual(60 * MIN); expect(MD.gate(s, T0).ok).toBe(false);
  });
  it('sınır: kickoff-61 dk açıklanmaz; -60 açıklanır+kilit; -59 kilitli', () => {
    const s = mk(); s.nextMatchAt = T0 + 300 * MIN; const e = entry(s, T0); const k = e.kickoffAt;
    entry(s, k - 61 * MIN); expect(e.status).toBe('DRAFT'); expect(MD.isLocked(s)).toBe(false);
    entry(s, k - 60 * MIN); expect(e.status).toBe('PUBLISHED_LOCKED'); expect(MD.isLocked(s, k - 60 * MIN)).toBe(true);
    entry(s, k - 59 * MIN); expect(e.status).toBe('PUBLISHED_LOCKED');
  });
  it('T-10 bildirimi bir kez (dedupe), kickoff sonrası eski T-10 yazılmaz', () => {
    const s = mk(); s.nextMatchAt = T0 + 300 * MIN; const e = entry(s, T0); entry(s, e.remindAt + MIN); entry(s, e.remindAt + 2 * MIN); expect((s as any).nlog.filter((x: any) => x.key === 'match.t10').length).toBe(1);
    const n = mk(); n.nextMatchAt = T0 + 300 * MIN; const e2 = entry(n, T0); entry(n, e2.kickoffAt + 5 * MIN); expect((n as any).nlog.filter((x: any) => x.key === 'match.t10').length).toBe(0);
  });
  it('kapalı süre (2s/8s/24s/7g) maçı OYNATMAZ: READY_WAITING_USER, sonuç yok, aynı maç', () => {
    for (const h of [2, 8, 24, 168]) {
      const s = mk(); s.nextMatchAt = T0 + 60 * MIN; const e = entry(s, T0); const id = nextUserMatch(s)!.fixtureId; const pl = s.fixtures.filter((f) => f.played).length;
      entry(s, T0 + h * 3600_000); expect(e.status).toBe('READY_WAITING_USER'); expect(s.fixtures.filter((f) => f.played).length).toBe(pl); expect(nextUserMatch(s)!.fixtureId).toBe(id); expect(MD.view(s, T0 + h * 3600_000).waitMs).toBe(0);
    }
  });
  it('erken başlatma reddedilir; kickoff sonrası izinli; ikinci başlatma aynı kayıt (idempotent)', () => {
    const s = mk(); s.nextMatchAt = T0 + 90 * MIN; const e = entry(s, T0); const id = nextUserMatch(s)!.fixtureId; expect(MD.gate(s, T0 + 10 * MIN).ok).toBe(false);
    expect(MD.gate(s, e.kickoffAt + 1).ok).toBe(true); MD.markStarted(s, id, e.kickoffAt + 5000); const a = e.actualStartedAt; MD.markStarted(s, id, e.kickoffAt + 9000); expect(e.actualStartedAt).toBe(a); expect(e.status).toBe('IN_PROGRESS');
  });
  it('bitişten sonra sonraki hazırlık en az 60 dk (bitişten ölçülür), takvim sabit değil', () => {
    const s = mk(); s.nextMatchAt = T0 + 60 * MIN; const e = entry(s, T0); const id = nextUserMatch(s)!.fixtureId; MD.markStarted(s, id, e.kickoffAt + 1000); const fin = e.kickoffAt + 5 * 3600_000; MD.markFinished(s, id, fin); expect(e.status).toBe('FINISHED');
    const f = s.fixtures.find((q) => q.id === id)!; (f as any).played = true; (f as any).hg = 1; (f as any).ag = 0; const e2 = MD.ensure(s, fin + MIN); if (e2) { expect(e2.kickoffAt - fin).toBeGreaterThanOrEqual(60 * MIN); expect(e2.matchId).not.toBe(e.matchId); }
  });
  it('kilit zorlaması: açıklanmış kadro değişimi geri alınır; kullanılamaz oyuncu zorunlu düzeltmeye izin', () => {
    const s = mk(); s.nextMatchAt = T0 + 300 * MIN; const e = entry(s, T0); const real = Date.now; (Date as any).now = () => e.publishAt + 1; try {
      MD.tick(s, e.publishAt + 1); const nx = structuredClone(s); const spare = s.players.find((p) => !s.lineupIds.includes(p.id))!; nx.lineupIds = [spare.id, ...s.lineupIds.slice(1)]; expect(MD.enforce(s, nx)).toBe(true); expect(nx.lineupIds).toEqual(s.lineupIds);
      const hurt = structuredClone(s); hurt.players.find((p) => p.id === s.lineupIds[0])!.injury = { days: 5 } as any; hurt.lineupIds = [spare.id, ...s.lineupIds.slice(1)]; expect(MD.enforce(s, hurt)).toBe(false);
    } finally { (Date as any).now = real; }
  });
  it('eksik (10 kişilik) kadro kilitlenmeden önce onarılır; kilitliyken de tamamlanabilir (11 oyuncu gerekli hatası olmaz)', () => {
    const s = mk(); s.nextMatchAt = T0 + 300 * MIN; s.lineupIds = s.lineupIds.slice(0, 10); const e = entry(s, T0); MD.tick(s, e.publishAt + 1); expect(s.lineupIds.length).toBe(11);
    const c = structuredClone(s); c.lineupIds = c.lineupIds.slice(0, 10); const nx = structuredClone(c); nx.lineupIds = s.lineupIds.slice(); expect(MD.enforce(c, nx)).toBe(false);
  });
  it('30 maç üst üste: her biri açık başlatma ister, hazırlık atlanmaz, hiçbiri sessiz oynanmaz', () => {
    const s = mk(); (s as any).cups = { rights: [], archive: [], eds: [] }; let now = T0; s.nextMatchAt = now + 60 * MIN; let n = 0;
    for (let i = 0; i < 30; i++) { const m = nextUserMatch(s); if (!m) { console.log('nomatch', i); break; } const e = entry(s, now); expect(MD.gate(s, now).ok).toBe(false); now = e.kickoffAt + 2 * MIN; entry(s, now); expect(e.status).toBe('READY_WAITING_USER'); const g = MD.gate(s, now); expect(g.ok).toBe(true); MD.markStarted(s, m.fixtureId, now); now += 20 * MIN; MD.markFinished(s, m.fixtureId, now); const f = s.fixtures.find((q) => q.id === m.fixtureId); if (f) { (f as any).played = true; (f as any).hg = 0; (f as any).ag = 0; } else { console.log('nofx', i, m.fixtureId, m.comp); break; } n++; s.nextMatchAt = now + 60 * MIN; }
    expect(n).toBeGreaterThanOrEqual(30);
  });
});
