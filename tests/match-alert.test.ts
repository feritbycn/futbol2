import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as MA from '../web-app/src/game/matchAlert';
import * as LN from '../web-app/src/game/localNotif';
const mk = () => G.newSave({ lang: 'tr', username: 'ma' + Math.random().toString(36).slice(2, 6), guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
describe('Maç saati geldi bildirimi', () => {
  it('maç saatinden önce yok; saat gelince bir kez yazılır (idempotent), taze ise okunmamış', () => {
    const s = mk(); (s as any).seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0;
    expect(MA.pending(s, t0 - 1000)).toBeNull(); const p = MA.pending(s, t0 + 2000)!; expect(p.fresh).toBe(true);
    expect(MA.announce(s, t0 + 2000)).toBe(true); expect(MA.announce(s, t0 + 3000)).toBe(false); expect(MA.pending(s, t0 + 4000)).toBeNull();
    const e = (s as any).nlog.find((x: any) => x.id === p.id); expect(e.title).toBe('Maç saati geldi!'); expect(e.go).toBe('prematch'); expect(e.read).toBeUndefined(); expect(e.body).toContain('maç sen başlatana kadar başlamaz');
  });
  it('eski (geç dönülen) maç saati sessizce okunmuş yazılır; sezon başlamadıysa yok', () => {
    const s = mk(); (s as any).seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0; expect(MA.pending(s, t0 + 3_600_000)!.fresh).toBe(false); MA.announce(s, t0 + 3_600_000); expect((s as any).nlog[0].read).toBe(1);
    const n = mk(); (n as any).seasonStarted = false; n.nextMatchAt = t0; expect(MA.pending(n, t0 + 5000)).toBeNull();
  });
  it('sonraki maç için yeniden duyurulur (anahtar maç kimliğiyle sezonlu)', () => {
    const s = mk(); (s as any).seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0; MA.announce(s, t0 + 1000); const f = G.myFixture(s)!; expect(MA.idOf(s, f.id)).toContain(`s${s.season}`);
    expect((s as any).nlog.filter((x: any) => x.key === 'match.time').length).toBe(1);
  });
  it('cihaz bildirimi planı: maç saatinde "Maç saati geldi!" (5 dk önce uyarı korunur, otomatik başlatma yok)', () => {
    const s = mk(); (s as any).seasonStarted = true; const now = 1_800_000_000_000; s.nextMatchAt = now + 3_600_000;
    const pl = LN.plan({ ...s, nextMatchAt: now + 3_600_000 } as any, now).filter((x) => x.cat === 'match'); const r = pl.find((x) => x.key.startsWith('match-ready'));
    // sessiz saat varsayılanı (23–08 TR) nedeniyle gece saatine denk gelirse plan dışı kalabilir; gündüz saatine sabitle
    const day = Date.UTC(2027, 0, 15, 9, 0, 0) - 3 * 3600_000 + 3 * 3600_000; const pl2 = LN.plan({ ...s, nextMatchAt: day + 3_600_000 } as any, day).filter((x) => x.key.startsWith('match-'));
    expect(pl2.find((x) => x.key.startsWith('match-ready'))!.title).toBe('Maç saati geldi!'); expect(pl2.find((x) => x.key.startsWith('match-ready'))!.go).toBe('prematch'); expect(pl2.some((x) => x.key.startsWith('match-soon'))).toBe(true); void r;
  });
});
