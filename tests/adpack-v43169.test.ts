import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf-8');
describe('V4.3.169 ödüllü paket reklamı', () => {
  it('native akış doğru reklam birimiyle (showForNonce) açılır; adId: undefined kullanılmaz', () => { const a = rd('web-app/src/game/adpack.ts'); expect(a).toMatch(/showForNonce\(nonce\)/); expect(a).not.toMatch(/adId: undefined/); });
  it('SSV adpack reddi sunucu günlüğüne yazılır', () => { expect(rd('server/src/clanRoutes.ts')).toMatch(/\[ssv\] adpack reddedildi/); });
});
