// 62/64 Hata bildirimi / özellik önerisi: kategori + açıklama + sürüm + hata kodu + isteğe bağlı ekran görüntüsü. Hassas veri sızdırmaz:
// metin sunucuda yeniden ayıklanır (redact), kayıtta jeton/e-posta/kayıt dosyası YOKTUR; ekran görüntüsü yalnız açık onayla, boyut/tür sınırlı ve yalnız yönetici ayrıntısında.
// Moderasyon: new → triaged → resolved | rejected | duplicate; yanıt metni de ayıklanır. Kullanıcı kendi kayıtlarını görür, dışa aktarır ve siler.
import { createHash } from 'node:crypto';
import { redact } from '../../shared/src/redact';
import type { Store } from './store';

export const CATS = ['bug', 'feature', 'other'] as const; export type FCat = (typeof CATS)[number];
export const STATUSES = ['new', 'triaged', 'resolved', 'rejected', 'duplicate'] as const; export type FStatus = (typeof STATUSES)[number];
export const LIMITS = { textMin: 10, textMax: 1000, perDay: 5, shotMaxBytes: 190_000, replyMax: 500, dupMs: 10 * 60_000 };
export interface Item { id: string; uid: number; cat: FCat; text: string; ver: string; platform: string; code: string | null; hasShot: boolean; shot?: string; status: FStatus; reply?: string; createdAt: number; updatedAt: number; hist: { at: number; status: FStatus; by: string }[]; sum: string }
export type Err = { error: 'invalid' | 'rate_limited' | 'duplicate' | 'unknown' | 'consent_required' | 'shot_invalid' | 'shot_too_large' };
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const SHOT = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;
export const view = (i: Item, withShot = false) => ({ id: i.id, cat: i.cat, text: i.text, ver: i.ver, platform: i.platform, code: i.code, hasShot: i.hasShot, status: i.status, reply: i.reply ?? null, createdAt: i.createdAt, updatedAt: i.updatedAt, ...(withShot && i.shot ? { shot: i.shot } : {}) });

export class FeedbackService {
  constructor(private store: Store, private now: () => number = Date.now) {}
  async submit(uid: number, b: any): Promise<{ ok: true; id: string; status: FStatus } | Err> {
    const cat = b?.cat, text = typeof b?.text === 'string' ? b.text.trim() : ''; if (!CATS.includes(cat) || text.length < LIMITS.textMin || text.length > LIMITS.textMax) return { error: 'invalid' };
    const ver = typeof b?.ver === 'string' && /^[0-9A-Za-z._+-]{1,24}$/.test(b.ver) ? b.ver : null; const platform = ['android', 'ios', 'web'].includes(b?.platform) ? b.platform : null; const code = b?.code == null || b.code === '' ? null : (/^[A-Za-z0-9_.-]{1,40}$/.test(String(b.code)) ? String(b.code) : 'INVALID'); if (!ver || !platform) return { error: 'invalid' };
    let shot: string | undefined; if (b?.shot != null && b.shot !== '') { if (b.consent !== true) return { error: 'consent_required' }; const m = SHOT.exec(String(b.shot)); if (!m) return { error: 'shot_invalid' }; if (Math.floor(m[2].length * 0.75) > LIMITS.shotMaxBytes) return { error: 'shot_too_large' }; shot = String(b.shot); }
    const t = this.now(); const clean = redact(text); const sum = createHash('sha256').update(`${uid}|${cat}|${clean}`).digest('hex').slice(0, 24);
    const rk = `fb:rate:${uid}:${day(t)}`; const used = ((await this.store.kvGet(rk)) as number | undefined) ?? 0; if (used >= LIMITS.perDay) return { error: 'rate_limited' };
    for (const x of await this.store.kvList(`fb:item:`)) { const v = x.value as Item; if (v.uid === uid && v.sum === sum && t - v.createdAt < LIMITS.dupMs) return { error: 'duplicate' }; }
    await this.store.kvPut(rk, used + 1); const id = `FB${t.toString(36)}${sum.slice(0, 6)}`; const it: Item = { id, uid, cat, text: clean, ver, platform, code, hasShot: !!shot, ...(shot ? { shot } : {}), status: 'new', createdAt: t, updatedAt: t, hist: [{ at: t, status: 'new', by: 'user' }], sum };
    await this.store.kvPut(`fb:item:${id}`, it); return { ok: true, id, status: 'new' };
  }
  async mine(uid: number) { return (await this.store.kvList('fb:item:')).map((x) => x.value as Item).filter((i) => i.uid === uid).sort((a, b) => b.createdAt - a.createdAt).map((i) => view(i)); }
  async remove(uid: number, id: string): Promise<{ ok: true } | Err> { const it = (await this.store.kvGet(`fb:item:${id}`)) as Item | undefined; if (!it || it.uid !== uid) return { error: 'unknown' }; await this.store.kvDel(`fb:item:${id}`); return { ok: true }; }
  async list(status?: string) { return (await this.store.kvList('fb:item:')).map((x) => x.value as Item).filter((i) => !status || i.status === status).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200).map((i) => ({ ...view(i), uid: i.uid })); }
  async get(id: string) { const it = (await this.store.kvGet(`fb:item:${id}`)) as Item | undefined; return it ? { ...view(it, true), uid: it.uid, hist: it.hist } : null; }
  async moderate(id: string, b: any, by: string): Promise<{ ok: true; status: FStatus } | Err> {
    const st = b?.status; if (!STATUSES.includes(st)) return { error: 'invalid' }; const reply = b?.reply == null ? undefined : redact(String(b.reply)).slice(0, LIMITS.replyMax);
    const r = await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; cur.status = st; if (reply !== undefined) cur.reply = reply; cur.updatedAt = this.now(); cur.hist.push({ at: cur.updatedAt, status: st, by: by.slice(0, 40) }); return cur; });
    return r ? { ok: true, status: r.status } : { error: 'unknown' };
  }
}
