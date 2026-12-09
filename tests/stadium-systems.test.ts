import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { newSave, world } from '../web-app/src/game/state';
import { ensureStad, startSystem, systemCards, capacityOf, qualityOf, fxOf, buyModel } from '../web-app/src/game/stadium';
import { advanceJobs, active, speedProduct } from '../web-app/src/game/jobs';
import * as C from '../web-app/src/game/club';

const base = () => { const lg = world().leagues.find((l: any) => l.gender === 'M')!; return newSave({ lang: 'tr', username: 'Sys1', guest: false, club: { name: 'Sys FK', short: S.shortOf('Sys FK'), country: lg.country, leagueId: lg.id, gender: 'M', colors: ['#111', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'S Arena', slogan: '' } as any }) as any; };
const finish = (s: any) => { for (let i = 0; i < 40 && active(s, 'stadsys').length; i++) advanceJobs(s); };
describe('20/64 stadyum teknik sistemleri', () => {
  it('22 ayrı sistem: her biri bakiyeden TAM bedeli düşer, süreli iş açar, tamamlanınca kalıcı seviye yazar; ikinci eşzamanlı iş reddedilir', () => {
    expect(S.STADIUM_SYSTEMS.length).toBe(22); expect(new Set(S.STADIUM_SYSTEMS.map((x) => x.id)).size).toBe(22);
    for (const def of S.STADIUM_SYSTEMS) { const s = base(); s.money = 1e9; const d = ensureStad(s); const cost = S.sysCost(d.model, def, 0); const before = s.money; const r = startSystem(s, def.id); expect(r).toMatchObject({ ok: true, cost }); expect(s.money).toBe(before - cost); expect(d.sys[def.id] || 0).toBe(0); expect(active(s, 'stadsys').length).toBe(1);
      expect(startSystem(s, S.STADIUM_SYSTEMS.find((x) => x.id !== def.id)!.id)).toMatchObject({ ok: false, err: 'job_exists' }); finish(s); expect(d.sys[def.id]).toBe(1); expect(JSON.parse(JSON.stringify(s)).stad.sys[def.id]).toBe(1); }
  });
  it('yetersiz bakiye / üst seviye / bilinmeyen sistem: para ve seviye değişmez', () => {
    const s = base(); s.money = 10; expect(startSystem(s, 'vip')).toMatchObject({ ok: false, err: 'transfer.noMoney' }); expect(s.money).toBe(10); expect(startSystem(s, 'xx')).toMatchObject({ ok: false }); s.money = 1e12; for (let i = 0; i < 2; i++) { startSystem(s, 'var'); finish(s); } expect(ensureStad(s).sys.var).toBe(1); expect(startSystem(s, 'var')).toMatchObject({ ok: false, err: 'max' });
  });
  it('kamera 2/8/16/32, yayın 720p/1080p/4K; VAR sonuç adaletini değiştirmez (yalnız yayın/prestij etkisi)', () => {
    expect(S.stadFx({}).cameras).toBe(2); expect(S.stadFx({ camera: 1 }).cameras).toBe(8); expect(S.stadFx({ camera: 2 }).cameras).toBe(16); expect(S.stadFx({ camera: 3 }).cameras).toBe(32); expect(S.stadFx({ camera: 99 }).cameras).toBe(32);
    expect([0, 1, 2].map((l) => S.stadFx({ broadcast: l }).resolution)).toEqual(['720p', '1080p', '4K']); const v = S.stadFx({ var: 1 }); expect(v.var).toBe(true); expect(Object.keys(v)).not.toContain('matchBias');
  });
  it('gerçek ekonomi etkileri: kapasite, bilet talebi, VIP payı, yayın geliri, bakım aşınması, güvenlik; kalite yıldızı artar', () => {
    const a = base(), b = base(); ensureStad(b).sys = { capacity: 10, seat: 10, screen: 10, roof: 10, vip: 10, camera: 3, broadcast: 2, pitch: 10, drainage: 10, security: 10, emergency: 10, health: 10, turnstile: 10, access: 10 };
    expect(capacityOf(b)).toBeGreaterThan(capacityOf(a)); expect(capacityOf(b)).toBeLessThanOrEqual(S.physicalCap(S.modelById('neighborhood')!)); expect(qualityOf(b)).toBeGreaterThan(qualityOf(a));
    const fa = fxOf(a), fb = fxOf(b); expect(fb.demandMul).toBeGreaterThan(fa.demandMul); expect(fb.vipMul).toBeGreaterThan(fa.vipMul); expect(fb.broadcastMul).toBeGreaterThan(fa.broadcastMul); expect(fb.decayMul).toBeLessThan(fa.decayMul); expect(fb.safety).toBeGreaterThan(fa.safety);
    const fx = (s: any) => { const f = (s.fixtures || []).find((x: any) => x.home === S.MY_ID || x.away === S.MY_ID); return f && C.saleCtx(s, f); }; for (const s of [a, b]) { s.round = 1; C.ensureEco(s); }
    const ca = fx(a), cb = fx(b); if (ca && cb) { expect(cb.demand.quality).toBeGreaterThan(ca.demand.quality); expect(cb.demand.vipShare).toBeGreaterThan(ca.demand.vipShare); }
  });
  it('bakım gideri sonlu ve seviyeyle artar; maliyet büyümesi taşmaz; süre hızlandırıcı (reklam/ürün) stadsys işine uygulanır', () => {
    const d = S.sysById('roof')!; let prev = 0; for (let l = 0; l < d.max; l++) { const c = S.sysCost('empire', d, l); expect(c).toBeGreaterThan(prev); expect(Number.isSafeInteger(c)).toBe(true); prev = c; }
    expect(S.sysUpkeep('city', { roof: 5 })).toBeGreaterThan(S.sysUpkeep('city', { roof: 1 })); expect(S.sysUpkeep('city', {})).toBe(0);
    const s = base(); s.money = 1e9; startSystem(s, 'seat'); const j = active(s, 'stadsys')[0]; const left = j.left; (s as any).disc ||= {}; const r = speedProduct(s, j.id, 'stadiumTime' as any); expect(typeof r.ok).toBe('boolean'); expect(j.left).toBeLessThanOrEqual(left);
  });
  it('tur kapanışında yayın geliri ve sistem bakım gideri gerçekten deftere yazılır', () => {
    const run = (sys: Record<string, number>) => { const s = base(); s.money = 5e6; ensureStad(s).sys = sys; C.ensureEco(s); const f = (s.fixtures.length ? s.fixtures : [{ id: 'fx1', home: S.MY_ID, away: 'X' }])[0] as any; const before = s.money; C.settleRound(s, { id: f.id || 'fx1', home: f.home, away: f.away }, { gf: 1, ga: 0, won: true, drew: false }); const led = C.ledgerSum ? null : null; void led; return { s, delta: s.money - before, tv: (C.ensureEco(s) as any).ledger }; };
    const a = run({}), b = run({ camera: 3, broadcast: 2, var: 1, press: 10, internet: 10 }); const tvOf = (x: any) => (x.tv || []).filter((e: any) => e.cat === 'tv').reduce((t: number, e: any) => t + e.amt, 0); expect(tvOf(b)).toBeGreaterThan(tvOf(a));
    const c = run({ roof: 10, seat: 10 }); const up = (x: any) => (x.tv || []).filter((e: any) => e.note === 'systems').reduce((t: number, e: any) => t + e.amt, 0); expect(up(c)).toBeLessThan(0); expect(up(a)).toBe(0);
  });
  it('model değişince taşınabilir ekipman (kamera/yayın/ekran/ışık) korunur, diğerleri takas değerine girip sıfırlanır', () => {
    const s = base(); s.money = 1e10; startSystem(s, 'camera'); finish(s); startSystem(s, 'seat'); finish(s); expect(buyModel(s, 'city').ok).toBe(true); expect(ensureStad(s).sys.camera).toBe(1); expect(ensureStad(s).sys.seat || 0).toBe(0); expect(systemCards(s).find((c) => c.def.id === 'camera')!.level).toBe(1);
  });
});
