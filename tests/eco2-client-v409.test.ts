import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { applyEco2, migrated } from '../web-app/src/game/eco2';
import * as P from '../web-app/src/game/packs';
import { mkSave } from './simlib';
const root = join(__dirname, '..'); const rd = (f: string) => readFileSync(join(root, f), 'utf8');
describe('Aşama 70-71: istemci geçişi, iki para birimi, market', () => {
  it('geçiş: 10.000 + 101 + 50 → 10.000 Altın + 76 Elmas; ikinci çağrı etkisiz; arşiv saklanır', () => {
    const s: any = mkSave('M-TR-4'); s.money = 10_000; s.gold = 101; s.diamonds = 50; const r = applyEco2(s, 4, 5); expect(r.done).toBe(true); expect([s.money, s.diamonds, s.gold]).toEqual([10_000, 76, 0]); expect(s.eco2.before).toEqual({ money: 10_000, gold: 101, diamonds: 50 }); expect(migrated(s)).toBe(true);
    expect(applyEco2(s, 4, 6).done).toBe(false); expect([s.money, s.diamonds]).toEqual([10_000, 76]);
  });
  it('premium fiyatlar elmas: Premium paket 37; ödül altını elmasa yukarı yuvarlanır; yetersizde değişmez', () => {
    const s: any = mkSave('M-TR-4'); s.diamonds = 0; expect(P.packCur('premium')).toBe('diamond'); expect(P.packPrice('premium')).toBe(37); expect(P.buy(s, 'premium').ok).toBe(false); expect(s.diamonds).toBe(0); P.addGold(s, 5); expect(s.diamonds).toBe(2);
  });
  it('arayüz: üst barda yalnız ALTIN ve ELMAS; Market 4 sekme (PARA yok); dolar sembolü kalmadı', () => {
    const c = rd('web-app/src/ui/common.tsx'); const hb = c.slice(c.indexOf('hdr-bal'), c.indexOf('hdr-bal') + 700); expect(hb).toMatch(/tab: 'altin'/); expect(hb).toMatch(/tab: 'elmas'/); expect(hb).not.toMatch(/Dolar|dollar/);
    const m = rd('web-app/src/screens/market.tsx'); expect(m).not.toMatch(/\['para'/); expect(m).toMatch(/\['paketler'/); expect(m).toMatch(/\['takviyeler'/); expect(m).not.toMatch(/\$\$\{/);
  });
});
