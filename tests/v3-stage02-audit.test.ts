import { describe, it, expect } from 'vitest';
import { PAUSE_DEFAULT } from '../web-app/src/game/varCfg';
import { CT } from '../web-app/src/game/careerTime';
describe('V3 Aşama 02 denetimi: süre sabitleri (V2 işiyle sağlanan)', () => {
  it('olay duraklamaları: gol/kırmızı 2 sn, sakatlık 1,5 sn, devre arası 15 sn açık / 5 sn kapalı, penaltı+VAR ≤ 6 sn', () => {
    expect(PAUSE_DEFAULT.goal).toBe(2000); expect(PAUSE_DEFAULT.red).toBe(2000); expect(PAUSE_DEFAULT.injury).toBe(1500); expect(PAUSE_DEFAULT.halftime).toBe(15000); expect(PAUSE_DEFAULT.halftimeClosed).toBe(5000); expect(PAUSE_DEFAULT.penalty).toBeLessThanOrEqual(6000);
  });
  it('maç 5/10 dk, bekleme 15/30 dk, 3 ücretsiz atlama, reklamla %50', () => { expect([CT.matchOpenMin, CT.matchClosedMin, CT.waitOpenMin, CT.waitClosedMin, CT.freeJumps, CT.adReducePct]).toEqual([5, 10, 15, 30, 3, 50]); });
});
