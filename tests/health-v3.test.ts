import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as D from '../web-app/src/game/discipline';
import * as Cups from '../web-app/src/game/cups';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const DAY = 86_400_000; const NOW = Date.UTC(2026, 0, 10, 12);
const sick = (s: G.Save, i: number, type: any, n: number) => { const p = s.players[i]; p.injury = { type, matchesLeft: n } as any; p.suspension = 0; return p; };
const ads = (s: G.Save) => { (D.disc(s) as any).cfg = S.mergeDiscCfg({ adsEnabled: true }); };
describe('44/64 sağlık merkezi', () => {
  it('tedavi minimum süreyi aşmaz: kas 1, diz 2, uzun 3 maç altına inmez; yorgunluk/darbe 0 olabilir; min altında ürün tüketilmez', () => {
    const s = mkSave('M-TR-1'); const d = D.disc(s); d.inv.treatPro = 9; d.inv.treatAdv = 9;
    const m = sick(s, 0, 'muscle', 5); expect(D.applyProduct(s, 'treatPro', m.id).ok).toBe(true); expect(m.injury!.matchesLeft).toBe(2); expect(D.applyProduct(s, 'treatPro', m.id).ok).toBe(true); expect(m.injury!.matchesLeft).toBe(1); expect(D.applyProduct(s, 'treatPro', m.id)).toEqual({ ok: false, err: 'min_reached' }); expect(d.inv.treatPro).toBe(7);
    const k = sick(s, 1, 'knee', 6); D.applyProduct(s, 'treatPro', k.id); D.applyProduct(s, 'treatPro', k.id); D.applyProduct(s, 'treatPro', k.id); expect(k.injury!.matchesLeft).toBe(2);
    const l = sick(s, 2, 'long', 20); D.applyProduct(s, 'treatPro', l.id); expect(l.injury!.matchesLeft).toBe(17); for (let i = 0; i < 9; i++) D.applyProduct(s, 'treatPro', l.id); expect(l.injury!.matchesLeft).toBeGreaterThanOrEqual(3);
    const f = sick(s, 3, 'fatigue', 2); D.applyProduct(s, 'treatAdv', f.id); expect(f.injury).toBeNull();
  });
  it('reklam: günde 2 (sağlık kategorisi), kalan sürenin %20’si (en az 1 maç); ağır sakatlık tek reklamla bitmez; doktor+fizyo oranı artırır; 3. reklam reddedilir', () => {
    const s = mkSave('M-TR-1'); ads(s); const a = sick(s, 0, 'long', 20), b = sick(s, 1, 'muscle', 10), c = sick(s, 2, 'muscle', 10);
    expect(D.rewardAd(s, 'health', a.id, NOW)).toMatchObject({ ok: true, info: { before: 20, after: 16 } }); expect(a.injury!.matchesLeft).toBeGreaterThan(0);
    expect(D.rewardAd(s, 'health', b.id, NOW)).toMatchObject({ ok: true, info: { before: 10, after: 8 } }); expect(D.rewardAd(s, 'health', c.id, NOW)).toEqual({ ok: false, err: 'category_limit' }); expect(c.injury!.matchesLeft).toBe(10);
    expect(D.rewardAd(s, 'health', c.id, NOW + DAY)).toMatchObject({ ok: true }); // ertesi gün yenilenir
    const t = mkSave('M-TR-1'); ads(t); t.staff.doctor = 5; t.staff.physio = 5; const x = sick(t, 0, 'muscle', 10); expect(D.staffHealth(t)).toBe(20); D.rewardAd(t, 'health', x.id, NOW); expect(x.injury!.matchesLeft).toBe(6); // %40
    const u = mkSave('M-TR-1'); ads(u); const y = sick(u, 0, 'muscle', 2); expect(D.rewardAd(u, 'health', y.id, NOW)).toMatchObject({ ok: true, info: { after: 1 } }); const z = sick(u, 1, 'muscle', 1); expect(D.rewardAd(u, 'health', z.id, NOW)).toEqual({ ok: false, err: 'min_reached' }); expect(D.catUse(u, 'health', NOW)).toBe(1); // reddedilen reklam hak yemez
  });
  it('sakat olmayana tedavi/reklam yok; aktif maçta kapalı', async () => {
    const s = mkSave('M-TR-1'); ads(s); D.disc(s).inv.treatBasic = 1; const h = s.players[5]; h.injury = null; expect(D.applyProduct(s, 'treatBasic', h.id)).toEqual({ ok: false, err: 'no_injury' }); expect(D.rewardAd(s, 'health', h.id, NOW)).toEqual({ ok: false, err: 'no_injury' }); expect(D.disc(s).inv.treatBasic).toBe(1);
    const L = await import('../web-app/src/game/live'); const k = sick(s, 6, 'muscle', 4); L.LIVE.id = 'm1'; expect(D.applyProduct(s, 'treatBasic', k.id)).toEqual({ ok: false, err: 'in_match' }); expect(D.rewardAd(s, 'health', k.id, NOW)).toEqual({ ok: false, err: 'in_match' }); L.LIVE.id = undefined; expect(k.injury!.matchesLeft).toBe(4);
  });
  it('doğal iyileşme takvimle tutarlı: dönüş günü, maç oynandıkça aynı kalır (kalan maç azalır, liste kayar); lig ve KUPA maçı birer maç düşürür', async () => {
    const s = mkSave('M-TR-1'); const p = sick(s, s.players.length - 1, 'muscle', 3); s.lineupIds = s.lineupIds.filter((i) => i !== p.id); const days0 = await D.upcomingOfficialDays(s); const rd0 = D.returnDayFrom(days0, 3); expect(rd0).toBe(days0[3]); expect(rd0).toBeGreaterThan(days0[0]);
    playRounds(s, 1, pol); expect(p.injury!.matchesLeft).toBe(2); const days1 = await D.upcomingOfficialDays(s); expect(D.returnDayFrom(days1, 2)).toBe(rd0);
    const ids = s.clubsInLeague.filter((x) => x !== 'ME').slice(0, 15); const ed = S.buildEdition('europe', s.season, [{ id: 'ME', strength: 90, country: 'TR' }, ...ids.map((id, i) => ({ id, strength: 70 - i, country: G.clubDef(s, id).country }))], 'ME', 38); Cups.cupsOf(s).eds.push(ed);
    const dd = await D.upcomingOfficialDays(s); expect(dd.length).toBeGreaterThan(days1.length); expect(Cups.playMine(s, ed.id, { force: true, auto: true }).ok).toBe(true); expect(p.injury!.matchesLeft).toBe(1);
    expect(D.returnDayFrom([], 1)).toBeNull();
  });
  it('mağaza: 10/25/50 elmas paketleri kataloğda; satın alma elmas düşer, envantere girer', () => {
    const s = mkSave('M-TR-1'); const c = D.cfgOf(s); expect([c.prices.treatBasic, c.prices.treatAdv, c.prices.treatPro]).toEqual([10, 25, 50]); s.diamonds = 60; expect(D.buyProduct(s, 'treatPro', 'H1').ok).toBe(true); expect(s.diamonds).toBe(10); expect(D.buyProduct(s, 'treatPro', 'H2')).toEqual({ ok: false, err: 'common.insufficient' }); expect(D.disc(s).inv.treatPro).toBe(1);
  });
});
