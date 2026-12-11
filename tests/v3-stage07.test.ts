import { describe, it, expect } from 'vitest';
import { CENTER_CATS, ROUTE_LABEL, centerLoc, searchRoutes } from '../web-app/src/game/centerMap';
import { ROUTE_MAP } from '../web-app/src/game/routeMap';
describe('V3 Aşama 07: Kulüp Merkezi', () => {
  it('6 görsel kategori, her kategori sekmeli, hedefler geçerli', () => {
    expect(CENTER_CATS.length).toBe(6);
    for (const c of CENTER_CATS) { expect(c.tabs.length).toBeGreaterThan(0); for (const t of c.tabs) for (const r of t.routes) expect(ROUTE_LABEL[r], r).toBeTruthy(); }
  });
  it('merkeze ait hiçbir route kayıp değil: route haritasında center olanlar bir sekmede', () => {
    const lost = Object.entries(ROUTE_MAP).filter(([r, v]) => v.main === 'center' && ROUTE_LABEL[r] && !centerLoc(r) && !['centerHub', 'more', 'skorx'].includes(r)).map(([r]) => r);
    expect(lost).toEqual([]);
  });
  it('arama 76 route içinde çalışır', () => { expect(searchRoutes('xyzyok', (k) => k)).toEqual([]); expect(searchRoutes('finance', (k) => k).length).toBeGreaterThan(0); });
});
