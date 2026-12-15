import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as A from '../web-app/src/game/academy';
import { ACAD_DEFAULTS, validateAcad } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { AcademyCfgSvc } from '../server/src/academyCfg';
const mk = () => { const s: any = G.newSave({ lang: 'tr', username: 'AC', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any); s.facilities.academy = 4; s.staff.youth = 2; return s; };
describe('Aşama 31: akademi yönetilebilir ayar', () => {
  it('varsayılan 5 seviye aralığı; bozuk ayar reddedilir; sunucu gerekçeli + sürümlü + denetimli', async () => {
    expect(ACAD_DEFAULTS.potRanges).toEqual([[50, 65], [55, 70], [60, 75], [65, 85], [70, 90]]); expect(validateAcad(ACAD_DEFAULTS)).toEqual([]); expect(validateAcad({ potRanges: [[50, 40]] as any })).toContain('potRanges'); expect(validateAcad({ ageMin: 18, ageMax: 16 })).toContain('ageMax');
    const au: any[] = []; const sv = new AcademyCfgSvc(new MemoryStore() as any, () => 1, (e) => au.push(e)); expect(await sv.setCfg({ capacityBase: 10 }, 'a')).toMatchObject({ err: 'reason_required' }); const r: any = await sv.setCfg({ capacityBase: 10, reason: 'deneme' }, 'a'); expect(r.ok).toBe(true); expect(r.cfg.version).toBe(2); expect(au.length).toBe(1); expect(await sv.setCfg({ ageMin: 3, reason: 'xyz' }, 'a')).toMatchObject({ ok: false });
  });
  it('seviye 4 akademi gençleri 65–85 potansiyel aralığında; kapasite ve satış çarpanı ayardan; kapalıyken giriş yok', () => {
    A.applyAcadCfg({ ...ACAD_DEFAULTS }); const s = mk(); expect(A.potRange(s)).toEqual([65, 85]); expect(A.intake(s)).toBeGreaterThan(0); const ys = A.aOf(s).youth; expect(ys.every((y) => y.potential >= 65 && y.potential <= 85 && y.age >= 16 && y.age <= 17 && y.ovr <= y.potential - 4)).toBe(true); expect(ys.length).toBeLessThanOrEqual(A.capacity(s));
    const y = ys[0]; const v0 = A.saleValue(y); A.applyAcadCfg({ saleFactor: 0.4 } as any); expect(A.saleValue(y)).toBeLessThan(v0); A.applyAcadCfg({ capacityBase: 1, capacityPerLevel: 0, enabled: false } as any); expect(A.capacity(s)).toBe(1); const s2 = mk(); expect(A.intake(s2)).toBe(0); A.applyAcadCfg({ ...ACAD_DEFAULTS });
  });
});
