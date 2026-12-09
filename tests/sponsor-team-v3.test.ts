import { describe, it, expect } from 'vitest';
import * as SH from '@fi/shared';
import { genSponsorOffers, SLOTS, slotFactor } from '../shared/src/clubcommerce';

const eco: any = { sponsors: { seed: 'x', active: [], offers: {} }, rep: 50, fans: 5000 };
describe('27/64 takım sponsorları', () => {
  it('yeni slotlar (tribün/yayın/şampiyonluk) üst aşamada açılır; şampiyonluk sponsoru yalnız 1.lik primi', () => {
    const lo = genSponsorOffers(eco, { sponsorPot: 1000, stage: 0, teams: 20, season: 1, extra: false }); expect(lo.broadcast).toBeUndefined();
    const hi = genSponsorOffers(eco, { sponsorPot: 1000, stage: 3, teams: 20, season: 1, extra: false }); expect(SLOTS.map((s) => s.id)).toEqual(expect.arrayContaining(['tribune', 'broadcast', 'champion']));
    for (const o of hi.champion) { expect(o.conds).toEqual([{ kind: 'top', target: 1, bonus: expect.any(Number) }]); expect(o.conds[0].bonus).toBeGreaterThan(o.pay * 10); }
    expect(hi.broadcast.length).toBeGreaterThan(0);
  });
  it('stadyum kalitesi/kapasitesi/yayın sistemi teklif değerini artırır; kalite yüksekse daha çok', () => {
    expect(slotFactor('stadium', { quality: 90, capacity: 40000 })).toBeGreaterThan(slotFactor('stadium', { quality: 30, capacity: 5000 }));
    expect(slotFactor('broadcast', { quality: 50, broadcast: 1.6 })).toBeGreaterThan(slotFactor('broadcast', { quality: 50, broadcast: 1 }));
    const a = genSponsorOffers(eco, { sponsorPot: 1000, stage: 3, teams: 20, season: 1, extra: false, quality: 20, capacity: 3000 }), b = genSponsorOffers(eco, { sponsorPot: 1000, stage: 3, teams: 20, season: 1, extra: false, quality: 95, capacity: 60000 });
    expect(b.stadium[0].pay).toBeGreaterThan(a.stadium[0].pay);
  });
  it('sponsor teklifi tamamen ekonomik: Sponsor tipinde güç/rating alanı yok', () => {
    const o = genSponsorOffers(eco, { sponsorPot: 1000, stage: 3, teams: 20, season: 1, extra: false }).main[0]; expect(Object.keys(o).filter((k) => /rating|power|ovr|skill/i.test(k))).toEqual([]); void SH;
  });
});
