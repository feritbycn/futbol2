// V4.0.3 — Transfer takvimleri (saf fonksiyonlar; sunucu, istemci ve test aynı kodu kullanır).
// Üç ayrı alan: 'career' (oyun içi sezon günü), 'online' ve 'clan' (sunucu saati, Europe/Istanbul haftalık dönem).
// Kariyer takvimi careerCal.ts'tedir; burada yalnız durum/ilerleme/son gün hesabı vardır. İstemci saati HİÇBİR karara girmez:
// `nowUtc` sunucudan gelir, istemci yalnız görsel geri sayım için kullanır.
import { TRANSFER_WINDOWS, dateOf, transferMode } from './v2/careerCal';

/** V4.3.47: Transfer dönemi kısıtı KALDIRILDI. Global Pazar 7/24 açık; dönem açılış/kapanış/geri sayım yok. Eski hesaplar geriye uyumluluk için sabit "açık" döner. */
export type TransferScope = 'career' | 'online' | 'clan';
export const SCOPES: TransferScope[] = ['career', 'online', 'clan'];
export const TZ = 'Europe/Istanbul';
export const HOUR = 3_600_000, DAY = 86_400_000;
export const DEADLINE_HOURS = 24; // online/klan: kapanışa son 24 gerçek saat "son gün"

