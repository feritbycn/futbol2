import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { RealSponsors } from '../server/src/realSponsors';
import { dealStatus, applyTemplate, overlaps, quote, SP_SLOTS, PRICE_DEFAULTS, PACKAGE_DEFAULTS } from '@fi/shared';
import { ROLES, can } from '../server/src/adminAuth';
const D = 86_400_000; const T0 = Date.UTC(2026, 11, 15, 9);
const mk = () => { const c = { t: T0 }; const au: any[] = []; return { c, au, sv: new RealSponsors(new MemoryStore() as any, () => c.t, (e) => au.push(e)) }; };
const base = (o: any = {}) => ({ company: 'Deneme A.Ş.', title: 'T', slots: ['league'], startAt: T0 + D, endAt: T0 + 30 * D, amount: 50_000, currency: 'TRY', displayName: 'Deneme Markası', enabled: true, imageApproved: true, contact: 'gizli@firma.com', secret: 'GİZLİ NOT', ...o });
describe('Aşama 47–50: gerçek sponsorluk', () => {
  it('24 reklam alanı; varsayılan fiyat ve paketler; durum zamanla otomatik değişir (kariyer yılından bağımsız)', async () => {
    expect(SP_SLOTS.length).toBe(24); expect(PRICE_DEFAULTS.prices.main).toBe(15000); expect(PACKAGE_DEFAULTS.map((p) => p.price)).toEqual([2500, 5000, 10000, 15000]);
    const { sv, c } = mk(); const r: any = await sv.save(base(), 'o'); expect(r.ok).toBe(true); const id = r.deal.id; const st = async () => (await sv.list()).find((d) => d.id === id)!.status;
    expect(await st()).toBe('planned'); c.t = T0 + 2 * D; expect(await st()).toBe('active'); c.t = T0 + 31 * D; expect(await st()).toBe('ended'); expect(dealStatus({ startAt: 1, endAt: 9, enabled: true, paused: true, cancelled: false }, 5)).toBe('paused');
  });
  it('normal oyuncu görünümü yalnız sponsor adı/logo/şablon; para, iletişim, not yok; bitince kalkar; isim şablonu', async () => {
    const { sv, c } = mk(); await sv.save(base(), 'o'); c.t = T0 + 2 * D; const pv = JSON.stringify(await sv.publicView()); expect(pv).toContain('Deneme Markası'); for (const k of ['50000', 'GİZLİ', 'gizli@firma', 'amount', 'payments', 'secret', 'contact']) expect(pv).not.toContain(k);
    c.t = T0 + 40 * D; expect((await sv.publicView()).items.length).toBe(0); expect(applyTemplate('{sponsor} {league}', { sponsor: 'X Markası', league: 'Türkiye Elit Ligi' })).toBe('X Markası Türkiye Elit Ligi'); expect(applyTemplate('{sponsor} {season} Sezonu', { sponsor: 'X Markası', season: '2045/46' })).toBe('X Markası 2045/46 Sezonu');
  });
  it('parçalı ödeme, para birimleri ayrı toplanır, fazla ödeme reddedilir; rapor karışmaz', async () => {
    const { sv } = mk(); const a: any = await sv.save(base(), 'o'); const b: any = await sv.save(base({ currency: 'USD', amount: 1000, slots: ['market'] }), 'o');
    expect(await sv.addPayment(a.deal.id, 35_000, 'ilk', T0, 'o')).toMatchObject({ ok: true, paid: 35_000, remaining: 15_000 }); expect(await sv.addPayment(a.deal.id, 20_000, '', T0, 'o')).toMatchObject({ err: 'over_amount' }); await sv.addPayment(b.deal.id, 400, '', T0, 'o');
    const rev = await sv.revenue(); expect(rev.byMonth['2026-12']).toEqual({ TRY: 35_000, USD: 400 }); expect(rev.outstanding).toEqual({ TRY: 15_000, USD: 600 });
  });
  it('çakışan özel sponsorluk tespit edilir; görsel hakkı onayı olmadan yayın yok; tarih ve para doğrulaması', async () => {
    const { sv } = mk(); const a: any = await sv.save(base(), 'o'); const b: any = await sv.save(base({ company: 'Rakip' }), 'o'); expect(b.conflicts).toContain(a.deal.id); expect(overlaps([], { id: 'x', slots: ['main'], startAt: 0, endAt: 1, rotateSec: 0 } as any)).toEqual([]);
    expect(await sv.save(base({ logo: 'abc1', imageApproved: false }), 'o')).toMatchObject({ err: 'image_rights_required' }); expect(await sv.save(base({ endAt: T0 }), 'o')).toMatchObject({ err: 'bad_dates' }); expect(await sv.save(base({ amount: -5 }), 'o')).toMatchObject({ err: 'bad_amount' }); expect(await sv.save(base({ slots: ['yok'] }), 'o')).toMatchObject({ err: 'slots_required' });
  });
  it('gösterim kaydı gerçek: günlük sunum sınırı, tekil sayım, önizleme/test kaydedilmez, CSV', async () => {
    const { sv, c } = mk(); const a: any = await sv.save(base({ slots: ['animIntro'], dailyCap: 3 }), 'o'); c.t = T0 + 2 * D; const id = a.deal.id;
    for (let i = 0; i < 3; i++) expect(await sv.record(7, id, 'animIntro', 'show', 0)).toMatchObject({ allowed: true }); expect(await sv.record(7, id, 'animIntro', 'show', 0)).toMatchObject({ allowed: false }); expect(await sv.record(8, id, 'animIntro', 'show', 0)).toMatchObject({ allowed: true });
    await sv.record(7, id, 'animIntro', 'skip', 800); await sv.record(9, id, 'animIntro', 'show', 0, { test: true }); const s = (await sv.stats())[0]; expect(s.show).toBe(4); expect(s.uniq).toBe(2); expect(s.skip).toBe(1); expect(await sv.record(7, id, 'market', 'show', 0)).toMatchObject({ err: 'bad_slot' });
    expect((await sv.statsCsv()).split('\n')[0]).toContain('gosterim');
  });
  it('görsel yükleme yalnız png/jpeg/webp ve içerik doğrulaması', async () => { const { sv } = mk(); const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64'); expect((await sv.putImage(`data:image/png;base64,${png}`, 'o')).ok).toBe(true); expect(await sv.putImage(`data:image/png;base64,${Buffer.from('<svg/>').toString('base64')}`, 'o')).toMatchObject({ err: 'bad_image' }); expect(await sv.putImage('data:image/svg+xml;base64,AAAA', 'o')).toMatchObject({ err: 'bad_image' }); });
  it('hesaplayıcı, teklif durumları, kabul→sponsorluk dönüşümü ve PDF', async () => {
    expect(quote({ impressions: 100_000, cpm: 20, months: 1, naming: 500, real: false })).toEqual({ impressions: 100000, media: 2000, total: 2500, estimated: true }); const { sv } = mk();
    const o: any = await sv.saveOffer({ company: 'Firma', slots: ['main', 'league'], normalPrice: 22_500, specialPrice: 20_000, startAt: T0, endAt: T0 + 30 * D }, 'o'); expect(o.offer.discountPct).toBeCloseTo(11.1, 1); expect(await sv.acceptToDeal(o.offer.id, 'o')).toMatchObject({ err: 'not_accepted' });
    await sv.saveOffer({ id: o.offer.id, status: 'accepted' }, 'o'); const d: any = await sv.acceptToDeal(o.offer.id, 'o'); expect(d.ok).toBe(true); expect(d.deal.amount).toBe(20000); expect(await sv.acceptToDeal(o.offer.id, 'o')).toMatchObject({ err: 'already' });
    const pdf = await sv.offerPdf(o.offer.id); expect(pdf!.slice(0, 4).toString()).toBe('%PDF'); expect(pdf!.length).toBeGreaterThan(1500);
  });
  it('yetki: varsayılan yalnız owner; sponsor rolü finansı göremez, sponsor_finance görür', () => { expect(can(['economy'], 'sponsor.manage' as any)).toBe(false); expect(can(['owner'], 'sponsor.finance' as any)).toBe(true); expect(can(['sponsor'], 'sponsor.manage' as any)).toBe(true); expect(can(['sponsor'], 'sponsor.finance' as any)).toBe(false); expect(can(['sponsor_finance'], 'sponsor.finance' as any)).toBe(true); expect(Object.keys(ROLES)).toContain('sponsor'); });
});
import { permFor } from '../server/src/adminAuth';
describe('Aşama 47: RBAC yolları', () => { it('finansal uçlar sponsor.finance, diğerleri sponsor.manage; tanımsız yol owner', () => { expect(permFor('POST', '/admin/sponsor/deal/payment')).toBe('sponsor.finance'); expect(permFor('GET', '/admin/sponsor/revenue')).toBe('sponsor.finance'); expect(permFor('PUT', '/admin/sponsor/prices')).toBe('sponsor.finance'); expect(permFor('GET', '/admin/sponsor/deals')).toBe('sponsor.manage'); expect(permFor('POST', '/admin/sponsor/image')).toBe('sponsor.manage'); expect(permFor('GET', '/admin/sponsor/offer/pdf')).toBe('sponsor.finance'); }); });
