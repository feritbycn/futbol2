import { describe, it, expect, beforeEach } from 'vitest';
import { trustedNow, setServerTime, resetTrusted, skewMs, syncTime, isSynced } from '../web-app/src/game/trustedTime';

describe('güvenilir saat (sunucu saati)', () => {
  beforeEach(() => { resetTrusted(); });
  it('sunucuyla eşitlenince telefon saati ne olursa olsun sunucu zamanı döner; telefon ileri alınınca sapma raporlanır', async () => {
    const srv = Date.now() - 3 * 3600_000; // sunucu telefondan 3 saat geride (telefon ileri alınmış)
    const f: any = async () => ({ ok: true, json: async () => ({ now: srv }) });
    expect(await syncTime('https://x.test', f)).toBe(true); expect(isSynced()).toBe(true);
    const t = trustedNow(); expect(Math.abs(t - srv)).toBeLessThan(2000);
    expect(skewMs()).toBeGreaterThan(3 * 3600_000 - 3000);
  });
  it('zaman asla geri gitmez ve sunucu hatasında eski saat korunur', async () => {
    setServerTime(1_700_000_000_000); const a = trustedNow(); setServerTime(1_700_000_000_000 - 50_000); const b = trustedNow(); expect(b).toBeGreaterThanOrEqual(a);
    const bad: any = async () => { throw new Error('offline'); }; expect(await syncTime('https://x.test', bad)).toBe(false); expect(trustedNow()).toBeGreaterThanOrEqual(b);
    const nope: any = async () => ({ ok: true, json: async () => ({}) }); expect(await syncTime('https://x.test', nope)).toBe(false);
  });
  it('kurulum: main.tsx ilk import olarak trustedBoot kullanır; Date.now proxy ile yönlendirilir', async () => {
    const { readFileSync } = await import('node:fs'); expect(readFileSync('web-app/src/main.tsx', 'utf8').split('\n')[0]).toContain("trustedBoot");
    expect(readFileSync('web-app/src/game/trustedTime.ts', 'utf8')).toContain('new Proxy(RD');
    expect(readFileSync('web-app/src/game/adminSync.ts', 'utf8')).toContain('skewMs');
  });
});
