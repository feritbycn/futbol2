import { describe, it, expect } from 'vitest';
import { SECTION_GROUPS, sectionOf } from '../web-app/src/game/sectionTabs';
import { ROUTE_MAP } from '../web-app/src/game/routeMap';
import { ROUTE_LABEL } from '../web-app/src/game/centerMap';
describe('V3 Aşama 09: merkez sekmeleri', () => {
  it('her sekme hedefi geçerli route ve etiketli', () => { for (const rs of Object.values(SECTION_GROUPS)) for (const r of rs) { expect(ROUTE_LABEL[r], r).toBeTruthy(); if (r !== 'matches') expect(ROUTE_MAP[r], r).toBeTruthy(); } });
  it('TD merkezi koleksiyon/paket, antrenman gelişim/dinlenme sekmelerini içerir', () => { expect(sectionOf('coachHub')!.routes).toContain('packs'); expect(sectionOf('training')!.routes).toEqual(expect.arrayContaining(['development', 'fitness'])); expect(sectionOf('home')).toBeNull(); });
});
