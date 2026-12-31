// V4.0.5 — Ücretli isim/logo değişimi (istemci). Fiyat SUNUCUDAN gelir (admin panelinden yönetilir); onay anında sunucu fiyat sürümünü doğrular.
// Para oyun içi altındır (gerçek para değil). Düşüm + değişiklik tek yerel işlemde (mutate) yapılır; başarısızlık hiçbir şeyi değiştirmez.
import { create } from 'zustand';
import { api, getSess, setSess } from './online';
import * as C from './club';
import type { Save } from './state';

export type Kind = 'managerName' | 'avatar' | 'clubName' | 'teamLogo';
export interface Prices { managerName: number; avatar: number; clubName: number; teamLogo: number; firstAvatarFree: boolean; firstLogoFree: boolean; version: number }
/** Sunucuya erişilemezse kullanılan varsayılanlar (sürüm 0 = sunucudan doğrulanmadı). */
export const DEFAULT_PRICES: Prices = { managerName: 50_000, avatar: 25_000, clubName: 100_000, teamLogo: 25_000, firstAvatarFree: true, firstLogoFree: true, version: 0 };
const KEY = 'fi.pf.prices';
const cached = (): Prices => { try { return { ...DEFAULT_PRICES, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULT_PRICES; } };
export const usePrices = create<{ p: Prices; at: number }>(() => ({ p: cached(), at: 0 }));
export async function loadPrices(): Promise<Prices> {
  try { const r = await api('GET', '/api/profile/prices'); if (r.ok && (r.data as any)?.prices) { const p = { ...DEFAULT_PRICES, ...(r.data as any).prices } as Prices; usePrices.setState({ p, at: Date.now() }); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* */ } return p; } } catch { /* çevrimdışı */ }
  return usePrices.getState().p;
}
export const isFirst = (s: Save, k: Kind) => (k === 'avatar' ? !s.avatar : k === 'teamLogo' ? !s.club.logo : false);
export const priceOf = (s: Save, k: Kind, p: Prices) => (isFirst(s, k) && ((k === 'avatar' && p.firstAvatarFree) || (k === 'teamLogo' && p.firstLogoFree)) ? 0 : p[k]);
export const NAME_RE = /^[\p{L}\p{N}_.]{3,16}$/u;
export const CLUB_RE = /^[\p{L}\p{N} .'\-]{3,20}$/u;
export const norm = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ');
/** Anlık biçim doğrulaması. Aynı mevcut değer değişiklik sayılmaz (ücret doğmaz). */
export function validateName(kind: 'managerName' | 'clubName', raw: string, current: string): 'ok' | 'same' | 'format' {
  const v = norm(raw); if (v.toLocaleLowerCase('tr') === norm(current).toLocaleLowerCase('tr') && v === norm(current)) return 'same'; return (kind === 'managerName' ? NAME_RE : CLUB_RE).test(v) ? 'ok' : 'format';
}
export async function checkNameOnline(kind: 'managerName' | 'clubName', v: string): Promise<{ ok: boolean; err?: string }> { if (!getSess()) return { ok: true }; const r = await api('POST', '/api/profile/check', { kind, value: v }); return r.ok ? { ok: true } : { ok: false, err: (r.data as any)?.err || 'error' }; }
export const newOpId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** 1) Sunucu (çevrimiçi hesap): fiyat sürümü + ad benzersizliği + idempotent kayıt. Çevrimdışı/demo: sunucuya hiçbir şey gitmez. */
export async function commitServer(s: Save, kind: Kind, value: string, price: number, version: number, opId: string): Promise<{ ok: true; price: number; free: boolean } | { ok: false; err: string; prices?: Prices }> {
  const sess = getSess(); if (!sess) return { ok: true, price, free: price === 0 };
  const from = kind === 'managerName' ? s.username : kind === 'clubName' ? s.club.name : kind === 'avatar' ? s.avatar || '' : s.club.logo || '';
  const r = await api('POST', '/api/profile/change', { kind, to: value, from, opId, priceVersion: version, first: isFirst(s, kind), balBefore: Math.round(s.money) });
  if (r.ok) { if (kind === 'managerName') setSess({ ...sess, username: (r.data as any).value || value }); return { ok: true, price: (r.data as any).price, free: !!(r.data as any).free }; }
  const d: any = r.data || {}; return { ok: false, err: d.err || d.error || 'error', prices: d.prices };
}
/** 2) Yerel uygulama: düşüm + değişiklik + geçmiş tek işlemde. Aynı opId ikinci kez para düşmez (defter anahtarı). */
export const SHORT_RE = /^[A-Za-zÇĞİÖŞÜçğıöşü0-9]{2,3}$/;
/** V4.3.126: kulüp adı değişirken kısa ad (etiket) de değişebilir; EK ÜCRET YOK (ücret yalnız ad değişiminden). */
export function applyLocal(s: Save, kind: Kind, value: string, price: number, opId: string, shortTag?: string): { ok: boolean; err?: string } {
  if (price < 0 || !Number.isFinite(price)) return { ok: false, err: 'bad_price' };
  const hist: any[] = ((s as any).profileHist ||= []); if (hist.some((h) => h.id === opId)) return { ok: true };
  if (price > 0 && s.money < price) return { ok: false, err: 'noMoney' };
  const from = kind === 'managerName' ? s.username : kind === 'clubName' ? s.club.name : kind === 'avatar' ? s.avatar || '' : s.club.logo || '';
  if (price > 0 && !C.book(s, { cat: 'other', amt: -price, key: `pf:${opId}`, note: kind })) return { ok: false, err: 'book' };
  if (kind === 'managerName') s.username = value; else if (kind === 'clubName') { s.club.name = value; if (shortTag && SHORT_RE.test(shortTag)) s.club.short = shortTag.toUpperCase().slice(0, 3); } else if (kind === 'avatar') { s.avatar = value; s.avatarChanges = (s.avatarChanges || 0) + (price > 0 ? 1 : 0); } else { s.club.logo = value; s.logoChanges = (s.logoChanges || 0) + (price > 0 ? 1 : 0); }
  hist.unshift({ id: opId, at: Date.now(), kind, from, to: value, price }); if (hist.length > 50) hist.length = 50; return { ok: true };
}

/** Aşama 86: takım adı anlık denetimi (sunucu). Eski yanıtlar yeniyi ezmesin diye çağıran sıra numarası tutar. */
export type CnRes = { state: 'ok'; value: string } | { state: 'taken'; value: string; suggestions: string[] } | { state: 'invalid'; reason: string; value: string } | { state: 'offline' } | { state: 'idle' };
export async function checkClubName(v: string): Promise<CnRes> {
  if (!getSess()) { const r = await api<any>('POST', '/api/clubname/precheck', { value: v }, undefined, { timeoutMs: 6000 }); return r.ok && r.data?.state ? (r.data as CnRes) : { state: 'idle' }; } /* oturum yokken de denetlenir; bağlantı yoksa takım kurmak engellenmez, çakışma sonradan ClubNameFix ile çözülür */
  const r = await api<any>('POST', '/api/clubname/check', { value: v }); return r.ok && r.data?.state ? (r.data as CnRes) : { state: 'offline' }; }
