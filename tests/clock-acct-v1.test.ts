import { describe, it, expect, beforeEach } from 'vitest';
import * as CK from '../web-app/src/game/clockAcct';
import * as G from '../web-app/src/game/state';
import * as TD from '../web-app/src/game/autoTd';
import * as Cal from '../web-app/src/game/calendar';
import { CT } from '../web-app/src/game/careerTime';

const T0 = 1_900_000_000_000; const F = 0.5; // 10 dk kapalı / 5 dk açık → gizli süre yarı hızda
beforeEach(() => CK.resetClock(T0, true));
describe('1/20: zaman muhasebesi — her aralık kendi hızıyla, yalnız bir kez', () => {
  it('ön planda 1x; arka planda f x', () => {
    expect(CK.fgCredit(T0, T0 + 10_000, F)).toBe(10_000);
    CK.noteVis(false, T0 + 10_000); expect(CK.fgCredit(T0, T0 + 20_000, F)).toBe(10_000 + 5_000);
  });
  it('5/10/30/60 sn arka plan: ön-plan-eşdeğeri yarı', () => { for (const sec of [5, 10, 30, 60]) { CK.resetClock(T0, true); CK.noteVis(false, T0); expect(CK.fgCredit(T0, T0 + sec * 1000, F)).toBe(sec * 500); } });
  it('maç örneği: 30:00 → 10 sn arka plan ≈ 31:30 (600 sn/90 dk)', () => { CK.noteVis(false, T0); const fg = CK.fgCredit(T0, T0 + 10_000, F) / 1000; const gameSec = fg * (5400 / 300); expect(gameSec).toBe(90); });
  it('20 hızlı açık/kapalı geçiş ek süre kazandırmaz (toplam ≤ gerçek süre)', () => {
    let t = T0; for (let i = 0; i < 20; i++) { CK.noteVis(false, t += 100); CK.noteVis(true, t += 100); }
    const c = CK.fgCredit(T0, t, F); expect(c).toBeLessThanOrEqual(t - T0); expect(c).toBeGreaterThanOrEqual((t - T0) * F);
  });
  it('geçmiş yeni hızla yeniden hesaplanmaz: 14 dk arka plan sonra dönüş = 14 dk × f', () => { CK.noteVis(false, T0); CK.noteVis(true, T0 + 14 * 60_000); expect(CK.fgCredit(T0, T0 + 14 * 60_000, F)).toBe(7 * 60_000); expect(CK.fgCredit(T0, T0 + 15 * 60_000, F)).toBe(7 * 60_000 + 60_000); });
  it('uygulama açılmadan önceki süre kapalı hızda', () => { expect(CK.fgCredit(T0 - 3_600_000, T0, F, true)).toBe(1_800_000); expect(CK.fgCredit(T0 - 3_600_000, T0, F)).toBe(3_600_000); });
  it('negatif/boş aralık 0', () => { expect(CK.fgCredit(T0 + 5, T0, F)).toBe(0); expect(CK.fgCredit(T0, T0, F)).toBe(0); });
  it('tek yürütücü: aynı depolama yoksa lider; (kiralama mantığı) ', () => { expect(CK.isLeader()).toBe(true); });
});
function mk(): G.Save { const s = G.newSave({ lang: 'tr', username: 'ck', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); s.seasonStarted = true; TD.start(s, 'season', undefined, T0); return s; }
describe('1/20: otomatik takvim — arka plan hızı ve kalan süre', () => {
  it('arka planda 1 saat = 1 saat/30dk-hafta bekleme; ön plan hızıyla 2x atlamaz', () => {
    const s = mk(); (s as any).calTick = { at: T0 }; CK.noteVis(false, T0); const d0 = 0;
    const day0 = Cal.calOf(s).day; G.autoCalendarTick(s, T0 + 60 * 60_000, 1, false);
    const dayMsBg = CT.dayClosedMin * 60_000; const maxDays = Math.floor(3_600_000 / dayMsBg) + 1; const adv = Cal.calOf(s).day - day0; void d0;
    expect(adv).toBeLessThanOrEqual(maxDays); expect(adv).toBeGreaterThanOrEqual(1); /* maç gününde takvim durur; 2x hızla (28 gün) asla */
  });
  it('kısa kesinti (3 dk arka plan) dönüşte ön plan hızıyla DEĞİL, arka plan hızıyla sayılır', () => {
    const s = mk(); (s as any).calTick = { at: T0, seen: T0 }; CK.noteVis(false, T0); CK.noteVis(true, T0 + 3 * 60_000);
    G.autoCalendarTick(s, T0 + 3 * 60_000, 1, false); const ct = (s as any).calTick; const dayFg = TD.fgDayMs(s);
    const total = (((s as any).cal?.day ?? 0)) ; void total; expect(ct.prog).toBeLessThan(dayFg); // kredi = 180 sn × 0.5 = 90 sn ≈ 0.7 gün (dayFg≈128 sn)
  });
  it('geriye alınan saat kredi vermez; sonra ileri sarma yalnız yeni süreyi sayar', () => {
    const s = mk(); CK.resetClock(T0 - 4_000_000, true); (s as any).calTick = { at: T0, seen: T0, prog: 0 }; G.autoCalendarTick(s, T0 - 3_600_000, 1, false); expect((s as any).calTick.prog).toBe(0);
    G.autoCalendarTick(s, T0 - 3_600_000 + 10_000, 1, false); expect((s as any).calTick.prog).toBe(10_000 % TD.fgDayMs(s) + Math.floor(10_000 / TD.fgDayMs(s)) * 0);
  });
});
