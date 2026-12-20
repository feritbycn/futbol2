import { createHash, randomBytes } from 'node:crypto';
import type { Store } from './store';

/** Google / Facebook ile giriş + hesap bağlama.
 *  Akış (yerel eklenti gerektirmez): uygulama /api/oauth/start ile {url} alır, bunu sistem tarayıcısında açar; tarayıcı sağlayıcıdan sunucuya
 *  /auth/:provider/callback ile döner; uygulama gizli "poll" anahtarıyla /api/oauth/poll'u yoklayıp sonucu alır. state tek kullanımlık ve 10 dk geçerlidir.
 *  Anahtarlar (GOOGLE_CLIENT_ID/SECRET, FACEBOOK_APP_ID/SECRET) yalnız sunucu ortamında tutulur; depoda YOKTUR. */
export type Provider = 'google' | 'facebook';
export interface OAuthCfg { google?: { id: string; secret: string }; facebook?: { id: string; secret: string }; publicUrl?: string; fetch?: typeof fetch }
/** emailFull yalnız sunucuda/admin'de tutulur; oyuncuya giden yanıtlarda yer almaz (V4.3.140). */
export interface Identity { provider: Provider; sub: string; email?: string; emailFull?: string; name?: string; at: number }
export interface Summary { id: number; username: string; level?: number; money?: number; diamonds?: number; gold?: number; club?: string; clan?: string; lastBackup?: number; lastSeen?: number; createdAt?: number; guest?: boolean; banned?: boolean; emblem?: { shape: number; icon: number; pattern: number }; colors?: [string, string]; logo?: string; season?: number; pendingClub?: boolean }
export type Outcome =
  | { kind: 'login'; created: boolean; token: string; user: { id: number; username: string }; summary: Summary; banned?: boolean; ban?: unknown; sid?: string | null }
  | { kind: 'linked'; provider: Provider; email?: string; already?: boolean }
  | { kind: 'conflict'; provider: Provider; email?: string; other: Summary; mine: Summary }
  | { kind: 'reauth'; provider: Provider }
  | { kind: 'error'; error: string };
export interface Deps { store: Store; now: () => number; sign: (uid: number) => Promise<string>; randomHash: () => Promise<string>; summary: (uid: number) => Promise<Summary>; banInfo?: (uid: number) => Promise<unknown>; sid?: (uid: number) => Promise<string>; onLinked?: (uid: number, provider: Provider) => Promise<void> }
const TTL = 10 * 60_000;
const NAME_RE = /^[\p{L}\p{N}_.]{3,16}$/u;
const h = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 40);
export const maskEmail = (e?: string) => { if (!e) return undefined; const [a, d] = e.split('@'); return d ? `${a.slice(0, 2)}${'*'.repeat(Math.max(1, Math.min(6, a.length - 2)))}@${d}` : undefined; };
const rnd = (n = 16) => randomBytes(n).toString('hex');

export class OAuth {
  constructor(private d: Deps, private cfg: OAuthCfg = {}) {}
  private get f(): typeof fetch { return this.cfg.fetch || (globalThis.fetch as typeof fetch); }
  private conf(p: Provider) { return p === 'google' ? this.cfg.google : this.cfg.facebook; }
  enabled(): Record<Provider, boolean> { return { google: !!this.cfg.google?.id && !!this.cfg.google?.secret, facebook: !!this.cfg.facebook?.id && !!this.cfg.facebook?.secret }; }
  redirectUri(p: Provider, origin: string) { return `${(this.cfg.publicUrl || origin).replace(/\/$/, '')}/auth/${p}/callback`; }

