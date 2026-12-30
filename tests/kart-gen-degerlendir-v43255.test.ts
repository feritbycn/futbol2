import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { nextMoves, stepVal, GEN_MS } from '../web-app/src/ui/genAnim';
import { openRating, storeUrl } from '../web-app/src/game/rateApp';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const m = (...c: [string, string, number][]) => new Map(c.map(([id, pos, eff]) => [id, { id, pos, eff }]));
afterEach(() => { vi.unstubAllGlobals(); delete (globalThis as any).Capacitor; });
describe('V4.3.255 kartta etkin GEN animasyonu', () => {
  it('sayı 96→93 ve 93→96 tek tek akar, sonunda tam değer', () => { const seq = (a: number, b: number) => [...new Set(Array.from({ length: 101 }, (_, i) => stepVal(a, b, i / 100)))]; expect(seq(96, 93)).toEqual([96, 95, 94, 93]); expect(seq(93, 96)).toEqual([93, 94, 95, 96]); expect(stepVal(89.4, 85.2, 1, 1)).toBe(85.2); expect(GEN_MS).toBe(800); });
  it('yalnız mevki değişiminde oynar; ilk açılışta, aynı mevkide ve güç değişmeyince oynamaz', () => {
    const c = (id: string, pos: string, eff: number, ovr = 96) => ({ id, pos, eff, ovr }); expect(nextMoves(null, [c('a', 'ST', 93)], new Map()).size).toBe(0);
    const a = nextMoves(m(['a', 'CB', 96], ['b', 'ST', 80]), [c('a', 'ST', 93), c('b', 'ST', 80, 80)], new Map()); expect([...a.keys()]).toEqual(['a']); expect(a.get('a')!.from).toBe(96);
    expect(nextMoves(m(['a', 'ST', 93]), [c('a', 'ST', 93)], a).get('a')).toBe(a.get('a')); expect(nextMoves(m(['a', 'ST', 93]), [c('a', 'ST', 94)], a).size).toBe(0); expect(nextMoves(m(['a', 'ST', 93]), [c('a', 'CB', 96)], a).get('a')!.from).toBe(93);
    expect(nextMoves(m(), [c('y', 'CF', 90)], new Map()).get('y')!.from).toBe(96); expect(nextMoves(m(), [c('y', 'CB', 96)], new Map()).size).toBe(0);
  });
  it('eksi değer ve orijinal GEN karttan kalktı; yedek kartına mevki verilmez', () => { const c = rd('web-app/src/ui/card.tsx'); expect(c).not.toContain('pc-loss'); expect(rd('web-app/src/styles.css')).not.toContain('pc-loss'); expect(c).toContain('cardClass(p.ovr, g)'); expect(rd('web-app/src/ui/BenchStrip.tsx')).not.toContain('pos={'); });
});
describe('V4.3.255 Bizi Değerlendir', () => {
  const app = (store: any) => { (globalThis as any).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { AppUpdate: { store } } }; };
  it('paket kimliği yapılandırmadan ve Android applicationId ile aynı', () => { expect(storeUrl()).toBe('https://play.google.com/store/apps/details?id=com.futbolimparatorlugu.app'); expect(rd('web-app/android/app/build.gradle')).toContain('applicationId "com.futbolimparatorlugu.app"'); });
  it('Android: Play açılır; web: mağaza sayfası yeni sekmede', async () => { const store = vi.fn(async () => undefined), open = vi.fn(() => ({})); vi.stubGlobal('window', { open }); app(store); expect(await openRating()).toBe('play'); expect(store).toHaveBeenCalledTimes(1); expect(open).not.toHaveBeenCalled(); delete (globalThis as any).Capacitor; expect(await openRating()).toBe('web'); expect(open).toHaveBeenCalledWith(storeUrl(), '_blank'); });
  it('Android’de eklenti hata verirse de sayfa açılır; yerel kod Play → tarayıcı sırasında', async () => { const open = vi.fn(() => ({})); vi.stubGlobal('window', { open }); app(async () => { throw new Error('failed'); }); expect(await openRating()).toBe('web'); expect(open).toHaveBeenCalledTimes(1); const j = rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/AppUpdatePlugin.java'); expect(j).toContain('setPackage("com.android.vending")'); expect(j.indexOf('market://')).toBeLessThan(j.indexOf('https://play.google.com')); });
  it('metin nötr: ödül ve 5 yıldız isteği yok', () => { const s = rd('web-app/src/screens/more.tsx'); const i = s.indexOf('Destek ve Geri Bildirim'); const b = s.slice(i, i + 700); expect(b).toContain('Bizi Değerlendir'); expect(b).toContain("Google Play'de puan ver ve yorum yaz."); expect(b).not.toMatch(/5 yıldız|Altın|Elmas|hediye|ödül/i); expect(rd('web-app/src/game/rateApp.ts')).not.toMatch(/mutate|balance|gold|gems/); });
});
