import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import { solveShift, NPC, protIndex, npGap, NPS, applyNpCfg } from '../web-app/src/game/newPlayer';
import { NP_DEFAULTS, validateNp, shiftPlayers } from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
const mk = (i: number) => G.newSave({ lang: 'tr', username: 'NP' + i, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: ['M-TR-4', 'M-TR-3', 'M-TR-4'][i % 3], gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 } } as any }) as any;
function winRate(gap: number, n: number, tag: string) {
  let w = 0; for (let i = 0; i < n; i++) { const s = mk(i); const f = G.myFixture(s)!; const home = f.home === G.MY_ID; const opp = home ? f.away : f.home; const my = G.setupPower(G.mySetup(s)).effective;
    const sh = solveShift((x) => G.setupPower(G.botSetup(s, opp, x)).effective, my, gap); const cfg: any = G.matchConfig(s, f); const o = G.botSetup(s, opp, sh); if (home) cfg.away = o; else cfg.home = o; cfg.seed = `${tag}:${i}`;
    const r = simulateMatch(cfg); const gf = home ? r.score[0] : r.score[1], ga = home ? r.score[1] : r.score[0]; if (gf > ga) w++; } return (100 * w) / n;
}
describe('Aşama 25: yeni menajer koruması', () => {
  it('doğrulama: varsayılan ayar geçerli; bozuk ayar reddedilir; kaydırma girdiyi değiştirmez ve tüm özellikleri kaydırır', () => {
    expect(validateNp(NP_DEFAULTS)).toEqual([]); expect(validateNp({ gaps: [1, 2] } as any)).toContain('gaps'); expect(validateNp({ rewardPct: { win: 100, draw: 120, loss: 35 } })).toContain('rewardPct'); expect(validateNp({ targets: Array(10).fill(120) })).toContain('targets'); expect(validateNp({ matches: 99 })).toContain('matches');
    const s = mk(1); const p = s.players.slice(0, 5); const before = JSON.stringify(p); const q = shiftPlayers(p, -7); expect(JSON.stringify(p)).toBe(before); expect(q[0].ovr).toBeLessThan(p[0].ovr); expect(shiftPlayers(p, 0)).toBe(p);
  });
  it('koruma yalnız ilk N maçta ve sunucu sayacı yerel sayaçtan küçük olamaz (yeniden kariyer ile tekrar kullanılamaz)', () => {
    NPS.done = null; expect(protIndex({ np: { done: 0 } })).toBe(0); expect(protIndex({})).toBe(0); expect(protIndex({ np: { done: 9 } })).toBe(9); expect(protIndex({ np: { done: 10 } })).toBeNull();
    NPS.done = 10; expect(protIndex({ np: { done: 0 } })).toBeNull(); // yeni kariyer/yerel sıfırlama: sunucu kaydı geçerli
    NPS.done = 4; expect(protIndex({ np: { done: 0 } })).toBe(4); NPS.done = null; expect(npGap(0)).toBe(NPC.gaps[0]); applyNpCfg({ enabled: false }); expect(protIndex({})).toBeNull(); applyNpCfg({ enabled: true });
  });
  it('kalibrasyon: 1/5/10. maç hedef galibiyet oranına yakın (çoklu simülasyon; zar değil rakip kurulumu)', () => {
    const r1 = winRate(NPC.gaps[0], 100, 'v1'), r5 = winRate(NPC.gaps[4], 100, 'v5'), r10 = winRate(NPC.gaps[9], 100, 'v10');
    console.log(`NP kalibrasyon: 1.maç %${r1} (hedef 90), 5.maç %${r5} (hedef 70), 10.maç %${r10} (hedef 50)`);
    expect(Math.abs(r1 - 90)).toBeLessThanOrEqual(12); expect(Math.abs(r5 - 70)).toBeLessThanOrEqual(13); expect(Math.abs(r10 - 50)).toBeLessThanOrEqual(13); expect(r1).toBeGreaterThan(r10 + 20); // garantili galibiyet yok: %100 değil
    expect(r1).toBeLessThan(100);
  }, 300000);
});

