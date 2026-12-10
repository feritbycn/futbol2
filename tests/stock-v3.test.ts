import { describe, it, expect } from 'vitest';
import * as K from '../web-app/src/game/stock';
import * as P from '../web-app/src/game/packs';
import * as G from '../web-app/src/game/state';
import { CARD_STORE_MAX, rarityOf, generatePlayer, createRng } from '@fi/shared';
import { mkSave } from './simlib';

const fill = (s: G.Save, n: number) => { const r = createRng('fill'); for (let i = 0; i < n; i++) { const p = generatePlayer(r.fork(`x${i}`), { gender: s.club.gender, ovr: 45 + (i % 45), index: 900 + i }); p.id = `F${i}`; s.players.push(p); } };
import * as C from '../web-app/src/game/club';
describe('kart deposu (400) ve toplu satış', () => {
  it('maaş yükü yalnız en yüksek 30 maaşı kapsar; depo kartları maaşı şişirmez', () => { const s = mkSave('M-TR-4'); const base = C.wageBill(s), n0 = s.players.length; fill(s, 300); for (const p of s.players.slice(-300)) p.contract.salary = 1; expect(C.wageBill(s)).toBe(base + Math.max(0, 30 - n0)); const all = s.players.reduce((a, p) => a + p.contract.salary, 0); expect(all).toBeGreaterThan(base); });
  it('limit 400: 30\'dan sonra da paket açılır; 400\'de dolu der, kart satınca açılır', () => {
    expect(CARD_STORE_MAX).toBe(400); const s = mkSave('M-TR-4'); (s as any).gold = 1000; fill(s, 60 - s.players.length + 10); expect(s.players.length).toBeGreaterThan(30);
    const pk = P.buy(s, 'bronze').pack!; expect(P.open(s, pk.id).ok).toBe(true); fill(s, CARD_STORE_MAX - s.players.length); const pk2 = P.buy(s, 'bronze').pack!; expect(P.open(s, pk2.id)).toMatchObject({ ok: false, err: 'squad_full' });
    G.autoPick(s); const ex = K.list(s, { rarity: 'all', pos: 'all', q: '', sort: 'ovr' }).slice(0, 5).map((p) => p.id); expect(K.sellMany(s, ex).ok).toBe(true); expect(P.open(s, pk2.id).ok).toBe(true);
  });
  it('filtre: nadirliğe göre; ilk 11/yedek/kiralık/korunan listede yok ve satılamaz; sıralama', () => {
    const s = mkSave('M-TR-4'); fill(s, 80); G.autoPick(s); const prot = s.lineupIds[0]; const kept = s.players.find((p) => !K.isProtected(s, p))!; K.keep(s, kept.id, true);
    for (const r of ['bronze', 'silver', 'gold'] as const) { const l = K.list(s, { rarity: r, pos: 'all', q: '', sort: 'ovr' }); expect(l.every((p) => rarityOf(p.ovr) === r)).toBe(true); }
    const all = K.list(s, { rarity: 'all', pos: 'all', q: '', sort: 'ovr' }); expect(all.some((p) => p.id === prot || p.id === kept.id)).toBe(false); expect(all.every((p, i) => i === 0 || all[i - 1].ovr >= p.ovr)).toBe(true);
    const m0 = s.money, n0 = s.players.length; expect(K.sellMany(s, [prot, kept.id])).toMatchObject({ ok: false, err: 'none_selected' }); expect(s.money).toBe(m0); expect(s.players.length).toBe(n0);
  });
  it('toplu satış: fiyat %40 piyasa değeri, para defterine tek kayıt, en az 18 oyuncu kalır, satılanlar kadrodan çıkar', () => {
    const s = mkSave('M-TR-4'); fill(s, 60); G.autoPick(s); const ids = K.list(s, { rarity: 'bronze', pos: 'all', q: '', sort: 'ovr' }).map((p) => p.id); expect(ids.length).toBeGreaterThan(3); const exp = s.players.filter((p) => ids.includes(p.id)).reduce((t, p) => t + K.quickPrice(p), 0); const m0 = s.money;
    const r = K.sellMany(s, ids); expect(r.ok).toBe(true); expect(r.total).toBe(exp); expect(s.money).toBe(m0 + exp); expect(s.players.some((p) => ids.includes(p.id))).toBe(false);
    const rest = s.players.map((p) => p.id); const r2 = K.sellMany(s, rest); expect(s.players.length).toBeGreaterThanOrEqual(K.MIN_KEEP); expect(r2.sold).toBeLessThan(rest.length);
  });
});
