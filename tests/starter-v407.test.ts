import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as ST from '../web-app/src/game/starter';
import { STARTER_DEFAULTS, validateStarter } from '@fi/shared';
const mk = () => G.newSave({ lang: 'tr', username: 'SC', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any);
describe('Aşama 30: yeni menajer takvimi (eski ödül türleri; V4.3.250: günlük kurallar gunluk-hediye-v43250 testinde)', () => {
  it('varsayılan 7 gün ve doğrulama', () => { expect(validateStarter(STARTER_DEFAULTS)).toEqual([]); expect(STARTER_DEFAULTS.days.map((d) => d.kind)).toEqual(['money', 'diamonds', 'pack', 'money', 'diamonds', 'pack', 'player']); expect(validateStarter({ days: [] })).toContain('days'); expect(validateStarter({ gift: { enabled: true, money: -1 } })).toContain('gift'); });
  it('istemci: ödül tek sefer uygulanır (para/elmas/paket/oyuncu 70–75)', () => {
    const s: any = mk(); const m0 = s.money, d0 = s.diamonds; expect(ST.applyReward(s, 'sc-1-d1', { kind: 'money', amount: 25_000 }).ok).toBe(true); ST.applyReward(s, 'sc-1-d1', { kind: 'money', amount: 25_000 }); expect(s.money).toBe(m0 + 25_000);
    ST.applyReward(s, 'sc-1-d2', { kind: 'diamonds', amount: 10 }); ST.applyReward(s, 'sc-1-d2', { kind: 'diamonds', amount: 10 }); expect(s.diamonds).toBe(d0 + 10);
    const n0 = s.packs?.inv?.length || 0; ST.applyReward(s, 'sc-1-d3', { kind: 'pack', pack: 'silver' }); ST.applyReward(s, 'sc-1-d3', { kind: 'pack', pack: 'silver' }); expect(s.packs.inv.length).toBe(n0 + 1);
    const c0 = s.players.length; expect(ST.applyReward(s, 'sc-1-d7', { kind: 'player', minOvr: 70, maxOvr: 75 }).ok).toBe(true); ST.applyReward(s, 'sc-1-d7', { kind: 'player', minOvr: 70, maxOvr: 75 }); expect(s.players.length).toBe(c0 + 1); const p = s.players[s.players.length - 1]; expect(p.ovr).toBeGreaterThanOrEqual(68); expect(p.ovr).toBeLessThanOrEqual(77);
  });
});
