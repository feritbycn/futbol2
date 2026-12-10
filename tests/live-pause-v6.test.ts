import { describe, it, expect, beforeEach } from 'vitest';
import { holdFor, stateOf } from '../web-app/src/game/matchHold';
import { VC, mergeVarCfg } from '../web-app/src/game/varCfg';
import * as MT from '../web-app/src/game/matchToasts';
import * as G from '../web-app/src/game/state';
import * as MS from '../web-app/src/game/matchservice';
import { useStore } from '../web-app/src/game/store';
import { headerVM } from '../web-app/src/game/headerState';
import { CT } from '../web-app/src/game/careerTime';

describe('duraklatma kuralları (saf)', () => {
  beforeEach(() => { VC.cfg = mergeVarCfg(null); });
  it('süreler: gol/kırmızı/penaltı 2 sn, sakatlık 1,5 sn; sarı/ofsayt/değişiklik duraklatmaz', () => {
    expect(holdFor([{ type: 'goal' }])).toEqual({ ms: 2000, kind: 'goal' }); expect(holdFor([{ type: 'red' }])?.ms).toBe(2000); expect(holdFor([{ type: 'secondYellow' }])?.kind).toBe('red');
    expect(holdFor([{ type: 'penaltyAwarded' }])?.ms).toBe(2000); expect(holdFor([{ type: 'injury' }])?.ms).toBe(1500);
    for (const t of ['yellow', 'offside', 'sub', 'foul', 'corner', 'shot']) expect(holdFor([{ type: t }])).toBeNull();
  });
  it('aynı tick: toplanmaz, en uzun; VAR inceleme süresi kadar; admin ayarı geçerli; 0 = kapalı', () => {
    expect(holdFor([{ type: 'penaltyAwarded' }, { type: 'penaltyScored' }])?.ms).toBe(2000);
    expect(holdFor([{ type: 'varReview', data: { subject: 'goal' } }])).toEqual({ ms: 3500, kind: 'var' });
    VC.cfg = mergeVarCfg({ pause: { goal: 5000, injury: 0 } }); expect(holdFor([{ type: 'goal' }])?.ms).toBe(5000); expect(holdFor([{ type: 'injury' }])).toBeNull();
    VC.cfg = mergeVarCfg({ enabled: false }); expect(holdFor([{ type: 'varReview', data: { subject: 'goal' } }])).toBeNull();
  });
  it('ikon durumu', () => { expect(stateOf(undefined)).toBe('play'); expect(stateOf('goal')).toBe('pause'); expect(stateOf('var')).toBe('var'); expect(stateOf('ht')).toBe('ht'); });
});
describe('bildirim senkronu', () => {
  const C = { mySide: 'home' as const, home: 'A', away: 'B', tr: true }; let now = 52;
  const ev = (key: string, type: string, minute: number) => ({ key, type, side: 'home' as const, minute, playerName: 'X', score: [1, 0] as [number, number] });
  beforeEach(() => { MT.reset(); MT.addClock(() => now); });
  it('52. dakikada 33/44. dakika olayı canlı bildirim olmaz; 51. dakika olur; aynı olay tekrar gelmez', () => {
    now = 52; expect(MT.push(MT.toastFromEvent(ev('a', 'goal', 33), C, 'detailed')! as any)).toBe(false); expect(MT.push(MT.toastFromEvent(ev('b', 'red', 44), C, 'detailed')! as any)).toBe(false);
    expect(MT.push(MT.toastFromEvent(ev('c', 'goal', 51), C, 'detailed')! as any)).toBe(true); expect(MT.push(MT.toastFromEvent(ev('c', 'goal', 51), C, 'detailed')! as any)).toBe(false);
  });
  it('kuyrukta bekleyen eski bildirim saat ilerleyince atılır (geçmişte kalır)', () => {
    MT.setHeldProbe(() => true); now = 50; MT.push(MT.toastFromEvent(ev('y2', 'yellow', 50), C, 'detailed')! as any); MT.push(MT.toastFromEvent(ev('s2', 'sub', 50), C, 'detailed')! as any); expect(MT.queued()).toBe(2);
    now = 60; MT.setHeldProbe(() => false);
    return new Promise<void>((r) => setTimeout(() => { expect(MT.current()).toBeNull(); r(); }, 700));
  });
  it('önemli olay düşük öncelikli bekleyenin önüne geçer', () => {
    MT.setHeldProbe(() => true); now = 50; MT.push(MT.toastFromEvent(ev('y3', 'yellow', 50), C, 'detailed')! as any); MT.push(MT.toastFromEvent(ev('g3', 'goal', 50), C, 'detailed')! as any);
    MT.setHeldProbe(() => false); return new Promise<void>((r) => setTimeout(() => { expect(MT.current()?.key).toBe('g3'); r(); }, 700));
  });
});

