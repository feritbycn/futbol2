import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
const mem: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = String(v); }, removeItem: (k: string) => { delete mem[k]; }, key: () => null, length: 0, clear: () => undefined };
import * as G from '../web-app/src/game/state';
import * as PR from '../web-app/src/game/present';
import * as SF from '../web-app/src/game/seasonFlow';
import * as TD from '../web-app/src/game/autoTd';
import { useStore } from '../web-app/src/game/store';
import { useToasts } from '../web-app/src/game/toastMgr';
import { seasonReady } from '../web-app/src/ui/Presenter';
const st = () => useStore.getState(), cur = () => PR.usePresent.getState().cur; const rd = (p: string) => readFileSync(p, 'utf8');
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'gs', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); s.seasonStarted = true; (s as any).cups = { rights: [], eds: [], archive: [] }; return s; };
beforeEach(() => { vi.useFakeTimers(); for (const k of Object.keys(mem)) delete mem[k]; PR.__reset(); useToasts.getState().setHold(''); useToasts.getState().clearAll(); });

describe('V4.3.218 görsel sıra', () => {
  it('yükleme ekranında (kapı kapalı) hiçbir pencere açılmaz; istekler kaybolmaz', () => { PR.want('cup', true); PR.want('gain', true); vi.advanceTimersByTime(60_000); expect(cur()).toBeNull(); PR.setGate(true); vi.advanceTimersByTime(200); expect(cur()).toBe('cup'); });
  it('istenen sıra: özet → şampiyonluk → ödüller → sezon kutlaması → finans raporu → yeni sezon; aynı anda tek pencere', () => {
    for (const x of ['newSeason', 'seasonFin', 'gain', 'season', 'fx', 'cup', 'digest', 'weekly'] as const) PR.want(x, true); PR.setGate(true); const seen: string[] = [];
    for (let i = 0; i < 8; i++) { vi.advanceTimersByTime(200); const c = cur()!; seen.push(c); vi.advanceTimersByTime(30_000); expect(cur()).toBe(c); /* kapatılmadan sıradaki açılmaz */ PR.want(c, false); expect(cur()).toBeNull(); }
    expect(seen).toEqual(['digest', 'cup', 'fx', 'gain', 'weekly', 'season', 'seasonFin', 'newSeason']);
  });
  it('özet hazırlanırken sırasını tutar; geç gelen daha öncelikli istek açık pencerenin üstüne binmez', () => { PR.setGate(true); PR.want('cup', true); PR.want('digest', true); vi.advanceTimersByTime(200); expect(cur()).toBe('digest'); PR.want('crit', true); vi.advanceTimersByTime(500); expect(cur()).toBe('digest'); PR.want('digest', false); vi.advanceTimersByTime(200); expect(cur()).toBe('crit'); });
  it('açılışta kazanılan altın hesaba hemen işlenir, efekti bekler; uygulama kapanırsa kaybolmaz, gösterilince tekrarlanmaz', async () => {
    const s = mk(); s.money = 1000; st().setSave(s); vi.setSystemTime(Date.now() + 5000); (globalThis as any).window ||= globalThis; const { startGainWatch } = await import('../web-app/src/game/gainWatch'); startGainWatch();
    st().mutate((x: any) => { x.money += 25_000; x.managerLevel += 2; }); expect(st().save!.money).toBeGreaterThanOrEqual(26_000); vi.advanceTimersByTime(600); expect(PR.gains().g).toBeGreaterThanOrEqual(25_000); expect(PR.headFx()!.kind).toBe('levelUp'); expect(cur()).toBeNull();
    const id = s.createdAt; PR.__reset(); expect(PR.gains().g).toBe(0); PR.setOwner(id); expect(PR.gains().g).toBeGreaterThanOrEqual(25_000); expect(PR.headFx()!.sub).toBe(String(s.managerLevel + 2)); // yeniden açılış
    PR.takeGain(); PR.takeFx(); PR.__reset(); PR.setOwner(id); expect(PR.gains()).toEqual({ g: 0, d: 0 }); expect(PR.headFx()).toBeNull(); expect(Object.keys(mem).some((k) => k.startsWith('fi.present.'))).toBe(false);
  });
  it('başka kariyerin bekleyen efekti karışmaz', () => { PR.setOwner('a'); PR.addGain(500, 0); PR.setOwner('b'); expect(PR.gains().g).toBe(0); PR.setOwner('a'); expect(PR.gains().g).toBe(500); });
  it('kısa bildirimler yüklemede ve pencere açıkken bekler, sonra sırayla gelir; hata pencere açıkken gösterilir', () => {
    const T = useToasts.getState(); T.setHold('all'); T.push({ msg: 'Klan savaşı tamamlandı' }); T.push({ msg: 'Transfer tamamlandı', cat: 'transfer' }); vi.advanceTimersByTime(20_000); expect(useToasts.getState().cur).toBeNull(); T.setHold('soft'); expect(useToasts.getState().cur).toBeNull(); T.push({ msg: 'Kayıt başarısız', cat: 'error' }); expect(useToasts.getState().cur!.cat).toBe('error'); vi.advanceTimersByTime(4100); expect(useToasts.getState().cur).toBeNull();
    T.setHold(''); expect(useToasts.getState().cur).toBeTruthy(); vi.advanceTimersByTime(4100); expect(useToasts.getState().cur).toBeTruthy(); vi.advanceTimersByTime(4100); expect(useToasts.getState().cur).toBeNull();
  });
  it('teknik ekibin bitirdiği sezon: Sezon Sonu bir kez açılır; kutlama yarım kaldıysa yeniden; kullanıcı oynadıysa kendiliğinden açılmaz', () => {
    const s: any = mk(); s.round = 999; expect(seasonReady(s)).toBe(false); TD.tdOf(s).awaitingNewSeason = true; expect(seasonReady(s)).toBe(true); s.seasonPrompt = s.season; expect(seasonReady(s)).toBe(false);
    const m0 = s.money; const r = SF.closeSeason(s); expect(s.money - m0).toBeGreaterThanOrEqual(r.prize); /* ödül + mevcut sezon sonu gelirleri */ expect(seasonReady(s)).toBe(true); const m1 = s.money; SF.closeSeason(s); SF.closeSeason(s); expect(s.money).toBe(m1); /* ödül iki kez verilmez */ SF.markCelebSeen(s); expect(seasonReady(s)).toBe(false);
  });
  it('kaynak: şampiyonluk ve ödül bileşenleri kapının arkasında; kupa "görüldü" işareti kutlama kapanınca', () => {
    const a = rd('web-app/src/App.tsx'), p = rd('web-app/src/ui/Presenter.tsx'); expect(a.slice(a.indexOf('{booted && <><RewardPopup'))).toContain('<CupChampion /><GainHost /><SeasonGo />'); expect(a).not.toContain('CV.play'); expect(p.indexOf('seenTrophies ||= {})[tro.id] = 1')).toBeGreaterThan(p.indexOf('onClose'));
    for (const f of ['WeeklyReward', 'SimWelcome', 'StarterGift', 'FeedbackUi', 'NewSeasonSplash', 'AwayDigest', 'AlertHost']) expect(rd(`web-app/src/ui/${f}.tsx`)).toContain('useTurn(');
  });
});
