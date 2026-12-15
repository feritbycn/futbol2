import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as R from '../web-app/src/game/rental';
import { RENTAL_DEFAULTS, rentalOffers } from '../shared/src/rental';
const mk = () => G.newSave({ lang: 'tr', username: 'T', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-1', gender: 'male', colors: ['#123456', '#ffcc00'], emblem: { shape: 1, icon: 1, pattern: 1 }, stadiumName: 'A', slogan: 'x' } } as any);
describe('Aşama 61: kiralık futbolcu', () => {
  it('adaylar gerçek futbolcu (isim/uyruk/portre/mevki), asıl oyuncudan güçlü, tavan 95 aşılmaz, aynı GEN tekrar etmez', () => {
    const s = mk(); const offers = rentalOffers(7, 1_700_000_000_000, RENTAL_DEFAULTS); const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)!);
    for (const o of xi) { const c = R.candidates(s, o.id, offers, 95); const gens = c.map((x) => x.gen); expect(new Set(gens).size).toBe(gens.length); for (const k of c) { expect(k.gen).toBeGreaterThan(o.ovr); expect(k.gen).toBeLessThanOrEqual(95); expect(k.player.position).toBe(o.position); expect(k.player.name).not.toMatch(/^Kiralık/); expect(k.player.portrait).toBeTruthy(); expect(k.player.nationality).toBeTruthy(); expect(k.player.rental).toBe(true); expect(k.player.id.startsWith('rent-')).toBe(true); } }
  });
  it('önizleme = uygulanan (deterministik); tavanda anlamlı seçenek yoksa boş', () => {
    const s = mk(); const offers = rentalOffers(7, 1_700_000_000_000, RENTAL_DEFAULTS); const o = s.players.find((p) => s.lineupIds.includes(p.id) && p.position !== 'GK')!; const c = R.candidates(s, o.id, offers, 95)[0]; if (c) { const rec = { id: 'rn7-1', offerId: c.offer.id, matches: c.matches, boost: c.offer.boost, left: c.matches, via: 'free' as const, startedAt: 1 }; R.RS.cap = 95; const r = R.applyRental(s, rec, o.id); expect(r.ok).toBe(true); expect(R.rentalOf(s)!.player.name).toBe(c.player.name); expect(R.rentalOf(s)!.player.ovr).toBe(c.gen); expect(R.canRent(s, o.id)).toBe('already_active'); }
    const t = mk(); const top = t.players.find((p) => t.lineupIds.includes(p.id))!; (top as any).ovr = 95; expect(R.candidates(t, top.id, offers, 95)).toEqual([]);
  });
  it('mevki önerisi ilk 11 içinden; kiralama bitince kayıt silinir ve asıl oyuncu yerinde kalır', () => {
    const s = mk(); expect(s.lineupIds).toContain(R.suggestSlot(s)); const o = s.players.find((p) => s.lineupIds.includes(p.id) && p.position !== 'GK')!; const offers = rentalOffers(7, 1_700_000_000_000, RENTAL_DEFAULTS); const c = R.candidates(s, o.id, offers, 95)[0]; if (!c) return; R.applyRental(s, { id: 'rn7-1', offerId: c.offer.id, matches: 1, boost: c.offer.boost, left: 1, via: 'free', startedAt: 1 }, o.id); const rid = R.rentalOf(s)!.player.id;
    expect(R.countPlayed(s, ['x'], 'm0').counted).toBe(false); const r = R.countPlayed(s, [rid], 'm1'); expect(r.ended).toBe(true); expect(R.rentalOf(s)).toBeNull(); expect(s.lineupIds).toContain(o.id);
  });
});
