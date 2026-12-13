import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getBan, setBanned, clearBan, subscribeBan } from '../web-app/src/game/banState';
import { composeBody, mailtoUrl, telegramUrl, collectDevice } from '../web-app/src/game/deviceInfo';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

describe('istemci: yasak ekranı + destek', () => {
  beforeEach(() => clearBan());
  afterEach(() => { vi.unstubAllGlobals(); });
  it('yasak durumu: sebep/süre/kimlik saklanır, abonelere haber verilir, temizlenir', () => {
    let n = 0; const un = subscribeBan(() => n++); setBanned({ ban: { reason: 'Hile', until: 123, at: 1 }, sid: 'ABCD-EFGH-JKLM' });
    expect(getBan()).toMatchObject({ banned: true, reason: 'Hile', until: 123, sid: 'ABCD-EFGH-JKLM' }); clearBan(); expect(getBan().banned).toBe(false); expect(n).toBe(2); un();
  });
  it('e-posta/Telegram gövdesi: not + destek kimliği + yasak + cihaz bilgisi otomatik; bağlantılar doğru kodlanır', () => {
    vi.stubGlobal('FIGuard', { info: () => JSON.stringify({ model: 'Pixel 8', manufacturer: 'Google', os: 'Android 14', sdk: 34 }) });
    const d = collectDevice(); expect(d.model).toBe('Pixel 8'); expect(d.os).toBe('Android 14');
    const b = composeBody('Haksız yasak', { sid: 'ABCD-EFGH-JKLM', username: 'Ali', id: 7, banReason: 'Hile', banUntil: 'Süresiz' });
    expect(b).toContain('Haksız yasak'); expect(b).toContain('Destek kimliği: ABCD-EFGH-JKLM'); expect(b).toContain('Yasak sebebi: Hile'); expect(b).toContain('Model: Pixel 8'); expect(b).toContain('Sistem: Android 14'); expect(b).not.toMatch(/parola|password|token/i);
    expect(mailtoUrl('d@x.co', 'Konu ü', 'a\nb')).toBe('mailto:d@x.co?subject=Konu%20%C3%BC&body=a%0Ab'); expect(telegramUrl('@destek_bot', 'merhaba dünya')).toBe('https://t.me/destek_bot?text=merhaba%20d%C3%BCnya');
  });
  it('online.api: 403 banned → yasak durumu set edilir; App yasakta BanScreen gösterir; Android info() var', async () => {
    const store: Record<string, string> = {}; vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } });
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 403, json: async () => ({ error: 'banned', ban: { reason: 'Hile', until: null, at: 5 }, sid: 'QQQQ-WWWW-EEEE' }) }));
    const { api } = await import('../web-app/src/game/online'); const r = await api('POST', '/api/clan/join', {}, 'https://x.test'); expect(r.status).toBe(403); expect(getBan()).toMatchObject({ banned: true, reason: 'Hile', sid: 'QQQQ-WWWW-EEEE' });
    expect(rd('web-app/src/game/online.ts')).toMatch(/oauth\|me\\\/\(ops\|identities\)\|support/); expect(rd('web-app/src/App.tsx')).toContain('if (ban.banned) return <BanScreen />'); expect(rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/IntegrityGuard.java')).toContain('public String info()');
  });
});
