import { describe, it, expect } from 'vitest';
import { MatchEngine } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

function mk(auto: boolean) { const s = mkSave('M-TR-4'); G.autoPick(s); const f = G.myFixture(s)!; const cfg = G.matchConfig(s, f, auto ? { mode: 'auto' } : {}); const e = new MatchEngine(cfg); for (let i = 0; i < 300; i++) e.step(); return { e, side: f.home === G.MY_ID ? 'home' : 'away' } as const; }
const sd = (e: any, side: string) => e.sides[side];
describe('04 acil durumlar', () => {
  it('kaleci sakat, yedek/hak yok → sahadaki oyuncu kaleye geçer; maç durmaz; olay günlüğünde gerekçe', () => {
    const { e, side } = mk(true); const s = sd(e, side); s.subsUsed = 99; const gk = s.live.find((l: any) => l.active && l.pos === 'GK'); (e as any).injure(s, gk);
    const act = s.live.filter((l: any) => l.active); expect(act.length).toBe(10); expect(act.filter((l: any) => l.pos === 'GK').length).toBe(1); expect(act.find((l: any) => l.pos === 'GK').p.id).not.toBe(gk.p.id); expect(e.done).toBe(false);
    for (let i = 0; i < 4000 && !e.done; i++) e.step(); expect(e.done).toBe(true);
  });
  it('hak kalmadı: sahadaki sakat çıkar, 10 kişiyle devam (hak yaratılmaz); oyuncu sayısı 7 altına inerse maç organizasyon kuralıyla biter', () => {
    const { e, side } = mk(true); const s = sd(e, side); s.subsUsed = 99; const subs0 = s.subsUsed; const out = s.live.filter((l: any) => l.active && l.pos !== 'GK')[0]; (e as any).injure(s, out); expect(s.live.filter((l: any) => l.active).length).toBe(10); expect(s.subsUsed).toBe(subs0);
    for (const l of s.live.filter((x: any) => x.active && x.pos !== 'GK').slice(0, 3)) (e as any).sendOff(s, l, 1); expect(s.live.filter((l: any) => l.active).length).toBe(7); expect(e.done).toBe(false);
    (e as any).sendOff(s, s.live.filter((x: any) => x.active && x.pos !== 'GK')[0], 1); expect(e.done).toBe(true); const o = side === 'home' ? 1 : 0; const sc = e.score; expect(sc[o] - sc[1 - o]).toBeGreaterThanOrEqual(3);
  });
  it('kırmızı kart gören geri dönmez ve yerine oyuncu eklenmez', () => {
    const { e, side } = mk(true); const s = sd(e, side); const p = s.live.find((l: any) => l.active && l.pos !== 'GK'); (e as any).sendOff(s, p, 1); for (let i = 0; i < 3000 && !e.done; i++) e.step(); expect(p.active).toBe(false); expect(s.live.filter((l: any) => l.active).length).toBeLessThanOrEqual(10);
  });
});
