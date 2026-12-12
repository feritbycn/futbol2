import { describe, it, expect, vi } from 'vitest';
const mem = new Map<string, string>(); let writes = 0;
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { if (k.includes('save') || !k.includes('replay')) writes++; mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); }, key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() };
(globalThis as any).window ??= { addEventListener() {} }; (globalThis as any).document ??= { addEventListener() {}, visibilityState: 'visible', documentElement: {} };
describe('geciktirilmiş kayıt (gecikme düşürme)', () => {
  it('çok sayıda işlem tek yazmaya birleşir; flush son durumu yazar; kayıp yok', async () => {
    const { useStore, flushSave } = await import('../web-app/src/game/store');
    const G = await import('../web-app/src/game/state'); const SG = await import('../web-app/src/game/saveguard');
    const s = G.newSave({ lang: 'tr', username: 'df1', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
    useStore.getState().setSave(s); const w0 = writes;
    const t0 = performance.now(); for (let i = 0; i < 30; i++) useStore.getState().mutate((x: any) => { x.money += 1; }); const ms = (performance.now() - t0) / 30;
    expect(writes - w0).toBeLessThanOrEqual(1); expect(ms).toBeLessThan(15);
    flushSave(); const saved = JSON.parse(JSON.parse(SG.exportText()!).data); expect(saved.money).toBe(useStore.getState().save!.money); expect(writes - w0).toBeGreaterThanOrEqual(1);
    // dışa aktarım/okuma bekleyen değişikliği önce diske indirir
    useStore.getState().mutate((x: any) => { x.money += 7; }); const txt = SG.exportText()!; expect(JSON.parse(JSON.parse(txt).data).money).toBe(useStore.getState().save!.money);
    console.log('MUTATE ort ms (kayıt gecikmeli):', ms.toFixed(2));
  });
  it('setSave bekleyen eski kaydı iptal eder (eski durum yeni kaydın üstüne yazılmaz)', async () => {
    const { useStore } = await import('../web-app/src/game/store'); const G = await import('../web-app/src/game/state'); const SG = await import('../web-app/src/game/saveguard');
    useStore.getState().mutate((x: any) => { x.money = 111; });
    const n = G.newSave({ lang: 'tr', username: 'df2', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); useStore.getState().setSave(n);
    await new Promise((r) => setTimeout(r, 600)); expect(JSON.parse(JSON.parse(SG.exportText()!).data).username).toBe('df2'); vi.restoreAllMocks();
  });
});
