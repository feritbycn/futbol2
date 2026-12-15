// V4.0.4.1 — gerçek maç favori takım canlı skor istemcisi. Oyun maç motoru/ekonomi/zamanlayıcılarıyla ilişkisi YOK; yalnız sunucu önbelleğinden okur.
import { create } from 'zustand';
import { api, getSess } from './online';

export interface LiveSide { name: string; short: string; crest: string | null; neutral?: boolean }
export interface LiveGoal { id: string; side: 'home' | 'away'; minute: number; extra?: number; kind: 'normal' | 'penalty' | 'own'; cancelled: boolean; player?: string; playerId?: string }
export interface LiveMatch { id: string; mine?: 'home' | 'away'; home: LiveSide; away: LiveSide; score: [number, number]; status: string; minute: number | null; extra: number | null; startUtc: number | null; league: string | null; verifiedAt: number; stale: boolean; goals: LiveGoal[] | null; label: string; test?: boolean }
export interface LivePref { teamId?: string; pin: boolean; onlyLive: boolean; pre: boolean; showResult: boolean; anim: boolean; sound: boolean; vibrate: boolean; notif: { start: boolean; goal: boolean; ht: boolean; ft: boolean }; hiddenMatches: string[]; offFor: string[] }
interface St { enabled: boolean; visible: boolean; reason?: string; match?: LiveMatch; pref?: LivePref; test?: boolean; flash: 'goal' | 'conceded' | 'fix' | null; fetchedAt: number; stale: boolean }
export const useLive = create<St>(() => ({ enabled: false, visible: false, flash: null, fetchedAt: 0, stale: false }));

/** Dakika metni: kaynaktan gelmiyorsa — ; telefon saatinden dakika UYDURULMAZ. Uzatma 45+2′. */
export function minuteText(m: Pick<LiveMatch, 'status' | 'minute' | 'extra'>, tr = true): string {
  switch (m.status) { case 'ht': return tr ? 'DA' : 'HT'; case 'ft': return tr ? 'MS' : 'FT'; case 'postponed': return tr ? 'Ertelendi' : 'Postponed'; case 'cancelled': return tr ? 'İptal' : 'Cancelled'; case 'abandoned': return tr ? 'Kesildi' : 'Abandoned'; case 'planned': return ''; }
  if (m.minute == null) return '—'; return m.extra ? `${m.minute}+${m.extra}′` : `${m.minute}′`;
}
/** Oyuncu bazında gol toplamı: yalnız iptal edilmemiş goller; oyuncu kimliği (yoksa ad) ile ayrılır. ⚽×2 · 24′, 60′ */
export function groupGoals(goals: LiveGoal[], side: 'home' | 'away'): { key: string; player?: string; n: number; minutes: string[]; own: boolean; pen: boolean }[] {
  const by = new Map<string, { key: string; player?: string; n: number; minutes: string[]; own: boolean; pen: boolean }>();
  for (const g of goals.filter((x) => !x.cancelled)) { const owner = g.kind === 'own' ? (g.side === 'home' ? 'away' : 'home') : g.side; if (owner !== side) continue; const key = g.playerId || g.player || `anon:${g.id}`; const e = by.get(key) || { key, player: g.player, n: 0, minutes: [], own: false, pen: false }; e.n++; e.minutes.push(`${g.minute}${g.extra ? '+' + g.extra : ''}′`); e.own = e.own || g.kind === 'own'; e.pen = e.pen || g.kind === 'penalty'; by.set(key, e); }
  return [...by.values()];
}
const seenKey = (id: string) => `fi.lf.seen:${id}`;
let timer: any = 0; let lastScoreKey = '';
export async function refreshLive() {
  if (!getSess()) { useLive.setState({ visible: false, match: undefined }); return; }
  const r = await api('GET', '/api/lf/live'); if (!r.ok) { useLive.setState((s) => ({ stale: s.visible })); return; } const d: any = r.data; const prev = useLive.getState().match; const m: LiveMatch | undefined = d.visible ? d.match : undefined; let flash: St['flash'] = null;
  if (m) { let seen: number[] | null = null; try { seen = JSON.parse(localStorage.getItem(seenKey(m.id)) || 'null'); } catch { /* */ } const key = `${m.id}:${m.score[0]}-${m.score[1]}`;
    // ilk yükleme mevcut skoru gol sayma; yalnız aynı maçta GÖRÜLEN skordan sonraki artış animasyon üretir (yeniden giriş/menü değişimi tekrar tetiklemez)
    const base = prev && prev.id === m.id ? prev.score : null; void seen; if (base && key !== lastScoreKey) { const mineSide = m.mine || 'home'; const scorer = m.score[0] > base[0] ? 'home' : m.score[1] > base[1] ? 'away' : null; if (scorer) flash = scorer === mineSide ? 'goal' : 'conceded'; else if (m.score[0] < base[0] || m.score[1] < base[1]) flash = 'fix'; }
    lastScoreKey = key; try { localStorage.setItem(seenKey(m.id), JSON.stringify(m.score)); } catch { /* */ } }
  useLive.setState({ enabled: !!d.enabled, visible: !!d.visible, reason: d.reason, match: m, pref: d.pref, test: !!d.test, fetchedAt: Date.now(), stale: false, flash: flash && (d.pref?.anim ?? true) ? flash : null });
  if (flash) setTimeout(() => useLive.setState((s) => (s.flash === flash ? { flash: null } : s)), 2800);
}
/** Yalnız görünürken ve oturum varken kontrollü sorgu (sunucu önbelleğinden; dış kaynağa istek yok). Aralık: canlıda 15 sn, aksi halde 60 sn. */
export function startLive() { if (timer) return () => undefined; const tick = async () => { if (document.visibilityState === 'visible') await refreshLive().catch(() => undefined); const s = useLive.getState(); timer = setTimeout(tick, s.visible && ['live', 'ht'].includes(s.match?.status || '') ? 15_000 : 60_000); }; void tick(); const vis = () => { if (document.visibilityState === 'visible') void refreshLive().catch(() => undefined); }; document.addEventListener('visibilitychange', vis); window.addEventListener('online', vis); return () => { clearTimeout(timer); timer = 0; document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', vis); }; }
export async function setLivePref(p: any) { const r = await api('PUT', '/api/lf/pref', p); if (r.ok) await refreshLive(); return r; }
export async function hideThisMatch(id: string) { await api('POST', '/api/lf/hide', { matchId: id, on: true }); await refreshLive(); }
