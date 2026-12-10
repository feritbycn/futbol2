import { describe, it, expect } from 'vitest';
import * as Shop from '../web-app/src/game/shop';
import * as K from '../web-app/src/game/cards';
import * as P from '../web-app/src/game/packs';
import * as G from '../web-app/src/game/state';
import * as D from '../web-app/src/game/discipline';
import { mkSave } from './simlib';

describe('test modu kaynakları ve sakat/cezalı kadro', () => {
  it('test modu kapalıyken kaynak eklenmez; açıkken istenen miktarda TL/altın/elmas eklenir; geçersiz miktar reddedilir', () => {
    const s = mkSave('M-TR-4'); const m0 = s.money, d0 = s.diamonds; expect(Shop.grantTestResource(s, 'money', 5)).toMatchObject({ ok: false, err: 'test_off' }); K.setTestMode(s, true);
    expect(Shop.grantTestResource(s, 'money', 7_500_000).ok).toBe(true); expect(s.money).toBe(m0 + 7_500_000); expect(Shop.grantTestResource(s, 'diamonds', 321).ok).toBe(true); expect(s.diamonds).toBe(d0 + 321);
    expect(Shop.grantTestResource(s, 'gold', 4000).ok).toBe(true); expect(P.goldOf(s)).toBe(4000); K.setTestMode(s, false); expect(P.goldOf(s)).toBe(0);
    K.setTestMode(s, true); expect(Shop.grantTestResource(s, 'money', 0)).toMatchObject({ ok: false, err: 'bad_amount' }); expect(Shop.grantTestResource(s, 'money', -5).ok).toBe(false); expect(Shop.grantTestResource(s, 'money', 1e12).ok).toBe(false);
  });
  it('sakat/cezalı ilk 11 oyuncusu: otomatik en iyi kadro sakat ve cezalıları dışarıda bırakır; tedavi ürünü sakatlığı azaltır', () => {
    const s = mkSave('M-TR-4'); G.autoPick(s); const a = s.players.find((p) => p.id === s.lineupIds[3])!, b = s.players.find((p) => p.id === s.lineupIds[5])!;
    a.injury = { type: 'muscle', matchesLeft: 4 } as any; b.suspension = 2; G.autoPick(s); expect(s.lineupIds).not.toContain(a.id); expect(s.lineupIds).not.toContain(b.id); expect(s.lineupIds.length).toBe(11);
    const c = s.players.find((p) => p.id === s.lineupIds[2])!; c.injury = { type: 'muscle', matchesLeft: 4 } as any; D.disc(s).inv.treatPro = 1; const r = D.applyProduct(s, 'treatPro', c.id); expect(r.ok).toBe(true); expect((c.injury?.matchesLeft ?? 0)).toBeLessThan(4);
  });
});
