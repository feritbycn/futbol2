import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.60 gelen teklifler Global Pazar\'da', () => {
  it('Transfer rozeti sayan gelen teklifler Global Pazar üstünde listelenir (kabul/red) ve bildirim oraya gider', () => {
    const u = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(u).toContain('function IncomingOffers'); expect(u).toContain('<IncomingOffers />'); expect(u).toContain('G.acceptOffer'); expect(u).toContain('G.declineOffer'); expect(u).toContain('askConfirm');
    const st = readFileSync('web-app/src/game/state.ts', 'utf8'); expect(st).toContain("key: 'notif.offers', p: { n: s.offers.length }, go: 'gmarket'");
  });
});
