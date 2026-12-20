/** Google / Facebook girişi ve hesap bağlama (istemci). Yerel eklenti gerekmez: sistem tarayıcısı + sunucuyu yoklama.
 *  Gizli "poll" anahtarı yalnız bu uygulamada kalır; tarayıcıya giden state ayrıdır. */
import { api, getSess, setSess, serverUrl, DEFAULT_SERVER } from './online';
import { setBanned } from './banState';
import * as CS from './cloudsave';

export type Provider = 'google' | 'facebook';
export interface Summary { id: number; username: string; level?: number; money?: number; diamonds?: number; gold?: number; club?: string; clan?: string; lastBackup?: number; lastSeen?: number; createdAt?: number; guest?: boolean; banned?: boolean; emblem?: { shape: number; icon: number; pattern: number }; colors?: [string, string]; logo?: string; season?: number; pendingClub?: boolean }
export type Outcome =
  | { kind: 'login'; created: boolean; token: string; user: { id: number; username: string }; summary: Summary; banned?: boolean; ban?: { reason?: string; until?: number | null; at?: number } | null; sid?: string | null }
  | { kind: 'linked'; provider: Provider; email?: string; already?: boolean }
  | { kind: 'conflict'; provider: Provider; email?: string; other: Summary; mine: Summary }
  | { kind: 'reauth'; provider: Provider }
  | { kind: 'error'; error: string };
