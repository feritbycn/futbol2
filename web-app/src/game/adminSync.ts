/** Yönetim köprüsü: profil eşitleme, otomatik yedek, yönerge (yönetici düzenlemesi) uygulama, bütünlük bayrakları.
 *  Yalnız çevrimiçi oturum açıkken çalışır. Hata oyunu asla durdurmaz. Yönergeler idempotent (id ile) ve tek sefer onaylanır. */
import { create } from 'zustand';
import type { Save } from './state';
import { takeEarn, takeSpent, noteSpend, hintGain } from './earnLog';
import { skewMs, takeJumps, isSynced } from './trustedTime';
import * as MG from './memguard';
import { isSyncLocked } from './cloudsave';
const DEV = 'fi.deviceId';
let memDev = '';
export const deviceId = (): string => { if (memDev) return memDev; try { let d = localStorage.getItem(DEV); if (!d || !/^[A-Za-z0-9_-]{8,64}$/.test(d)) { d = (crypto.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40).padEnd(12, 'x'); localStorage.setItem(DEV, d); } return (memDev = d); } catch { return (memDev = 'nodevice-' + Math.random().toString(36).slice(2, 10)); } };
const on = () => import('./online');
const store = () => import('./store');
/** Yerel (cihaz) bütünlük taraması: native köprü varsa JSON dizi; yoksa boş. */
export interface Scan { flags: string[]; block: boolean; sig?: string }
export function scan(): Scan {
  const out: string[] = []; let sig: string | undefined;
  try { const g = (globalThis as any).FIGuard; if (g?.scan) { const j = JSON.parse(String(g.scan())); if (Array.isArray(j.flags)) out.push(...j.flags.map(String)); if (typeof j.sig === 'string') sig = j.sig.slice(0, 16); } } catch { /* köprü yok */ }
  out.push(...MG.takeFlags()); const flags = [...new Set(out)].slice(0, 8);
  return { flags, sig, block: flags.some((f) => /^(patcher|guardian|hook|tamper_apk)/.test(f)) };
}
/** Engelleyici bayrak (Lucky Patcher vb. yüklü / APK imzası değişmiş / hook): oyun açılmaz. Kök tek başına engel DEĞİL, yalnız raporlanır. */
export const blocked = (): boolean => scan().block;
const CLEARABLE = ['cards', 'packs', 'goldItems', 'inventory'] as const;
/** Yönergeyi kayda uygular (saf: sunucu yaması beyaz listeli). */
export function applyPatch(s: Save, p: any): string[] {
  const done: string[] = []; const a: any = s; const set = p?.set || {}, add = p?.add || {};
  for (const k of ['money', 'diamonds', 'gold', 'xp'] as const) { if (typeof set[k] === 'number') { a[k] = Math.max(0, Math.trunc(set[k])); done.push(`${k}=${a[k]}`); } if (typeof add[k] === 'number') { a[k] = Math.max(0, Math.trunc((a[k] || 0) + add[k])); done.push(`${k}${add[k] >= 0 ? '+' : ''}${add[k]}`); } }
  if (typeof set.managerLevel === 'number') { a.managerLevel = Math.max(1, Math.min(200, Math.trunc(set.managerLevel))); a.xp = typeof set.xp === 'number' ? Math.max(0, Math.trunc(set.xp)) : 0; done.push(`seviye=${a.managerLevel}`); }
  if (typeof p?.capMoney === 'number' && a.money > p.capMoney) { a.money = Math.trunc(p.capMoney); done.push(`Para sınırı ${a.money}`); }
  for (const c of (p?.clear || []) as string[]) { if (!(CLEARABLE as readonly string[]).includes(c)) continue; if (c === 'cards') delete a.cards; else if (c === 'packs') delete a.packs; else if (c === 'goldItems') { a.gold = 0; } else if (c === 'inventory') { if (a.disc?.inv) a.disc.inv = {}; } done.push(`temizlendi:${c}`); }
  if (typeof p?.clanUnlock === 'boolean') { a.clanUnlock = p.clanUnlock; done.push(p.clanUnlock ? 'klan açıldı' : 'klan kilidi geri'); }
  return done;
}
async function runDirective(d: any): Promise<{ ok: boolean; result: string }> {
  const { api } = await on(); const { useStore } = await store();
  try {
    if (d.type === 'patch') { let r: string[] = []; let dm = 0, dd = 0; useStore.getState().mutate((x: Save) => { const m0 = Number((x as any).money) || 0, d0 = Number((x as any).diamonds) || 0; r = applyPatch(x, d.params); dm = (Number((x as any).money) || 0) - m0; dd = (Number((x as any).diamonds) || 0) - d0; hintGain('admin', dm, dd); }); if (dm > 0 || dd > 0) void import('./goldFx').then((m) => m.announceCredit(dm, dd, 'Yönetim', String(d.id))).catch(() => undefined); /* V4.3.96 */ return { ok: true, result: r.join(', ').slice(0, 280) }; }
    if (d.type === 'restore') {
      const p = await api<any>('GET', `/api/me/ops/directives/${d.id}/payload`); if (!p.ok || typeof p.data?.data !== 'string') return { ok: false, result: 'yedek alınamadı' };
      await api('POST', '/api/me/ops/backup', { data: JSON.stringify(useStore.getState().save), pre: true }); // geri yüklemeden önce mevcut durum sunucuda saklanır
      const sv = JSON.parse(p.data.data) as Save; const cur: any = useStore.getState().save; if (cur?.settings?.serverUrl && sv.settings) sv.settings.serverUrl = cur.settings.serverUrl; useStore.getState().setSave(sv); return { ok: true, result: 'kayıt geri yüklendi' };
    }
    if (d.type === 'backup') { const ok = await backupNow(true); return { ok, result: ok ? 'yedek yüklendi' : 'yedek yüklenemedi' }; }
    if (d.type === 'message') { useStore.getState().notify(String(d.params?.text || '').slice(0, 300)); return { ok: true, result: 'gösterildi' }; }
  } catch (e) { return { ok: false, result: String((e as any)?.message || e).slice(0, 200) }; }
  return { ok: false, result: 'bilinmeyen tür' };
}
const done = new Set<string>();
export async function applyDirectives(list: any[]) {
  const { api } = await on();
  for (const d of list || []) { if (!d?.id || done.has(d.id)) continue; done.add(d.id); const r = await runDirective(d); await api('POST', `/api/me/ops/directives/${d.id}/ack`, { ok: r.ok, result: r.result }); }
}
let busy = false;
/** Yarım kalan ödenmiş satın almalar ve (açıksa) Play Integrity denetimi: eşitlemeden sonra, oyunu bekletmeden. */
async function after() { try { await (await import('./playBilling')).recover(); } catch { /* sonraki eşitlemede */ } try { await (await import('./integrity')).attest(); } catch { /* oyun etkilenmez */ } }
const modelOf = (): string | undefined => { try { const j = JSON.parse((globalThis as any).FIGuard?.info?.() || 'null'); const m = [j?.manufacturer, j?.model].filter(Boolean).join(' '); return m ? m.slice(0, 60) : undefined; } catch { return undefined; } };
function summary(s: Save) { const a: any = s; const sc = scan(); return { deviceId: deviceId(), appVersion: String((import.meta as any).env?.VITE_APP_VERSION || '').slice(0, 20), platform: (globalThis as any).Capacitor?.getPlatform?.() || 'web', model: modelOf(), username: s.username, club: s.club?.name, money: Math.max(0, Math.trunc(s.money || 0)), diamonds: Math.max(0, Math.trunc(s.diamonds || 0)), gold: Math.max(0, Math.trunc(a.gold || 0)), level: s.managerLevel, xp: s.xp, seasonDay: s.season, players: s.players?.length, flags: [...sc.flags, ...(sc.sig ? [`sig:${sc.sig}`] : [])].slice(0, 8), earn: takeEarn(), spent: takeSpent(), ...(isSynced() ? { skewMs: skewMs(), clockJumps: takeJumps() } : {}) }; }
/** Takım adı/arma/renk değişince sunucudaki kulüp kaydını güncelle: sıralama, arkadaş, klan ve sohbette görünen ad bu kayıttan gelir. */
/** V4.3.259: kulüp adı sunucuda kaydedilemedi → ClubNameFix penceresi yeni ad ister (ücretsiz; sunucuda kulüp kaydı hiç açılmamış oyuncular için). */
export const useNameFix = create<{ name: string; err: string; body: any }>(() => ({ name: '', err: '', body: null }));
let lastClubSig = '', lastCrestSig = '', lastClubOwner = '';
async function pushClub(api: any, s: Save) {
  try {
    const c: any = s.club; if (!c || (s as any).pendingClub || !c.name || !c.colors || !c.emblem) return;
    const body = { name: String(c.name).slice(0, 28), short: String(c.short || c.name).slice(0, 4).padEnd(2, 'X'), country: String(c.country || 'TR').slice(0, 2), gender: c.gender === 'F' ? 'F' : 'M', colors: [c.colors[0], c.colors[1]], emblem: { shape: +c.emblem.shape || 0, icon: +c.emblem.icon || 0, pattern: +c.emblem.pattern || 0 } };
    const cr = { colors: body.colors, emblem: body.emblem, ...(c.logo ? { logo: String(c.logo) } : {}) }; const cs = JSON.stringify(cr); if (cs !== lastCrestSig) { const k = await api('PUT', '/api/me/crest', cr); if (k.ok) lastCrestSig = cs; } // logo, takım adı kaydından bağımsız: ad çakışsa da sohbette logo görünür
    const sig = JSON.stringify(body); if (sig === lastClubSig) return; const r = await api('POST', '/api/club', body); const ce = String((r as any).data?.error || ''); const bad = !r.ok && /^club_name_(taken|invalid)$/.test(ce); if (r.ok || (r as any).status === 409 || bad) lastClubSig = sig; if (bad) useNameFix.setState({ name: body.name, err: ce, body }); else if (r.ok) useNameFix.setState({ name: '', err: '', body: null }); /* 409: kulüp adı başkasında; aynı istek tekrar tekrar denenmez (ad değişince yeniden denenir) */
  } catch { /* sessiz: bir sonraki eşitlemede yeniden denenir */ }
}
/** Bu oturumda en az bir eşitleme denemesi sonuçlandı mı (görsel sıra bunu bekler). */
let tried = false; export const syncDone = () => tried;
export async function syncNow(): Promise<boolean> {
  if (busy || isSyncLocked()) return false; busy = true;
  try {
    const { api, getSess } = await on(); const token = getSess()?.token; if (!token) return false; const { useStore } = await store(); const s = useStore.getState().save; if (!s) return false;
    const active = () => !isSyncLocked() && getSess()?.token === token && useStore.getState().save?.createdAt === s.createdAt && !opening(useStore.getState().screen);
    const scopedApi: typeof api = (method, path, body, url, opts) => active() ? api(method, path, body, url, opts) : Promise.resolve({ ok: false, status: 0, data: { error: 'session_changed' } as any });
    if (!active()) return false;
    const owner = String(getSess()?.id) + '@' + getSess()?.url; if (owner !== lastClubOwner) { lastClubOwner = owner; lastClubSig = ''; lastCrestSig = ''; useNameFix.setState({ name: '', err: '', body: null }); }
    await pushClub(scopedApi, s); if (!active()) return false;
    try { const c = await api<any>('GET', '/api/clan/me'); if (c.ok && c.data && 'clan' in c.data) { const C = await import('./club'); if (!active()) return false; const k = c.data.clan; const cur: any = s.clan; if (String(cur?.id || '') !== String(k?.id || '') || cur?.crest !== k?.crest) useStore.getState().mutate((x: any) => C.syncClan(x, k ? { id: k.id, name: k.name, tag: k.tag, crest: k.crest, memberCount: k.memberCount ?? Object.keys(k.members || {}).length, leaderId: k.leaderId } : null)); } } catch { /* sonraki eşitlemede */ } // üst bölümdeki klan adı, klan ekranı açılmadan da günceldir
    try { await (await import('./autoWar')).applyDebits(); } catch { /* Otomatik Savaş düşümü eşitlemeyi engellemez */ }
    if (!active()) return false; await sendLedger(); /* V4.3.247: kazanç önce kanıtıyla (finans defteri) gider, bakiye sonra */ if (!active()) return false; const sum = summary(useStore.getState().save || s); const r = await api<any>('POST', '/api/me/ops/sync', sum); if (!r.ok) for (const [k, n] of Object.entries(sum.spent)) noteSpend(k, n); if (active() && r.ok && Array.isArray(r.data?.directives)) await applyDirectives(r.data.directives); if (active()) void after(); return r.ok;
  } catch { return false; } finally { busy = false; tried = true; }
}
/** Deftere yeni gelir/gider yazıldıysa kaydı hemen yükler; sunucu gelirleri bununla doğrular (en sık 45 sn'de bir). */
let ledSent = -1, ledAt = 0;
async function sendLedger(): Promise<void> { try { const { useStore } = await store(); const n = Number((useStore.getState().save as any)?.eco?.nextLedger) || 0; if (n === ledSent || Date.now() - ledAt < 45_000) return; ledAt = Date.now(); if (await backupNow(true)) ledSent = n; } catch { /* sonraki eşitlemede */ } }
let lastBackup = 0, lastBackupOwner = '';
export async function backupNow(force = false): Promise<boolean> {
  try {
    const { api, getSess } = await on(); const token = getSess()?.token; if (!token || isSyncLocked()) return false; const owner = String(getSess()?.id) + '@' + getSess()?.url; if (!force && owner === lastBackupOwner && Date.now() - lastBackup < 3 * 60_000) return false;
    const { useStore, flushSave } = await store(); flushSave(); const s = useStore.getState().save; if (!s || isSyncLocked() || getSess()?.token !== token || opening(useStore.getState().screen)) return false;
    const r = await api('POST', '/api/me/ops/backup', { data: JSON.stringify(s) });
    if (r.ok) { lastBackup = Date.now(); lastBackupOwner = owner; return true; } // yalnız BAŞARILI yüklemede bekleme süresi başlar; hata olursa kısa sürede yeniden denenir
    return false;
  } catch { return false; }
}
/** Ekranlar ve arka plan aynı bekleyen isteği paylaşır. Bir kariyer için aynı
 *  cihaz kimlik bilgileri kullanılır; ağ cevabı kaybolursa ikinci hesap açılmaz. */
