import { randomBytes } from 'node:crypto';
import type { Store } from './store';

/** Destek sistemi: oyuncuya özel karmaşık destek kimliği + destek talebi (yasak itirazı dâhil) + yönetici yanıtı.
 *  Kimlik 12 karakter (karışan harfler yok): XXXX-XXXX-XXXX. Talepler yönetici konsolunda "Destek" sekmesine düşer. */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export type TicketStatus = 'open' | 'answered' | 'closed';
export type TicketCat = 'ban_appeal' | 'account' | 'payment' | 'bug' | 'other';
export interface Contact { email?: string; telegram?: string; prefer?: 'email' | 'telegram' | 'app' }
export interface Ticket {
  id: string; at: number; uid: number; username: string; sid: string; cat: TicketCat; message: string; contact: Contact; device: Record<string, string | number | boolean>;
  ban?: { reason?: string; until?: number | null; at?: number } | null; status: TicketStatus; notes: { at: number; by: string; text: string }[]; reply?: string; replyAt?: number; repliedBy?: string; updatedAt: number;
}
export interface SupportCfg { email: string; telegram: string }
const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
export const cleanDevice = (d: any): Record<string, string | number | boolean> => { const o: Record<string, string | number | boolean> = {}; if (d && typeof d === 'object') for (const [k, v] of Object.entries(d).slice(0, 30)) { if (!/^[A-Za-z0-9_]{1,24}$/.test(k)) continue; if (typeof v === 'number' && Number.isFinite(v)) o[k] = v; else if (typeof v === 'boolean') o[k] = v; else if (typeof v === 'string') o[k] = clip(v, 160); } return o; };
export const cleanContact = (c: any): Contact => { const email = clip(c?.email, 254); const tg = clip(c?.telegram, 40).replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 32); const prefer = ['email', 'telegram', 'app'].includes(c?.prefer) ? c.prefer : undefined; return { ...(EMAIL.test(email) ? { email } : {}), ...(tg.length >= 4 ? { telegram: tg } : {}), ...(prefer ? { prefer } : {}) }; };

export class Support {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const j = this.chain.then(f); this.chain = j.catch(() => undefined); return j; }
  /** Oyuncunun kalıcı destek kimliği (yoksa üretir). */
  async sid(uid: number): Promise<string> {
    return this.lock(async () => {
      const cur = (await this.store.kvGet(`sid:${uid}`)) as string | undefined; if (cur) return cur;
      for (let i = 0; i < 20; i++) { const b = randomBytes(12); let s = ''; for (let k = 0; k < 12; k++) s += ALPHA[b[k] % ALPHA.length]; const id = `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`; if (await this.store.kvGet(`sidx:${id}`)) continue; await this.store.kvPut(`sid:${uid}`, id); await this.store.kvPut(`sidx:${id}`, uid); return id; }
      throw new Error('sid_failed');
    });
  }
  async uidOfSid(sid: string): Promise<number | undefined> { const k = String(sid || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (k.length !== 12) return undefined; return (await this.store.kvGet(`sidx:${k.slice(0, 4)}-${k.slice(4, 8)}-${k.slice(8)}`)) as number | undefined; }
  async cfg(): Promise<SupportCfg> { const c = ((await this.store.kvGet('support:cfg')) as Partial<SupportCfg> | undefined) || {}; return { email: String(c.email || ''), telegram: String(c.telegram || '') }; }
  async setCfg(p: Partial<SupportCfg>): Promise<SupportCfg> { const c = await this.cfg(); const email = p.email !== undefined ? clip(p.email, 254) : c.email; const tg = p.telegram !== undefined ? clip(p.telegram, 40).replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '') : c.telegram; const n = { email: email === '' || EMAIL.test(email) ? email : c.email, telegram: tg }; await this.store.kvPut('support:cfg', n); return n; }

  async create(uid: number, username: string, i: { cat?: string; message?: string; contact?: any; device?: any; ban?: Ticket['ban'] }): Promise<Ticket | { error: string }> {
    const message = clip(i.message, 2000); if (message.length < 5) return { error: 'message_too_short' };
    const cat = (['ban_appeal', 'account', 'payment', 'bug', 'other'] as string[]).includes(String(i.cat)) ? (i.cat as TicketCat) : 'other';
    const t = this.now(); const mine = (await this.mine(uid)).filter((x) => t - x.at < 86400_000); if (mine.length >= 5) return { error: 'rate_limited' };
    if (cat === 'ban_appeal' && mine.some((x) => x.cat === 'ban_appeal' && x.status === 'open')) return { error: 'appeal_open' };
    const sid = await this.sid(uid); const seq = (await this.store.kvUpdate<number>('tick:seq', (c) => (c ?? 0) + 1)) as number;
    const tk: Ticket = { id: `T-${String(seq).padStart(6, '0')}`, at: t, uid, username: clip(username, 40), sid, cat, message, contact: cleanContact(i.contact), device: cleanDevice(i.device), ban: i.ban || null, status: 'open', notes: [], updatedAt: t };
    await this.store.kvPut(`tick:${tk.id}`, tk); return tk;
  }
  async all(): Promise<Ticket[]> { return (await this.store.kvList('tick:')).map((x) => x.value as Ticket).filter((x) => x && x.id && x.id.startsWith('T-')); }
  async mine(uid: number): Promise<Ticket[]> { return (await this.all()).filter((x) => x.uid === uid).sort((a, b) => b.at - a.at); }
  async list(f: { status?: string; q?: string; uid?: number } = {}): Promise<Ticket[]> {
    const q = String(f.q || '').toLowerCase().trim(); let l = await this.all(); if (f.status) l = l.filter((x) => x.status === f.status); if (f.uid) l = l.filter((x) => x.uid === f.uid);
    if (q) l = l.filter((x) => `${x.id} ${x.username} #${x.uid} ${x.sid} ${x.message} ${x.contact.email || ''} ${x.contact.telegram || ''}`.toLowerCase().includes(q));
    return l.sort((a, b) => b.at - a.at).slice(0, 500);
  }
  async get(id: string): Promise<Ticket | undefined> { return (await this.store.kvGet(`tick:${id}`)) as Ticket | undefined; }
  async update(id: string, p: { status?: string; note?: string; reply?: string }, by: string): Promise<Ticket | undefined> {
    let out: Ticket | undefined; const t = this.now();
    await this.store.kvUpdate<Ticket>(`tick:${id}`, (c) => { if (!c) return undefined; if (p.status && ['open', 'answered', 'closed'].includes(p.status)) c.status = p.status as TicketStatus; const n = clip(p.note, 1000); if (n) c.notes.push({ at: t, by, text: n }); const r = clip(p.reply, 2000); if (r) { c.reply = r; c.replyAt = t; c.repliedBy = by; if (!p.status) c.status = 'answered'; } c.updatedAt = t; out = c; return c; });
    return out;
  }
  /** Oyuncuya gösterilecek hâl: iç notlar çıkar. */
  publicView(t: Ticket) { const { notes: _n, repliedBy: _r, ...rest } = t; return rest; }
}
