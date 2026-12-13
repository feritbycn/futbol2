import { describe, it, expect } from 'vitest';
import * as Shop from '../web-app/src/game/shop';
import * as K from '../web-app/src/game/cards';
import * as P from '../web-app/src/game/packs';
import * as G from '../web-app/src/game/state';
import * as D from '../web-app/src/game/discipline';
import { mkSave } from './simlib';

describe('sakat/cezalı kadro', () => {
  it('sakat/cezalı ilk 11 oyuncusu: otomatik en iyi kadro sakat ve cezalıları dışarıda bırakır; tedavi ürünü sakatlığı azaltır', () => {
    const s = mkSave('M-TR-4'); G.autoPick(s); const a = s.players.find((p) => p.id === s.lineupIds[3])!, b = s.players.find((p) => p.id === s.lineupIds[5])!;
    a.injury = { type: 'muscle', matchesLeft: 4 } as any; b.suspension = 2; G.autoPick(s); expect(s.lineupIds).not.toContain(a.id); expect(s.lineupIds).not.toContain(b.id); expect(s.lineupIds.length).toBe(11);
    const c = s.players.find((p) => p.id === s.lineupIds[2])!; c.injury = { type: 'muscle', matchesLeft: 4 } as any; D.disc(s).inv.treatPro = 1; const r = D.applyProduct(s, 'treatPro', c.id); expect(r.ok).toBe(true); expect((c.injury?.matchesLeft ?? 0)).toBeLessThan(4);
  });
});
