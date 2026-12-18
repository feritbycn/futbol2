/** Yönetim köprüsü: profil eşitleme, otomatik yedek, yönerge (yönetici düzenlemesi) uygulama, bütünlük bayrakları.
 *  Yalnız çevrimiçi oturum açıkken çalışır. Hata oyunu asla durdurmaz. Yönergeler idempotent (id ile) ve tek sefer onaylanır. */
import type { Save } from './state';
import { takeEarn } from './earnLog';
import { skewMs, takeJumps, isSynced } from './trustedTime';
import * as MG from './memguard';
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
    if (d.type === 'patch') { let r: string[] = []; let dm = 0, dd = 0; useStore.getState().mutate((x: Save) => { const m0 = Number((x as any).money) || 0, d0 = Number((x as any).diamonds) || 0; r = applyPatch(x, d.params); dm = (Number((x as any).money) || 0) - m0; dd = (Number((x as any).diamonds) || 0) - d0; }); if (dm > 0 || dd > 0) void import('./goldFx').then((m) => m.announceCredit(dm, dd, 'Yönetim', String(d.id))).catch(() => undefined); /* V4.3.96 */ return { ok: true, result: r.join(', ').slice(0, 280) }; }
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
function summary(s: Save) { const a: any = s; const sc = scan(); return { deviceId: deviceId(), appVersion: String((import.meta as any).env?.VITE_APP_VERSION || '').slice(0, 20), platform: (globalThis as any).Capacitor?.getPlatform?.() || 'web', username: s.username, club: s.club?.name, money: Math.max(0, Math.trunc(s.money || 0)), diamonds: Math.max(0, Math.trunc(s.diamonds || 0)), gold: Math.max(0, Math.trunc(a.gold || 0)), level: s.managerLevel, xp: s.xp, seasonDay: s.season, players: s.players?.length, flags: [...sc.flags, ...(sc.sig ? [`sig:${sc.sig}`] : [])].slice(0, 8), earn: takeEarn(), ...(isSynced() ? { skewMs: skewMs(), clockJumps: takeJumps() } : {}) }; }
/** Takım adı/arma/renk değişince sunucudaki kulüp kaydını güncelle: sıralama, arkadaş, klan ve sohbette görünen ad bu kayıttan gelir. */
let lastClubSig = '', lastCrestSig = '';
async function pushClub(api: any, s: Save) {
  try {
    const c: any = s.club; if (!c || (s as any).pendingClub || !c.name || !c.colors || !c.emblem) return;
    const body = { name: String(c.name).slice(0, 28), short: String(c.short || c.name).slice(0, 4).padEnd(2, 'X'), country: String(c.country || 'TR').slice(0, 2), gender: c.gender === 'F' ? 'F' : 'M', colors: [c.colors[0], c.colors[1]], emblem: { shape: +c.emblem.shape || 0, icon: +c.emblem.icon || 0, pattern: +c.emblem.pattern || 0 } };
    const cr = { colors: body.colors, emblem: body.emblem, ...(c.logo ? { logo: String(c.logo) } : {}) }; const cs = JSON.stringify(cr); if (cs !== lastCrestSig) { const k = await api('PUT', '/api/me/crest', cr); if (k.ok) lastCrestSig = cs; } // logo, takım adı kaydından bağımsız: ad çakışsa da sohbette logo görünür
    const sig = JSON.stringify(body); if (sig === lastClubSig) return; const r = await api('POST', '/api/club', body); if (r.ok || (r as any).status === 409) lastClubSig = sig; /* 409: kulüp adı başkasında; aynı istek tekrar tekrar denenmez (ad değişince yeniden denenir) */
  } catch { /* sessiz: bir sonraki eşitlemede yeniden denenir */ }
}
export async function syncNow(): Promise<boolean> {
  if (busy) return false; busy = true;
  try {
    const { api, getSess } = await on(); if (!getSess()) return false; const { useStore } = await store(); const s = useStore.getState().save; if (!s) return false;
    await pushClub(api, s);
    try { const c = await api<any>('GET', '/api/clan/me'); if (c.ok && c.data && 'clan' in c.data) { const C = await import('./club'); const k = c.data.clan; const cur: any = s.clan; if (String(cur?.id || '') !== String(k?.id || '') || cur?.crest !== k?.crest) useStore.getState().mutate((x: any) => C.syncClan(x, k ? { id: k.id, name: k.name, tag: k.tag, crest: k.crest, memberCount: k.memberCount ?? Object.keys(k.members || {}).length, leaderId: k.leaderId } : null)); } } catch { /* sonraki eşitlemede */ } // üst bölümdeki klan adı, klan ekranı açılmadan da günceldir
    const r = await api<any>('POST', '/api/me/ops/sync', summary(s)); if (r.ok && Array.isArray(r.data?.directives)) await applyDirectives(r.data.directives); return r.ok;
  } catch { return false; } finally { busy = false; }
}
let lastBackup = 0;
export async function backupNow(force = false): Promise<boolean> {
  try {
    const { api, getSess } = await on(); if (!getSess()) return false; if (!force && Date.now() - lastBackup < 3 * 60_000) return false;
    const { useStore, flushSave } = await store(); flushSave(); const s = useStore.getState().save; if (!s) return false;
    const r = await api('POST', '/api/me/ops/backup', { data: JSON.stringify(s) });
    if (r.ok) { lastBackup = Date.now(); return true; } // yalnız BAŞARILI yüklemede bekleme süresi başlar; hata olursa kısa sürede yeniden denenir
    return false;
  } catch { return false; }
}
/** Çevrimiçi hesabı olmayan oyuncu için sessiz misafir hesabı (yalnız gömülü sunucu adresi varsa): yönetici herkesi görebilsin diye.
 *  Parola rastgele üretilir ve yalnız bu cihazda saklanır; kullanıcı sonradan kendi hesabıyla giriş yaparsa o oturum kullanılır. Hata sessizdir. */
