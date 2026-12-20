import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getBan, clearBan } from '../web-app/src/game/banState';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const mkLS = () => { const m: Record<string, string> = {}; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, removeItem: (k: string) => { delete m[k]; }, _m: m }; };

describe('istemci: Google/Facebook girişi + hesap bağlama', () => {
  afterEach(() => { vi.unstubAllGlobals(); clearBan(); });
  it('run(): start → tarayıcı açılır → poll bekler → sonuç döner; iptal edilebilir; sunucusuz hata verir', async () => {
    const ls = mkLS(); ls.setItem('fi.online.session', JSON.stringify({ url: 'https://s.test', token: 'T', username: 'Ali', id: 7 })); vi.stubGlobal('localStorage', ls);
    let polls = 0; const calls: string[] = [];
    vi.stubGlobal('fetch', async (u: string, init: any) => { calls.push(`${init?.method} ${u.replace('https://s.test', '')}`); const b = init?.body ? JSON.parse(init.body) : {};
      if (u.endsWith('/api/oauth/start')) return { ok: true, status: 200, json: async () => ({ url: `https://accounts.google.com/x?p=${b.provider}&i=${b.intent}` }) };
      if (u.endsWith('/api/oauth/poll')) { polls++; return { ok: true, status: 200, json: async () => (polls < 3 ? { status: 'pending' } : { status: 'done', outcome: { kind: 'conflict', provider: 'google', other: { id: 2, username: 'Eski', gold: 90, level: 12, clan: 'Kartallar' }, mine: { id: 7, username: 'Ali' } } }) }; }
      return { ok: false, status: 404, json: async () => ({}) }; });
    const O = await import('../web-app/src/game/oauthClient'); let opened = ''; const r: any = await O.run('google', 'link', { v: false }, (u) => { opened = u; }, 1);
    expect(opened).toContain('accounts.google.com'); expect(opened).toContain('i=link'); expect(r.kind).toBe('conflict'); expect(r.other).toMatchObject({ username: 'Eski', gold: 90, clan: 'Kartallar' }); expect(r.poll).toMatch(/^[a-f0-9]{48}$|^[a-z0-9]{20,}$/); expect(polls).toBe(3);
    const c = { v: false }; polls = -1000; const p = O.run('facebook', 'login', c, () => undefined, 5); setTimeout(() => { c.v = true; }, 20); expect(await p).toEqual({ kind: 'cancelled' });
    ls.removeItem('fi.online.session'); expect(await O.run('google', 'login', { v: false }, () => undefined, 1)).toEqual({ kind: 'error', error: 'no_server' });
  });
  it('adopt(): yasaklı hesapla girişte yasak ekranı verisi kurulur; resolve çağrıları doğru gövde yollar', async () => {
    const ls = mkLS(); ls.setItem('fi.online.session', JSON.stringify({ url: 'https://s.test', token: 'T', username: 'Ali', id: 7 })); vi.stubGlobal('localStorage', ls);
    const sent: any[] = []; vi.stubGlobal('fetch', async (u: string, init: any) => { sent.push([u.replace('https://s.test', ''), init?.body ? JSON.parse(init.body) : null]); return { ok: true, status: 200, json: async () => ({ kind: 'linked', provider: 'google' }) }; });
    const O = await import('../web-app/src/game/oauthClient'); const a = await O.adopt({ kind: 'login', created: false, token: 'T2', user: { id: 9, username: 'Hileci' }, summary: { id: 9, username: 'Hileci' }, banned: true, ban: { reason: 'Hile', until: null }, sid: 'ABCD-EFGH-JKLM' });
    expect(a.banned).toBe(true); expect(getBan()).toMatchObject({ banned: true, reason: 'Hile', sid: 'ABCD-EFGH-JKLM' }); expect(JSON.parse(ls._m['fi.online.session']).token).toBe('T2');
    await O.resolve('pp', 'keep_device'); expect(sent.at(-1)).toEqual(['/api/oauth/resolve', { poll: 'pp', choice: 'keep_device' }]);
  });
  it('arayüz: ilk giriş ekranında Google/Facebook (yalnız etkinse), Hesabım ekranında karşılaştırma ve iki seçenek, Ayarlar menüsünde bağlantı', () => {
    const ob = rd('web-app/src/screens/onboarding.tsx'); expect(ob).toContain('Google ile devam et'); expect(ob).toContain('Facebook ile devam et'); expect(ob).toContain('prov.google'); expect(ob).not.toContain("t('auth.google')");
    const ac = rd('web-app/src/screens/account.tsx'), lc = rd('web-app/src/screens/accountConflict.tsx'), cm = rd('web-app/src/ui/AccountCompare.tsx'); expect(lc).toContain('Bu cihazdaki hesap'); expect(lc).toContain('keep_server'); /* V4.3.147: "Mevcut hesapla devam et" sunucuyu değiştirmez (keep_device kaldırıldı) */ expect(lc).not.toContain('keep_device'); expect(ac).toContain('Son bulut yedeği'); expect(ac).toContain('<LoginConflict'); expect(cm).toContain('Seviye'); expect(cm).toContain('Klan'); expect(cm).toContain('Altın'); expect(cm).toContain('Elmas');
    expect(rd('web-app/src/screens/more.tsx')).toContain("'account'"); expect(rd('web-app/src/App.tsx')).toContain('account: AccountScreen');
  });
});
