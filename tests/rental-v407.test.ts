import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as R from '../web-app/src/game/rental';
import { simulateMatch } from '@fi/match-engine';
import { rentalOffers, RENTAL_DEFAULTS, validateRental, TZ_OFFSET_MS } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { DiscService } from '../server/src/disc';
import { Rental } from '../server/src/rental';
const T0 = Date.UTC(2026, 0, 5) - TZ_OFFSET_MS + 3600_000;
const mkSrv = async () => { const st = new MemoryStore(); const clock = { t: T0 }; const d = new DiscService(st, () => clock.t); await d.setCfg({ adsEnabled: true }); const r = new Rental(st, () => clock.t, () => undefined, (u, pid) => d.consumeAd(u, 'rental', pid)); const ends: any[] = []; r.onEnd = (u, rec) => ends.push([u, rec.id]); return { st, clock, d, r, ends }; };
const verifiedAd = async (d: DiscService, uid: number, pid: string) => { const a: any = await d.start(uid, { cat: 'rental', pid }); const c: any = await d.commit(uid, a.nonce); return c.ok; };
const mk = () => G.newSave({ lang: 'tr', username: 'RT', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any);
describe('Aşama 28: kiralama — sunucu', () => {
  it('teklifler belirli, 3 seçenek ve aralıkta; süresi dolunca kimlik değişir; ayar doğrulanır', () => {
    const a = rentalOffers(5, T0, RENTAL_DEFAULTS), b = rentalOffers(5, T0 + 1000, RENTAL_DEFAULTS); expect(a).toEqual(b); expect(a.map((x) => x.matches)).toEqual([3, 2, 1]);
    for (const o of a) { const d = RENTAL_DEFAULTS.options.find((x) => x.matches === o.matches)!; expect(o.boost).toBeGreaterThanOrEqual(d.minBoost); expect(o.boost).toBeLessThanOrEqual(d.maxBoost); }
    expect(rentalOffers(5, T0 + 31 * 60_000, RENTAL_DEFAULTS)[0].id).not.toBe(a[0].id); expect(validateRental(RENTAL_DEFAULTS)).toEqual([]); expect(validateRental({ cap: 20 })).toContain('cap'); expect(validateRental({ options: [{ matches: 1, minBoost: 5, maxBoost: 2 }] })).toContain('options');
  });
  it('ilk bedava bir kez; reklamlı yalnız doğrulanmış reklamla; tek aktif; günlük 3; İstanbul gün sıfırlama', async () => {
    const { r, d, clock } = await mkSrv(); const off = async () => (await r.state(1)).offers;
    let o = (await off())[0]; const f = await r.start(1, o.id, 'free'); expect(f).toMatchObject({ ok: true }); expect((await r.start(1, o.id, 'free'))).toMatchObject({ ok: false, err: 'already_active' });
    const rid = (f as any).rental.id; for (let i = 0; i < o.matches; i++) await r.played(1, rid, 'm' + i); expect((await r.state(1)).active).toBeNull(); expect((await r.state(1)).freeAvailable).toBe(false);
    o = (await off())[1]; expect(await r.start(1, o.id, 'free')).toMatchObject({ err: 'free_used' }); expect(await r.start(1, o.id, 'ad')).toMatchObject({ err: 'ad_not_verified' });
    for (let k = 0; k < 3; k++) { o = (await off())[2]; expect(await verifiedAd(d, 1, o.id)).toBe(true); const s = await r.start(1, o.id, 'ad'); expect(s).toMatchObject({ ok: true }); await r.played(1, (s as any).rental.id, 'x' + k); }
    o = (await off())[2]; expect(await r.start(1, o.id, 'ad')).toMatchObject({ err: 'daily_limit' }); expect((await r.state(1)).adLeft).toBe(0);
    clock.t += 24 * 3600_000; o = (await off())[2]; expect((await r.state(1)).adLeft).toBe(3); expect(await verifiedAd(d, 1, o.id)).toBe(true); expect(await r.start(1, o.id, 'ad')).toMatchObject({ ok: true });
  });
  it('reklam jetonu tek kullanımlık; geçersiz/eski teklif reddedilir; bitişte bildirim tek kez; end idempotent', async () => {
    const { r, d, ends } = await mkSrv(); const o = (await r.state(2)).offers[2]; expect(await r.start(2, 'ro-yok', 'free')).toMatchObject({ err: 'offer_expired' });
    const s: any = await r.start(2, o.id, 'free'); const id = s.rental.id; expect(o.matches).toBe(1); const p1 = await r.played(2, id, 'a'); const p2 = await r.played(2, id, 'a'); expect(p1).toMatchObject({ ok: true, ended: true }); expect(p2).toMatchObject({ ok: true, ended: true }); expect(ends.length).toBe(1);
    expect(await verifiedAd(d, 2, o.id)).toBe(true); expect(await r.start(2, o.id, 'ad')).toMatchObject({ ok: true }); const o2 = (await r.state(2)).offers[2]; const act = (await r.state(2)).active!; await r.end(2, act.id); expect((await r.end(2, act.id)).had).toBe(false); expect(await r.start(2, o2.id, 'ad')).toMatchObject({ err: 'ad_not_verified' }); // ilk jeton tüketildi
  });
  it('aktif kiralama maxActiveDays sonra kendiliğinden kapanır (takılı kalmaz)', async () => {
    const { r, clock } = await mkSrv(); const o = (await r.state(3)).offers[0]; await r.start(3, o.id, 'free'); clock.t += 15 * 86400_000; expect((await r.state(3)).active).toBeNull();
  });
});
describe('Aşama 28: kiralama — istemci', () => {
  it('kiralık oyuncu s.players dışında; yalnız kurulumda asıl oyuncunun yerine geçer; güç artar; asıl oyuncu ilk 11 dışındaysa devre dışı', () => {
    const s: any = mk(); R.RS.cap = 95; const orig = s.players.find((p: any) => p.id === s.lineupIds[5]); const base = G.setupPower(G.mySetup(s)).effective;
    const ok = R.applyRental(s, { id: 'rn1-1', offerId: 'o', matches: 2, boost: 8, left: 2, via: 'free', startedAt: 1 }, orig.id); expect(ok.ok).toBe(true); expect(s.players.some((p: any) => p.rental || p.id.startsWith('rent-'))).toBe(false);
    const st = G.mySetup(s); expect(st.lineup.some((a: any) => a.player.id === 'rent-rn1-1')).toBe(true); expect(st.lineup.some((a: any) => a.player.id === orig.id)).toBe(false); expect(G.setupPower(st).effective).toBeGreaterThan(base); expect(s.lineupIds[5]).toBe(orig.id);
    expect(R.applyRental(s, { id: 'rn1-2', offerId: 'o', matches: 1, boost: 3, left: 1, via: 'free', startedAt: 1 }, orig.id)).toMatchObject({ ok: false, err: 'already_active' });
    s.lineupIds[5] = s.benchIds[0]; expect(R.why(s)).toBe('orig_out'); expect(G.mySetup(s).lineup.some((a: any) => a.player.id === 'rent-rn1-1')).toBe(false); expect(R.countPlayed(s, ['rent-rn1-1'], 'm').counted).toBe(true);
  });
  it('tavan 95; kazanç yoksa reddedilir; sakat oyuncu kiralanamaz', () => {
    const s: any = mk(); const p = s.players.find((x: any) => x.id === s.lineupIds[3]); p.ovr = 94; expect(R.makePlayer(p, 10, 95, 'z').ovr).toBeLessThanOrEqual(95); p.ovr = 95; expect(R.makePlayer(p, 10, 95, 'z')).toBeNull(); const q = s.players.find((x: any) => x.id === s.lineupIds[4]); q.injury = 3; expect(R.canRent(s, q.id)).toBe('unavailable');
  });
  it('lig maçı akışı: yalnız oynayınca 1 maç düşer, bitince eski oyuncu geri, çift bitirme tek sayar', () => {
    const s: any = mk(); R.RS.cap = 95; const orig = s.players.find((p: any) => p.id === s.lineupIds[7]); R.applyRental(s, { id: 'rn9-1', offerId: 'o', matches: 2, boost: 8, left: 2, via: 'free', startedAt: 1 }, orig.id);
    for (let i = 0; i < 2; i++) { const f = G.myFixture(s)!; const res = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, res); G.finishMyMatch(s, f, res); if (i === 0) { expect(s.rental.left).toBe(1); expect(res.players.some((x: any) => x.id === 'rent-rn9-1' && x.minutes > 0)).toBe(true); } }
    expect(s.rental).toBeUndefined(); expect(s.lineupIds).toContain(orig.id);
  });
});
