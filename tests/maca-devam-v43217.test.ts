import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as TD from '../web-app/src/game/autoTd';
import * as CK from '../web-app/src/game/clockAcct';
import * as Cal from '../web-app/src/game/calendar';
import * as MS from '../web-app/src/game/matchservice';
import * as AB from '../web-app/src/game/autoBanner';
import * as RP from '../web-app/src/game/replay';
import * as W from '../web-app/src/game/wageReq';
import { headerVM } from '../web-app/src/game/headerState';
import { matchTarget, openMatch } from '../web-app/src/game/openMatch';
import { tickAuto } from '../web-app/src/game/autoTick';
import { summaryOf } from '../web-app/src/screens/match';
import { wageView } from '../web-app/src/screens/wageReq';
import { useStore } from '../web-app/src/game/store';
const mem: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = String(v); }, removeItem: (k: string) => { delete mem[k]; }, key: () => null, length: 0, clear: () => { for (const k of Object.keys(mem)) delete mem[k]; } };
const T0 = 1_900_000_000_000; const st = () => useStore.getState(); const save = () => st().save as G.Save;
const mk = (auto = true) => { const s = G.newSave({ lang: 'tr', username: 'mdv', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); s.seasonStarted = true; (s as any).cups = { rights: [], eds: [], archive: [] }; s.watch = 'normal' as any; if (auto) TD.start(s, 'season', undefined, T0); const c = Cal.calOf(s); c.day = S.matchDay(s.round); (s as any).calTick = { at: Date.now(), seen: Date.now(), prog: 0 }; return s; };
const run = (ms: number, step = 1000) => { for (let i = 0; i < ms; i += step) { vi.setSystemTime(Date.now() + step); MS.advance(); } };
const minute = () => MS.get()!.engine.minute;
/** Uygulama kapandı/açıldı: bellek gider, kayıt + canlı kayıt kalır. */
const restart = (gap: number) => { MS.persist(true); const j = JSON.stringify(save()), live = mem[MS.LIVE_KEY]; MS.reset(); AB.hide(); mem[MS.LIVE_KEY] = live; vi.setSystemTime(Date.now() + gap); st().setSave(JSON.parse(j)); };
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); for (const k of Object.keys(mem)) delete mem[k]; MS.reset(); AB.hide(); CK.resetClock(T0, true); G.LIVE_HOOK.enabled = true; RP.wipeAll(); st().setSave(null as any); st().root('home'); });
const startLive = () => { st().setSave(mk()); const f = G.myFixture(save())!; tickAuto(); expect(MS.isActive()).toBe(true); expect(MS.get()!.fixtureId).toBe(f.id); return f; };

