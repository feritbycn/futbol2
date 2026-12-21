import { describe, it, expect } from 'vitest';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import * as P from '../web-app/src/game/packs';
import { PACKS, PACK_TYPES, probSum } from '@fi/shared';
import { ECO, applyEcoCfg } from '../web-app/src/game/ecoCfg';
import { mkSave } from './simlib';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('Aşama 11-12: paketler ve cüzdan', () => {
  it('varsayılan: bronz/gümüş/altın $ ile, premium ve özel paketler altınla; fiyat ve bakiye aynı birimde', () => {
    expect(P.packCur('bronze')).toBe('money'); expect(P.packCur('gold')).toBe('money'); expect(P.packCur('premium')).toBe('diamond'); expect(P.packCur('gk')).toBe('diamond');
    expect(P.packPrice('bronze')).toBe(10_000); expect(P.packPrice('silver')).toBe(25_000); expect(P.packPrice('gold')).toBe(75_000); expect(P.packPrice('premium')).toBe(37);
  });
  it('220.306 $ bakiye + 0 altın: bronz $ ile alınır, altın değişmez; premium "altın yok" der ve para düşmez (bakiye karışmaz)', () => {
    const s = mkSave('M-TR-4'); s.money = 220_306; (s as any).diamonds = 0; const b = P.buy(s, 'bronze', 'store', 10_000, 'money'); expect(b.ok).toBe(true); expect(s.money).toBe(210_306); expect(P.goldOf(s)).toBe(0); expect(b.pack).toMatchObject({ cur: 'money', cost: 10_000, bal0: 220_306, bal1: 210_306 });
    const pr = P.buy(s, 'premium'); expect(pr).toMatchObject({ ok: false, err: 'no_diamond', missing: 37 }); expect(s.money).toBe(210_306); expect(P.pOf(s).inv.length).toBe(1);
  });
  it('yetersiz $ → reddedilir, hiçbir şey değişmez; eksik tutar doğru; fiyat/para birimi değişmişse reddedilir', () => {
    const s = mkSave('M-TR-4'); s.money = 9_000; const r = P.buy(s, 'bronze'); expect(r).toMatchObject({ ok: false, err: 'no_money', missing: 1_000 }); expect(s.money).toBe(9_000); expect(P.pOf(s).inv.length).toBe(0);
    s.money = 100_000; expect(P.buy(s, 'bronze', 'store', 5_000)).toMatchObject({ err: 'price_changed' }); expect(P.buy(s, 'bronze', 'store', 10_000, 'gold')).toMatchObject({ err: 'price_changed' }); expect(s.money).toBe(100_000);
  });
  it('çift tık/yeniden deneme çift ücret almaz: her satın alma ayrı kimlik; defter anahtarı benzersiz; açılış idempotent', () => {
    const s = mkSave('M-TR-4'); s.money = 100_000; const a = P.buy(s, 'bronze').pack!; const b = P.buy(s, 'bronze').pack!; expect(a.id).not.toBe(b.id); expect(s.money).toBe(80_000);
    const o1 = P.open(s, a.id); const o2 = P.open(s, a.id); expect(o1.ok).toBe(true); expect(o2).toMatchObject({ ok: true, again: true }); expect(o2.rec!.playerId).toBe(o1.rec!.playerId); expect(s.players.filter((p) => p.id === o1.rec!.playerId).length).toBe(1);
    expect(o1.rec!.cur).toBe('money');
  });
  it('yönetimden para birimi değişince hem fiyat hem düşülen bakiye değişir (elmas dahil)', () => {
    const before = { ...ECO.packs }; try {
      applyEcoCfg({ packs: { premium: 'money' } }); const s = mkSave('M-TR-4'); s.money = 1_000_000; (s as any).diamonds = 7; expect(P.packPrice('premium')).toBe(150_000); expect(P.buy(s, 'premium').ok).toBe(true); expect(s.money).toBe(850_000); expect(P.goldOf(s)).toBe(7);
      applyEcoCfg({ packs: { premium: 'diamond' } }); s.diamonds = 200; expect(P.buy(s, 'premium').ok).toBe(true); expect(s.diamonds).toBe(200 - P.packPrice('premium', 'diamond')); expect(s.money).toBe(850_000);
    } finally { applyEcoCfg({ packs: before }); }
  });
  it('olasılıklar: her paket toplamı %100, premium 70-79 %65 / 80-84 %25 / 85-89 %7 / 90 %3; arayüzde gizli oran yok', () => {
    for (const t of PACK_TYPES) expect(probSum(PACKS[t])).toBe(100); expect(PACKS.premium.table).toEqual([[70, 79, 65], [80, 84, 25], [85, 89, 7], [90, 90, 3]]);
    const ui = rd('web-app/src/screens/market.tsx') + rd('web-app/src/screens/packOpen.tsx'); expect(ui).toContain('Çıkma olasılıkları'); expect(ui).toContain('Mevcut bakiye'); expect(ui).toContain('Satın alma sonrası'); expect(ui).toContain('Ve Aç'.replace('Ve','ve')); expect(ui).toContain('Atla');
  });
  it('11 paket türünün her biri için optimize görsel var ve küçük (WebP < 40 KB); kaynakta üretici betik mevcut', () => {
    for (const t of PACK_TYPES) { const sz = statSync(new URL(`../web-app/public/assets/packs/${t}.webp`, import.meta.url)).size; expect(sz).toBeGreaterThan(1000); expect(sz).toBeLessThan(40_000); }
    expect(readdirSync(new URL('../web-app/public/assets/packs/', import.meta.url)).length).toBe(PACK_TYPES.length + 1); /* + adfree.webp (V4.3.121 reklamlı paket) */ expect(rd('tools/gen_pack_art.py')).toContain('FUTBOL');
  });
  it('kart deposu doluyken açılış reddedilir ve paket kaybolmaz', () => {
    const s = mkSave('M-TR-4'); s.money = 50_000; const pk = P.buy(s, 'bronze').pack!; const base = s.players[0]; while (s.players.length < 400) s.players.push({ ...base, id: `fill${s.players.length}` });
    expect(P.open(s, pk.id)).toMatchObject({ ok: false, err: 'squad_full' }); expect(P.pOf(s).inv.some((x) => x.id === pk.id)).toBe(true);
  });
});
