import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { mkSave } from './simlib';
import { useStore } from '../web-app/src/game/store';
import * as A from '../web-app/src/game/adminSync';
import * as O from '../web-app/src/game/online';
import { providerStatus, run } from '../web-app/src/game/oauthClient';

const mem = new Map<string, string>();
const users = new Map<string, { id: number; p: string }>();
let requests: string[] = [];
let offline = false, loseReply = false, hold = false;
let release: (() => void) | undefined;
const response = (status: number, data: any) => ({ status, ok: status < 300, json: async () => data });
const server = async (url: string, init: any) => {
  const path = new URL(url).pathname; requests.push(path);
  if (offline) throw Error('offline');
  const b = init.body ? JSON.parse(init.body) : {};
  if (path === '/api/register') {
    if (hold) await new Promise<void>((r) => { release = r; });
    if (users.has(b.username)) return response(409, { error: 'username_taken' });
    const user = { id: users.size + 1, p: b.password }; users.set(b.username, user);
    if (loseReply) { loseReply = false; throw Error('lost registration response'); }
    return response(200, { token: 'token' + user.id, user: { id: user.id, username: b.username } });
  }
  if (path === '/api/login') {
    const u = users.get(b.username);
    return u && u.p === b.password ? response(200, { token: 'token' + u.id, user: { id: u.id, username: b.username } }) : response(401, { error: 'bad_credentials' });
  }
  if (path === '/api/oauth/providers') return response(200, { google: true, facebook: false });
  if (path === '/api/oauth/start') { expect(init.headers.authorization).toBe('Bearer token1'); expect(b.intent).toBe('link'); return response(200, { url: 'https://accounts.google.com/example' }); }
  if (path === '/api/oauth/poll') return response(200, { status: 'done', outcome: { kind: 'linked', provider: 'google' } });
  return response(404, {});
};
function career(id = 1234, name = 'Misafir5069') {
  const s = mkSave('M-TR-4'); s.createdAt = id; s.username = name; s.settings.serverUrl = 'https://s.test';
  useStore.setState({ save: s, screen: 'home' });
  return s;
}
beforeEach(() => {
  mem.clear(); users.clear(); requests = []; offline = loseReply = hold = false; release = undefined;
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } });
  vi.stubGlobal('fetch', server); A.resetAccountRetry(); career();
});
afterEach(() => { vi.unstubAllGlobals(); });
describe('V4.3.146: çevrimdışı misafir → çevrimiçi oturum → Google bağlama', () => {
  it('ayar adresini kullanır, ilk girişte tek hesap açar, aboneleri günceller ve OAuth link başlar', async () => {
    const s = useStore.getState().save; let events = 0; const off = O.subscribeSession(() => events++);
    const results = await Promise.all([A.ensureAccountResult(true), A.ensureAccountResult(true), A.ensureAccountResult()]);
    expect(results.every(r => r.ok)).toBe(true); expect(users.size).toBe(1); expect(events).toBe(1); expect(O.getSess()?.id).toBe(1); expect(useStore.getState().save).toBe(s);
    expect(await providerStatus()).toMatchObject({ ok: true, google: true });
    const opened: string[] = []; expect(await run('google', 'link', { v: false }, u => opened.push(u), 1)).toMatchObject({ kind: 'linked' }); expect(opened).toHaveLength(1); off();
  });
  it('internet ilk denemede yoksa aynı cihaz kaydıyla yeniden bağlanır', async () => {
    offline = true; const s = useStore.getState().save;
    expect(await A.ensureAccountResult(true)).toMatchObject({ ok: false, error: 'offline' });
    expect(O.getSess()).toBeNull(); expect(await providerStatus()).toEqual({ ok: false, error: 'offline' });
    offline = false; expect(await A.ensureAccountResult(true)).toEqual({ ok: true }); expect(users.size).toBe(1); expect(useStore.getState().save).toBe(s);
  });
  it('kayıt cevabı kaybolursa sonraki deneme aynı hesabı kurtarır', async () => {
    loseReply = true; expect(await A.ensureAccountResult(true)).toMatchObject({ ok: false }); expect(users.size).toBe(1);
    expect(await A.ensureAccountResult(true)).toEqual({ ok: true }); expect(users.size).toBe(1); expect(requests).toEqual(['/api/register', '/api/login']);
  });
  it('çıkıştan sonra eski kariyer tekrar açılmaz; yeni misafir ayrı hesap alır', async () => {
    await A.ensureAccountResult(true); const prior = O.getSess()!.id; O.markSignedOut(); O.setSess(null);
    useStore.setState({ screen: 'auth' }); expect(await A.ensureAccountResult(true)).toMatchObject({ ok: false, error: 'auth_required' });
    useStore.setState({ screen: 'home' }); expect(await A.ensureAccountResult(true)).toMatchObject({ ok: false, error: 'auth_required' });
    A.beginLocalCareer(); O.clearSignedOut(); career(5678);
    expect(await A.ensureAccountResult(true)).toEqual({ ok: true }); expect(O.getSess()!.id).not.toBe(prior); expect(users.size).toBe(2); expect(mem.has('fi.autoguest:1234')).toBe(true);
  });
  it('eski sürümden kalan uygun parolayı kullanır; yeni kayıt oluşturmaz', async () => {
    users.set('Misafir5069', { id: 14, p: 'legacy-secret' }); mem.set('fi.autoguest', JSON.stringify({ u: 'Misafir5069', p: 'legacy-secret' }));
    expect(await A.ensureAccountResult(true)).toEqual({ ok: true }); expect(O.getSess()?.id).toBe(14); expect(requests).toEqual(['/api/login']);
  });
  it('geç gelen eski kariyer kaydı yeni oturumu değiştirmez', async () => {
    hold = true; const pending = A.ensureAccountResult(true);
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    career(9876); release!(); expect(await pending).toMatchObject({ ok: false }); expect(O.getSess()).toBeNull();
    hold = false; expect(await A.ensureAccountResult(true)).toEqual({ ok: true }); expect(users.size).toBe(2);
  });
  it('daha önce doğrulanmış hesaba ait kayıt için sessizce yeni hesap açmaz', async () => {
    mem.set('fi.online.owner:1234', JSON.stringify({ id: 9, url: 'https://s.test' }));
    expect(await A.ensureAccountResult(true)).toMatchObject({ ok: false, error: 'auth_required' }); expect(requests).toEqual([]);
  });
  it('iki ekranda oturum yokken de giriş ve tekrar deneme bulunur', () => {
    const panel = readFileSync('web-app/src/screens/accountPanel.tsx', 'utf8'), account = readFileSync('web-app/src/screens/account.tsx', 'utf8');
    expect(panel).not.toContain('disabled={!sess'); expect(panel).toContain('prepare(\'google\')'); expect(account).toContain('Tekrar bağlan'); expect(account).not.toContain('{sess && !cmp'); expect(account).toContain("prepare(p)");
  });
});
