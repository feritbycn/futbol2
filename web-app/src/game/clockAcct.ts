/** Tek ilerleme otoritesi için ZAMAN MUHASEBESİ.
 *  Sorun (kanıtlı): eski kod geçen duvar süresini TEK bir hızla (anlık görünürlüğe göre) çarpıyordu; arka planda biriken süre dönüşte ön plan hızıyla
 *  yeniden hesaplanıyor (2x atlama) ya da ön planda biriken süre arka plan hızıyla eriyordu. Burada her duvar-saati aralığı, O ANKİ görünürlük durumunun
 *  hızıyla ve yalnız BİR kez "ön-plan-eşdeğeri ms"ye çevrilir. Açık/kapalı geçişleri kaydedilir; hızlı geçişler ek süre kazandırmaz. */
export interface Tr { t: number; vis: boolean }
const tr: Tr[] = []; let boot = 0; let bootSet = false;
const docVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
export function resetClock(t = Date.now(), vis = true) { tr.length = 0; tr.push({ t, vis }); boot = t; bootSet = true; }
function ensure() { if (!bootSet) resetClock(Date.now(), docVisible()); }
/** Görünürlük geçişi. Aynı durum tekrarlanırsa kaydedilmez. */
export function noteVis(vis: boolean, t = Date.now()) { ensure(); const last = tr[tr.length - 1]; if (last.vis === vis) return; if (t < last.t) t = last.t; tr.push({ t, vis }); if (tr.length > 400) tr.splice(1, tr.length - 400); }
export const bootAt = () => { ensure(); return boot; };
export const transitions = () => { ensure(); return tr.length; };
export function visAt(t: number): boolean { ensure(); let v = true; for (const x of tr) { if (x.t <= t) v = x.vis; else break; } return v; }
/** [a,b] duvar aralığı için ön-plan-eşdeğeri süre (ms): görünür aralık 1x, gizli aralık f x. cold=true ise uygulama açılmadan ÖNCEKİ kısım kapalı sayılır (f). */
let coldPending = false;
/** Uygulama açılışında bir kez çağrılır: ilk takvim hesabında açılıştan ÖNCEKİ süre kapalı hızda sayılır. */
export const markCold = () => { coldPending = true; };
export const takeCold = () => { const c = coldPending; coldPending = false; return c; };
export function fgCredit(a: number, b: number, f: number, cold = false): number {
  ensure(); if (!(b > a)) return 0; let sum = 0, cur = a;
  if (cold && a < boot) { const e = Math.min(b, boot); sum += (e - a) * f; cur = e; if (cur >= b) return sum; }
  let v = visAt(cur);
  for (const x of tr) { if (x.t <= cur) continue; if (x.t >= b) break; sum += (x.t - cur) * (v ? 1 : f); cur = x.t; v = x.vis; }
  return sum + (b - cur) * (v ? 1 : f);
}
// ---- Çoklu sekme: tek yürütücü (kiralama) ----
const LK = 'fi-clock-lock'; const TAB = Math.random().toString(36).slice(2, 10); const LEASE = 15_000;
const ls = (): Storage | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
/** Bu sekme zaman ilerletme yetkilisi mi? Kiralama süresi dolmuşsa devralır. Depolama yoksa (test/Node) her zaman evet. */
export function isLeader(now = Date.now()): boolean {
  const s = ls(); if (!s) return true;
  try { const raw = s.getItem(LK); const cur = raw ? JSON.parse(raw) as { id: string; until: number } : null; if (!cur || cur.id === TAB || cur.until < now) { s.setItem(LK, JSON.stringify({ id: TAB, until: now + LEASE })); return true; } return false; } catch { return true; }
}
export function releaseLead() { const s = ls(); try { const cur = JSON.parse(s?.getItem(LK) || 'null'); if (cur?.id === TAB) s?.removeItem(LK); } catch { /* */ } }
export const tabId = () => TAB;
/** Geliştirici günlüğü: son ilerletme kararları (halka). */
export interface DevEntry { at: number; src: string; realMs: number; fgMs: number; note?: string }
export const devLog: DevEntry[] = [];
export function dev(e: DevEntry) { devLog.push(e); if (devLog.length > 60) devLog.shift(); }
if (typeof document !== 'undefined') {
  ensure();
  document.addEventListener('visibilitychange', () => noteVis(document.visibilityState !== 'hidden'));
  window.addEventListener('pagehide', () => { noteVis(false); releaseLead(); });
}
