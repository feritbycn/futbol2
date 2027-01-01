// V3.11 premium açılış: herkese açık global sıralama verisi (ilk 5 klan + ilk 5 menajer), son başarılı veri önbelleği ve gösterim yardımcıları.
// Veri YALNIZ sunucudan gelir (/api/rank/splash). Sahte/yerel demo sıralaması üretilmez; veri yoksa panel boş durum gösterir.
import { isCountry } from '@fi/shared';
import { api, getSess } from './online';

export interface SplashClan { rank: number; id: number; name: string; tag: string; crest: string; score: number; delta: number | null; sim?: boolean; logo?: string }
export interface SplashUser { clanId?: number; rank: number; id: number; name: string; tag: string; avatar: string; score: number; delta: number | null; sim?: boolean; logo?: string }
export interface SplashMe { clan: { id: number; name: string; tag: string; crest: string; rank: number | null; delta: number | null; score?: number } | null; user: { rank: number | null; name: string; avatar: string; delta: number | null; score?: number } }
/** V4.3.268: Online Arena haftalık ilk 10; oyun içi sıralamanın aynı satırları. */
export interface SplashArenaRow { rank: number; uid: number; name: string; cr: any; logo?: string; cty?: string; pts: number; league: string; lgTr: string; lgEn: string; champ: boolean }
export interface SplashArena { endAt: number; rows: SplashArenaRow[]; me: { rank: number | null; pts: number; league: string; lgTr: string; lgEn: string } | null }
const LG = new Set(['bronze', 'silver', 'gold', 'diamond', 'elite', 'empire']);
const crOf = (c: any) => (c && typeof c === 'object' && Array.isArray(c.colors) && c.colors.length === 2 && c.colors.every((x: any) => /^#[0-9a-fA-F]{3,8}$/.test(String(x))) ? { colors: [c.colors[0], c.colors[1]], emblem: { shape: num(c.emblem?.shape), icon: num(c.emblem?.icon), pattern: num(c.emblem?.pattern) }, ...(typeof c.logo === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(c.logo) ? { logo: c.logo } : {}) } : null);
export function normArena(a: any): SplashArena | null {
  if (!a || typeof a !== 'object' || !Array.isArray(a.rows)) return null; const lg = (x: any) => ({ league: LG.has(x.league) ? x.league : 'bronze', lgTr: str(x.lgTr, 24), lgEn: str(x.lgEn, 24) });
  return { endAt: num(a.endAt), rows: a.rows.slice(0, 10).filter((r: any) => r && typeof r.name === 'string').map((r: any, i: number) => ({ rank: num(r.rank) || i + 1, uid: num(r.uid), name: str(r.name, 40), cr: crOf(r.cr), ...(/^arma_\d{2,3}$/.test(String(r.logo || '')) ? { logo: String(r.logo) } : {}), ...(isCountry(r.cty) ? { cty: String(r.cty) } : {}), pts: num(r.pts), champ: r.champ === true, ...lg(r) })), me: a.me && typeof a.me === 'object' ? { rank: a.me.rank == null ? null : num(a.me.rank), pts: num(a.me.pts), ...lg(a.me) } : null };
}
export interface SplashData { arena?: SplashArena | null; at: number; weekEndsAt?: number; calc?: boolean; aiLabels?: boolean; serverAt?: number; clans: SplashClan[]; users: SplashUser[]; me: SplashMe | null }

export const CACHE_KEY = 'fi.splashrank.v1';
const CACHE_MAX_AGE = 30 * 24 * 3600_000; // bir aydan eski kayıt gösterilmez

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const dlt = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);

const simOf = (r: any): { sim?: true; logo?: string } => (r.sim === true ? { sim: true, logo: /^arma_\d{2}$/.test(String(r.logo)) ? String(r.logo) : '' } : {});
/** Sunucu yanıtını güvenli biçime çevirir (bozuk/eksik alanlar elenir). Geçersizse null. */
export function normalize(raw: any): SplashData | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.clans) || !Array.isArray(raw.users)) return null;
  const clans: SplashClan[] = raw.clans.slice(0, 10).filter((r: any) => r && typeof r.name === 'string').map((r: any, i: number) => ({ rank: num(r.rank) || i + 1, id: num(r.id), name: str(r.name, 40), tag: str(r.tag, 5), crest: str(r.crest, 8), score: num(r.score), delta: dlt(r.delta), ...simOf(r) }));
  const users: SplashUser[] = raw.users.slice(0, 10).filter((r: any) => r && typeof r.name === 'string').map((r: any, i: number) => ({ rank: num(r.rank) || i + 1, id: num(r.id), name: str(r.name, 40), tag: str(r.tag, 5), avatar: str(r.avatar, 4), score: num(r.score), delta: dlt(r.delta), ...simOf(r) }));
  let me: SplashMe | null = null;
  if (raw.me && typeof raw.me === 'object') { const c = raw.me.clan, u = raw.me.user || {}; me = { clan: c && typeof c.name === 'string' ? { id: num(c.id), name: str(c.name, 40), tag: str(c.tag, 5), crest: str(c.crest, 8), rank: c.rank == null ? null : num(c.rank), delta: dlt(c.delta), ...(c.score != null ? { score: num(c.score) } : {}) } : null, user: { rank: u.rank == null ? null : num(u.rank), name: str(u.name, 40), avatar: str(u.avatar, 4), delta: dlt(u.delta), ...(u.score != null ? { score: num(u.score) } : {}) } }; }
  const calc = raw.calculating === true; return { at: num(raw.at) || Date.now(), calc: calc || undefined, weekEndsAt: calc ? undefined : (num(raw.weekEndsAt) || undefined), aiLabels: raw.aiLabels === true, clans, users, me, arena: normArena(raw.arena) };
}

