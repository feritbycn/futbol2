import type { Store } from './store';
import { isBackground } from './logExplain';
import { istDay } from '@fi/shared';
/** Kullanıcı etkinlik günlüğü: yönetici istediğinde görebilsin. Şifre/jeton/gövde SAKLANMAZ; yalnız yöntem, yol (sorgu dizisi olmadan), durum, zaman. Kullanıcı başına son 300 kayıt. */
export interface LogRec { at: number; ev: string; m?: string; path?: string; status?: number; ip?: string; meta?: Record<string, string | number | boolean> }
export const LOG_KEEP = 300;
const clean = (p: string) => String(p).split('?')[0].replace(/\/\d{3,}/g, '/:id').slice(0, 120);
export class UserLog {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  add(uid: number, rec: Omit<LogRec, 'at'>) { const r: LogRec = { at: this.now(), ...rec, path: rec.path ? clean(rec.path) : undefined, ip: rec.ip ? String(rec.ip).replace(/(\d+\.\d+)\.\d+\.\d+/, '$1.x.x').slice(0, 40) : undefined };
    const job = this.chain.then(async () => { if ((await this.store.kvGet(`erased:${uid}`)) !== undefined) return undefined; return this.store.kvUpdate(`ulog:${uid}`, (c: LogRec[] | undefined) => { let l = c || []; /* V4.3.257: aynı arka plan sinyalinin (çevrimiçi, eşitleme…) günde yalnız SONUNCUSU tutulur; yoksa 50 sn'de bir gelen sinyal 300 kaydı 4 saatte doldurup gerçek işlemleri siliyordu. Gün başına bir kayıt kaldığı için etkin gün sayımı değişmez. */ if (r.ev === 'api' && isBackground(r.path) && (r.status || 0) < 400) l = l.filter((x) => !(x.ev === 'api' && x.path === r.path && x.m === r.m && (x.status || 0) < 400 && istDay(x.at) === istDay(r.at))); l.push(r); return l.slice(-LOG_KEEP); }); }); this.chain = job.catch(() => undefined); return job.catch(() => undefined); }
  async list(uid: number, limit = 100) { const l = ((await this.store.kvGet(`ulog:${uid}`)) as LogRec[] | undefined) || []; return l.slice(-Math.max(1, Math.min(LOG_KEEP, limit))).reverse(); }
}
