import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { MatchEngine } from '@fi/match-engine';
import * as WB from '../web-app/src/game/warBg';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf-8');
describe('V4.3.172 klan maçı canlı akışı', () => {
  it('logo dosyası var, üst çubuk yalnız klan maçında gösterir ve açar', () => { expect(existsSync(new URL('../web-app/public/assets/klan-mac/logo.webp', import.meta.url))).toBe(true); const c = rd('web-app/src/ui/common.tsx'); expect(c).toMatch(/hlive-clan/); expect(c).toMatch(/hl-clanlogo/); expect(c).toMatch(/!\(vm\.mode === 'live' && vm\.live\)/); });
  it('sunucu saatine bağlı: yarıda ara skor, aynı başlangıçtan aynı durum, bitince aktif olmaz, kısaltma = klan etiketi', async () => {
    const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000; const st = new MemoryStore(); const t = { v: T0 }; const svc = new ClanService(st, () => t.v); const war = new WarService(svc, st, () => t.v);
    const mkc = async (pre: string) => { const us: number[] = []; for (let i = 0; i < 10; i++) us.push(((await st.createUser({ username: `${pre}${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], `${pre}0`, { name: `Klan ${pre}`, tag: pre.toUpperCase().slice(0, 4), joinMode: 'open' }); for (let i = 1; i < 10; i++) await svc.join(us[i], `${pre}${i}`, c.id); return us; };
    const A = await mkc('ab'), B = await mkc('ba'); await war.findWars(A[0]); await war.findWars(B[0]); const made = await war.matchmake(); const w0: any = await war.getWar(made[0]); const u = w0.pairs![0][0]; const s1: any = await war.startMatch(u, w0.id); const cfg = s1.replay.res.cfg; const final = s1.replay.res.score as [number, number];
    const now = Date.now(); const key = 'war:test:0'; const b1 = WB.startWarBg({ key, cfg, side: s1.replay.mine, at: now - 60_000, skew: 0, tags: ['YLZ', 'MAÖ'] })!; expect(b1).toBeTruthy();
    expect(b1.home.short).toBe('YLZ'); expect(b1.cfg.home.short).toBe('YLZ'); expect(WB.getActive()).toBe(b1); expect(b1.done).toBe(false);
    const mid = b1.e.score as number[]; expect(mid[0]).toBeLessThanOrEqual(final[0]); expect(mid[1]).toBeLessThanOrEqual(final[1]); expect(parseInt(String(b1.e.displayMinute))).toBeGreaterThan(20); expect(parseInt(String(b1.e.displayMinute))).toBeLessThan(70); // ~yarıda
    expect(WB.startWarBg({ key, cfg, side: s1.replay.mine, at: now - 60_000, skew: 0 })).toBe(b1); // aynı anahtar tekrar başlatılmaz
    WB.stopWarBg(); const b2 = WB.startWarBg({ key: 'war:test:1', cfg, side: s1.replay.mine, at: now - 300_000 })!; expect(b2.done).toBe(true); expect(b2.e.score).toEqual(final); expect(WB.getActive()).toBeNull(); expect(WB.getAny()).toBe(b2); // bitti: üst çubuktan kalkar
    WB.stopWarBg();
  });
  it('liste süren maçın sonucunu sızdırmaz; sim sunucu saatine göre başlar', () => { const w = rd('web-app/src/screens/clanWars.tsx'); expect(w).toMatch(/st\[m\.idx\] === 'done'/); expect(w).toMatch(/at: cmds \? 0 : at \|\| /); const l = rd('web-app/src/screens/warLive.tsx'); expect(l).toMatch(/startWarBg/); expect(l).toMatch(/params\.tags/); });
  it('goller ve maç sonu bildirimi arka plan modülünde', () => { const b = rd('web-app/src/game/warBg.ts'); expect(b).toContain('clanToast'); expect(b).toContain('MT.ingest'); /* V4.3.180: normal maç bildirim sistemi */ });
  it('Takımım pitch ölçü geri beslemesi sönümlü', () => { expect(rd('web-app/src/screens/main.tsx')).toMatch(/Math\.abs\(p - h\) >= 6/); });
});