type GuestCredential = { u: string; p: string; url: string; career: number; pending?: boolean };
type AccountResult = { ok: true } | { ok: false; error: string };
const GK = 'fi.autoguest';
const careerKey = (career: number) => `${GK}:${career}`;
let creating: Promise<AccountResult> | null = null;
let nextAttempt = 0;
let lastAttempt: AccountResult = { ok: false, error: 'offline' };
const opening = (screen: string) => ['auth', 'lang', 'splash', 'login', 'onboarding'].includes(screen);
export function resetAccountRetry() { nextAttempt = 0; }
/** Bilinçli yeni kariyerde önceki misafir parolası kullanılmaz. Eski kayıt ayrı kalır. */
export function beginLocalCareer() { try { localStorage.removeItem(GK); localStorage.removeItem('fi-cloud-rev'); } catch { /* */ } resetAccountRetry(); }
function randomHex(bytes: number) { const a = new Uint8Array(bytes); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); }
export async function ensureAccountResult(force = false): Promise<AccountResult> {
  const o = await on(); if (o.getSess()) return { ok: true };
  if (creating) return creating;
  if (!force && Date.now() < nextAttempt) return lastAttempt;
  creating = createAccount().catch(() => ({ ok: false, error: 'offline' } as AccountResult));
  try { lastAttempt = await creating; nextAttempt = lastAttempt.ok ? 0 : Date.now() + 30_000; return lastAttempt; } finally { creating = null; }
}
export async function ensureAccount(): Promise<boolean> { return (await ensureAccountResult()).ok; }
async function createAccount(): Promise<AccountResult> {
  const o = await on(); const { useStore } = await store();
  const current = useStore.getState(); const sv = current.save;
  if (o.getSess()) return { ok: true };
  if (!sv || opening(current.screen) || o.isSignedOut()) return { ok: false, error: 'auth_required' };
  const url = o.serverUrl(); if (!url) return { ok: false, error: 'no_server' };
  const career = sv.createdAt; const key = careerKey(career);
  const sameCareer = () => !o.isSignedOut() && useStore.getState().save?.createdAt === career && !opening(useStore.getState().screen) && o.serverUrl() === url;
  const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  let c: GuestCredential | null = read(key);
  // V4.3.145 ve öncesi yalnız tek parola saklıyordu. Sadece bu kariyere
  // ait görünen eski kullanıcıyı kurtar; başka kulübün kimliğini devralma.
  if (!c) {
    const legacy = read(GK); const oldBase = String(sv.username || 'Misafir').replace(/[^\p{L}\p{N}_.]/gu, '').slice(0, 12) || 'Misafir';
    const legacyName = String(legacy?.u || '');
    if (legacy?.p && (legacyName === oldBase.padEnd(3, '0') || (legacyName.startsWith(oldBase) && /^\d{4}$/.test(legacyName.slice(oldBase.length))))) {
      c = { u: legacy.u, p: legacy.p, url, career };
    }
  }
  if (c && (c.url !== url || c.career !== career)) return { ok: false, error: 'guest_recovery' };
  // Daha önce doğrulanmış bir oturum bu kariyere aitse, parolası olmadan
  // sessizce yeni sunucu hesabı oluşturup eski veriyi başka hesaba bağlama.
  if (!c && read(`fi.online.owner:${career}`)) return { ok: false, error: 'auth_required' };
  let fresh = false;
  if (!c) { c = { u: 'Misafir' + randomHex(5).slice(0, 9), p: randomHex(24), url, career, pending: true }; fresh = true; }
  try { localStorage.setItem(key, JSON.stringify(c)); } catch { return { ok: false, error: 'storage' }; }
  const attempt = (register: boolean) => o.api<any>('POST', register ? '/api/register' : '/api/login', { username: c!.u, password: c!.p, ...(register ? { country: sv.club?.country } : {}) }, url, { timeoutMs: 12000 });
  // Önce giriş: kayıt başarılı olup yanıtı kaybolmuşsa aynı hesabı bulur.
  let r = await attempt(fresh);
  if (!fresh && c.pending && r.status === 401 && sameCareer() && !o.getSess()) r = await attempt(true);
  if (r.status === 409 && c.pending && sameCareer() && !o.getSess()) r = await attempt(false);
  if (!sameCareer() || o.getSess()) return o.getSess() ? { ok: true } : { ok: false, error: 'auth_required' };
  if ((r.ok || (r.status === 403 && r.data?.error === 'banned')) && r.data?.token && r.data?.user?.id) {
    c.pending = false; try { localStorage.setItem(key, JSON.stringify(c)); } catch { /* önceki parola kayıtlı */ }
    o.setSess({ url, token: r.data.token, username: r.data.user.username, id: r.data.user.id, pid: r.data.user.playerId });
    return r.ok ? { ok: true } : { ok: false, error: 'banned' };
  }
  return { ok: false, error: r.status === 429 ? 'rate_limit' : r.status === 401 ? 'guest_recovery' : r.data?.error || 'offline' };
}
let timer: any = 0;
/** Girişten sonra bir kez başlatılır: açılışta eşitle, sonra 5 dk'da bir; yedek 30 dk'da bir; gizlenince hemen. */
export function start() {
  if (typeof window === 'undefined') return;
  const run = async () => { if (await ensureAccount()) { void import('./accountFlow').then((m) => m.reconcileGuest()).catch(() => undefined); await syncNow(); await backupNow(); } };
  void run();
  if (timer) return;
  setTimeout(() => void run(), 45_000);
  timer = setInterval(() => { void run(); }, 2 * 60_000);
  setInterval(() => { try { if (!document.hidden) void syncNow(); } catch { /* */ } }, 20_000);
  try {
    window.addEventListener('online', () => { resetAccountRetry(); void run(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { void syncNow(); void backupNow(); } else void run(); });
  } catch { /* */ }
}
