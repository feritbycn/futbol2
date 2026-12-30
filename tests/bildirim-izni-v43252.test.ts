import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as LN from '../web-app/src/game/localNotif';
import { ORDER } from '../web-app/src/game/present';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const old = (globalThis as any).localStorage; beforeEach(() => { (globalThis as any).localStorage = mem(); }); afterEach(() => { (globalThis as any).localStorage = old; });
const s = (played: number, x: any = {}) => ({ stats: { played }, settings: {}, ...x }) as any; const T = 1_800_000_000_000, D = 86_400_000;
describe('V4.3.252 bildirim izni sorusu', () => {
  it('ilk maçtan önce sorulmaz; sonra yalnız sistem izni hiç sorulmamışsa', () => { expect(LN.shouldAsk(null, 'prompt', T)).toBe(false); expect(LN.shouldAsk(s(0), 'prompt', T)).toBe(false); expect(LN.shouldAsk(s(1), 'prompt', T)).toBe(true); for (const p of ['granted', 'denied', 'unavailable']) expect(LN.shouldAsk(s(5), p, T)).toBe(false); expect(LN.shouldAsk(s(1, { settings: { phone: { enabled: false } } }), 'prompt', T)).toBe(false); expect(LN.shouldAsk(s(1, { pendingClub: true }), 'prompt', T)).toBe(false); });
  it('"Şimdi değil": 3 gün sonra bir kez daha, sonra hiç', () => { LN.markAsked(false, T); expect(LN.shouldAsk(s(2), 'prompt', T + 2 * D)).toBe(false); expect(LN.shouldAsk(s(2), 'prompt', T + 3 * D)).toBe(true); LN.markAsked(false, T + 3 * D); expect(LN.shouldAsk(s(9), 'prompt', T + 99 * D)).toBe(false); });
  it('"Evet" denince pencere bir daha açılmaz', () => { LN.markAsked(true, T); expect(LN.shouldAsk(s(9), 'prompt-with-rationale', T + 99 * D)).toBe(false); });
  it('girişte sistem izni sorulmaz; pencere diğer tüm pencerelerden sonra gelir', () => { expect(readFileSync('web-app/src/game/push.ts', 'utf8')).not.toContain('requestPermissions'); expect(Math.max(...Object.values(ORDER))).toBe(ORDER.notifAsk); expect(readFileSync('web-app/src/App.tsx', 'utf8')).toContain('<NotifAsk />'); });
});
describe('V4.3.252 üye listelerinde yapay zekâ yazısı yok', () => {
  it('klan detayı üyeleri, klan sohbeti üye sütunu ve Üyeler satırları', () => {
    const rd = (f: string) => readFileSync(`web-app/src/screens/${f}.tsx`, 'utf8'); const a = rd('clanApplyUi'); expect(a.slice(a.indexOf("tab === 'members' &&"), a.indexOf("tab === 'ach' &&"))).not.toMatch(/yapay zek|AI team/i);
    const c = rd('clanCenter'); expect(c.slice(c.indexOf('const side = useMemo'), c.indexOf('HABERLER'))).not.toMatch(/yapay zek|'AI •/i); const h = rd('clanAiHire'); expect(h).not.toContain('<b className="aih-nm">{h.name}</b> <AiBadge />');
  });
});
