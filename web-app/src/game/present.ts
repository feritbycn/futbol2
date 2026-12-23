/** V4.3.218 — Görsel sıra: açılışta ve oyun içinde kendiliğinden açılan pencere/animasyonların TEK kapısı.
 *  1) Kapı, açılış/giriş ekranlarında ve ilk hesap eşitlemesi bitene kadar kapalıdır; hiçbir şey gösterilmez, istekler bekler.
 *  2) Aynı anda yalnız bir pencere açıktır; kapanınca öncelik sırasındaki sonraki açılır.
 *  Burası YALNIZ gösterimdir: para/ödül işlemi üretmez. Kayıttan türemeyen bekleyenler (seviye efekti, altın/elmas efekti) cihazda saklanır; uygulama kapanırsa sonraki açılışta gösterilir. */
import { useEffect } from 'react';
import { create } from 'zustand';

/** Küçük = önce. Özet → şampiyonluk → ödüller → sezon ekranı (kutlama → finans raporu) → yeni sezon → diğer karşılama pencereleri. */
export const ORDER = { crit: 5, digest: 10, cup: 20, fx: 30, gain: 31, feedback: 35, weekly: 36, seasonGo: 39, season: 40, seasonFin: 41, newSeason: 50, simWelcome: 60, starter: 61 } as const;
export type TurnId = keyof typeof ORDER;
/** Oyun ana ekranının henüz açılmadığı ekranlar. */
export const CLOSED = new Set<string>(['splash', 'lang', 'auth', 'login', 'onboarding', 'club']);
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
interface Pend { fx: PFx[]; g: number; d: number }
const KEY = (id: string) => `fi.present.${id}`; let owner = ''; let P: Pend = { fx: [], g: 0, d: 0 };
const write = () => { if (!owner) return; try { if (P.fx.length || P.g || P.d) localStorage.setItem(KEY(owner), JSON.stringify(P)); else localStorage.removeItem(KEY(owner)); } catch { /* depolama yok: yalnız bellekte */ } };
/** Aktif kariyer: önceki açılıştan kalan gösterilmemişler yüklenir; başka kariyerin bekleyenleri karışmaz. */
export function setOwner(id: string | number | undefined) { const n = String(id || ''); if (n === owner) return; owner = n; P = { fx: [], g: 0, d: 0 }; if (n) try { const r = JSON.parse(localStorage.getItem(KEY(n)) || 'null'); if (r) P = { fx: Array.isArray(r.fx) ? r.fx.slice(0, 8) : [], g: Math.max(0, Number(r.g) || 0), d: Math.max(0, Number(r.d) || 0) }; } catch { /* bozuk kayıt: yok say */ } bump(); }
export const usePend = create<{ v: number }>(() => ({ v: 0 })); const bump = () => usePend.setState((s) => ({ v: s.v + 1 }));
export const headFx = () => P.fx[0] || null; export const gains = () => ({ g: P.g, d: P.d });
/** Seviye atlama art arda gelirse yalnız son seviye gösterilir. */
export function addFx(f: PFx) { if (f.kind === 'levelUp') P.fx = P.fx.filter((x) => x.kind !== 'levelUp'); P.fx = [...P.fx, f].slice(-8); write(); bump(); }
export function takeFx(): PFx | null { const f = P.fx[0] || null; if (f) { P.fx = P.fx.slice(1); write(); bump(); } return f; }
export function addGain(g: number, d: number) { if (!(g > 0 || d > 0)) return; P.g += Math.max(0, g); P.d += Math.max(0, d); write(); bump(); }
export function takeGain() { const r = { g: P.g, d: P.d }; if (r.g || r.d) { P.g = 0; P.d = 0; write(); bump(); } return r; }
export const __reset = () => { clearTimeout(timer); timer = undefined; owner = ''; P = { fx: [], g: 0, d: 0 }; usePresent.setState({ gate: false, cur: null, wants: {} }); };
