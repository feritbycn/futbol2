import type { Store } from './store';
/** Kullanıcı etkinlik günlüğü: yönetici istediğinde görebilsin. Şifre/jeton/gövde SAKLANMAZ; yalnız yöntem, yol (sorgu dizisi olmadan), durum, zaman. Kullanıcı başına son 300 kayıt. */
export interface LogRec { at: number; ev: string; m?: string; path?: string; status?: number; ip?: string; meta?: Record<string, string | number | boolean> }
export const LOG_KEEP = 300;
const clean = (p: string) => String(p).split('?')[0].replace(/\/\d{3,}/g, '/:id').slice(0, 120);
export class UserLog {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  add(uid: number, rec: Omit<LogRec, 'at'>) { const r: LogRec = { at: this.now(), ...rec, path: rec.path ? clean(rec.path) : undefined, ip: rec.ip ? String(rec.ip).replace(/(\d+\.\d+)\.\d+\.\d+/, '$1.x.x').slice(0, 40) : undefined };
    const job = this.chain.then(async () => { if ((await this.store.kvGet(`erased:${uid}`)) !== undefined) return undefined; return this.store.kvUpdate(`ulog:${uid}`, (c: LogRec[] | undefined) => { const l = c || []; l.push(r); return l.slice(-LOG_KEEP); }); }); this.chain = job.catch(() => undefined); return job.catch(() => undefined); }
  async list(uid: number, limit = 100) { const l = ((await this.store.kvGet(`ulog:${uid}`)) as LogRec[] | undefined) || []; return l.slice(-Math.max(1, Math.min(LOG_KEEP, limit))).reverse(); }
}
