import { describe, it, expect, vi } from 'vitest';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { refValue } from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as Cards from '../web-app/src/game/cards';
import { isDemo, setDemoActive } from '../web-app/src/game/devGate';
const snap = { name: 'X', ovr: 75, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const };
const mkG = () => { let t = 1_700_000_000_000; const st = new MemoryStore() as any; return new GlobalMarket(st, () => t, () => 0.5); };
const mk = () => G.newSave({ lang: 'tr', username: 'u', guest: true, club: { name: 'T', short: 'T', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#f00', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
describe('V3 Aşama 03: üretim/test ayrımı ve sunucu otoritesi', () => {
  it('sunucu: negatif, NaN, sonsuz, taşan ve sıfır fiyat ilanı reddedilir', async () => {
    const g = mkG(); const ref = refValue(snap);
    for (const [i, price] of [-5, 0, NaN, Infinity, 1e18, Number.MAX_SAFE_INTEGER + 10].entries()) { const r = await g.list('s1', { assetId: `a${i}`, source: 'academy', snap, price: price as number }); expect(r.ok).toBe(false); }
    expect((await g.list('s1', { assetId: 'ok', source: 'academy', snap, price: ref })).ok).toBe(true);
  });
  it('sunucu: bakiye yüklenemez (istemci kredi ucu yok), test kredisi env kapalıyken yok; yetersiz bakiye alım reddedilir', async () => {
    const g = mkG(); expect(await g.balance('b1')).toBe(0); expect(await g.earn('b1', -50, 'k1')).toBe(false); expect(await g.earn('b1', 0, 'k2')).toBe(false);
    expect(await g.earn('b1', 100, 'k3')).toBe(true); expect(await g.earn('b1', 100, 'k3')).toBe(false); expect(await g.balance('b1')).toBe(100); // tekrarlı istek tek kez
    const app = (await import('node:fs')).readFileSync(new URL('../server/src/app.ts', import.meta.url), 'utf8'); expect(app).toContain("GM_TEST_MODE !== '1'");
  });
  it('istemci: üretim derlemesinde test modu kayıtta açık olsa da etkisiz; demo kalıcı işaretlenir', async () => {
    const s = mk(); expect(Cards.isTest(s)).toBe(false); Cards.setTestMode(s, true); expect(Cards.isTest(s)).toBe(true); expect(isDemo(s)).toBe(true); Cards.setTestMode(s, false); expect(isDemo(s)).toBe(true); // geliştirme derlemesi (vitest)
    const m = await import('../web-app/src/game/devGate'); expect(m.computeDev({ DEV: false, PROD: true })).toBe(false); expect(m.computeDev({ DEV: false, VITE_ENABLE_DEV: '1' })).toBe(true); expect(m.computeDev({ DEV: 'false' })).toBe(false);
  });
  it('istemci: demo kayıt resmi yazma uçlarına gidemez, giriş/bildirim izinli', async () => {
    vi.resetModules(); const dg = await import('../web-app/src/game/devGate'); const on = await import('../web-app/src/game/online'); dg.setDemoActive(true);
    for (const p of ['/api/gm/buy', '/api/clan/join', '/api/shop/buy', '/api/cloud', '/api/me/level']) { const r = await on.api('POST', p, {}); expect(r.status).toBe(403); expect((r.data as any).error).toBe('demo_blocked'); }
    expect((await on.api('POST', '/api/auth/login', {})).status).not.toBe(403); dg.setDemoActive(false); setDemoActive(false);
  });
});