import { MemoryStore } from '../server/src/store';
import { NewPlayer } from '../server/src/newPlayer';
import { waitFor } from '../web-app/src/game/newPlayer';
describe('Aşama 25-26: sunucu sayacı ve bekleme süreleri', () => {
  it('sayaç hesap başına tek seferlik, idempotent, ileri atlatılamaz, test hesabı muaf; ayar gerekçeli/sürümlü; toplu özet', async () => {
    const st: any = new MemoryStore(); const aud: any[] = []; const test = new Set<number>([99]); const np = new NewPlayer(st, () => 1000, (e) => aud.push(e), async (u) => test.has(u));
    expect((await np.state(1)).remaining).toBe(10); expect((await np.complete(1, 'm-1', 0))).toMatchObject({ done: 1, counted: true }); expect((await np.complete(1, 'm-1', 0))).toMatchObject({ done: 1, counted: false });
    expect((await np.complete(1, 'm-2', 7))).toMatchObject({ done: 2, counted: true }); // idx ileri atlatmaz
    for (let i = 3; i <= 14; i++) await np.complete(1, 'm-' + i, i); expect((await np.state(1)).done).toBe(10); expect((await np.complete(1, 'm-x', 10)).counted).toBe(false);
    expect((await np.complete(99, 'm-1', 0))).toMatchObject({ done: 0, counted: false }); expect((await np.state(99)).exempt).toBe(true); expect((await np.complete(1, '../x', 0)).ok).toBe(false);
    expect(((await np.setCfg({ matches: 10 }, 'a')) as any).err).toBe('reason_required'); expect(((await np.setCfg({ gaps: [1], reason: 'deneme' }, 'a')) as any).err).toMatch(/invalid:gaps/);
    const ok: any = await np.setCfg({ enabled: false, reason: 'kapat' }, 'a'); expect(ok.cfg.version).toBe(2); expect(aud.length).toBe(1); expect((await np.cfg()).enabled).toBe(false);
    const f = await np.funnel(); expect(f.started).toBe(1); expect(f.steps[0].completed).toBe(1); expect(f.steps[9].completed).toBe(1); expect(f.note).toMatch(/Terk nedenleri/);
  });
  it('bekleme: 1–2. maç 0, 3. maç 1 dk, 4. 3 dk, 5. 5 dk, 6–10. 10 dk; koruma bitince (null) normal süre', () => {
    const want = [0, 0, 60, 180, 300, 600, 600, 600, 600, 600].map((x) => x * 1000); for (let i = 0; i < 10; i++) expect(waitFor(i, 140 * 60_000)).toBe(want[i]); expect(waitFor(null, 8_400_000)).toBe(8_400_000);
  });
});

import { NPS as NPS2 } from '../web-app/src/game/newPlayer';
describe('Aşama 25-26: oyun içi akış (10 maç)', () => {
  it('10 korumalı maç sonrası sayaç 10, her maç sonrası bekleme ayarlı, 11. maçta rakip kaydırma yok; aynı maç iki kez sayılmaz', () => {
    NPS2.done = null; NPS2.exempt = false; const s: any = mk(5); const before = Date.now(); const waits: number[] = []; const shifts: boolean[] = [];
    for (let i = 0; i < 10; i++) { const f = G.myFixture(s)!; const opp = f.home === G.MY_ID ? f.away : f.home; const base = G.setupPower(G.botSetup(s, opp, 0)).effective, used = G.setupPower(G.botSetup(s, opp)).effective; shifts.push(Math.abs(base - used) > 1);
      G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); waits.push(Math.max(0, s.nextMatchAt - Date.now())); }
    expect(s.np.done).toBe(10); expect(shifts.filter(Boolean).length).toBeGreaterThanOrEqual(8); // ilk 10 maçta rakip gerçekten dengelendi
    expect(waits[0]).toBeLessThan(1000); /* 2. maç 0 */ expect(waits[1]).toBeGreaterThan(50_000); expect(waits[1]).toBeLessThanOrEqual(60_000); /* 3. maç 1 dk */ expect(waits[3]).toBeGreaterThan(290_000); expect(waits[3]).toBeLessThanOrEqual(300_000); /* 5. maç 5 dk */ expect(waits[8]).toBeLessThanOrEqual(600_000); // 10. maç 10 dk
    expect(waits[9]).toBeGreaterThan(60 * 60_000); // 11. maç mevcut normal süre
    const f11 = G.myFixture(s)!; const o11 = f11.home === G.MY_ID ? f11.away : f11.home; expect(G.setupPower(G.botSetup(s, o11)).effective).toBe(G.setupPower(G.botSetup(s, o11, 0)).effective); void before;
  }, 120000);
});
