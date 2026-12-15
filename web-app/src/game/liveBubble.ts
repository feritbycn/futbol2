// V4.0.4.1 — gerçek maç favori takım canlı skor istemcisi. Oyun maç motoru/ekonomi/zamanlayıcılarıyla ilişkisi YOK; yalnız sunucu önbelleğinden okur.
import { slCrest } from '@fi/shared';
import { create } from 'zustand';
import { api, getSess, serverUrl } from './online';

export interface LiveSide { id?: string; name: string; short: string; crest: string | null; primaryColor?: string | null; secondaryColor?: string | null; neutral?: boolean }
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
// ---- Merkezi canlı skor aboneliği (uygulama kabuğunda TEK örnek). Sayfa değişimi zamanlayıcıyı çoğaltmaz/durdurmaz.
// V4.0.5 kök neden notları (önceki sürümde "ancak yeniden açınca görünür"):
//  1) LiveBubble, bekleyen HERHANGİ bir uyarı varken gizleniyordu (ekranda uyarı olmasa bile; ör. kendi maçında) → artık yalnız gerçekten görünen uyarıda gizlenir.
//  2) Oturum yokken ilk sorgu atlanıyor, sonraki kontrol 60 sn sonraydı; giriş/çıkış/takım değişimi anında tetiklemiyordu → oturum izlenir, değişimde hemen sorgulanır.
//  3) Maç yokken aralık 60 sn idi; uygulama ön plana dönüşünde (focus/pageshow/appStateChange) tazeleme yoktu → anında tazele.
//  4) Gecikmiş eski yanıt yeni sonucu ezebilirdi → istek sıra numarası ile yalnız en yeni yanıt uygulanır.
//  5) Sunucuda bilinen maç yokken sonraki kaynak kontrolü 6 saat sonraya atanıyordu → 30 dk + başlamadan ~10 dk önce kısaltma (server/liveMatches.pollDelaySec).
const seenKey = (id: string) => `fi.lf.seen:${id}`;
let timer: any = 0; let seq = 0; let applied = 0; let firstDone = false; let lastUid: number | null = null; let running = false; let inflight = false;
const loadSeen = (id: string): string[] | null => { try { return JSON.parse(localStorage.getItem(seenKey(id)) || 'null'); } catch { return null; } };
const saveSeen = (id: string, v: string[]) => { try { localStorage.setItem(seenKey(id), JSON.stringify(v.slice(-80))); } catch { /* */ } };
export interface LfEv { id: string; kind: string; side?: 'home' | 'away'; minute?: number }
export function resetLive() { seq++; applied = seq; firstDone = false; useLive.setState({ enabled: false, visible: false, reason: undefined, match: undefined, pref: undefined, flash: null, fetchedAt: 0, stale: false }); }
export async function refreshLive(): Promise<void> {
  const sess = getSess(); const uid = sess?.id ?? null; if (uid !== lastUid) { lastUid = uid; resetLive(); } // hesap değişti/çıkış: eski skor asla gösterilmez
  if (!sess) return;
  const my = ++seq; const r = await api('GET', '/api/lf/live'); if (my < applied) return; // eski yanıt yeni sonucu ezmez
  if (!r.ok) { if (my >= applied) useLive.setState((s) => ({ stale: s.visible })); return; } applied = my;
  const d: any = r.data; const m: LiveMatch | undefined = d.visible ? d.match : undefined; const evs: LfEv[] = Array.isArray(d.events) ? d.events : []; let flash: St['flash'] = null; let startAlert: LiveMatch | undefined;
  if (m) {
    const seen = loadSeen(m.id); const have = new Set(seen || []);
    if (!firstDone || (!seen && !evs.length)) { /* oturumun ilk başarılı sorgusu: mevcut olaylar BAZLAMADIR (geçmiş gol/başlangıç için animasyon/uyarı yok) */ saveSeen(m.id, evs.map((e) => e.id)); }
    else { const fresh = evs.filter((e) => !have.has(e.id)); if (fresh.length) { saveSeen(m.id, [...(seen || []), ...fresh.map((e) => e.id)]);
      const mine = m.mine || 'home'; for (const e of fresh) { if (e.kind === 'goal') flash = e.side === mine ? 'goal' : flash === 'goal' ? 'goal' : 'conceded'; else if ((e.kind === 'goal_cancel' || e.kind === 'score_fix') && !flash) flash = 'fix'; else if (e.kind === 'start') startAlert = m; } } }
  }
  firstDone = true;
  useLive.setState({ enabled: !!d.enabled, visible: !!d.visible, reason: d.reason, match: m, pref: d.pref, test: !!d.test, fetchedAt: Date.now(), stale: false, flash: flash && (d.pref?.anim ?? true) ? flash : null });
  if (flash) setTimeout(() => useLive.setState((s) => (s.flash === flash ? { flash: null } : s)), 2800);
  if (startAlert && d.pref?.notif?.start && !m!.test) { const { raise } = await import('./alerts'); const tr = (await import('../i18n')).getLang() === 'tr'; raise({ key: `lf:start:${startAlert.id}`, sev: 'info', cat: 'general', tone: 'green', title: tr ? 'Maç başladı!' : 'Match started!', msg: `${tr ? 'Maç başladı!' : 'Match started!'} ${startAlert.home.name} – ${startAlert.away.name}` }); }
}
/** Sonraki sorgu aralığı: canlı/DA 15 sn; takım seçili ve maç görünmüyorsa 20 sn (maç başlangıcı hızlı yakalanır; sunucu önbelleği, dış kaynağa istek YOK); takım yoksa 60 sn. */
const nextMs = () => { const s = useLive.getState(); if (s.visible && ['live', 'ht'].includes(s.match?.status || '')) return 15_000; if (s.pref?.teamId) return 20_000; return 60_000; };
/** Tek zamanlayıcı: yalnız bir kez başlar; ön plana dönüş / ağ geri geldi / odak olaylarında hemen tazeler. Dönen işlev aboneliği temizler. */
export function startLive() {
  if (running) return () => undefined; running = true;
  const tick = async () => { clearTimeout(timer); if (document.visibilityState === 'visible' && !inflight) { inflight = true; try { await refreshLive(); } catch { /* */ } finally { inflight = false; } } timer = setTimeout(tick, nextMs()); };
  const kick = () => { if (document.visibilityState === 'visible') { clearTimeout(timer); void tick(); } };
  void tick(); document.addEventListener('visibilitychange', kick); window.addEventListener('online', kick); window.addEventListener('focus', kick); window.addEventListener('pageshow', kick);
  let capOff: any; void import('@capacitor/app').then((m) => m.App.addListener('appStateChange', (s: any) => { if (s?.isActive) kick(); }).then((h: any) => { capOff = h; })).catch(() => undefined);
  kickRef = kick;
  return () => { running = false; kickRef = () => undefined; clearTimeout(timer); timer = 0; document.removeEventListener('visibilitychange', kick); window.removeEventListener('online', kick); window.removeEventListener('focus', kick); window.removeEventListener('pageshow', kick); try { capOff?.remove?.(); } catch { /* */ } };
}
let kickRef: () => void = () => undefined; export const kickLive = () => kickRef();
export async function setLivePref(p: any) { const before = useLive.getState().pref?.teamId; const r = await api('PUT', '/api/lf/pref', p); if (r.ok) { if ('teamId' in p && p.teamId !== before) { resetLive(); } await refreshLive(); } return r; }
export async function hideThisMatch(id: string) { await api('POST', '/api/lf/hide', { matchId: id, on: true }); await refreshLive(); }

