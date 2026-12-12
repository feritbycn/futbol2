/** "Maç saati geldi" bildirimi: oyun açıkken (uygulama içi günlük + kısa uyarı), kapalıyken localNotif planı. Tıklama yalnız maç hazırlık ekranını açar; maç kendiliğinden başlamaz. */
import type { Save } from './state';
import * as G from './state';
import * as NL from './notifLog';
import * as MS from './matchservice';

export const idOf = (s: Save, fid: string) => `mt:s${s.season}:${fid}`;
export const FRESH_MS = 90_000;
export const textOf = (s: Save, now = Date.now()): { title: string; body: string } | null => {
  const f = G.myFixture(s); if (!f) return null; const opp = G.clubDef(s, f.home === G.MY_ID ? f.away : f.home).name; const ha = f.home === G.MY_ID ? 'evinde' : 'deplasmanda';
  return { title: 'Maç saati geldi!', body: `${s.club.name} ${ha} ${opp} ile oynayacağı maçın vakti geldi. Kadronu kontrol edip maça girebilirsin; maç sen başlatana kadar başlamaz.` };
};
/** Saf: şimdi duyurulması gereken var mı? (maç saati geçti, canlı maç yok, daha önce günlüğe yazılmadı) */
export function pending(s: Save, now = Date.now()): { id: string; fresh: boolean } | null {
  if (!s.seasonStarted || !s.nextMatchAt || now < s.nextMatchAt) return null; const f = G.myFixture(s); if (!f) return null; const live = MS.get(); if (live && !live.finished) return null;
  const id = idOf(s, f.id); if (((s as any).nlog || []).some((x: any) => x.id === id)) return null; return { id, fresh: now - s.nextMatchAt <= FRESH_MS };
}
/** Günlüğe tek kez yazar (idempotent). Döner: yeni yazıldı mı. */
export function announce(s: Save, now = Date.now()): boolean { const p = pending(s, now); const t = textOf(s, now); if (!p || !t) return false; return NL.addEntry(s, { id: p.id, cat: 'match', icon: 'clock', tone: 'neu', key: 'match.time', title: t.title, body: t.body, go: 'prematch', ...(p.fresh ? {} : { read: 1 as const }) }, now); }
