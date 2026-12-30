import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
const boot = async (info: any, opt: { rej?: boolean } = {}) => {
  vi.resetModules(); const L: Record<string, any> = {}; const calls: string[] = []; const cur = { info };
  const p = { check: async () => cur.info, immediate: async () => { calls.push('immediate'); if (opt.rej) throw new Error('x'); }, start: async () => { calls.push('start'); }, complete: async () => { calls.push('complete'); }, store: async () => { calls.push('store'); }, addListener: async (n: string, f: any) => { L[n] = f; } };
  (globalThis as any).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { AppUpdate: p } }; const U = await import('../web-app/src/game/appUpdate'); await U.startUpdateCheck(); return { U, L, calls, cur };
};
describe('V4.3.233 zorunlu güncelleme', () => {
  beforeEach(() => { delete (globalThis as any).Capacitor; });
  it('güncelleme varsa önce oyunun kendi ekranı çıkar; Play akışı yalnız Güncelle’ye basınca açılır; vazgeçilirse ekran kalır, güncel olunca kalkar', async () => {
    const a = await boot({ available: true, immediate: true, flexible: true, status: 'available' }); expect(a.calls).toEqual([]); expect(a.U.updState().state).toBe('required'); await a.U.retryUpdate(); expect(a.calls).toEqual(['immediate']);
    a.L.resumed(); await new Promise((r) => setTimeout(r, 5)); expect(a.calls).toEqual(['immediate']); expect(a.U.updState().state).toBe('required'); /* dönüşte Play penceresi kendiliğinden tekrar tekrar açılmaz */
    await a.U.retryUpdate(); expect(a.calls).toEqual(['immediate', 'immediate']); a.cur.info = { available: false, status: 'none' }; a.L.resumed(); await new Promise((r) => setTimeout(r, 5)); expect(a.U.updState().state).toBe('idle');
  });
  it('yarım kalan güncelleme sürer; akış açılamazsa oyuna geçilmez', async () => { const a = await boot({ available: false, resume: true, status: 'none' }); expect(a.calls).toEqual([]); expect(a.U.updState().state).toBe('required'); await a.U.retryUpdate(); expect(a.calls).toEqual(['immediate']); const b = await boot({ available: true, immediate: true, status: 'available' }, { rej: true }); await b.U.retryUpdate(); expect(b.U.updState().state).toBe('required'); });
  it('tam ekran akış yoksa arka planda iner, bitince kendiliğinden kurulur', async () => { const a = await boot({ available: true, immediate: false, flexible: true, status: 'available' }); expect(a.calls).toEqual([]); await a.U.retryUpdate(); expect(a.calls).toEqual(['start']); a.L.progress({ status: 'downloading', done: 5, total: 10 }); expect(a.U.updState()).toMatchObject({ state: 'downloading', done: 5 }); a.L.progress({ status: 'downloaded', done: 10, total: 10 }); expect(a.calls).toEqual(['start', 'complete']); });
  it('güncelleme yoksa ya da bilgi alınamazsa oyun normal açılır', async () => { for (const i of [{ available: false, status: 'none' }, { available: false, status: 'error' }]) { const a = await boot(i); expect(a.calls).toEqual([]); expect(a.U.updState().state).toBe('idle'); } });
  it('web: farklı sürümde oturumda bir kez yenilenir', async () => { const { needReload } = await import('../web-app/src/game/appUpdate'); expect(needReload('V2', 'V1', null)).toBe(true); expect(needReload('V2', 'V1', 'V2')).toBe(false); expect(needReload('V1', 'V1', null)).toBe(false); expect(needReload('V2', 'dev', null)).toBe(false); expect(needReload('<x>', 'V1', null)).toBe(false); expect(readFileSync('web-app/vite.config.ts', 'utf8')).toContain("fileName: 'version.json'"); });
  it('Global Pazar kart arkası ön yüzün boyuna sığar', () => { const g = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'), c = readFileSync('web-app/src/styles.css', 'utf8'); expect(g).toContain('className="gm-bk"'); expect(c).toContain('.gm-bk>.pc{flex:none;width:92px!important}'); });
});