/** V4.0.6: logo URL'si sunucu adresiyle çözülür (Capacitor/başka kaynakta göreli /api/... çalışmaz). Yalnız kendi sunucumuzun /api/lf/crest yolu kabul edilir. */
export const crestUrl = (u: string | null | undefined): string | null => { if (!u) return null; if (/^https?:\/\//i.test(u)) return null; const a = /^asset:(sl_[a-z0-9_]{2,40})$/.exec(u); if (a) { const c = slCrest(a[1]); return c ? `./assets/super-lig-crests/${c.file}` : null; } if (!/^\/api\/lf\/crest\/[A-Za-z0-9_.-]{3,80}$/.test(u)) return null; const b = serverUrl(); return b ? b + u : u; };
export const safeColor = (c: string | null | undefined, d: string) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : d);
/** V4.0.6: kompakt (varsayılan) / normal balon ölçüsü; cihaz bazlı saklanır. */
export type LiveSize = 'compact' | 'normal';
export const DIMS: Record<LiveSize, { w: number; h: number; score: number; crest: number; minute: number }> = { compact: { w: 108, h: 44, score: 16, crest: 18, minute: 10 }, normal: { w: 132, h: 54, score: 19, crest: 22, minute: 11 } };
export const getLiveSize = (): LiveSize => { try { return localStorage.getItem('fi.lf.size') === 'normal' ? 'normal' : 'compact'; } catch { return 'compact'; } };
export const useLiveSize = create<{ size: LiveSize; set: (s: LiveSize) => void }>((set) => ({ size: getLiveSize(), set: (size) => { try { localStorage.setItem('fi.lf.size', size); } catch { /* */ } set({ size }); } }));
export const dims = () => DIMS[useLiveSize.getState().size];
