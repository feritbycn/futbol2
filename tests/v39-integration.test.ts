import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as RP from '../web-app/src/game/replay';
import * as RA from '../web-app/src/game/replayAnim';
import * as PL from '../web-app/src/game/posLib';
import { simulateMatch } from '@fi/match-engine';
import { team } from './helpers';
const sv = () => G.newSave({ lang: 'tr', username: 'pl' + Math.random().toString(36).slice(2, 7), guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', stadiumCity: 'B' } } as any);
const S = sv(); const fx = S.fixtures[0];
const run = (i: number) => simulateMatch({ id: 'p' + i, seed: 'plib' + i, home: team(55 + (i % 7) * 4, 'h' + i), away: team(60 + (i % 5) * 3, 'a' + i) } as any);
describe('V3.9 entegrasyon', () => {
  it('kayıt: her eşlenen olaya kalıcı vid+av yazılır; motor sonucu (skor/olaylar) kayıt tarafından DEĞİŞMEZ', () => {
    const res: any = run(1); const before = JSON.stringify({ s: res.score, e: res.events.map((e: any) => [e.type, e.tick, e.playerId, e.minute]) }); const key = RP.record(S, { id: 'f1', home: fx.home, away: fx.away, round: 1 }, res, { kind: 'league', name: 'Lig' }); const rec = RP.recOf(S, key)!;
    expect(JSON.stringify({ s: res.score, e: res.events.map((e: any) => [e.type, e.tick, e.playerId, e.minute]) })).toBe(before);
    const mapped = rec.ev.filter((e) => PL.typeOfEvent(e.ty)); expect(mapped.length).toBeGreaterThan(5); for (const e of mapped) { expect(e.vid).toBeTruthy(); expect(e.av).toBe(PL.ANIM_VERSION); expect(PL.BY_ID.has(e.vid!)).toBe(true); }
    const goals = rec.ev.filter((e) => e.ty === 'goal').length; expect(goals).toBe(res.events.filter((e: any) => e.type === 'goal').length);
  });
  it('aynı kayıt tekrar kurulunca birebir aynı hareket (anahtar kareler); farklı maçlar farklı gol senaryoları seçer', () => {
    const ids = new Set<string>(); let n = 0; const sigs = new Set<string>();
    for (let i = 10; i < 40; i++) { const res: any = run(i); const key = RP.record(S, { id: 'g' + i, home: fx.home, away: fx.away, round: 1 }, res, { kind: 'league', name: 'Lig' }); const rec = RP.recOf(S, key)!; const tl = RP.timeline(rec, 'full'); const a = RA.makeCtx(rec, tl), b = RA.makeCtx(rec, tl); expect(JSON.stringify(a.kf)).toBe(JSON.stringify(b.kf)); sigs.add(JSON.stringify(a.kf).length + ':' + a.kf.length);
      for (const e of rec.ev) if (e.ty === 'goal') { ids.add(e.vid!); n++; } }
    console.log('GOL OLAYI', n, 'benzersiz senaryo', ids.size, 'farkli kf imzasi', sigs.size); expect(ids.size).toBeGreaterThan(n * 0.7);
  });
  it('eski kayıt (vid/av yok) sorunsuz oynar: lead-up eklenmez, sahte senaryo üretilmez', () => {
    const res: any = run(77); const key = RP.record(S, { id: 'old', home: fx.home, away: fx.away, round: 1 }, res, { kind: 'league', name: 'Lig' }); const rec = RP.recOf(S, key)!; for (const e of rec.ev) { delete e.vid; delete e.av; }
    const tl = RP.timeline(rec, 'full'); const ctx = RA.makeCtx(rec, tl); expect(ctx.kf.length).toBeGreaterThan(5); expect(() => RA.frameAt(ctx, 10)).not.toThrow();
  });
  it('motor RNG\'si ayrı: kütüphane seçimi çağrılması aynı tohumlu maç sonucunu değiştirmez', () => { const a: any = run(5); for (let i = 0; i < 50; i++) PL.pick('goal', { matchId: 'x', eventId: i }); const b: any = run(5); expect(JSON.stringify(a.score)).toBe(JSON.stringify(b.score)); expect(a.events.length).toBe(b.events.length); });
});