export type RunResult = (Outcome & { poll?: string }) | { kind: 'cancelled' };
const base = () => (serverUrl() || DEFAULT_SERVER).replace(/\/$/, '');
const hex = (n: number) => { const a = new Uint8Array(n); (globalThis.crypto || ({} as Crypto)).getRandomValues?.(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('') || Math.random().toString(36).slice(2).repeat(3); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const ERR_TR: Record<string, string> = { provider_disabled: 'Bu giriş yöntemi şu an etkin değil', token_invalid: 'Giriş doğrulanamadı', exchange_failed: 'Giriş tamamlanamadı', network: 'Bağlantı hatası', expired: 'Süre doldu, tekrar dene', provider_already_linked: 'Bu hesaba zaten başka bir ' + 'Google/Facebook hesabı bağlı', offline: 'Sunucuya ulaşılamadı', no_server: 'Sunucu ayarlı değil', timeout: 'Giriş zaman aşımına uğradı', create_failed: 'Hesap açılamadı', account_missing: 'Hesap bulunamadı', backup_unverified: 'Mevcut kulübün yedeği doğrulanamadı', remote_missing: 'Seçilen kulübün bulut kaydı bulunamadı', backup_failed: 'Mevcut kulübün yedeği alınamadı', conflict: 'Bulutta farklı bir kayıt var; üzerine yazılmadı', local_invalid: 'Yerel kayıt doğrulanamadı', no_conflict: 'Karar süresi doldu, tekrar dene', auth_required: 'Önce oturum açılmalı', last_login: 'Bu hesap yalnızca bu yöntemle açıldı; son giriş yöntemi kaldırılamaz', not_linked: 'Bu hesap zaten bağlı değil' };

export async function providerStatus(): Promise<{ ok: true; google: boolean; facebook: boolean } | { ok: false; error: string }> {
  if (!base()) return { ok: false, error: 'no_server' };
  const r = await api<{ google: boolean; facebook: boolean; error?: string }>('GET', '/api/oauth/providers', undefined, base(), { timeoutMs: 12000 });
  return r.ok && r.data && typeof r.data.google === 'boolean' ? { ok: true, google: r.data.google, facebook: !!r.data.facebook } : { ok: false, error: r.status === 429 ? 'rate_limit' : r.data?.error || 'offline' };
}
export async function providers(): Promise<{ google: boolean; facebook: boolean }> {
  const r = await providerStatus(); return r.ok ? { google: r.google, facebook: r.facebook } : { google: false, facebook: false };
}
const isNative = () => { try { return !!(window as any).Capacitor?.isNativePlatform?.(); } catch { return false; } };
/** V4.3.148: uygulamada Android Custom Tab / iOS SFSafariViewController (oyunun kendi görev yığınında; Chrome'da artık sekme bırakmaz). Web'de yeni sekme. */
export function openExternal(url: string) {
  if (isNative()) { void import('@capacitor/browser').then((m) => m.Browser.open({ url })).catch(() => { try { location.href = url; } catch { /* */ } }); return; }
  try { const w = window.open(url, '_blank'); if (!w) location.href = url; } catch { location.href = url; }
}
/** Giriş bitince/iptal edilince açık giriş penceresini kapatır (iOS'ta kapanır; Android'de sekme zaten uygulamaya dönüşte kapanır). Hata sessizdir. */
export function closeExternal() { if (isNative()) void import('@capacitor/browser').then((m) => m.Browser.close()).catch(() => undefined); }
/** Girişi başlat, tarayıcıyı aç, sonucu bekle (10 dk). cancel.v = true ile iptal edilir. */
/** Zamanlayıcı ya da uygulama öne gelince (tarayıcıdan dönüş) hemen devam eder. */
const wake = (ms: number) => new Promise<void>((res) => { let done = false; const fin = () => { if (done) return; done = true; clearTimeout(t); try { document.removeEventListener('visibilitychange', onv); window.removeEventListener('focus', fin); } catch { /* */ } res(); }; const onv = () => { if (document.visibilityState === 'visible') fin(); }; const t = setTimeout(fin, ms); try { document.addEventListener('visibilitychange', onv); window.addEventListener('focus', fin); } catch { /* */ } });
export async function run(provider: Provider, intent: 'login' | 'link' | 'reauth', cancel: { v: boolean }, open: (u: string) => void = openExternal, every = 1000): Promise<RunResult> {
  try { return await runInner(provider, intent, cancel, open, every); } finally { closeExternal(); }
}
async function runInner(provider: Provider, intent: 'login' | 'link' | 'reauth', cancel: { v: boolean }, open: (u: string) => void, every: number): Promise<RunResult> {
  if (!base()) return { kind: 'error', error: 'no_server' };
  const poll = hex(24); const s = await api<{ url?: string; error?: string }>('POST', '/api/oauth/start', { provider, intent, poll }, base());
  if (!s.ok || !s.data?.url) return { kind: 'error', error: s.data?.error || 'offline' };
  open(s.data.url); const t0 = Date.now();
  while (Date.now() - t0 < 10 * 60_000) {
    if (cancel.v) return { kind: 'cancelled' }; await wake(every); if (cancel.v) return { kind: 'cancelled' };
    const p = await api<{ status: string; outcome?: Outcome }>('POST', '/api/oauth/poll', { poll }, base()); if (p.ok && p.data?.status === 'done' && p.data.outcome) return { ...p.data.outcome, poll };
  }
  return { kind: 'error', error: 'timeout' };
}
export async function resolve(poll: string, choice: 'keep_device' | 'keep_server'): Promise<Outcome> {
  const r = await api<Outcome>('POST', '/api/oauth/resolve', { poll, choice }, base()); return r.ok && r.data ? r.data : { kind: 'error', error: (r.data as any)?.error || 'offline' };
}
export async function identities(): Promise<{ identities: { provider: Provider; email?: string; name?: string; at: number }[]; summary: Summary } | null> {
  const r = await api<any>('GET', '/api/me/identities'); return r.ok ? r.data : null;
}
/** Giriş sonucunu uygula: oturumu aç; yasaklıysa yasak ekranı; hesapta bulut kaydı varsa indir (yerel kayıt önce yedeklenir). */
export async function adopt(o: Extract<Outcome, { kind: 'login' }>): Promise<{ banned?: boolean; json?: string; err?: string; offline?: boolean }> {
  const prev = getSess(); CS.lockSync(true); try { return await adoptLocked(o, prev); } finally { CS.lockSync(false); }
}
async function adoptLocked(o: Extract<Outcome, { kind: 'login' }>, prev: ReturnType<typeof getSess>): Promise<{ banned?: boolean; json?: string; err?: string; offline?: boolean }> {
  setSess({ url: base(), token: o.token, username: o.user.username, id: o.user.id });
  if (o.banned) { setBanned({ ban: o.ban, sid: o.sid }); return { banned: true }; }
  const m = await CS.cloudMeta(); if (m === 'offline') return { offline: true }; /* V4.3.155: bağlantı koptuysa bulut kaydı doğrulanamadı → çağıran YENİ kayıt oluşturmaz */ if (!m) return {};
  const r = await CS.cloudPull(); if (!r.ok) { setSess(prev); return { err: r.error }; } return { json: r.json };
}
/** Hesap değiştir (keep_server): önce bu telefondaki ilerleme MEVCUT hesabın bulutuna yazılır, sonra diğer hesabın kaydı indirilir; hata olursa eski oturuma dönülür. */
export async function switchAccount(o: Extract<Outcome, { kind: 'login' }>): Promise<{ ok: boolean; json?: string; err?: string }> {
  const prev = getSess();
  const SG = await import('./saveguard');
  const lm = SG.localMeta(); if (!prev || !lm) return { ok: false, err: 'local_invalid' };
  const backup = await CS.cloudPush(CS.knownRev(), false);
  if (!backup.ok) return { ok: false, err: backup.error || 'backup_failed' };
  const checked = await CS.cloudMeta();
  if (!checked || checked === 'offline' || checked.sum !== lm.sum) return { ok: false, err: 'backup_unverified' };
  const r = await adopt(o); if (r.banned) return { ok: false, err: 'banned' };
  if (r.err || !r.json) { setSess(prev); return { ok: false, err: r.err || 'remote_missing' }; } return { ok: true, json: r.json };
}


/** V4.3.141+: sonuç penceresi içeriği. Başarı yalnız sunucu doğrulamasından sonra çağrılır; yeşil onay + "Bağlı" satırı. */
export async function successSpec(provider: Provider, kind: 'login' | 'link', who?: string): Promise<import('./resultMgr').RSpec> {
  const name = provider === 'google' ? 'Google' : 'Facebook';
  return kind === 'login'
    ? { tone: 'success', icon: 'check', title: 'Giriş başarılı!', action: `${name} hesabın doğrulandı.`, status: { text: `${name} · Bağlı`, tone: 'success' }, next: who ? `Hoş geldin, ${who}. Kulübünle devam edebilirsin.` : 'Kulübünle devam edebilirsin.' }
    : { tone: 'success', icon: 'check', title: `${name} hesabın bağlandı!`, action: 'Hesabın başarıyla bağlandı.', status: { text: `${name} · Bağlı`, tone: 'success' }, next: `${name} hesabınla tekrar giriş yapabilirsin.` };
}