// ---------------------------------------------------------------- saat dilimi
/** Europe/Istanbul UTC farkı (ms). Intl yoksa/başarısızsa +3 (Türkiye 2016'dan beri kalıcı UTC+3). */
export function tzOffsetMs(utc: number, tz = TZ): number {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utc));
    const g = (t: string) => Number(p.find((x) => x.type === t)?.value);
    const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
    if (Number.isFinite(asUtc)) return asUtc - Math.floor(utc / 1000) * 1000;
  } catch { /* */ }
  return 3 * HOUR;
}
/** Yerel (İstanbul) duvar saati → UTC ms. */
export const localToUtc = (y: number, m: number, d: number, h = 0): number => { const guess = Date.UTC(y, m, d, h); return guess - tzOffsetMs(guess - 3 * HOUR); };
export interface LocalParts { y: number; m: number; d: number; dow: number /* 0=Pzt */ }
export function localParts(utc: number): LocalParts { const l = new Date(utc + tzOffsetMs(utc)); return { y: l.getUTCFullYear(), m: l.getUTCMonth(), d: l.getUTCDate(), dow: (l.getUTCDay() + 6) % 7 }; }
/** ISO hafta kimliği (yıl-Hnn) — İstanbul yerel tarihine göre. */
export function isoWeekId(utc: number): string {
  const { y, m, d } = localParts(utc); const t = new Date(Date.UTC(y, m, d)); const dn = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - dn + 3);
  const fy = t.getUTCFullYear(); const f = new Date(Date.UTC(fy, 0, 4)); const w = 1 + Math.round(((t.getTime() - f.getTime()) / DAY - 3 + ((f.getUTCDay() + 6) % 7)) / 7);
  return `${fy}-W${String(w).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- yapılandırma
export interface PeriodDef { id: string; from: number; to: number; reason?: string } // UTC ms, [from, to)
export interface WeeklyCfg { openDow: number; closeDow: number } // 0=Pzt … 6=Paz; varsayılan Pzt açılır, Perşembe 00:00 kapanır
export interface ScopeCfg { weekly: WeeklyCfg; extra: PeriodDef[]; blocks: PeriodDef[]; v: number }
export const DEFAULT_WEEKLY: WeeklyCfg = { openDow: 0, closeDow: 3 };
export const defaultScopeCfg = (): ScopeCfg => ({ weekly: { ...DEFAULT_WEEKLY }, extra: [], blocks: [], v: 0 });
/** Gelen yapılandırmayı güvenli biçime getirir (bozuk/eksik değerler varsayılana düşer). */
export function cleanCfg(c: any): ScopeCfg {
  const o = defaultScopeCfg(); const w = c?.weekly; if (w && Number.isInteger(w.openDow) && Number.isInteger(w.closeDow) && w.openDow >= 0 && w.openDow <= 6 && w.closeDow >= 0 && w.closeDow <= 6 && w.closeDow !== w.openDow) o.weekly = { openDow: w.openDow, closeDow: w.closeDow };
  const per = (a: any): PeriodDef[] => (Array.isArray(a) ? a : []).filter((x) => x && Number.isFinite(x.from) && Number.isFinite(x.to) && x.to > x.from && typeof x.id === 'string').slice(0, 200).map((x) => ({ id: String(x.id).slice(0, 60), from: Math.floor(x.from), to: Math.floor(x.to), reason: x.reason ? String(x.reason).slice(0, 200) : undefined }));
  o.extra = per(c?.extra); o.blocks = per(c?.blocks); o.v = Number.isInteger(c?.v) ? c.v : 0; return o;
}

// ---------------------------------------------------------------- haftalık (online/klan) durum
export interface WinStatus {
  scope: TransferScope; periodId: string; open: boolean; source: 'weekly' | 'extra' | 'blocked' | 'none';
  openAt: number | null; closeAt: number | null; nextOpenAt: number | null; msLeft: number; msToOpen: number;
  progress: number; lastDay: boolean; closingSoon: boolean; last10: boolean; tz: string; now: number;
}
/** O haftanın açılış/kapanış anı (UTC ms). */
export function weekBounds(utc: number, w: WeeklyCfg = DEFAULT_WEEKLY): { openAt: number; closeAt: number } {
  const p = localParts(utc);
  const at = (dow: number) => { const l = new Date(Date.UTC(p.y, p.m, p.d - p.dow + dow)); return localToUtc(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()); };
  let openAt = at(w.openDow), closeAt = at(w.closeDow); if (closeAt <= openAt) closeAt = at(w.closeDow + 7); return { openAt, closeAt };
}
/** Sunucu saatine göre online/klan dönem durumu. Yapılandırmadaki ek dönemler açar, engeller kapatır. Sunucu yeniden başlasa da sonuç aynıdır (saf fonksiyon). */
export function weeklyStatus(scope: 'online' | 'clan', now: number, cfgIn?: ScopeCfg): WinStatus {
  if (transferMode.alwaysOpen) return { scope, periodId: `${scope}:always`, open: true, source: 'weekly', openAt: null, closeAt: null, nextOpenAt: null, msLeft: 0, msToOpen: 0, progress: 0, lastDay: false, closingSoon: false, last10: false, tz: TZ, now };
  const cfg = cleanCfg(cfgIn); const blocked = cfg.blocks.find((b) => now >= b.from && now < b.to);
  let b = weekBounds(now, cfg.weekly); let open = now >= b.openAt && now < b.closeAt; let source: WinStatus['source'] = open ? 'weekly' : 'none'; let openAt = b.openAt, closeAt = b.closeAt; let id = `${scope}:${isoWeekId(b.openAt)}`;
  const ex = cfg.extra.find((e) => now >= e.from && now < e.to);
  if (!open && ex) { open = true; source = 'extra'; openAt = ex.from; closeAt = ex.to; id = `${scope}:${ex.id}`; }
  else if (open && ex && ex.to > closeAt) { source = 'extra'; closeAt = ex.to; id = `${scope}:${ex.id}`; } // ek dönem mevcut dönemi uzatıyorsa kapanış ileri alınır
  if (blocked) { open = false; source = 'blocked'; }
  // sonraki açılış
  let nextOpenAt: number | null = null;
  if (!open) { const cand: number[] = []; if (now < b.openAt) cand.push(b.openAt); else cand.push(weekBounds(b.openAt + 7 * DAY, cfg.weekly).openAt); for (const e of cfg.extra) if (e.from > now) cand.push(e.from); if (blocked) cand.push(blocked.to); nextOpenAt = Math.min(...cand); if (blocked && nextOpenAt < blocked.to) nextOpenAt = blocked.to; }
  else { nextOpenAt = weekBounds(b.openAt + 7 * DAY, cfg.weekly).openAt; }
  const left = open ? Math.max(0, closeAt - now) : 0;
  const total = open ? Math.max(1, closeAt - openAt) : 1;
  return { scope, periodId: id, open, source, openAt: open ? openAt : null, closeAt: open ? closeAt : null, nextOpenAt, msLeft: left, msToOpen: open ? 0 : Math.max(0, (nextOpenAt ?? now) - now), progress: open ? Math.min(1, Math.max(0, (now - openAt) / total)) : 0, lastDay: open && left <= DEADLINE_HOURS * HOUR, closingSoon: open && left <= HOUR, last10: open && left <= 10 * 60_000, tz: TZ, now };
}
/** Bir işlem anının hangi dönem kimliğine ait olduğu (kapalıysa null). Geriye dönük zaman damgası kabul edilmez: çağıran `now`'ı sunucudan verir. */
export const periodIdAt = (scope: 'online' | 'clan', now: number, cfg?: ScopeCfg): string | null => { const s = weeklyStatus(scope, now, cfg); return s.open ? s.periodId : null; };
/** Verilen anın (ör. açık artırma bitişi) dönemin kapanışından ÖNCE olup olmadığı. */
export const endsBeforeClose = (scope: 'online' | 'clan', now: number, endAt: number, cfg?: ScopeCfg): boolean => { const s = weeklyStatus(scope, now, cfg); return s.open && s.closeAt !== null && endAt <= s.closeAt; };

// ---------------------------------------------------------------- kariyer (oyun içi gün)
export interface CareerWin { scope: 'career'; periodId: string; kind: 'summer' | 'winter' | 'none'; open: boolean; day: number; from: number; to: number; daysLeft: number; lastDay: boolean; nextOpenIn: number | null; progress: number; label: string; fromDate: Date | null; toDate: Date | null }
export const careerPeriodId = (season: number, kind: 'summer' | 'winter') => `career:S${season}-${kind}`;
/** Oyun günü + sezon → kariyer dönem durumu. Cihaz/sunucu saati ve reklamla hızlandırma bu hesaba GİRMEZ; yalnız oyun günü. */
export function careerStatus(season: number, day: number): CareerWin {
  if (transferMode.alwaysOpen) return { scope: 'career', periodId: `career:S${season}-always`, kind: 'none', open: true, day, from: -1, to: -1, daysLeft: 0, lastDay: false, nextOpenIn: null, progress: 0, label: 'Global Pazar 7/24 açık', fromDate: null, toDate: null };
  const W = TRANSFER_WINDOWS; const idx = W.findIndex((w) => day >= w.from && day <= w.to);
  if (idx >= 0) { const w = W[idx]; const len = Math.max(1, w.to - w.from + 1); return { scope: 'career', periodId: careerPeriodId(season, w.kind), kind: w.kind, open: true, day, from: w.from, to: w.to, daysLeft: w.to - day, lastDay: day === w.to, nextOpenIn: null, progress: Math.min(1, Math.max(0, (day - w.from) / len)), label: w.kind === 'summer' ? 'Yaz transfer dönemi' : 'Kış transfer dönemi', fromDate: dateOf(season, w.from), toDate: dateOf(season, w.to) }; }
  const nx = W.findIndex((w) => w.from > day);
  if (nx >= 0) { const w = W[nx]; return { scope: 'career', periodId: careerPeriodId(season, w.kind), kind: w.kind, open: false, day, from: w.from, to: w.to, daysLeft: 0, lastDay: false, nextOpenIn: w.from - day, progress: 0, label: w.kind === 'summer' ? 'Yaz transfer dönemi' : 'Kış transfer dönemi', fromDate: dateOf(season, w.from), toDate: dateOf(season, w.to) }; }
  // sezon içinde başka dönem yok: sonraki sezonun yazı (gün 0'da açık). Takvimde yaklaşık: sezon sonuna kadar gün sayısı bilinmediği için null.
  return { scope: 'career', periodId: careerPeriodId(season + 1, 'summer'), kind: 'none', open: false, day, from: -1, to: -1, daysLeft: 0, lastDay: false, nextOpenIn: null, progress: 0, label: 'Sonraki sezon yaz dönemi', fromDate: null, toDate: null };
}
/** Kapalı dönemde de açık kalan işlemler (kural matrisi). Yeni anlık alım/satış/kiralama/takas/tescil/açık artırma sonucu KAPALIDIR. */
export type TransferAction = 'buy' | 'sell' | 'loan' | 'swap' | 'register' | 'auction_settle' | 'free_register' | 'research' | 'filter' | 'watch' | 'history' | 'budget_view' | 'renew' | 'pre_agree' | 'loan_return' | 'option_plan';
const ALWAYS: TransferAction[] = ['research', 'filter', 'watch', 'history', 'budget_view', 'renew', 'pre_agree', 'loan_return', 'option_plan'];
const NEEDS_WINDOW: TransferAction[] = ['buy', 'sell', 'loan', 'swap', 'register', 'auction_settle'];
/** 'free_register' ayrı değerlendirilir (serbest oyuncu istisnası: freeExceptionOk). */
export const actionNeedsWindow = (a: TransferAction): boolean => NEEDS_WINDOW.includes(a);
export const actionAlwaysOpen = (a: TransferAction): boolean => ALWAYS.includes(a);
export interface FreeExceptionCfg { enabled: boolean; maxPerPeriod: number }
export const DEFAULT_FREE_EXC: FreeExceptionCfg = { enabled: true, maxPerPeriod: 3 };
/** Serbest oyuncu istisnası: kapalı dönemde yalnız, DÖNEM KAPANMADAN ÖNCE serbest kalmış oyuncu ve kalan kontenjan varsa kayda izin. Kapanıştan sonra fesihle serbest kalan oyuncu için YOK (ön anlaşma kalır). */
export function freeExceptionOk(o: { freedAt: number | null; lastCloseAt: number; used: number }, cfg: FreeExceptionCfg = DEFAULT_FREE_EXC): { ok: boolean; err?: 'free_exception_off' | 'freed_after_close' | 'quota_full' | 'not_free' } {
  if (!cfg.enabled) return { ok: false, err: 'free_exception_off' }; if (o.freedAt === null) return { ok: false, err: 'not_free' }; if (o.freedAt > o.lastCloseAt) return { ok: false, err: 'freed_after_close' }; if (o.used >= cfg.maxPerPeriod) return { ok: false, err: 'quota_full' }; return { ok: true };
}
