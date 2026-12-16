import express from 'express';
import { z } from 'zod';
import { checksum } from '@fi/shared';
import type { Store } from './store';

/** Bulut kayıt (kişisel serbest kariyer yedeği). İyimser sürüm denetimi: baseRev uyuşmazsa 409 + uzak sürüm bilgisi, sessiz ezme yok.
 *  Resmi veri (klan, sıralama, ödül, envanter) bu kayıttan ÇIKARILMAZ; yalnız kişisel kariyerin yedeğidir. */
const MAX = 6_000_000;
export interface CloudMeta { rev: number; ts: number; device: string; sum: string; size: number; savedAt: number }
export class CloudSave {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private st: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private key = (uid: number, slot: string) => `cloud:${uid}:${slot}`;
  async meta(uid: number, slot = 'main'): Promise<CloudMeta | null> { const v = await this.st.kvGet(this.key(uid, slot)); return v ? v.meta : null; }
  async get(uid: number, slot = 'main') { const v = await this.st.kvGet(this.key(uid, slot)); return v ? { ...v.env, meta: v.meta } : null; }
  onSaved?: (uid: number, data: string) => void;
  async put(uid: number, slot: string, env: { schema: number; rev: number; ts: number; device: string; sum: string; data: string }, baseRev: number, force: boolean): Promise<any> {
    if (env.data.length > MAX) return { error: 'too_large' };
    if (checksum(env.data) !== env.sum) return { error: 'checksum' };
    try { JSON.parse(env.data); } catch { return { error: 'bad_json' }; }
    return this.lock(async () => {
      const cur = await this.st.kvGet(this.key(uid, slot)) as { meta: CloudMeta; env: any } | undefined;
      if (cur && !force && cur.meta.rev !== baseRev) return { error: 'conflict', remote: cur.meta };
      if (cur && cur.meta.sum === env.sum) return { ok: true, meta: cur.meta, unchanged: true };
      const rev = (cur?.meta.rev || 0) + 1; const meta: CloudMeta = { rev, ts: env.ts, device: env.device, sum: env.sum, size: env.data.length, savedAt: this.now() };
      // eski sürüm bir adım geri alınabilsin diye saklanır (kayıp yok)
      if (cur) await this.st.kvPut(this.key(uid, slot + ':prev'), cur);
      await this.st.kvPut(this.key(uid, slot), { meta, env }); if (slot === 'main') { try { this.onSaved?.(uid, env.data); } catch { /* etkinlik kaydı başarısız olsa da kayıt tamamdır */ } } return { ok: true, meta };
    });
  }
  async restorePrev(uid: number, slot = 'main') { return this.lock(async () => { const p = await this.st.kvGet(this.key(uid, slot + ':prev')); if (!p) return { error: 'none' }; const cur = await this.st.kvGet(this.key(uid, slot)); await this.st.kvPut(this.key(uid, slot), { meta: { ...p.meta, rev: (cur?.meta.rev || p.meta.rev) + 1, savedAt: this.now() }, env: p.env }); return { ok: true }; }); }
}
export function registerCloud(app: express.Express, svc: CloudSave, auth: express.RequestHandler) {
  const R = express.Router(); R.use(auth); const uid = (q: express.Request) => (q as any).user.id as number;
  const slotOf = (q: express.Request) => { const s = String(q.query.slot || 'main'); return /^[a-z0-9_-]{1,20}$/.test(s) ? s : 'main'; };
  R.get('/meta', async (q, res) => res.json({ meta: await svc.meta(uid(q), slotOf(q)) }));
  R.get('/', async (q, res) => { const v = await svc.get(uid(q), slotOf(q)); if (!v) return res.status(404).json({ error: 'none' }); res.json(v); });
  R.put('/', express.json({ limit: '8mb' }), async (q, res) => {
    const b = z.object({ baseRev: z.number().int().min(0), force: z.boolean().optional(), env: z.object({ schema: z.number().int(), rev: z.number().int(), ts: z.number(), device: z.string().max(40), sum: z.string().max(40), data: z.string() }) }).safeParse(q.body);
    if (!b.success) return res.status(400).json({ error: 'invalid' });
    const r = await svc.put(uid(q), slotOf(q), b.data.env, b.data.baseRev, !!b.data.force); res.status(r.error ? (r.error === 'conflict' ? 409 : 400) : 200).json(r);
  });
  R.post('/undo', async (q, res) => { const r = await svc.restorePrev(uid(q), slotOf(q)); res.status(r.error ? 404 : 200).json(r); });
  app.use('/api/cloudsave', R);
}