const mk = () => G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
describe('canlı motor: duraklama gerçekten motoru durdurur', () => {
  CT.matchOpenMin = 3.75;
  it('gol/olay sonrası saat ve motor adımı durur, süre bitince kaldığı tickten devam eder; başlıkta ikon durumu', () => {
    VC.cfg = mergeVarCfg(null); MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); const f = G.myFixture(s)!; const T0 = 5_000_000;
    const r = MS.start(f.id, T0); const sv = r.svc!; let t = T0, saw = false;
    for (let i = 0; i < 4000 && !sv.engine.done && !saw; i++) {
      t += 250; MS.advance(t); const hk = MS.holdNow(t);
      if (hk) { saw = true; const tick0 = sv.engine.tick, held = sv.holdUntil!; const vm = headerVM(useStore.getState().save as G.Save, t);
        expect(vm.live?.st === 'pause' || vm.live?.st === 'var' || vm.live?.st === 'ht').toBe(true);
        MS.advance(t + 100); MS.advance(t + 500); expect(sv.engine.tick).toBe(tick0); // duraklama sürerken yeni pozisyon üretilmez
        const resume = held + 1000; MS.advance(resume); expect(sv.engine.tick).toBeGreaterThan(tick0); expect(sv.holdUntil === undefined || sv.holdUntil > held).toBe(true);
        expect(sv.engine.tick - tick0).toBeLessThanOrEqual(Math.ceil(1.05 * sv.tps * sv.speed) + 1); // yalnız bitişten sonraki ~1 sn ilerledi
      }
    }
    expect(saw).toBe(true);
  });
  it('uzun arka plan telafisinde duraklamalar duvar süresinden düşülür (toplam tick daha az)', () => {
    VC.cfg = mergeVarCfg({ pause: { goal: 0, red: 0, penalty: 0, injury: 0, halftime: 0 }, enabled: false }); MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); const f = G.myFixture(s)!;
    const a = MS.start(f.id, 9_000_000).svc!; MS.advance(9_000_000 + 120_000); const noPause = a.engine.tick;
    VC.cfg = mergeVarCfg({ pause: { goal: 10000, red: 10000, penalty: 10000, injury: 10000, halftime: 10000 }, enabled: false }); MS.reset(); const s2 = mk(); s2.watch = 'normal'; useStore.setState({ save: s2, screen: 'home', stack: [], toast: null } as any);
    const f2 = G.myFixture(useStore.getState().save as G.Save)!; const b = MS.start(f2.id, 9_000_000).svc!; MS.advance(9_000_000 + 120_000);
    expect(b.engine.tick).toBeLessThanOrEqual(noPause); VC.cfg = mergeVarCfg(null);
  });
});

describe('test modu: maç beklemesi yok', () => {
  it('test modu açıkken bir maç haftası 7 sn, kapalıyken yönetim panelindeki süre', async () => {
    const TD = await import('../web-app/src/game/autoTd'); const s = mk(); expect(TD.intervalMs(s)).toBeGreaterThan(60_000);
    (s.settings as any).testMode = true; expect(TD.intervalMs(s)).toBe(7000); (s.settings as any).testMode = false; expect(TD.intervalMs(s)).toBeGreaterThan(60_000);
  });
});

