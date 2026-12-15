import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as G from '../web-app/src/game/state';
import * as P from '../web-app/src/game/packs';
import * as CM from '../web-app/src/game/clubMoney';
import { GOLD_IAP, DIAMOND_IAP, CLUB_MONEY, PACKS, PACK_TYPES } from '@fi/shared';
const root = join(__dirname, '..');
const mk = () => G.newSave({ lang: 'tr', username: 'MK', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any);
describe('Aşama 39: market', () => {
  it('katalog: altın/elmas miktarları bonus DAHİL ve belirtilen değerlerle; kulüp parası fiyatları', () => {
    expect(GOLD_IAP.map((p) => p.amount)).toEqual([100, 220, 600, 1250, 2700, 6000]); expect(GOLD_IAP.map((p) => p.bonus)).toEqual([0, 20, 100, 250, 700, 2000]); expect(DIAMOND_IAP.map((p) => p.amount)).toEqual([25, 55, 150, 320, 700, 1500]);
    expect(CLUB_MONEY.map((c) => [c.money, c.gold])).toEqual([[10_000, 25], [50_000, 100], [100_000, 180], [250_000, 400], [500_000, 750], [1_000_000, 1400]]);
  });
  it('görseller: 5 kategori + 3 ikon ayrı dosya olarak var; kullanılmayanlar kopyalanmadı; ekran bu dosyaları kullanır; sabit TL ödeme fiyatı arayüzde yok', () => {
    const d = join(root, 'web-app/public/assets/market'); for (const f of ['altin', 'elmas', 'para', 'paketler', 'takviyeler']) expect(existsSync(join(d, f + '.webp')), f).toBe(true); for (const f of ['ic-gold', 'ic-dollar', 'ic-diamond']) expect(existsSync(join(d, f + '.webp')), f).toBe(true);
    expect(readdirSync(d).filter((f) => /\.(png|jpg)$/i.test(f))).toEqual([]); const src = readFileSync(join(root, 'web-app/src/screens/market.tsx'), 'utf8'); expect(src).toMatch(/MK_IMG\[k\]/); expect(src).not.toMatch(/mk-bal/); expect(src).not.toMatch(/refTL|₺|TL\b/); const cm = readFileSync(join(root, 'web-app/src/ui/common.tsx'), 'utf8'); expect(cm).toMatch(/BAL_ICON\.gold/); expect(cm).not.toMatch(/BAL_ICON\.dollar/); expect(cm).toMatch(/market', \{ tab: 'altin' \}/);
  });
  it('kulüp parası: altınla, seviye kapısı, haftalık sınır, atomik; yetersiz altında değişmez', () => {
    const s: any = mk(); s.diamonds = 3000; const m0 = s.money; expect(CM.buyClubMoney(s, 10_000)).toEqual({ ok: true }); expect(s.money).toBe(m0 + 10_000); expect(s.diamonds).toBe(2994);
    expect(CM.buyClubMoney(s, 1_000_000)).toEqual({ ok: false, err: 'level' }); s.managerLevel = 20; s.diamonds = 100_000; for (let i = 0; i < 1; i++) expect(CM.buyClubMoney(s, 1_000_000).ok).toBe(true); expect(CM.buyClubMoney(s, 1_000_000).ok).toBe(false); expect(CM.buyClubMoney(s, 500_000).ok).toBe(true); const g1 = s.diamonds, m1 = s.money; expect(CM.buyClubMoney(s, 500_000)).toEqual({ ok: false, err: 'weekly_cap' }); expect([s.diamonds, s.money]).toEqual([g1, m1]);
    const t: any = mk(); t.diamonds = 5; expect(CM.buyClubMoney(t, 10_000)).toEqual({ ok: false, err: 'no_gold' }); expect(CM.buyClubMoney(t, 12_345)).toEqual({ ok: false, err: 'unknown' });
  });
  it('paketler: her türün olasılık toplamı %100; fiyat birimi gerçek ayardan', () => {
    for (const t of PACK_TYPES) expect(PACKS[t].table.reduce((a, r) => a + r[2], 0), t).toBe(100); const s: any = mk(); expect(['money', 'gold', 'diamond']).toContain(P.packCur('gold'));
  });
});
