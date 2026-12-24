import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as R from '../web-app/src/game/rental';
import * as F from '../web-app/src/game/rentFlow';
import { rentalOffers, RENTAL_DEFAULTS, TZ_OFFSET_MS } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { DiscService } from '../server/src/disc';
import { Rental } from '../server/src/rental';

const h = vi.hoisted(() => ({ api: null as any, ad: null as any }));
vi.mock('../web-app/src/game/online', () => ({ api: (...a: any[]) => h.api(...a), getSess: () => ({ token: 't' }) }));
vi.mock('../web-app/src/game/ads', () => ({ playAd: (o: any) => h.ad(o), adMode: () => 'test' }));

const T0 = Date.UTC(2026, 0, 5) - TZ_OFFSET_MS + 3600_000;
const mk = () => G.newSave({ lang: 'tr', username: 'RO', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } } as any);
let s: any, srv: any, ads = 0;
const setup = async (freeUsed = true) => {
  const st = new MemoryStore(); const clock = { t: T0 }; const d = new DiscService(st, () => clock.t); await d.setCfg({ adsEnabled: true }); const r = new Rental(st, () => clock.t, () => undefined, (u, p) => d.consumeAd(u, 'rental', p));
  if (freeUsed) await st.kvPut('rental:acct:1', { n: 1, freeUsed: true, day: Math.floor((T0 + TZ_OFFSET_MS) / 86400000), adCount: 0, active: null, hist: [] });
  const calls: string[] = []; let drop = false;
  h.api = async (_m: string, p: string, b: any) => { calls.push(p); if (p.endsWith('/state')) return { ok: true, status: 200, data: await r.state(1) }; if (p.endsWith('/end')) return { ok: true, status: 200, data: await r.end(1, b.id) };
    if (p.endsWith('/start')) { const o: any = await r.start(1, b.offerId, b.via); if (drop) { drop = false; return { ok: false, status: 0, data: null }; } return { ok: o.ok, status: o.ok ? 200 : 400, data: o }; } return { ok: true, status: 200, data: {} }; };
  ads = 0; h.ad = async (o: any) => { ads++; const a: any = await d.start(1, o); await d.commit(1, a.nonce); return { ok: true }; };
  return { st, clock, d, r, calls, dropNext: () => { drop = true; } };
};
const mut = (f: any) => f(s); const get = () => s;
beforeEach(async () => { const m = new Map<string, string>(); (globalThis as any).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }; s = mk(); srv = await setup(); await R.syncRental(s); });
const pick = () => { const slot = R.suggestSlot(s); return { slot, c: R.candidates(s, slot)[0] }; };

