import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { ROUTE_MAP } from '../web-app/src/game/routeMap';
const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V3 Aşama 05: tek ana navigasyon', () => {
  it('76 route + centerHub/more eşlemesi, hedefler yalnız ana menülerden (V4.0.6: + Arkadaşlarım)', () => {
    expect(Object.keys(ROUTE_MAP).length).toBeGreaterThanOrEqual(78); for (const v of Object.values(ROUTE_MAP)) expect(['team', 'matches', 'clan', 'friends', 'globalRank', 'center', 'transfer', 'arena', 'settings']).toContain(v.main);
    expect(ROUTE_MAP.gmarket).toEqual({ main: 'transfer', tab: 'Online Pazar' }); expect(ROUTE_MAP.league.main).toBe('matches'); expect(ROUTE_MAP.coachHub.main).toBe('team'); expect(ROUTE_MAP.saveSafety.main).toBe('settings');
  });
  it('Nav: kesin sıra, alt sayfada ana kategori seçili, Ayarlar altta tek', () => {
    const c = src('web-app/src/ui/common.tsx'); expect(c).toContain('ROUTE_MAP[sc]?.main === id'); expect(c).toContain("['transfer', 'swap', 'nav.market'], ['center', 'grid', 'nav.center']"); expect(c).toContain('nav-set');
    expect(c).toContain("TABS");
  });
  it('zil 99+ üst sınır', () => { expect(src('web-app/src/ui/common.tsx')).toMatch(/99\+/); });
});
