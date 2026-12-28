import { describe, it, expect, beforeEach } from 'vitest';
import * as SG from '../web-app/src/game/saveguard';
import * as G from '../web-app/src/game/state';
import { TRAININGS } from '@fi/shared';
import { mkSave } from './simlib';

class LimitedStorage { m = new Map<string, string>(); constructor(public limit: number) {}
  get length() { return this.m.size; } key(i: number) { return [...this.m.keys()][i] ?? null; } getItem(k: string) { return this.m.get(k) ?? null; } removeItem(k: string) { this.m.delete(k); }
  used(except?: string) { let n = 0; for (const [k, v] of this.m) if (k !== except) n += k.length + v.length; return n; }
  setItem(k: string, v: string) { if (this.used(k) + k.length + v.length > this.limit) { const e: any = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } this.m.set(k, v); } clear() { this.m.clear(); } }

describe('depolama dolu ve antrenman düzeltmeleri', () => {
  beforeEach(() => { (globalThis as any).localStorage = new LimitedStorage(1_000_000); });
  it('kota dolunca eski yedekler boşaltılır ve kayıt YİNE de başarılı olur; veri okunur', () => {
    const big = JSON.stringify({ x: 'a'.repeat(300_000) }); for (let i = 0; i < 4; i++) expect(SG.write(JSON.stringify({ x: 'b'.repeat(150_000 + i) }), { force: true, now: 1_000_000 + i * 600_000 }).ok).toBe(true);
    const r = SG.write(big, { force: true, now: 9_000_000 }); expect(r.ok).toBe(true); expect(SG.read()!.json).toBe(big);
  });
  it('kayıt gerçekten sığmıyorsa hata görünür ve eski geçerli kayıt korunur (silinmez)', () => {
    const ok = JSON.stringify({ x: 'a'.repeat(100_000) }); expect(SG.write(ok, { now: 1 }).ok).toBe(true); let n = 7; const huge = JSON.stringify({ x: Array.from({ length: 2_000_000 }, () => String.fromCharCode(48 + ((n = (n * 16807) % 2147483647) % 70) + (n % 9000))).join('') }); /* sıkışmayan veri */ const r = SG.write(huge, { force: true, now: 2 }); expect(r.ok).toBe(false); expect(r.error).toBe('quota'); expect(SG.read()!.json).toBe(ok);
  });
  it('toplu antrenman: 11+ oyuncuda %10, 18+ oyuncuda %20 indirim; toplam = birim × oyuncu; para tek tek düşer', () => {
    expect(G.bulkDiscount(10)).toBe(0); expect(G.bulkDiscount(11)).toBe(0.1); expect(G.bulkDiscount(22)).toBe(0.2);
    const s = mkSave('M-TR-4'); s.money = 1e9; const tid: any = TRAININGS.find((t) => !t.team && t.id !== 'gkReflex')!.id; const n = G.squadTrainTargets(s, tid).length, unit = G.squadUnitCost(s, tid), base = TRAININGS.find((t: any) => t.id === tid)!.cost;
    expect(unit).toBe(Math.round(base * (1 - G.bulkDiscount(n)))); expect(G.squadTrainCost(s, tid)).toBe(unit * n); const m0 = s.money; const r = G.trainSquad(s, tid); expect(r.ok).toBe(true); expect(m0 - s.money).toBe(unit * (r.n || 0));
  });
});
