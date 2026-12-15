import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as ST from '../web-app/src/game/starter';
import { STARTER_DEFAULTS, validateStarter, TZ_OFFSET_MS } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { StarterCal } from '../server/src/starterCal';
const T0 = Date.UTC(2026, 0, 5) - TZ_OFFSET_MS + 3600_000;
const mkSrv = () => { const st = new MemoryStore(); const clock = { t: T0 }; return { st, clock, sc: new StarterCal(st, () => clock.t, () => undefined) }; };
const mk = () => G.newSave({ lang: 'tr', username: 'SC', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any);
describe('Aşama 30: yeni menajer takvimi', () => {
  it('varsayılan 7 gün ve doğrulama', () => { expect(validateStarter(STARTER_DEFAULTS)).toEqual([]); expect(STARTER_DEFAULTS.days.map((d) => d.kind)).toEqual(['money', 'diamonds', 'pack', 'money', 'diamonds', 'pack', 'player']); expect(validateStarter({ days: [] })).toContain('days'); expect(validateStarter({ gift: { enabled: true, money: -1 } })).toContain('gift'); });
  it('günde bir ödül (İstanbul günü), kaçırılan gün sıfırlamaz, 7. günden sonra biter; ack olmadan aynı ödül tekrar sunulur; ack sonrası tekrar yok', async () => {
    const { sc, clock } = mkSrv(); const a: any = await sc.claim(1); expect(a).toMatchObject({ ok: true, day: 1, again: false }); expect(a.reward).toEqual({ kind: 'money', amount: 25_000 }); expect(await sc.claim(1)).toMatchObject({ ok: true, rid: a.rid, again: true }); await sc.ack(1, a.rid); expect(await sc.claim(1)).toMatchObject({ ok: false, err: 'already_today' });
    clock.t += 3 * 86400_000; const st = await sc.state(1); expect(st.canClaim).toBe(true); expect(st.nextDay).toBe(2); expect(st.missedDays).toBe(2); const b: any = await sc.claim(1); expect(b.day).toBe(2); await sc.ack(1, b.rid);
    for (let d = 3; d <= 7; d++) { clock.t += 86400_000; const r: any = await sc.claim(1); expect(r.day).toBe(d); await sc.ack(1, r.rid); } clock.t += 86400_000; expect(await sc.claim(1)).toMatchObject({ ok: false, err: 'completed' }); expect((await sc.state(1)).done).toBe(true);
  });
  it('günlük küçük hediye ayrı: günde bir kez; hesaplar bağımsız; ayar denetimli', async () => {
    const { sc, clock } = mkSrv(); const g: any = await sc.gift(5); expect(g).toMatchObject({ ok: true, money: 3000 }); await sc.ack(5, g.rid); expect(await sc.gift(5)).toMatchObject({ err: 'already_today' }); expect(await sc.gift(6)).toMatchObject({ ok: true }); clock.t += 86400_000; expect(await sc.gift(5)).toMatchObject({ ok: true });
    expect(await sc.setCfg({ gift: { enabled: false, money: 0 } }, 'a')).toMatchObject({ err: 'reason_required' }); expect(await sc.setCfg({ gift: { enabled: false, money: 0 }, reason: 'deneme' }, 'a')).toMatchObject({ ok: true }); expect(await sc.gift(7)).toMatchObject({ err: 'disabled' });
  });
  it('istemci: ödül tek sefer uygulanır (para/elmas/paket/oyuncu 70–75)', () => {
    const s: any = mk(); const m0 = s.money, d0 = s.diamonds; expect(ST.applyReward(s, 'sc-1-d1', { kind: 'money', amount: 25_000 }).ok).toBe(true); ST.applyReward(s, 'sc-1-d1', { kind: 'money', amount: 25_000 }); expect(s.money).toBe(m0 + 25_000);
    ST.applyReward(s, 'sc-1-d2', { kind: 'diamonds', amount: 10 }); ST.applyReward(s, 'sc-1-d2', { kind: 'diamonds', amount: 10 }); expect(s.diamonds).toBe(d0 + 10);
    const n0 = s.packs?.inv?.length || 0; ST.applyReward(s, 'sc-1-d3', { kind: 'pack', pack: 'silver' }); ST.applyReward(s, 'sc-1-d3', { kind: 'pack', pack: 'silver' }); expect(s.packs.inv.length).toBe(n0 + 1);
    const c0 = s.players.length; expect(ST.applyReward(s, 'sc-1-d7', { kind: 'player', minOvr: 70, maxOvr: 75 }).ok).toBe(true); ST.applyReward(s, 'sc-1-d7', { kind: 'player', minOvr: 70, maxOvr: 75 }); expect(s.players.length).toBe(c0 + 1); const p = s.players[s.players.length - 1]; expect(p.ovr).toBeGreaterThanOrEqual(68); expect(p.ovr).toBeLessThanOrEqual(77);
  });
});
