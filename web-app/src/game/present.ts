/** V4.3.218 — Görsel sıra: açılışta ve oyun içinde kendiliğinden açılan pencere/animasyonların TEK kapısı.
 *  1) Kapı, açılış/giriş ekranlarında ve ilk hesap eşitlemesi bitene kadar kapalıdır; hiçbir şey gösterilmez, istekler bekler.
 *  2) Aynı anda yalnız bir pencere açıktır; kapanınca öncelik sırasındaki sonraki açılır.
 *  Burası YALNIZ gösterimdir: para/ödül işlemi üretmez. Kayıttan türemeyen bekleyenler (seviye efekti, altın/elmas efekti) cihazda saklanır; uygulama kapanırsa sonraki açılışta gösterilir. */
import { useEffect } from 'react';
import { create } from 'zustand';

/** Küçük = önce. Özet → şampiyonluk → ödüller → sezon ekranı (kutlama → finans raporu) → yeni sezon → diğer karşılama pencereleri. */
export const ORDER = { crit: 5, digest: 10, cup: 20, fx: 30, gain: 31, feedback: 35, weekly: 36, gift: 37, seasonGo: 39, season: 40, seasonFin: 41, newSeason: 50, simWelcome: 60, starter: 61, notifAsk: 62, clubName: 58, feature: 59 } as const;
export type TurnId = keyof typeof ORDER;
/** Oyun ana ekranının henüz açılmadığı ekranlar. */
export const CLOSED = new Set<string>(['splash', 'lang', 'auth', 'login', 'onboarding', 'club', /* arena maçı bölünmesin */ 'arenaMatch']);
export const GAP_MS = 80;
interface St { gate: boolean; cur: TurnId | null; wants: Partial<Record<TurnId, 1>> }
export const usePresent = create<St>(() => ({ gate: false, cur: null, wants: {} }));
/** Açık ya da sırada bekleyen pencere var mı (kısa bildirimler bunların bitmesini bekler). */
export const isBusy = (s = usePresent.getState()) => !!s.cur || Object.keys(s.wants).length > 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const hidden = () => typeof document !== 'undefined' && !!document.hidden;
function pick() { timer = undefined; const s = usePresent.getState(); if (s.cur || !s.gate || hidden()) return; const n = (Object.keys(s.wants) as TurnId[]).sort((a, b) => ORDER[a] - ORDER[b])[0]; if (n) usePresent.setState({ cur: n }); }
/** Kısa bekleme: aynı anda gelen isteklerden önceliği yüksek olan seçilsin. */
function kick() { const s = usePresent.getState(); if (timer || s.cur || !s.gate || !Object.keys(s.wants).length) return; timer = setTimeout(pick, GAP_MS); }
export function want(id: TurnId, on: boolean) { const s = usePresent.getState(); if (!!s.wants[id] === on) return; const wants = { ...s.wants }; if (on) wants[id] = 1; else delete wants[id]; usePresent.setState({ wants, cur: !on && s.cur === id ? null : s.cur }); kick(); }
export function setGate(on: boolean) { if (usePresent.getState().gate === on) return; usePresent.setState(on ? { gate: true } : { gate: false, cur: null }); kick(); }
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', () => kick());
/** Bileşen göstermek istediğinde sıraya girer; sırası gelince true döner. İstek kalkınca sıra sonrakine geçer. */
export function useTurn(id: TurnId, on: boolean): boolean { const mine = usePresent((s) => s.cur === id); useEffect(() => { want(id, on); }, [id, on]); useEffect(() => () => want(id, false), [id]); return mine && on; }

