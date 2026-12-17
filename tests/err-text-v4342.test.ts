import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { friendlyErr } from '../web-app/src/game/errText';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.42 ham hata anahtarı gösterilmez', () => {
  it('transfer dönemi kapalıysa "kapalı" der; bilinmeyen anahtar genel metin olur', () => {
    for (const k of ['transfer.windowClosed', 'transfer.noMoney', 'transfer.squadFull', 'transfer.freeQuota', 'transfer.moved']) { const m = friendlyErr(k); expect(m).not.toContain('transfer.'); expect(m.length).toBeGreaterThan(5); }
    expect(friendlyErr('transfer.windowClosed')).toMatch(/kapalı|closed/i); expect(friendlyErr('weird.someKey')).not.toContain('weird'); expect(friendlyErr(undefined)).toBeTruthy();
  });
  it('pazar ekranında "Olmadı: ${err}" kalıbı yok', () => { expect(rd('web-app/src/screens/worldMarket.tsx')).not.toMatch(/Olmadı: \$\{/); expect(rd('web-app/src/ui/TransferDeals.tsx')).not.toContain('{x.err}</div>'); });
});