import { halftimeAdvice } from '../web-app/src/game/halftimeAdvice';
const ST = { possessionTicks: 100, shots: 5, onTarget: 2, xg: 0.6, passes: 100, passesOk: 80, fouls: 5, tackles: 8, dangerous: 4, attacks: 10, yellow: 0, red: 0, offsides: 1 };
describe('devre arası / düdük / ses', () => {
  beforeEach(() => { VC.cfg = mergeVarCfg(null); });
  it('varsayılan süreler: açıkken 15 sn, kapalıyken 5 sn; başlangıç 2 sn; maç sonu 3 sn', () => {
    expect(holdFor([{ type: 'halftime' }])).toEqual({ ms: 15000, kind: 'ht' }); expect(holdFor([{ type: 'halftime' }], true)).toEqual({ ms: 5000, kind: 'ht' });
    expect(holdFor([{ type: 'kickoff', minute: 0 }])).toEqual({ ms: 2000, kind: 'start' }); expect(holdFor([{ type: 'kickoff', minute: 45 }])).toBeNull(); expect(MT.durOf('fulltime')).toBe(3000);
  });
  it('bildirim metinleri: MAÇ BAŞLADI / DEVRE ARASI / İKİNCİ YARI BAŞLADI / MAÇ SONA ERDİ + skor', () => {
    const C = { mySide: 'home' as const, home: 'YEN', away: 'EKA', tr: true }; const t = (type: string, minute: number, score?: [number, number]) => MT.toastFromEvent({ key: type + minute, type, side: 'home', minute, score }, C, 'detailed')!;
    expect(t('kickoff', 0)).toMatchObject({ kind: 'start', label: 'MAÇ BAŞLADI', extra: 'İlk düdük çaldı!', dur: 2000 }); expect(t('kickoff', 45)).toMatchObject({ kind: 'secondHalf', label: 'İKİNCİ YARI BAŞLADI', dur: 2000 });
    expect(t('halftime', 45, [1, 0])).toMatchObject({ kind: 'halftime', label: 'DEVRE ARASI', dur: 15000 }); expect(t('fulltime', 90, [3, 1])).toMatchObject({ kind: 'fulltime', label: 'MAÇ SONA ERDİ', extra: 'YEN 3 – 1 EKA', dur: 3000 });
    expect(MT.toastFromEvent({ key: 'x', type: 'extraTime', side: 'home', minute: 90 }, C, 'detailed')).toMatchObject({ label: 'UZATMALAR BAŞLADI' });
    expect(MT.toastFromEvent({ key: 'm:so1', type: 'shootoutKick', side: 'home', minute: 120, data: { round: 1, attemptNo: 1 } }, C, 'detailed')).toMatchObject({ label: 'PENALTI ATIŞLARI BAŞLADI' }); expect(MT.toastFromEvent({ key: 'm:so2', type: 'shootoutKick', side: 'away', minute: 120, data: { round: 2, attemptNo: 1 } }, C, 'detailed')).toBeNull();
  });
  it('devre arası önerisi: istatistiğe ve TD yıldızına göre değişir; maçlar arası çeşitlilik', () => {
    const base = { mine: ST, opp: { ...ST, dangerous: 9, xg: 1.4, onTarget: 5 }, myGoals: 0, oppGoals: 1, fits: [40, 45, 80, 90], spec: ['defense'], seed: 'a' };
    const a5 = halftimeAdvice({ ...base, stars: 5 }), a1 = halftimeAdvice({ ...base, stars: 1 }); expect(a5.length).toBeGreaterThan(a1.length); expect(a5.map((x) => x.id)).toEqual(expect.arrayContaining(['wings']));
    expect(halftimeAdvice({ ...base, opp: ST, myGoals: 1, oppGoals: 1, stars: 5 }).map((x) => x.id)).toContain('fitness');
    const lead = halftimeAdvice({ ...base, mine: { ...ST, xg: 1.5 }, opp: { ...ST, xg: 0.2, dangerous: 1, onTarget: 0 }, myGoals: 2, oppGoals: 0, fits: [90, 90], stars: 3 }); expect(lead.map((x) => x.id)).toContain('keep');
    const seeds = new Set(Array.from({ length: 30 }, (_, i) => halftimeAdvice({ ...base, stars: 3, seed: 's' + i }).map((x) => x.id).join())); expect(seeds.size).toBeGreaterThan(1);
  });
  it('ses anahtarları bağımsız; arka planda çalmaz', async () => {
    const sfx = await import('../web-app/src/ui/sfx'); sfx.setSndFlags({ whistle: false, goal: true, crowd: false, notif: true }); expect(sfx.getSndFlags()).toEqual({ whistle: false, goal: true, crowd: false, notif: true }); sfx.setSndFlags(null); expect(sfx.getSndFlags().whistle).toBe(true);
  });
  it('devre arası atlama ve kontrollü uzatma', () => {
    MS.reset(); const s = mk(); s.watch = 'normal'; useStore.setState({ save: s, screen: 'home', stack: [], toast: null } as any); const f = G.myFixture(s)!; const sv = MS.start(f.id, 1_000_000).svc!;
    sv.holdKind = 'ht'; sv.holdUntil = 1_000_000 + 15000; expect(MS.extendHalftime(10000, 1_000_000)).toBe(true); expect(sv.holdUntil).toBe(1_000_000 + 25000); expect(MS.extendHalftime(30000, 1_000_000)).toBe(true); expect(sv.holdUntil).toBe(1_000_000 + 35000); expect(MS.extendHalftime(10000, 1_000_000)).toBe(false);
    expect(MS.skipHalftime(1_000_500)).toBe(true); expect(MS.holdNow(1_000_501)).toBeUndefined();
  });
});
