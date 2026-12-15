import { describe, it, expect } from 'vitest';
import { EV_DEFAULTS, validateEv, pickTypes } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { CareerEvents } from '../server/src/careerEvents';
const mk = (t = { v: Date.UTC(2026, 11, 15, 9) }) => { const au: any[] = []; return { t, au, sv: new CareerEvents(new MemoryStore() as any, () => t.v, (e) => au.push(e)) }; };
const ctx = { level: 3, bench: { id: 'p1', name: 'Yedek' }, youthOk: true };
describe('Aşama 35: günlük kariyer olayları', () => {
  it('ayar doğrulama + gerekçeli sürümlü kayıt; seçim tohumlu ve sınırlı', async () => {
    expect(validateEv({ perDay: 9 })).toContain('perDay'); expect(validateEv(EV_DEFAULTS)).toEqual([]); const { sv, au } = mk();
    expect(await sv.setCfg({ perDay: 3 }, 'a')).toMatchObject({ err: 'reason_required' }); expect((await sv.setCfg({ perDay: 3, reason: 'deneme' }, 'a') as any).cfg.version).toBe(2); expect(au.length).toBe(1);
    const a = pickTypes(7, 100, EV_DEFAULTS, ctx), b = pickTypes(7, 100, EV_DEFAULTS, ctx); expect(a).toEqual(b); expect(new Set(a).size).toBe(a.length); expect(a.length).toBe(2); expect(pickTypes(7, 100, { ...EV_DEFAULTS, enabled: false }, ctx)).toEqual([]);
    expect(pickTypes(7, 100, { ...EV_DEFAULTS, perDay: 5 }, { level: 3, bench: null })).not.toContain('playtime');
  });
  it('bugünkü olaylar sabit; reddedilebilir; süre dolunca seçilemez; hedef ödülü tek sefer ve koşul sunucuda doğrulanır', async () => {
    const { sv, t } = mk(); await sv.setCfg({ perDay: 5, reason: 'hepsi' }, 'a'); const d1 = await sv.today(1, ctx), d2 = await sv.today(1, ctx); expect(d1.events.map((e) => e.id)).toEqual(d2.events.map((e) => e.id)); expect(d1.events.length).toBe(5);
    const sp = d1.events.find((e) => e.type === 'sponsor')!; expect(await sv.choose(2, sp.id, 'accept')).toMatchObject({ ok: false }); expect(await sv.choose(1, sp.id, 'bogus')).toMatchObject({ ok: false });
    const pr = d1.events.find((e) => e.type === 'press')!; expect(await sv.choose(1, pr.id, 'decline')).toMatchObject({ ok: true }); expect(await sv.choose(1, pr.id, 'calm')).toMatchObject({ ok: false, err: 'already' });
    expect(await sv.claim(1, sp.id, { won: 2, played: 3 })).toMatchObject({ err: 'not_active' }); expect(await sv.choose(1, sp.id, 'accept')).toMatchObject({ ok: true });
    expect(await sv.claim(1, sp.id, { won: 1, played: 3 })).toMatchObject({ err: 'goal_not_met' }); expect(await sv.claim(1, sp.id, { won: 2, played: 9 })).toMatchObject({ ok: false });
    const r1: any = await sv.claim(1, sp.id, { won: 2, played: 3 }); expect(r1.ok).toBe(true); expect(r1.reward).toBe(15000); expect(await sv.claim(1, sp.id, { won: 3, played: 3 })).toMatchObject({ err: 'already' });
    const fg = d1.events.find((e) => e.type === 'fanGoal')!; t.v += 25 * 3600_000; expect(await sv.choose(1, fg.id, 'accept')).toMatchObject({ ok: false, err: 'expired' });
  });
  it('kapalıyken olay üretilmez', async () => { const { sv } = mk(); await sv.setCfg({ enabled: false, reason: 'kapat' }, 'a'); expect((await sv.today(5, ctx)).events).toEqual([]); });
});