describe('V4.3.220 kiralama işlemi', () => {
  it('reklam → tek kiralama, tek hak; çift dokunuş ikinci reklam/futbolcu üretmez', async () => {
    const { slot, c } = pick(); const [a, b] = await Promise.all([F.rentNow(c, slot, get, mut), F.rentNow(c, slot, get, mut)]);
    expect(a.ok).toBe(true); expect(b).toEqual({ ok: false, err: 'busy' }); expect(ads).toBe(1); expect(R.rentalOf(s)!.origId).toBe(slot); expect(R.rentalOf(s)!.player.ovr).toBe(c.gen); expect(R.rentalOf(s)!.left).toBe(c.matches); expect(R.RS.adLeft).toBe(2);
    expect(await F.rentNow(c, slot, get, mut)).toEqual({ ok: false, err: 'already_active' });
  });
  it('reklam tamamlanmazsa futbolcu yok, hak aynı', async () => {
    const { slot, c } = pick(); h.ad = async () => ({ ok: false, err: 'no_fill' }); expect(await F.rentNow(c, slot, get, mut)).toEqual({ ok: false, err: 'no_fill' }); expect(R.rentalOf(s)).toBeNull(); expect((await srv.r.state(1)).adLeft).toBe(3); expect(srv.calls.some((x: string) => x.endsWith('/start'))).toBe(false);
  });
  it('doğrulama geç gelirse ikinci reklam istenmez', async () => {
    const { slot, c } = pick(); let n = ''; h.ad = async (o: any) => { ads++; n = ((await srv.d.start(1, o)) as any).nonce; return { ok: false, err: 'verification_pending' }; };
    expect((await F.rentNow(c, slot, get, mut)).ok).toBe(false); await srv.d.commit(1, n); expect((await F.rentNow(c, slot, get, mut)).ok).toBe(true); expect(ads).toBe(1); expect((await srv.r.state(1)).adLeft).toBe(2);
  });
  it('başlatma yanıtı kaybolursa aynı kayıt kullanılır', async () => {
    const { slot, c } = pick(); srv.dropNext(); expect((await F.rentNow(c, slot, get, mut)).ok).toBe(true); expect(ads).toBe(1); expect(R.rentalOf(s)!.id).toBe((await srv.r.state(1)).active!.id); expect((await srv.r.state(1)).adLeft).toBe(2);
  });
  it('ilk kiralama reklamsız; teklif reklam sırasında yenilenirse izlenen reklam geçerli, sonra geçersiz', async () => {
    srv = await setup(false); await R.syncRental(s); const { slot, c } = pick(); expect((await F.rentNow(c, slot, get, mut)).ok).toBe(true); expect(ads).toBe(0);
    const x = await setup(); const o = (await x.r.state(1)).offers[0]; const tok = async () => { const a: any = await x.d.start(1, { cat: 'rental', pid: o.id }); await x.d.commit(1, a.nonce); }; await tok(); x.clock.t = o.expiresAt + 60_000; expect(await x.r.start(1, o.id, 'free')).toMatchObject({ err: 'offer_expired' }); expect(await x.r.start(1, o.id, 'ad')).toMatchObject({ ok: true });
    const y = await setup(); const o2 = (await y.r.state(1)).offers[0]; y.clock.t = o2.expiresAt + 6 * 60_000; expect(await y.r.start(1, o2.id, 'ad')).toMatchObject({ err: 'offer_expired' });
  });
  it('yerleştirme: yalnız aynı mevkide ve daha zayıf ilk 11 oyuncusu; futbolcu ve süre değişmez', async () => {
    const xi = s.lineupIds.map((id: string) => s.players.find((p: any) => p.id === id)); const two = xi.find((p: any) => xi.filter((q: any) => q.position === p.position).length > 1); if (!two) return; const oth = xi.find((p: any) => p.position === two.position && p.id !== two.id); oth.ovr = two.ovr;
    const c = R.candidates(s, two.id).at(-1)!; await F.rentNow(c, two.id, get, mut); const r0 = { ...R.rentalOf(s)! }; expect(R.moveRental(s, xi.find((p: any) => p.position !== two.position).id)).toBe(false); expect(R.moveRental(s, oth.id)).toBe(true);
    expect(R.rentalOf(s)).toMatchObject({ id: r0.id, left: r0.left, origId: oth.id }); expect(R.rentalOf(s)!.player.ovr).toBe(r0.player.ovr); const st = G.mySetup(s); expect(st.lineup.some((a: any) => a.player.rental)).toBe(true); expect(st.lineup.some((a: any) => a.player.id === two.id)).toBe(true); expect(st.lineup.some((a: any) => a.player.id === oth.id)).toBe(false);
  });
});
describe('V4.3.220 önerinin gösterim kuralları', () => {
  const calm = () => { for (const p of s.players) { p.injury = null; p.suspension = 0; } for (const id of s.lineupIds) s.players.find((p: any) => p.id === id).ovr = 60; };
  const play = (id: string) => { F.countStart(s, id); F.countStart(s, id); };
  beforeEach(() => { R.RS.offers = rentalOffers(1, Date.now(), RENTAL_DEFAULTS); calm(); });
  it('sorun varsa 3 maçta bir, sorunsuz kadroda 6 maçta bir; aynı maçta ikinci kez yok', () => {
    expect(F.needOf(s)).toBeNull(); expect(F.shouldOffer(s, 'm1')).toBe(false); s.players.at(-1).injury = { matchesLeft: 2 }; expect(F.needOf(s)).toBe('out'); expect(F.shouldOffer(s, 'm1')).toBe(true);
    F.markShown(s, 'm1'); expect(F.shouldOffer(s, 'm1')).toBe(false); play('m1'); expect(F.shouldOffer(s, 'm2')).toBe(false); play('m2'); expect(F.shouldOffer(s, 'm3')).toBe(false); play('m3'); expect(F.shouldOffer(s, 'm4')).toBe(true);
    calm(); expect(F.shouldOffer(s, 'm4')).toBe(false); play('m4'); play('m5'); play('m6'); expect(F.shouldOffer(s, 'm7')).toBe(true);
  });
  it('düşük güçlü/eksik kadro öncelikli; hak yoksa, kapalıysa, aktif kiralık varsa, çevrimdışıysa gösterilmez', () => {
    s.players.find((p: any) => p.id === s.lineupIds[4]).ovr = 50; expect(F.needOf(s)).toBe('weak'); expect(F.shouldOffer(s, 'a')).toBe(true);
    const off = (k: string, v: any) => { const o = (R.RS as any)[k]; (R.RS as any)[k] = v; const r = F.shouldOffer(s, 'a'); (R.RS as any)[k] = o; return r; };
    expect(off('adLeft', 0)).toBe(false); expect(off('adOk', false)).toBe(false); expect(off('enabled', false)).toBe(false); expect(off('loaded', false)).toBe(false); expect(off('offers', [])).toBe(false);
    s.rental = { id: 'x', origId: s.lineupIds[0], player: {}, left: 1 }; expect(F.shouldOffer(s, 'a')).toBe(false); delete s.rental; const id = s.lineupIds.pop(); expect(F.needOf(s)).toBe('missing'); s.lineupIds.push(id);
  });
});
