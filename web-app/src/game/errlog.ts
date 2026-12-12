/** V3.8: hata günlüğü — pencere hataları, yakalanmamış promise reddi, console.error, ekran sınırı ve motor/oyun hataları halka tamponda (son 60) saklanır.
 *  Yalnız bu cihazda (localStorage); sunucuya gönderilmez. Üst menüdeki "Loglar" düğmesi gösterir, panoya kopyalanabilir. */
export interface ErrEntry { at: number; src: string; msg: string; stack?: string; screen?: string }
const KEY = 'fi.errlog.v1', SEEN = 'fi.errlog.seen', MAX = 60;
let mem: ErrEntry[] | null = null; const subs = new Set<() => void>();
const ls = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
export function all(): ErrEntry[] { if (mem) return mem; try { mem = JSON.parse(ls()?.getItem(KEY) || '[]'); } catch { mem = []; } return mem!; }
const save = () => { try { ls()?.setItem(KEY, JSON.stringify(all())); } catch { /* */ } subs.forEach((f) => f()); };
export function add(src: string, err: unknown, screen?: string) {
  const e: any = err; const msg = String(e?.message ?? e ?? '').slice(0, 400); if (!msg) return; const a = all(); const last = a[a.length - 1];
  if (last && last.msg === msg && last.src === src && Date.now() - last.at < 2000) return; // aynı hatanın seli tek satır
  a.push({ at: Date.now(), src, msg, stack: String(e?.stack || '').slice(0, 900) || undefined, screen }); if (a.length > MAX) a.splice(0, a.length - MAX); save();
}
export const unseen = () => { const n = Number(ls()?.getItem(SEEN) || 0); return all().filter((x) => x.at > n).length; };
export const markSeen = () => { try { ls()?.setItem(SEEN, String(Date.now())); } catch { /* */ } subs.forEach((f) => f()); };
export const clear = () => { mem = []; save(); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const asText = () => all().map((x) => `[${new Date(x.at).toISOString()}] ${x.src}${x.screen ? ' @' + x.screen : ''}: ${x.msg}${x.stack ? '\n' + x.stack : ''}`).join('\n\n');
let wired = false;
export function install() {
  if (wired || typeof window === 'undefined') return; wired = true;
  window.addEventListener('error', (ev) => add('window', ev.error || ev.message));
  window.addEventListener('unhandledrejection', (ev) => add('promise', (ev as PromiseRejectionEvent).reason));
  const ce = console.error.bind(console); console.error = (...a: unknown[]) => { try { add('console', a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); } catch { /* */ } ce(...a); };
}
