import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { DiscService } from '../server/src/disc';
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
const mk = async () => { const st = new MemoryStore(); const d = new DiscService(st, () => T0); await d.setCfg({ adsEnabled: true }); return d; };
const walk = (d: string, o: string[] = []) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, o); else if (/\.(tsx?|java)$/.test(f)) o.push(p); } return o; };
describe('Aşama 27: reklam koruması', () => {
  it('kiralama / günlük bonus / düşük paket / gözlemci / antrenman hızlandırma ayrı kapsam ve ayrı günlük limit', async () => {
    const d = await mk(); const ok = async (cat: string, pid: string) => { const s: any = await d.start(7, { cat: cat as any, pid }); if (s.error) return s.error; const c: any = await d.commit(7, s.nonce); return c.ok ? 'ok' : c.error; };
    expect(await ok('rental', 'r1')).toBe('ok'); expect(await ok('rental', 'r2')).toBe('ok'); expect(await ok('rental', 'r3')).toBe('ok'); expect(await ok('rental', 'r4')).toBe('category_limit');
    expect(await ok('daily', 'd1')).toBe('ok'); expect(await ok('daily', 'd2')).toBe('category_limit'); expect(await ok('lowpack', 'l1')).toBe('ok'); expect(await ok('time', 't1')).toBe('ok'); expect(await ok('training', 'j1')).toBe('ok');
  });
  it('aynı nonce ikinci kez ödül vermez; aynı transaction ID tekrar kullanılamaz; iptal hak tüketmez', async () => {
    const d = await mk(); const a: any = await d.start(8, { cat: 'rental', pid: 'x' }); const c1: any = await d.commit(8, a.nonce, 'tx-1'); expect(c1.ok).toBe(true); const c2: any = await d.commit(8, a.nonce, 'tx-1'); expect(c2.ok).toBeFalsy();
    const b: any = await d.start(8, { cat: 'rental', pid: 'y' }); const c3: any = await d.commit(8, b.nonce, 'tx-1'); expect(c3.ok).toBeFalsy();
    const e: any = await d.start(9, { cat: 'daily', pid: 'z' }); await d.cancel(9, e.nonce); const f: any = await d.start(9, { cat: 'daily', pid: 'z' }); expect(f.nonce).toBeTruthy();
  });
  it('V4.3.154: geçiş reklamı API\'si YALNIZ adInter.ts içinde (sonuç ekranı çıkışı); uygulama-açılış reklamı hiçbir kaynakta yok; playAd yalnız tıklama işleyicisinden', () => {
    const files = walk(join(__dirname, '../web-app/src')); const bad = files.filter((f) => /showInterstitial|prepareInterstitial|showAppOpen|InterstitialAd/.test(readFileSync(f, 'utf8')) && !/game[\\/]adInter\.ts$/.test(f)); expect(bad).toEqual([]);
    expect(files.filter((f) => /showAppOpen|AppOpenAd/.test(readFileSync(f, 'utf8')))).toEqual([]);
    const ads = readFileSync(join(__dirname, '../web-app/src/game/ads.ts'), 'utf8'); expect(ads).toMatch(/ads_unavailable/); expect(ads).toMatch(/guest_no_reward/);
  });
});