const ME_KEY = 'fi.splashrank.me.v1';
/** Önbellek: genel sıralama kullanıcıdan bağımsız; "kendi sıram" ayrı anahtarda ve YALNIZ aynı kullanıcı kimliğiyle okunur (başka hesabın verisi sızmaz). */
export function readCache(now = Date.now(), uid: number | null = getSess()?.id ?? null): SplashData | null {
  try { const d = normalize(JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')); if (!d || now - d.at > CACHE_MAX_AGE) return null; d.me = null; if (d.arena) { d.arena.me = null; if (d.arena.endAt && now >= d.arena.endAt) d.arena = null; /* biten haftanın eski listesi yeni haftaymış gibi gösterilmez */ }
    if (uid != null) { const m = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); if (m && m.uid === uid) d.me = normalize({ clans: [], users: [], me: m.me })?.me ?? null; }
    return d; } catch { return null; }
}
export function writeCache(d: SplashData, uid: number | null = getSess()?.id ?? null) {
  try { if (d.calc) { localStorage.removeItem(CACHE_KEY); return; } localStorage.setItem(CACHE_KEY, JSON.stringify({ ...d, me: null, arena: d.arena ? { ...d.arena, me: null } : null })); if (d.me && uid != null) localStorage.setItem(ME_KEY, JSON.stringify({ uid, me: d.me })); } catch { /* depolama kapalı */ }
}

export type SplashState = { data: SplashData | null; stale: boolean; staleAt: number | null };
/** Önbellek varsa hemen verir (açılışı geciktirmez); ağdan yeni veri gelirse üst bileşen günceller. Ağ yoksa/başarısızsa önbellek `stale` olarak kalır. */
export function initialState(): SplashState { const c = readCache(); return { data: c, stale: !!c, staleAt: c ? c.at : null }; }
export async function fetchFresh(): Promise<SplashData | null> {
  const r = await api<any>('GET', '/api/rank/splash'); if (!r.ok) return null;
  const d = normalize(r.data); if (d) writeCache(d); return d;
}

/** Yükselme (+) / düşme (−) metni. Önceki sıralama yoksa (null) hiçbir şey gösterilmez. 0 = değişmedi. */
export function deltaView(d: number | null): { dir: 'up' | 'down' | 'same'; text: string } | null {
  if (d == null) return null; if (d > 0) return { dir: 'up', text: `+${d}` }; if (d < 0) return { dir: 'down', text: `${d}` }; return { dir: 'same', text: '=' };
}
/** Boş TAG için boş parantez üretilmez. */
export const tagText = (tag?: string) => (tag && tag.trim() ? `[${tag.trim().toUpperCase()}]` : '');
export const fmtScore = (n: number) => Math.round(n).toLocaleString('tr-TR');
/** Sıraya göre görünüm sınıfı: 1 altın, 2 gümüş, 3 bronz, 4-5 sade. */
export const tierOf = (rank: number): 'gold' | 'silver' | 'bronze' | 'plain' => (rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'plain');
/** Ekran oranına göre yerleşim: geniş = iki panel yan yana; dar = paneller dönüşümlü. */
export function layoutFor(w: number, h: number): 'wide' | 'compact' | 'alt' {
  const a = w / Math.max(1, h); if (a < 1.5) return 'alt'; if (a < 1.72 || h < 330) return 'compact'; return 'wide';
}
export const TIPS_TR = ['Takımını kur, klanınla zirveye hükmet!', 'Doğru taktik, büyük zaferlerin başlangıcıdır.', 'Klanınla birlikte dünyanın en iyisi ol!', 'Kadronu maçtan önce kontrol etmeyi unutma.', 'Genç yetenekleri akademiden yetiştir.'];
export const TIPS_EN = ['Build your team and rule the top with your clan!', 'The right tactic is where big victories begin.', 'Be the best in the world together with your clan!', 'Check your squad before kickoff.', 'Raise young talents in the academy.'];
export const staleLabel = (at: number | null, lang: string) => { if (!at) return ''; const d = new Date(at); const s = d.toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); return lang === 'tr' ? `Son kayıt: ${s} · güncel değil` : `Last saved: ${s} · not up to date`; };

/** Haftalık sıralamanın yenilenmesine kalan süre (gün/saat/dakika). Cihaz saati yerine sunucu zamanından türetilen fark kullanılır. */
export function countdown(endsAt: number | undefined, now: number): { d: number; h: number; m: number } | null {
  if (!endsAt || !Number.isFinite(endsAt)) return null; const ms = Math.max(0, endsAt - now); const m = Math.floor(ms / 60_000); return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 };
}