describe('V4.3.217 maça devam', () => {
  it('ana sayfaya dönüp skora/“Maça Devam Et”e basınca AYNI canlı maç kaldığı dakikadan açılır; ikinci simülasyon yok', () => {
    const f = startLive(); const eng = MS.get()!.engine; run(100_000); const m = minute(); expect(m).toBeGreaterThan(10); const vm = headerVM(save()); expect(vm.live!.id).toBe(f.id);
    openMatch(vm.live!.id); expect(st().screen).toBe('live'); expect((st() as any).params.fixtureId).toBe(f.id); expect(MS.start(f.id).ok).toBe(true); expect(MS.get()!.engine).toBe(eng); expect(minute()).toBeGreaterThanOrEqual(m);
    st().go('home'); st().back(); expect(st().screen).toBe('live'); expect((st() as any).params.fixtureId).toBe(f.id); // geri dönüşte maç kimliği kaybolmaz
  });
  it('üst bar, ana sayfa ve simülasyon aynı kimlik/sezon/hafta/skor; önceki maçın sonucu karışmaz', () => {
    const f = startLive(); AB.showFinal({ key: 'eski', season: 1, round: 9, home: { id: 'ME', name: 'x', short: 'ESK' }, away: { id: 'y', name: 'y', short: 'YYY' }, score: [9, 9] }); run(60_000); const L = headerVM(save()).live!; expect(L).toMatchObject({ id: f.id, season: save().season, round: f.round, score: MS.visibleScore() }); expect(L.home.id).toBe(f.home); expect(L.label).toContain(`Hafta ${f.round}`);
  });
  it('uygulama kapatılıp açılınca maç baştan başlamaz: olay akışı/skor korunur, takvim maçı anında bitirmez', () => {
    const f = startLive(); run(120_000); const m = minute(), sc = [...MS.get()!.engine.score], ev = MS.get()!.engine.events.length; restart(5_000); tickAuto(); // tick kurtarmadan önce gelse bile
    const v = MS.get()!; expect(v.finished).toBe(false); expect(v.fixtureId).toBe(f.id); expect(v.engine.minute).toBeGreaterThanOrEqual(m); expect(v.engine.minute).toBeLessThan(m + 5); expect(v.engine.score[0]).toBeGreaterThanOrEqual(sc[0]); expect(v.engine.events.length).toBeGreaterThanOrEqual(ev); expect(v.events.length).toBeGreaterThanOrEqual(Math.min(300, ev)); expect(save().fixtures.find((x) => x.id === f.id)!.played).toBe(false); expect(AB.get()).toBeNull();
  });
  it('kapalıyken biten maç: doğru maçın sonucu açılır; puan/ödül ikinci kez işlenmez', () => {
    const f = startLive(); run(30_000); restart(25 * 60_000); expect(MS.recover().finished).toBe(true); const h = save().history.length, money = save().money, xp = save().xp, tab = JSON.stringify(G.standings(save())); const vm = headerVM(save()); expect(vm.mode).toBe('ended'); expect(vm.ended!.id).toBe(f.id);
    MS.finalize(); MS.advance(); expect(MS.recover().ok).toBe(false); st().mutate((x: G.Save) => { const q = x.fixtures.find((y) => y.id === f.id)!; G.finishMyMatch(x, q, MS.get()!.result!); }); expect(save().history.length).toBe(h); expect(save().money).toBe(money); expect(save().xp).toBe(xp); expect(JSON.stringify(G.standings(save()))).toBe(tab);
    expect(matchTarget(save(), f.id).screen).toBe('report'); MS.dismiss(); expect(matchTarget(save(), f.id)).toEqual({ screen: 'matchsummary', params: { key: RP.keyOf(save(), f.id) } }); expect(MS.start(f.id).error).toBe('played'); expect(MS.get()).toBeNull();
  });
  it('tıklama anında maç tamamlanmışsa canlı ekran değil o maçın raporu açılır', () => { const f = startLive(); run(60_000); vi.setSystemTime(Date.now() + 40 * 60_000); openMatch(f.id); expect(st().screen).toBe('report'); expect((st() as any).params.cfg.id).toBe(f.id); });
  it('kök neden: kapalıyken oynanıp bitmiş maç CANLI gösterilmez, yalnız “maç sonu” olur', () => {
    const s = mk(); st().setSave(s); vi.setSystemTime(T0 + 3 * 3600_000); tickAuto(); vi.advanceTimersByTime(5); const vm = headerVM(save()); expect(save().history.length).toBeGreaterThan(0);
    if (MS.isActive()) { expect(vm.mode).toBe('live'); expect(vm.live!.id).toBe(MS.get()!.fixtureId); expect(AB.get()).toBeNull(); } else { expect(vm.mode).toBe('ended'); expect(vm.ended!.key).toBe(save().history[0].rk); }
  });
  it('başka kariyer/eski sezonun aynı kimlikli maçı bu kariyere uygulanmaz', () => { const f = startLive(); run(30_000); MS.persist(true); const live = mem[MS.LIVE_KEY]; MS.reset(); mem[MS.LIVE_KEY] = live; const o: any = mk(); o.createdAt = 42; st().setSave(o); expect(MS.recover().reason).toBe('other_career'); expect(save().fixtures.find((x) => x.id === f.id)!.played).toBe(false); });
  it('özet yalnız istenen maçı açar; bulunamazsa son maça düşmez', () => { const s = mk(); s.history = [{ rk: 's1:b', round: 2 }, { rk: 's1:a', round: 1 }] as any; expect(summaryOf(s, { key: 's1:a' })!.round).toBe(1); expect(summaryOf(s, { key: 's1:yok' })).toBeUndefined(); expect(summaryOf(s, { i: 0 })!.round).toBe(2); });
});
describe('V4.3.217 maaş talebi görünümü', () => {
  it('tutarlar talepten; karşı teklif tutarı mevcut %90 kuralı; kurallar değişmedi', () => {
    expect(wageView({ cur: 200, ask: 300 })).toEqual({ cur: 200, ask: 300, diff: 100, pct: 50, offer: 270 }); expect(wageView({ cur: 200, ask: 300, counter: 280 })).toMatchObject({ ask: 280, diff: 80, pct: 40, offer: 250 });
    const s = mk(false); const p = s.players[0]; p.contract.salary = 200; W.wOf(s).reqs.push({ id: 'q', pid: p.id, season: 1, round: 1, cause: 'offer', cur: 200, ask: 300, deadline: 5, status: 'open', tries: 0 }); expect(W.counter(s, 'q', 270)).toMatchObject({ ok: true, result: 'counter', salary: 290 }); expect(W.accept(s, 'q').ok).toBe(true); expect(p.contract.salary).toBe(290);
  });
});
