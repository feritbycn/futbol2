import type { Store } from './store';
/** Outbox: olay/ödül işleri benzersiz anahtarla tek kez eklenir, worker'lar kilit (lease) ile alır; çökme sonrası lease dolunca tekrar alınır, tamamlananlar bir daha verilmez. */
export interface OutboxEvent { key: string; topic: string; payload: any; at: number; done?: boolean; leaseUntil?: number; tries: number }
export class Outbox {
  constructor(private st: Store, private now: () => number = Date.now) {}
  async add(key: string, topic: string, payload: any): Promise<boolean> { return this.st.kvPutIfAbsent(`outbox:${key}`, { key, topic, payload, at: this.now(), tries: 0 } satisfies OutboxEvent); }
  async claim(topic: string, limit = 10, leaseMs = 30_000): Promise<OutboxEvent[]> {
    const rows = (await this.st.kvList('outbox:')).map((r) => r.value as OutboxEvent).filter((e) => e.topic === topic && !e.done && (e.leaseUntil ?? 0) <= this.now()).sort((a, b) => a.at - b.at).slice(0, limit * 2); const out: OutboxEvent[] = [];
    for (const e of rows) { if (out.length >= limit) break; let got = false; await this.st.kvUpdate<OutboxEvent>(`outbox:${e.key}`, (cur) => { if (!cur || cur.done || (cur.leaseUntil ?? 0) > this.now()) return undefined; got = true; return { ...cur, leaseUntil: this.now() + leaseMs, tries: cur.tries + 1 }; }); if (got) out.push({ ...e, tries: e.tries + 1 }); }
    return out;
  }
  async done(key: string) { await this.st.kvUpdate<OutboxEvent>(`outbox:${key}`, (cur) => (cur ? { ...cur, done: true, leaseUntil: 0 } : undefined)); }
  async pending(topic?: string) { return (await this.st.kvList('outbox:')).map((r) => r.value as OutboxEvent).filter((e) => !e.done && (!topic || e.topic === topic)).length; }
}