const GK = 'fi.autoguest';
export async function ensureAccount(): Promise<boolean> {
  try {
    const o = await on(); if (o.getSess()) return true; if (!o.DEFAULT_SERVER) return false; const { useStore } = await store(); const sv = useStore.getState().save; if (!sv) return false;
    let c: { u: string; p: string } | null = null; try { c = JSON.parse(localStorage.getItem(GK) || 'null'); } catch { /* */ }
    if (c?.u && c?.p) { const r = await o.login(o.DEFAULT_SERVER, c.u, c.p, false); if (r.ok) return true; if (r.status !== 401) return false; }
    const base = String(sv.username || 'Misafir').replace(/[^\p{L}\p{N}_.]/gu, '').slice(0, 12) || 'Misafir';
    for (let i = 0; i < 4; i++) {
      const u = i === 0 ? base.padEnd(3, '0') : `${base}${Math.floor(Math.random() * 9000 + 1000)}`.slice(0, 16); const arr = new Uint8Array(18); crypto.getRandomValues(arr); const p = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
      const r = await o.login(o.DEFAULT_SERVER, u, p, true, (sv as any).club?.country); if (r.ok) { localStorage.setItem(GK, JSON.stringify({ u, p })); return true; } if (r.status !== 409) return false;
    }
  } catch { /* sessiz */ }
  return false;
}
let timer: any = 0;
/** Girişten sonra bir kez başlatılır: açılışta eşitle, sonra 5 dk'da bir; yedek 30 dk'da bir; gizlenince hemen. */
export function start() {
  if (timer || typeof window === 'undefined') return; void ensureAccount().then(() => syncNow()).then(() => backupNow(true)); setTimeout(() => void backupNow(true), 45_000); // açılışta hemen, 45 sn sonra tekrar (ilk deneme ağ yüzünden düşmüşse)
  timer = setInterval(() => { void syncNow(); void backupNow(); }, 2 * 60_000); setInterval(() => { try { if (!document.hidden) void syncNow(); } catch { /* */ } }, 20_000); /* V4.3.96: ekran açıkken 20 sn'de bir yönerge (Altın yükleme) kontrolü */
  try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { void syncNow(); void backupNow(); } else void syncNow(); /* geri dönünce hemen */ }); } catch { /* */ }
}