  /** Giriş/bağlama başlat. poll = yalnız uygulamanın bildiği gizli anahtar. */
  async start(p: Provider, intent: 'login' | 'link' | 'reauth', poll: string, origin: string, uid?: number): Promise<{ url: string } | { error: string }> {
    if (!this.enabled()[p]) return { error: 'provider_disabled' }; if (!/^[A-Za-z0-9_-]{24,80}$/.test(poll)) return { error: 'bad_poll' }; if (intent !== 'login' && !uid) return { error: 'auth_required' };
    const state = rnd(16); await this.d.store.kvPut(`oauth:n:${state}`, { p, intent, uid: uid ?? null, ph: h(poll), at: this.d.now() });
    const c = this.conf(p)!; const ru = encodeURIComponent(this.redirectUri(p, origin));
    const url = p === 'google'
      ? `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(c.id)}&redirect_uri=${ru}&response_type=code&scope=${encodeURIComponent('openid email profile')}&state=${state}&prompt=select_account`
      : `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(c.id)}&redirect_uri=${ru}&state=${state}&scope=${encodeURIComponent('public_profile,email')}`;
    return { url };
  }
  private async exchange(p: Provider, code: string, origin: string): Promise<{ sub: string; email?: string; name?: string } | { error: string }> {
    const c = this.conf(p)!; const ru = this.redirectUri(p, origin);
    try {
      if (p === 'google') {
        const tr = await this.f('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: ru, grant_type: 'authorization_code' }).toString() });
        if (!tr.ok) return { error: 'exchange_failed' }; const tj: any = await tr.json(); if (!tj?.id_token) return { error: 'no_id_token' };
        const ir = await this.f(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tj.id_token)}`); if (!ir.ok) return { error: 'token_invalid' }; const ij: any = await ir.json();
        if (ij.aud !== c.id || !/^(https:\/\/)?accounts\.google\.com$/.test(String(ij.iss)) || !ij.sub) return { error: 'token_invalid' };
        return { sub: String(ij.sub), email: ij.email_verified === 'true' || ij.email_verified === true ? String(ij.email || '') || undefined : undefined, name: ij.name ? String(ij.name) : undefined };
      }
      const tr = await this.f(`https://graph.facebook.com/v19.0/oauth/access_token?${new URLSearchParams({ client_id: c.id, client_secret: c.secret, redirect_uri: ru, code }).toString()}`); if (!tr.ok) return { error: 'exchange_failed' }; const tj: any = await tr.json(); if (!tj?.access_token) return { error: 'no_token' };
      const mr = await this.f(`https://graph.facebook.com/me?${new URLSearchParams({ fields: 'id,name,email', access_token: tj.access_token }).toString()}`); if (!mr.ok) return { error: 'token_invalid' }; const mj: any = await mr.json(); if (!mj?.id) return { error: 'token_invalid' };
      return { sub: String(mj.id), email: mj.email ? String(mj.email) : undefined, name: mj.name ? String(mj.name) : undefined };
    } catch (e) { if (process.env.OAUTH_DEBUG) console.error('oauth exchange', e); return { error: 'network' }; }
  }
  async identitiesOf(uid: number): Promise<Identity[]> { return ((await this.d.store.kvGet(`oidl:${uid}`)) as Identity[] | undefined) || []; }
  async whoHas(p: Provider, sub: string): Promise<number | undefined> { return (await this.d.store.kvGet(`oid:${p}:${sub}`)) as number | undefined; }
  async link(uid: number, id: Identity) {
    await this.d.store.kvPut(`oid:${id.provider}:${id.sub}`, uid);
    await this.d.store.kvUpdate<Identity[]>(`oidl:${uid}`, (c) => [...(c || []).filter((x) => x.provider !== id.provider), id]); await this.d.onLinked?.(uid, id.provider); await this.promoteGuest(uid);
  }
  /** V4.3.152: bağlı bir sağlayıcısı olan misafir hesap artık misafir değildir (arkadaş/hediye kodu/topluluk açılır). Bilinmeyen rastgele şifresi olduğundan "yalnız-OAuth" işaretlenir: bağlantı tek giriş yolu olarak kaldırılamaz. Yeniden çağrılması zararsızdır. */
  async promoteGuest(uid: number): Promise<boolean> {
    const u = await this.d.store.byId(uid); if (!u || !u.guest) return false;
    if ((await this.identitiesOf(uid)).length === 0) return false;
    await this.d.store.kvPut(`oauthonly:${uid}`, 1); await this.d.store.setGuest(uid, false); return true;
  }
  /** Daha önce yalnız maskeli e-posta ile bağlanmış kayıtlara, giriş yapıldığında tam e-postayı ekler. */
  private async refreshFull(uid: number, id: Identity) {
    if (!id.emailFull) return; await this.d.store.kvUpdate<Identity[]>(`oidl:${uid}`, (c) => (c || []).map((x) => (x.provider === id.provider && x.sub === id.sub ? { ...x, emailFull: id.emailFull } : x)));
  }
  /** V4.3.141: bağlantıyı kaldırma, oturum kapatmadan AYRI bir işlemdir. Hesabın başka güvenli giriş yöntemi (şifreli kayıtlı hesap ya da ikinci bağlı sağlayıcı) yoksa kaldırılamaz; misafir ve yalnız-OAuth hesaplar kilitlenmesin. */
  async unlinkSelf(uid: number, provider: Provider): Promise<'ok' | 'not_linked' | 'last_login'> {
    const l = await this.identitiesOf(uid); if (!l.some((i) => i.provider === provider)) return 'not_linked';
    const u = await this.d.store.byId(uid); const hasPassword = !!u && !u.guest && !(await this.d.store.kvGet(`oauthonly:${uid}`));
    if (l.length <= 1 && !hasPassword) return 'last_login'; await this.unlink(uid, provider); return 'ok';
  }
  async unlink(uid: number, provider: Provider): Promise<boolean> {
    const l = await this.identitiesOf(uid); const x = l.find((i) => i.provider === provider); if (!x) return false;
    await this.d.store.kvDel(`oid:${provider}:${x.sub}`); await this.d.store.kvPut(`oidl:${uid}`, l.filter((i) => i.provider !== provider)); return true;
  }
  private async newUser(name?: string, email?: string): Promise<{ id: number; username: string } | null> {
    const raw = String(name || email?.split('@')[0] || 'Oyuncu').normalize('NFKC').replace(/[^\p{L}\p{N}_.]/gu, '').slice(0, 12); const base = raw.length >= 3 ? raw : `Oyuncu${raw}`.slice(0, 12);
    for (let i = 0; i < 12; i++) { const u = i === 0 ? base : `${base}${Math.floor(Math.random() * 9000 + 1000)}`.slice(0, 16); if (!NAME_RE.test(u)) continue; const r = await this.d.store.createUser({ username: u, passHash: await this.d.randomHash(), guest: false }); if (r !== 'taken') { await this.d.store.kvPut(`oauthonly:${r.id}`, true); return { id: r.id, username: r.username }; } }
    return null;
  }
  /** Sağlayıcı dönüşü: sonucu poll anahtarının özeti altında saklar. HTML döndürmek route'un işi. */
  async callback(p: Provider, code: string, state: string, origin: string): Promise<{ ok: boolean }> {
    const n = (await this.d.store.kvGet(`oauth:n:${state}`)) as { p: Provider; intent: 'login' | 'link' | 'reauth'; uid: number | null; ph: string; at: number } | undefined; if (!n || n.p !== p) return { ok: false };
    await this.d.store.kvDel(`oauth:n:${state}`); const put = (o: Outcome) => this.d.store.kvPut(`oauth:r:${n.ph}`, { o, at: this.d.now() });
    if (this.d.now() - n.at > TTL) { await put({ kind: 'error', error: 'expired' }); return { ok: false }; }
    const ex = await this.exchange(p, code, origin); if ('error' in ex) { await put({ kind: 'error', error: ex.error }); return { ok: false }; }
    const ident: Identity = { provider: p, sub: ex.sub, email: maskEmail(ex.email), emailFull: ex.email ? ex.email.slice(0, 120) : undefined, name: ex.name?.slice(0, 40), at: this.d.now() }; const owner = await this.whoHas(p, ex.sub);
    if (n.intent === 'login') {
      if (owner) { await this.refreshFull(owner, ident); const s = await this.d.summary(owner); const u = await this.d.store.byId(owner); if (!u) { await put({ kind: 'error', error: 'account_missing' }); return { ok: false }; }
        await put({ kind: 'login', created: false, token: await this.d.sign(owner), user: { id: owner, username: u.username }, summary: s, ...(u.banned ? { banned: true, ban: await this.d.banInfo?.(owner), sid: await this.d.sid?.(owner) } : {}) }); return { ok: true }; }
      const nu = await this.newUser(ex.name, ex.email); if (!nu) { await put({ kind: 'error', error: 'create_failed' }); return { ok: false }; }
      await this.link(nu.id, ident); await put({ kind: 'login', created: true, token: await this.d.sign(nu.id), user: nu, summary: await this.d.summary(nu.id) }); return { ok: true };
    }
    if (n.intent === 'reauth') { // V4.3.125: hesap silme için yeniden doğrulama — sağlayıcı kimliği bu hesaba bağlı olmalı; 5 dk geçerli, tek kullanımlık
      if (owner !== n.uid) { await put({ kind: 'error', error: 'reauth_mismatch' }); return { ok: false } }
      await this.d.store.kvPut(`reauth:${n.uid}`, { p, at: this.d.now() }); await put({ kind: 'reauth', provider: p }); return { ok: true }; }
    const uid = n.uid as number; const mine = await this.identitiesOf(uid); const have = mine.find((i) => i.provider === p);
    if (have && have.sub !== ex.sub) { await put({ kind: 'error', error: 'provider_already_linked' }); return { ok: false }; }
    if (!owner) { await this.link(uid, ident); await put({ kind: 'linked', provider: p, email: ident.email }); return { ok: true }; }
    if (owner === uid) { await this.refreshFull(uid, ident); await put({ kind: 'linked', provider: p, email: ident.email, already: true }); return { ok: true }; }
    await put({ kind: 'conflict', provider: p, email: ident.email, other: await this.d.summary(owner), mine: await this.d.summary(uid) }); await this.d.store.kvPut(`oauth:c:${n.ph}`, { p, sub: ex.sub, ident, uid, owner, at: this.d.now() }); return { ok: true };
  }
  /** Silme gibi hassas işlemler için taze sağlayıcı doğrulaması var mı (tek kullanımlık, 5 dk). */
  async consumeReauth(uid: number): Promise<boolean> { const r = (await this.d.store.kvGet(`reauth:${uid}`)) as { at: number } | undefined; if (!r) return false; await this.d.store.kvDel(`reauth:${uid}`); return this.d.now() - r.at <= 5 * 60_000; }
  /** Uygulama yoklaması. Giriş/bağlandı sonucu bir kez okunur; çakışma karar verilene kadar kalır. */
  async poll(poll: string): Promise<{ status: 'pending' } | { status: 'done'; outcome: Outcome }> {
    const k = `oauth:r:${h(poll)}`; const r = (await this.d.store.kvGet(k)) as { o: Outcome; at: number } | undefined; if (!r) return { status: 'pending' };
    if (r.o.kind !== 'conflict') await this.d.store.kvDel(k); else if (this.d.now() - r.at > TTL) { await this.d.store.kvDel(k); await this.d.store.kvDel(`oauth:c:${h(poll)}`); return { status: 'done', outcome: { kind: 'error', error: 'expired' } }; }
    return { status: 'done', outcome: r.o };
  }
  /** Çakışma kararı: keep_device = kimliği bu hesaba taşı; keep_server = o hesapla giriş (jeton). Yalnız çakışmayı başlatan oturum. */
  async resolve(uid: number, poll: string, choice: 'keep_device' | 'keep_server'): Promise<Outcome> {
    const k = `oauth:c:${h(poll)}`; const c = (await this.d.store.kvGet(k)) as { ident: Identity; uid: number; owner: number; at: number } | undefined;
    if (!c || c.uid !== uid || this.d.now() - c.at > TTL) return { kind: 'error', error: 'no_conflict' };
    await this.d.store.kvDel(k); await this.d.store.kvDel(`oauth:r:${h(poll)}`);
    if (choice === 'keep_server') { const u = await this.d.store.byId(c.owner); if (!u) return { kind: 'error', error: 'account_missing' }; return { kind: 'login', created: false, token: await this.d.sign(c.owner), user: { id: u.id, username: u.username }, summary: await this.d.summary(c.owner), ...(u.banned ? { banned: true, ban: await this.d.banInfo?.(c.owner), sid: await this.d.sid?.(c.owner) } : {}) }; }
    await this.unlink(c.owner, c.ident.provider); const mine = await this.identitiesOf(uid); if (mine.some((i) => i.provider === c.ident.provider && i.sub !== c.ident.sub)) return { kind: 'error', error: 'provider_already_linked' };
    await this.link(uid, c.ident); await this.d.store.kvUpdate<any[]>(`oidmoved:${c.owner}`, (x) => [...(x || []), { provider: c.ident.provider, to: uid, at: this.d.now() }].slice(-20)); return { kind: 'linked', provider: c.ident.provider, email: c.ident.email };
  }
}
export const callbackPage = (ok: boolean, tr = true) => {
  const T = (a: string, b: string) => (tr ? a : b);
  const col = ok ? '#2fe27a' : '#ffb347';
  const icon = ok ? '<path d="m7 12.5 3.2 3.2L17 8.8"/>' : '<path d="M12 7v6M12 17v.1"/>';
  return `<!doctype html><html lang="${tr ? 'tr' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Futbol İmparatorluğu</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 50% 25%,#13285a,#070d20 70%);color:#eef2ff;font:16px system-ui,sans-serif;text-align:center;padding:24px"><div style="width:min(420px,100%)"><div style="font-weight:900;letter-spacing:2px;font-size:26px;color:#f2f5ff">FUTBOL<div style="color:#ffd76a">İMPARATORLUĞU</div></div><div style="margin-top:26px;padding:26px 20px;border-radius:22px;border:1px solid #2c4a86;background:linear-gradient(180deg,#0e1f45,#0a1630);box-shadow:0 12px 40px #0008"><svg viewBox="0 0 24 24" width="86" height="86" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/>${icon}</svg><h2 style="margin:12px 0 6px;color:#ffd76a;font-size:26px">${ok ? T('Giriş başarılı!', 'Signed in!') : T('Giriş tamamlanamadı', 'Sign-in failed')}</h2><p style="margin:0;color:#c9d6f5">${ok ? T('Google/Facebook hesabın doğrulandı. Oyuna dönülüyor…', 'Your account is verified. Return to the game to finish.') : T('Oyuna dönüp tekrar dene.', 'Return to the game and try again.')}</p><button id="b" style="margin-top:18px;height:46px;padding:0 28px;border:0;border-radius:12px;background:linear-gradient(180deg,#ffd76a,#d9a441);color:#1a1204;font-weight:800;font-size:17px">${T('Oyuna dön', 'Back to game')}</button><p id="h" style="display:none;margin:12px 0 0;color:#8fa1d1;font-size:14px">${T('Bu sekmeyi kapatıp oyuna dönebilirsin.', 'You can close this tab and return to the game.')}</p></div></div><script>var b=document.getElementById('b'),h=document.getElementById('h');function c(){try{window.close()}catch(e){}setTimeout(function(){h.style.display='block'},400)}var U='intent://oauth#Intent;scheme=futbolimp;package=com.futbolimparatorlugu.app;end';function back(){try{location.replace(U)}catch(e){}setTimeout(c,1500);setTimeout(function(){h.style.display='block'},1600)}b.onclick=back;${ok ? 'back();' : ''}</script></body></html>`;
};
