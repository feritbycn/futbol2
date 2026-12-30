/** V3.4/12: cihaz bildirimleri (yerel zamanlama). Tek olay kaynağı: kayıt durumundan hesaplanan plan; aynı olay sabit kimlikle güncellenir (çift bildirim yok).
 *  Bildirim tıklaması yalnızca ilgili ekranı açar — maç başlatma, ödeme, transfer, ödül tahsili yapmaz. Gerçek cihazda teslim BU ortamda test edilemez. */
import type { Save } from './state';
import * as G from './state';
import * as V34 from './v34';
import * as TR from './train';
import * as MS from './matchservice';
import { useStore } from './store';
import { nextUserMatch, kindName } from './fixtureHub';
import { phoneOn, type PushCat } from './push';

export type NCatKey = 'match' | 'train' | 'transfer' | 'squad' | 'task' | 'finance' | 'social' | 'skorx' | 'remind';
export const NCAT_KEYS: NCatKey[] = ['match', 'train', 'transfer', 'squad', 'task', 'finance', 'social', 'skorx', 'remind'];
export const NCAT_TR: Record<NCatKey, string> = { match: 'Maç', train: 'Antrenman', transfer: 'Transfer / Gözlemci', squad: 'Kadro / Sözleşme', task: 'Görev', finance: 'Finans', social: 'Klan / Sosyal', skorx: 'SkorX', remind: 'Genel hatırlatma' };
/** Cihaz bildirimi kategorisi → Telefon bildirimleri tercihi (Bildirim Tercihleri penceresi). İkisi de açıksa planlanır. */
export const PHONE_CAT: Record<NCatKey, PushCat> = { match: 'match', train: 'develop', transfer: 'transfer', squad: 'health', task: 'tournament', finance: 'sponsor', social: 'clan', skorx: 'system', remind: 'system' };
/** Telefon kategorisi kapalıdan açığa alındığında bağlı cihaz bildirimleri de açılır (yoksa düğme açık görünüp çalışmazdı). */
export const enableFor = (s: Save, c: PushCat) => { const p = prefsOf(s); for (const k of ['match', 'train', 'transfer', 'squad', 'task', 'finance', 'social'] as NCatKey[]) if (PHONE_CAT[k] === c) p.cats[k] = true; };
export interface NPrefs { cats: Record<NCatKey, boolean>; quiet: { on: boolean; from: number; to: number }; sound: boolean; vibrate: boolean; digest: boolean; asked?: boolean }
export const DEFAULT_PREFS: NPrefs = { cats: { match: true, train: true, transfer: true, squad: true, task: true, finance: false, social: true, skorx: false, remind: false }, quiet: { on: true, from: 23, to: 8 }, sound: true, vibrate: true, digest: false };
export const prefsOf = (s: Save): NPrefs => { const v: any = V34.v34(s); const p = (v.np ||= JSON.parse(JSON.stringify(DEFAULT_PREFS))) as NPrefs; for (const k of NCAT_KEYS) if (typeof p.cats[k] !== 'boolean') p.cats[k] = DEFAULT_PREFS.cats[k]; return p; };
export interface Planned { key: string; cat: NCatKey; at: number; title: string; body: string; go: string; channel: string }
/** Türkiye saatine (UTC+3) göre sessiz saat. */
export const inQuiet = (p: NPrefs, at: number) => { if (!p.quiet.on) return false; const h = new Date(at + 3 * 3600_000).getUTCHours(); const { from, to } = p.quiet; return from > to ? h >= from || h < to : h >= from && h < to; };
const CH: Record<NCatKey, string> = { match: 'match', train: 'team', transfer: 'transfer', squad: 'team', task: 'task', finance: 'finance', social: 'social', skorx: 'social', remind: 'quiet' };
/** Kayıt durumundan gelecekteki bildirimleri hesaplar (saf fonksiyon). Maç hazır ≠ maç başladı; manuel maç otomatik başlamaz. */
export function plan(s: Save, now = Date.now()): Planned[] {
  const out: Planned[] = []; const P = prefsOf(s); const club = s.club.name; const f = G.myFixture(s); const live = MS.get();
  if (f && s.nextMatchAt && !(live && !live.finished)) { const opp = G.clubDef(s, f.home === G.MY_ID ? f.away : f.home).name;
    out.push({ key: `match-ready:${f.id}`, cat: 'match', at: s.nextMatchAt, title: 'Maç saati geldi!', body: `${club} — ${opp} maçının vakti geldi. Kadronu kontrol edip maça girebilirsin; maç sen başlatana kadar başlamaz.`, go: 'prematch', channel: CH.match });
    if (s.nextMatchAt - now > 5 * 60_000) out.push({ key: `match-soon:${f.id}`, cat: 'match', at: s.nextMatchAt - 5 * 60_000, title: 'Maça 5 dakika kaldı', body: `${club} — ${opp} maçı birazdan hazır.`, go: 'prematch', channel: CH.match }); }
  { // Uluslararası kupa (Şampiyonlar Ligi vb.) maçı: başlığı kupa adıyla ver
    const nm = nextUserMatch(s); const intl = !!nm && nm.kind !== 'league' && nm.kind !== 'national';
    if (f && intl && nm) { const kn = kindName(nm.kind); for (const x of out) if (x.key.startsWith('match-ready:')) { x.title = `${kn} maçı vakti!`; x.body = x.body.replace(/^.* — /, `${kn} — `); } else if (x.key.startsWith('match-soon:')) { x.title = `${kn} maçına 5 dakika kaldı`; } }
  }
  { // Günlük giriş ödülü hatırlatması: her gün 12:00 (TSİ); bildirime dokunmak yalnızca klan ekranını açar (ödül otomatik tahsil edilmez)
    const H = 3600_000, D = 24 * H; const t0 = Math.floor((now + 3 * H) / D) * D - 3 * H + 12 * H; // bugünün 12:00 TSİ
    for (let i = 0; i < 3; i++) { const at = t0 + i * D; out.push({ key: `daily:${Math.floor((at + 3 * H) / D)}`, cat: 'task', at, title: 'Günlük giriş ödülü seni bekliyor', body: 'Bugün oyuna girip klan görevinde yerini al; ödülü kaçırma.', go: 'clan', channel: CH.task }); } }
  const done: Record<number, string[]> = {}; for (const j of TR.jobs(s)) { if (j.kind !== 'train') continue; const p = s.players.find((x) => x.id === j.pid); (done[Math.round(j.endAt / 60_000)] ||= []).push(p?.name || ''); }
  for (const [m, names] of Object.entries(done)) out.push({ key: `train-done:${m}`, cat: 'train', at: Number(m) * 60_000, title: 'Antrenman tamamlandı', body: names.length > 1 ? `${names[0]} ve ${names.length - 1} futbolcunun antrenmanı bitti.` : `${names[0]}'in antrenmanı bitti.`, go: 'training', channel: CH.train });
  const v = V34.v34(s); if (v.scout && v.scout.state === 'active') out.push({ key: `scout:${v.scout.id}`, cat: 'transfer', at: v.scout.endAt, title: 'Gözlemci raporu', body: 'Araştırma tamamlandı; adaylara göz atın.', go: 'scout', channel: CH.transfer });
  for (const c of v.camps) if (c.state === 'active') out.push({ key: `camp:${c.id}`, cat: 'train', at: c.endAt, title: 'Antrenman kampı tamamlandı', body: 'Kamp etkisi hedef maçta uygulanacak.', go: 'training', channel: CH.train });
  return out.filter((x) => P.cats[x.cat] && phoneOn(s, PHONE_CAT[x.cat]) && x.at > now && !inQuiet(P, x.at)); // sessiz saatteki hatırlatma sonradan yeniden gönderilmez
}
const hash = (k: string) => { let h = 0; for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) | 0; return Math.abs(h) % 2_000_000_000 + 1; };
export const idOf = hash;
let lastSig = '';
const LN = async (): Promise<{ p: typeof import('@capacitor/local-notifications').LocalNotifications } | null> => { try { const m = await import('@capacitor/local-notifications'); return { p: m.LocalNotifications }; } catch { return null; } };
const isNative = () => { try { return !!(window as any).Capacitor?.isNativePlatform?.(); } catch { return false; } };
export async function permission(ask: boolean): Promise<'granted' | 'denied' | 'prompt' | 'unavailable'> {
  if (!isNative()) return 'unavailable'; const ln = await LN(); if (!ln) return 'unavailable';
  try { const c = await ln.p.checkPermissions(); if (c.display === 'granted' || !ask) return c.display as any; const r = await ln.p.requestPermissions(); return r.display as any; } catch { return 'unavailable'; }
}
// ---- V4.3.252: ilk maçtan sonra bildirim izni sorusu. Android izni iki kez reddedilince bir daha sormaz; bu yüzden önce oyun içi pencere, yalnız "Evet" denirse sistem izni açılır.
const ASK_KEY = 'fi.notifAsk'; export const ASK_MAX = 2, ASK_AGAIN_MS = 3 * 86_400_000;
const askLog = (): { n: number; at: number } => { try { const r = JSON.parse(localStorage.getItem(ASK_KEY) || 'null'); return { n: Number(r?.n) || 0, at: Number(r?.at) || 0 }; } catch { return { n: 0, at: 0 }; } };
/** İzin cihaza aittir: kayıt da cihazda tutulur. `final`: kullanıcı "Evet" dedi, sistem yanıtı ne olursa olsun pencere bir daha açılmaz. */
export const markAsked = (final = false, now = Date.now()) => { try { localStorage.setItem(ASK_KEY, JSON.stringify({ n: final ? ASK_MAX : askLog().n + 1, at: now })); } catch { /* depolama yok */ } };
/** Sorulacak mı: en az bir maç oynanmış, telefon bildirimleri tercihte kapatılmamış, sistem izni henüz sorulmamış; "Şimdi değil" denirse 3 gün sonra yalnız bir kez daha. */
export function shouldAsk(s: Save | null, perm: string, now = Date.now()): boolean { if (!s || (s as any).pendingClub || !((s.stats?.played || 0) >= 1) || !(perm === 'prompt' || perm === 'prompt-with-rationale')) return false; if ((s as any).settings?.phone?.enabled === false) return false; const a = askLog(); return a.n < ASK_MAX && (a.n === 0 || now - a.at >= ASK_AGAIN_MS); }
/** Sistem iznini ister; verilirse kanallar, hatırlatma planı ve (Firebase kuruluysa) anlık bildirim kaydı hemen hazırlanır. */
export async function enableNow(s: Save): Promise<'granted' | 'denied' | 'prompt' | 'unavailable'> { const r = await permission(true); if (r === 'granted') { await ensureChannels(); await sync(s); void import('./push').then((m) => m.setupPush(s.lang || 'tr')); } return r; }
/** Gerekli kanallar (sistem kanal ayarları önceliklidir). */
export async function ensureChannels() { const ln = await LN(); if (!ln || !isNative()) return; const defs = [['match', 'Maç / önemli olay', 4], ['team', 'Takım', 3], ['transfer', 'Transfer', 3], ['task', 'Görev', 3], ['finance', 'Finans', 2], ['social', 'Sosyal', 3], ['quiet', 'Sessiz hatırlatma', 2]] as const; for (const [id, name, importance] of defs) { try { await ln.p.createChannel({ id, name, importance, visibility: 1 } as any); } catch { /* */ } } }
/** Planı cihaza uygular: durum imzası değişmediyse hiçbir şey yapmaz; aynı anahtar aynı kimlikle güncellenir. */
export async function sync(s: Save, now = Date.now()) {
  if (!isNative()) return; const items = plan(s, now); const sig = JSON.stringify(items.map((x) => [x.key, x.at])); if (sig === lastSig) return;
  const ln = await LN(); if (!ln) return; if ((await permission(false)) !== 'granted') return; lastSig = sig; /* izin yokken 'uygulandı' sayılmaz: izin sonradan verilince plan hemen kurulur */
  try { const pend = await ln.p.getPending(); if (pend.notifications.length) await ln.p.cancel({ notifications: pend.notifications.map((n) => ({ id: n.id })) }); } catch { /* */ }
  if (!items.length) return; try { await ln.p.schedule({ notifications: items.map((x) => ({ id: hash(x.key), title: x.title, body: x.body, channelId: x.channel, schedule: { at: new Date(x.at), allowWhileIdle: true }, extra: { go: x.go, key: x.key }, group: 'fi', smallIcon: 'ic_stat_notify' })) }); } catch { /* */ }
}
const ROUTE_OK = /^[A-Za-z]{2,30}$/;
/** Bildirim tıklaması: yalnız ilgili ekranı açar (otomatik maç/ödeme/transfer/ödül yok). */
export async function wireTaps() {
  if (!isNative()) return; const ln = await LN(); if (!ln) return;
  try { await ln.p.addListener('localNotificationActionPerformed', (a: any) => { const go = String(a?.notification?.extra?.go || ''); if (ROUTE_OK.test(go) && useStore.getState().save) useStore.getState().go(go); }); } catch { /* */ }
}
