// 63/64 Kalıcı olay defteri. Her olayın BENZERSİZ kimliği ve UTC zaman damgası vardır; aynı kimlik ikinci kez gelirse yok sayılır (bir olay iki kez gelir/bildirim üretmez).
// Olay tüketicilere (haber, bildirim, ödül...) dağıtılır; her (olay, tüketici) çifti tek sefer işaretlenir. Başarısız tüketici zamanlayıcıda (lease/retry) yeniden denenir,
// süreç yeniden başlayınca bekleyen olaylar store'dan sürdürülür. Tüketicilerin kendisi de anahtarlı/idempotent olmalıdır (çökme-işaretleme arası yeniden çalışma güvenliği).
import type { Store } from './store';

export const KINDS = ['match', 'season', 'sponsor', 'salary', 'ticket', 'facility', 'contract', 'cup', 'news', 'task', 'skorx', 'fcm', 'reward'] as const;
export type EvKind = (typeof KINDS)[number];
export interface Ev { id: string; kind: EvKind; at: number; clanId?: number; uid?: number; data?: Record<string, any>; mode: 'realtime' | 'virtual' }
export interface Pending { id: string; at: number; tries: number; fails: Record<string, { n: number; err: string }> }
export type Consumer = (ev: Ev) => Promise<void>;
export const MAX_TRIES = 6;
const evKey = (id: string) => `ev:${id}`, doneKey = (id: string, c: string) => `evd:${id}:${c}`, pendKey = (id: string) => `evp:${id}`;

export class EventLedger {
  private consumers = new Map<string, { kinds: EvKind[] | '*'; fn: Consumer }>();
  constructor(private store: Store, private now: () => number = Date.now) {}
  consumer(name: string, kinds: EvKind[] | '*', fn: Consumer) { this.consumers.set(name, { kinds, fn }); return this; }
  /** Olayı bir kez kaydeder (UTC ms). Yinelenen kimlik: { dup: true }, hiçbir tüketici yeniden çalışmaz. Klan gerçek zamanlı, serbest kariyer sanal gün (mode ile ayrı). */
  async emit(e: Omit<Ev, 'at' | 'mode'> & { at?: number; mode?: Ev['mode'] }): Promise<{ ok: boolean; dup: boolean; id: string }> {
    if (!/^[A-Za-z0-9:_.-]{3,120}$/.test(e.id) || !KINDS.includes(e.kind)) return { ok: false, dup: false, id: e.id };
    const ev: Ev = { ...e, at: Number.isFinite(e.at) ? (e.at as number) : this.now(), mode: e.mode ?? 'realtime' };
    if (!(await this.store.kvPutIfAbsent(evKey(ev.id), ev))) return { ok: true, dup: true, id: ev.id };
    await this.store.kvPut(pendKey(ev.id), { id: ev.id, at: ev.at, tries: 0, fails: {} } satisfies Pending); await this.dispatch(ev.id).catch(() => {}); return { ok: true, dup: false, id: ev.id };
  }
  /** Bir olayı tüm ilgili tüketicilere dağıtır; hepsi tamamsa bekleyen kaydı silinir. Dönen: tamamlanan tüketici sayısı. */
  async dispatch(id: string): Promise<number> {
    const ev = (await this.store.kvGet(evKey(id))) as Ev | undefined; const pend = (await this.store.kvGet(pendKey(id))) as Pending | undefined; if (!ev || !pend) return 0; let done = 0, left = 0;
    for (const [name, c] of this.consumers) {
      if (c.kinds !== '*' && !c.kinds.includes(ev.kind)) continue; if (await this.store.kvGet(doneKey(id, name))) continue; if ((pend.fails[name]?.n ?? 0) >= MAX_TRIES) continue;
      try { await c.fn(ev); await this.store.kvPut(doneKey(id, name), { at: this.now() }); delete pend.fails[name]; done++; }
      catch (err: any) { pend.fails[name] = { n: (pend.fails[name]?.n ?? 0) + 1, err: String(err?.message || err).slice(0, 200) }; left++; }
    }
    pend.tries++; const stuck = Object.values(pend.fails).some((f) => f.n >= MAX_TRIES);
    if (left === 0 && !stuck) await this.store.kvDel(pendKey(id)); else await this.store.kvPut(pendKey(id), pend); return done;
  }
  /** Zamanlayıcı işi: bekleyen tüm olaylar (süreç yeniden başlasa da store'dan). */
  async dispatchPending(limit = 200): Promise<number> { let n = 0; for (const p of (await this.store.kvList('evp:')).slice(0, limit)) n += await this.dispatch((p.value as Pending).id); return n; }
  async pending(): Promise<Pending[]> { return (await this.store.kvList('evp:')).map((x) => x.value as Pending); }
  async get(id: string): Promise<Ev | undefined> { return (await this.store.kvGet(evKey(id))) as Ev | undefined; }
  async done(id: string, consumer: string): Promise<boolean> { return !!(await this.store.kvGet(doneKey(id, consumer))); }
}
