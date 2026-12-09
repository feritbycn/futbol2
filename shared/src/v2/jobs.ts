// Zamanlı süreçler (antrenman programı, stadyum inşaatı, gözlemci araştırması). Süre OYUN SAATİ cinsindendir (1 maç haftası = 168 saat);
// gerçek zamandan bağımsızdır, yalnızca oynanan resmi maçlarla ilerler. Hızlandırma süreyi azaltır, maliyeti veya ödülü sıfırlamaz.
export type TimedJobKind = 'training' | 'stadium' | 'stadsys' | 'scout' | 'analysis';
export interface TimedJob { id: string; kind: TimedJobKind; label: string; total: number; left: number; ads: number; prods: number; done: boolean; round: number; early?: boolean; meta: Record<string, any> }
export const HOURS_PER_ROUND = 168;
export const JOB_ADS_MAX: Record<TimedJobKind, number> = { training: 2, stadium: 3, stadsys: 3, scout: 2, analysis: 2 };
export const JOB_HOURS = { training: 72, scout: 120, analysis: 72, stadiumBase: 96, stadiumPerStage: 48 };
export const stadiumHours = (stage: number) => JOB_HOURS.stadiumBase + JOB_HOURS.stadiumPerStage * stage;
export const PLANNED_DISCOUNT = 0.8; // planlı (süreli) stadyum inşaatı anlık geliştirmeden %20 ucuzdur
/** Reklam hızlandırması: kalan sürenin %pct kadarını azaltır (en az 1 saat), 0'a indirmez de indirebilir ama süre tamamlanması ayrıca gerekir. */
export const adSpeed = (left: number, pct: number) => Math.max(1, Math.round((left * pct) / 100));
export function canSpeedAd(j: TimedJob): { ok: boolean; reason?: string } { if (j.done) return { ok: false, reason: 'done' }; if (j.left <= 0) return { ok: false, reason: 'done' }; if (j.ads >= JOB_ADS_MAX[j.kind]) return { ok: false, reason: 'job_ad_limit' }; return { ok: true }; }
export function applySpeed(j: TimedJob, hours: number): number { const cut = Math.min(j.left, Math.max(0, Math.floor(hours))); j.left -= cut; return cut; }
/** Maç haftası geçişi: kalan süre azalır; biten süreçler döner (ödül yalnızca bir kez: done bayrağı). */
export function tickJobs(jobs: TimedJob[], hours: number): TimedJob[] { const fin: TimedJob[] = []; for (const j of jobs) { if (j.done) continue; j.left = Math.max(0, j.left - hours); if (j.left <= 0) { j.done = true; fin.push(j); } } return fin; }
export const jobProgress = (j: TimedJob) => Math.round(((j.total - j.left) / j.total) * 100);

/** Sakatlık türüne göre tedavi/reklamla inilebilecek en düşük kalan süre (maç). Hafif sakatlıklar tamamen kapanabilir, ağırlar en az bu kadar sürer. */
export const INJ_MIN: Record<string, number> = { fatigue: 0, contact: 0, muscle: 1, ankle: 1, knee: 2, long: 3 };
export const injMin = (type: string) => INJ_MIN[type] ?? 1;
/** Tedavi/reklam sonrası kalan: tür minimumunun altına inmez; zaten minimumdaysa değişmez (doğal iyileşme sürer). */
export const reduceInjury = (left: number, cut: number, type: string) => { const m = injMin(type); return left <= m ? left : Math.max(m, left - Math.max(0, cut)); };
