// V4.3.112 — Duyurular (istemci). Kaynak sunucudur (/api/announcements; sunucu saati). Mevcut bildirim günlüğü (notifLog) yeniden kullanılır:
// her yeni YAYIN için tek kayıt `ann:<id>:<yayınZamanı>` eklenir → okunmamış sayacı yalnız bir kez artar, yenileme/yeniden giriş çift bildirim üretmez.
import { useSyncExternalStore } from 'react';
import { api, getSess } from './online';
import * as NL from './notifLog';
import type { Save } from './state';

export interface AnnItem { id: string; kind: string; title: string; short: string; detail: string; icon: string; image: string; label: string; labelNotif: string; route: string; startAt: number; endAt: number; priority: number; home: boolean; notif: boolean; publishedAt: number; rev: number; auto?: boolean; /** yalnız oylama duyurularında: şu an süren oylama var mı */ voteOpen?: boolean }
let ITEMS: AnnItem[] = []; let LOADED = false; const subs = new Set<() => void>(); let ver = 0;
const emit = () => { ver++; subs.forEach((f) => f()); };
export const annList = () => ITEMS;
export const annKey = (a: Pick<AnnItem, 'id' | 'publishedAt'>) => `ann:${a.id}:${a.publishedAt}`;
export const isAnnEntry = (id: string) => id.startsWith('ann:');
export function useAnn(): AnnItem[] { useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver); return ITEMS; }
export const forHome = (l: AnnItem[]) => l.filter((a) => a.home);
/** Oylama bitti/iptal: buton yok; sonuç duyurusu 3 gün bilgi olarak kalır, sonra listeden kalkar (sunucu kaydı silinmez). */
export const voteOver = (a: AnnItem) => a.route === 'communityVote' && a.voteOpen === false;
export const forNotif = (l: AnnItem[], now = Date.now()) => l.filter((a) => a.notif && !(voteOver(a) && now - a.publishedAt > 3 * 86_400_000));
export async function loadAnn(): Promise<boolean> {
  if (!getSess()) { if (ITEMS.length) { ITEMS = []; emit(); } return false; }
  const r = await api<{ now: number; items: AnnItem[] }>('GET', '/api/announcements'); if (!r.ok || !Array.isArray(r.data?.items)) return false;
  const next = r.data.items; if (JSON.stringify(next) !== JSON.stringify(ITEMS) || !LOADED) { ITEMS = next; LOADED = true; emit(); } return true;
}
/** Günlüğe işler: aktif duyuru → tek kayıt (yoksa); artık aktif olmayan duyuru kayıtları arşivlenir (sabit alandan kalkar). Değişiklik olduysa true. */
export function syncLog(s: Save, items: AnnItem[]): boolean {
  let ch = false; const live = new Set<string>(); const L = ((s as any).nlog || []) as NL.NEntry[];
  for (const a of forNotif(items)) { const id = annKey(a); live.add(id); if (NL.addEntry(s, { id, cat: 'system', icon: 'megaphone', title: a.title, body: a.short, go: a.route, params: undefined, at: a.publishedAt || Date.now() })) ch = true; }
  for (const e of L) if (isAnnEntry(e.id) && !live.has(e.id) && !e.arch) { e.arch = 1; e.read = 1; ch = true; }
  return ch;
}
/** Günlükte değişiklik gerekiyor mu (salt okunur; gereksiz kayıt yazımı olmasın). */
export function needsSync(s: Save, items: AnnItem[]): boolean {
  const L = ((s as any).nlog || []) as NL.NEntry[]; const have = new Set(L.map((e) => e.id)); const live = new Set<string>();
  for (const a of forNotif(items)) { live.add(annKey(a)); if (!have.has(annKey(a))) return true; }
  return L.some((e) => isAnnEntry(e.id) && !live.has(e.id) && !e.arch);
}
