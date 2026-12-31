// V4.3.263 — Profil ülkesi (istemci). Bayraklar uygulamanın içindeki yerel WebP dosyalarıdır (internet gerekmez, emoji kullanılmaz). Ülke yalnız gösterimdir: lig, dil, fiyat ve maç hesabı okumaz.
import { create } from 'zustand';
import { COUNTRY_CODES } from '@fi/shared';
import { api, getSess } from './online';
import { getLang } from '../i18n';

let names: Record<string, string[]> | null = null;
/** Ülke adları (16 dil) yalnız gerektiğinde yüklenir; dosya uygulamanın içindedir. */
export async function loadNames(): Promise<void> { if (!names) names = ((await import('./countryNames.json')) as any).default; }
export const countryName = (c: string): string => { const i = COUNTRY_CODES.indexOf(c); return (names?.[getLang()] || names?.en)?.[i] || c; };
const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
/** Seçili dile göre alfabetik; arama ad (seçili dil + İngilizce) ve kodda, aksansız yazımla da çalışır. */
export function listCountries(q = ''): { c: string; name: string }[] { const l = COUNTRY_CODES.map((c, i) => ({ c, name: countryName(c), en: names?.en?.[i] || '' })); const f = fold(q.trim()); return (f ? l.filter((x) => fold(x.name).includes(f) || fold(x.en).includes(f) || x.c.toLowerCase() === f) : l).sort((a, b) => a.name.localeCompare(b.name, getLang())).map(({ c, name }) => ({ c, name })); }

interface St { f: Record<number, string>; me: { c: string | null; nextAt: number; days: number; skew: number } | null }
export const useCountry = create<St>(() => ({ f: {}, me: null }));
const asked = new Map<number, number>(); let q = new Set<number>(); let tm: any = null; const TTL = 5 * 60_000;
/** Ekrandaki kimlikler toplanıp tek istekte sorulur; 5 dakika önbellekte kalır. Yanıtta olmayan kişi ülke seçmemiştir. */
export function wantFlag(id: number): void { if (!(id > 0) || !getSess() || Date.now() - (asked.get(id) || 0) < TTL) return; asked.set(id, Date.now()); q.add(id); if (!tm) tm = setTimeout(() => void flush(), 60); }
async function flush() { tm = null; const ids = [...q].slice(0, 200); for (const i of ids) q.delete(i); if (q.size) tm = setTimeout(() => void flush(), 60); const r = await api<any>('GET', `/api/country-flags?ids=${ids.join(',')}`, undefined, undefined, { timeoutMs: 8000 }); if (!r.ok) { for (const i of ids) asked.set(i, Date.now() - TTL + 15_000); return; } useCountry.setState((s) => { const f = { ...s.f }; for (const i of ids) { const c = r.data?.f?.[i]; if (c) f[i] = c; else delete f[i]; } return { f }; }); }
export async function loadMine(): Promise<void> { if (!getSess()) return; const r = await api<any>('GET', '/api/profile/country'); if (r.ok) mine(r.data.c, r.data.nextAt, r.data.days, r.data.now - Date.now()); }
const mine = (c: string | null, nextAt: number, days: number, skew = 0) => { const id = getSess()?.id; useCountry.setState((s) => ({ me: { c, nextAt, days, skew }, f: id && c ? { ...s.f, [id]: c } : s.f })); };
export async function saveCountry(c: string): Promise<{ ok: boolean; err?: string }> { const r = await api<any>('POST', '/api/profile/country', { c }); if (r.ok) { mine(c, r.data.nextAt, useCountry.getState().me?.days ?? 7, useCountry.getState().me?.skew || 0); return { ok: true }; } if (r.data?.nextAt) useCountry.setState((s) => ({ me: s.me ? { ...s.me, nextAt: r.data.nextAt } : s.me })); return { ok: false, err: r.status === 0 ? 'network' : r.data?.error || 'network' }; }