// ---- kalıcı bekleyenler (hesap/kariyer başına)
export interface PFx { kind: string; title: string; sub?: string; player?: any; trophy?: string }
/** Tek kaynaklı kazanç: gelir, gider, elmas; `parts` yalnız maç günü/çevrimdışı gelir kırılımı. */
export interface GainItem { src: string; inc: number; exp: number; d: number; parts?: Record<string, number> }
interface Pend { fx: PFx[]; gain: GainItem[] }
const KEY = (id: string) => `fi.present.${id}`; let owner = ''; let P: Pend = { fx: [], gain: [] };
const nn = (v: any) => Math.max(0, Math.round(Number(v)) || 0);
const readGain = (r: any): GainItem[] => { const l: GainItem[] = (Array.isArray(r?.gain) ? r.gain : []).filter((x: any) => x && typeof x.src === 'string').slice(0, 14).map((x: any) => ({ src: x.src.slice(0, 20), inc: nn(x.inc), exp: nn(x.exp), d: nn(x.d), ...(x.parts && typeof x.parts === 'object' ? { parts: x.parts } : {}) })); if (nn(r?.g) || nn(r?.d)) l.push({ src: 'other', inc: nn(r.g), exp: 0, d: nn(r.d) }); /* eski sürümün tek toplamı */ return l; };
const write = () => { if (!owner) return; try { if (P.fx.length || P.gain.length) localStorage.setItem(KEY(owner), JSON.stringify(P)); else localStorage.removeItem(KEY(owner)); } catch { /* depolama yok: yalnız bellekte */ } };
/** Aktif kariyer: önceki açılıştan kalan gösterilmemişler yüklenir; başka kariyerin bekleyenleri karışmaz. */
export function setOwner(id: string | number | undefined) { const n = String(id || ''); if (n === owner) return; owner = n; P = { fx: [], gain: [] }; if (n) try { const r = JSON.parse(localStorage.getItem(KEY(n)) || 'null'); if (r) P = { fx: Array.isArray(r.fx) ? r.fx.slice(0, 8) : [], gain: readGain(r) }; } catch { /* bozuk kayıt: yok say */ } bump(); }
export const usePend = create<{ v: number }>(() => ({ v: 0 })); const bump = () => usePend.setState((s) => ({ v: s.v + 1 }));
export const headFx = () => P.fx[0] || null; /** Bekleyen toplam (brüt). */
export const gains = () => ({ g: P.gain.reduce((a, x) => a + x.inc, 0), d: P.gain.reduce((a, x) => a + x.d, 0) });
export const gainList = (): readonly GainItem[] => P.gain;
/** Seviye atlama art arda gelirse yalnız son seviye gösterilir. */
export function addFx(f: PFx) { if (f.kind === 'levelUp') P.fx = P.fx.filter((x) => x.kind !== 'levelUp'); P.fx = [...P.fx, f].slice(-8); write(); bump(); }
export function takeFx(): PFx | null { const f = P.fx[0] || null; if (f) { P.fx = P.fx.slice(1); write(); bump(); } return f; }
/** Aynı kaynaktan art arda gelenler birleşir; FARKLI kaynaklar hiçbir zaman birleşmez, sırayla gösterilir. */
export function addGainItem(x: GainItem) { if (!(x.inc > 0 || x.d > 0)) return; const o = P.gain.find((y) => y.src === x.src); if (o) { o.inc += x.inc; o.exp += x.exp; o.d += x.d; for (const [k, v] of Object.entries(x.parts || {})) (o.parts ||= {})[k] = (o.parts[k] || 0) + v; } else P.gain = [...P.gain, { ...x, ...(x.parts ? { parts: { ...x.parts } } : {}) }]; write(); bump(); }
export const addGain = (g: number, d: number, src = 'other') => addGainItem({ src, inc: Math.max(0, g), exp: 0, d: Math.max(0, d) });
/** Sıradaki kazanç; alınınca saklanan listeden de çıkar (yeniden girişte ikinci kez gösterilmez). */
export function takeGain(): GainItem | null { const r = P.gain[0] || null; if (r) { P.gain = P.gain.slice(1); write(); bump(); } return r; }
export const __reset = () => { clearTimeout(timer); timer = undefined; owner = ''; P = { fx: [], gain: [] }; usePresent.setState({ gate: false, cur: null, wants: {} }); };
