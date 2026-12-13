// V3.9.1: notlu başvuru kayıtları, kişisel/genel davet kodları ve doğrulanmış davet kaynağı (attribution).
// Tüm kayıtlar sunucu kv'sindedir (mevcut Store: MemoryStore/PG); istemci rol/ID/davetçi adı iddiasına güvenilmez.
import { createHash, randomBytes } from 'node:crypto';
import type { Store } from './store';

export type AppStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired' | 'closed';
export type SourceType = 'search' | 'general' | 'personal';
export interface AppSource { type: SourceType; inviterId?: number; inviterName?: string; invId?: string }
export interface AppRec { id: string; clanId: number; uid: number; name: string; note: string; chips: string[]; source: AppSource; status: AppStatus; createdAt: number; expiresAt: number; decidedAt?: number; decidedBy?: number; decidedByName?: string; reason?: string; retryAfter?: number }
export interface InvRec { id: string; clanId: number; kind: 'general' | 'personal'; issuer: number; code: string; token: string; active: boolean; createdAt: number; revokedAt?: number; revokedBy?: number }
export interface Attr { id: string; clanId: number; inviterId: number; inviterName: string; applicantId: number; applicantName: string; kind: SourceType; invId: string; appliedAt: number; joinedAt?: number; first: boolean }

export const CHIPS = ['daily', 'tournaments', 'chat'] as const;
export const NOTE_MAX = 300;
export const APP_TTL = 7 * 24 * 3600_000; // yapılandırılabilir: kv cfg:apply.ttlDays
export const REAPPLY_WAIT = 24 * 3600_000; // ret sonrası aynı klana tekrar başvuru beklemesi
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
export const cpLen = (s: string) => [...s].length;

/** Başvuru notu doğrulaması: düz metin; HTML/script, kontrol karakteri, link spamı ve tekrar spamı reddedilir. Boş not geçerlidir. */
export function cleanNote(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') return { ok: true, text: '' };
  if (typeof raw !== 'string') return { ok: false, error: 'bad_note' };
  const t = raw.normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮]/g, '').replace(/\r\n?/g, '\n').trim();
  if (cpLen(t) > NOTE_MAX) return { ok: false, error: 'note_too_long' };
  if (/<\s*\/?\s*[a-z!][^>]*>/i.test(t) || /javascript\s*:|data\s*:text|on\w+\s*=/i.test(t)) return { ok: false, error: 'note_html' };
  if ((t.match(/https?:\/\/|www\./gi) || []).length > 1) return { ok: false, error: 'note_spam' };
  if (/(.)\1{14,}/u.test(t)) return { ok: false, error: 'note_spam' };
  return { ok: true, text: t };
}

export class ClanApply {
  constructor(private store: Store, private now: () => number) {}

  // ---------------------------------------------------------------- başvurular
  async rec(clanId: number, uid: number): Promise<AppRec | undefined> { return this.store.kvGet(`app:${clanId}:${uid}`); }
  private async put(r: AppRec) {
    await this.store.kvPut(`app:${r.clanId}:${r.uid}`, r);
    await this.store.kvUpdate(`appidx:${r.clanId}`, (c: number[] | undefined) => ((c || []).includes(r.uid) ? c! : [...(c || []), r.uid]));
    await this.store.kvUpdate(`appmine:${r.uid}`, (c: number[] | undefined) => ((c || []).includes(r.clanId) ? c! : [r.clanId, ...(c || [])]));
  }
  /** Saat başına hız sınırı: kullanıcı başına 24 saatte en çok 10 yeni başvuru. */
  async rateOk(uid: number): Promise<boolean> {
    let ok = true; await this.store.kvUpdate(`aprate:${uid}`, (c: number[] | undefined) => { const l = (c || []).filter((t) => this.now() - t < 86_400_000); if (l.length >= 10) { ok = false; return l; } l.push(this.now()); return l; }); return ok;
  }
  async create(clanId: number, uid: number, name: string, note: string, chips: string[], source: AppSource, ttl = APP_TTL): Promise<AppRec> {
    const t = this.now(); const r: AppRec = { id: `${clanId}-${uid}-${t}`, clanId, uid, name, note, chips, source, status: 'pending', createdAt: t, expiresAt: t + ttl };
    await this.put(r); return r;
  }
  async close(clanId: number, uid: number, status: AppStatus, by?: { id: number; name: string }, reason?: string): Promise<AppRec | undefined> {
    const r = await this.rec(clanId, uid); if (!r || r.status !== 'pending') return r; r.status = status; r.decidedAt = this.now(); if (by) { r.decidedBy = by.id; r.decidedByName = by.name; } if (reason) r.reason = reason;
    if (status === 'rejected') r.retryAfter = this.now() + REAPPLY_WAIT; await this.put(r); return r;
  }
  /** Süresi geçen bekleyen başvuruları 'expired' yapar; kapatılan kullanıcı kimliklerini döndürür. */
  async expire(clanId: number): Promise<number[]> {
    const out: number[] = []; for (const uid of ((await this.store.kvGet(`appidx:${clanId}`)) as number[] | undefined) || []) { const r = await this.rec(clanId, uid); if (r && r.status === 'pending' && r.expiresAt <= this.now()) { r.status = 'expired'; r.decidedAt = this.now(); await this.put(r); out.push(uid); } }
    return out;
  }
  async list(clanId: number): Promise<AppRec[]> { const out: AppRec[] = []; for (const uid of ((await this.store.kvGet(`appidx:${clanId}`)) as number[] | undefined) || []) { const r = await this.rec(clanId, uid); if (r) out.push(r); } return out.sort((a, b) => b.createdAt - a.createdAt); }
  async mine(uid: number): Promise<AppRec[]> { const out: AppRec[] = []; for (const cid of ((await this.store.kvGet(`appmine:${uid}`)) as number[] | undefined) || []) { const r = await this.rec(cid, uid); if (r) out.push(r); } return out.sort((a, b) => b.createdAt - a.createdAt); }
  async pendingOf(uid: number): Promise<AppRec[]> { return (await this.mine(uid)).filter((r) => r.status === 'pending'); }

  // ---------------------------------------------------------------- davet kodları
  private async newCode(): Promise<string> { for (let i = 0; i < 30; i++) { const b = randomBytes(6); let c = ''; for (let k = 0; k < 6; k++) c += ALPHA[b[k] % ALPHA.length]; if (!(await this.store.kvGet(`invcode:${c}`))) return c; } throw new Error('code_space'); }
  async inv(id: string): Promise<InvRec | undefined> { return this.store.kvGet(`inv:${id}`); }
  private async make(clanId: number, kind: 'general' | 'personal', issuer: number): Promise<InvRec> {
    const id = randomBytes(8).toString('hex'); const code = await this.newCode(); const token = randomBytes(24).toString('base64url');
    const r: InvRec = { id, clanId, kind, issuer, code, token, active: true, createdAt: this.now() };
    await this.store.kvPut(`inv:${id}`, r); await this.store.kvPut(`invcode:${code}`, id); await this.store.kvPut(`invtok:${sha(token)}`, id);
    await this.store.kvUpdate(`invclan:${clanId}`, (c: string[] | undefined) => [...(c || []), id]); await this.store.kvPut(kind === 'general' ? `invgen:${clanId}` : `invuser:${clanId}:${issuer}`, id); return r;
  }
  /** Aktif kodu verir; yoksa oluşturur. */
  async ensure(clanId: number, kind: 'general' | 'personal', issuer: number): Promise<InvRec> {
    const key = kind === 'general' ? `invgen:${clanId}` : `invuser:${clanId}:${issuer}`; const id = (await this.store.kvGet(key)) as string | undefined; const cur = id ? await this.inv(id) : undefined; return cur && cur.active ? cur : this.make(clanId, kind, issuer);
  }
  async revoke(id: string, by: number): Promise<void> { const r = await this.inv(id); if (!r || !r.active) return; r.active = false; r.revokedAt = this.now(); r.revokedBy = by; await this.store.kvPut(`inv:${id}`, r); await this.audit(r.clanId, by, r.kind === 'general' ? 'invite_revoke_general' : 'invite_revoke_personal', { invId: id, issuer: r.issuer }); }
  async rotate(clanId: number, kind: 'general' | 'personal', issuer: number, by: number): Promise<InvRec> {
    const key = kind === 'general' ? `invgen:${clanId}` : `invuser:${clanId}:${issuer}`; const id = (await this.store.kvGet(key)) as string | undefined; if (id) await this.revoke(id, by);
    const r = await this.make(clanId, kind, issuer); await this.audit(clanId, by, kind === 'general' ? 'invite_rotate_general' : 'invite_rotate_personal', { invId: r.id, issuer }); return r;
  }
  /** Üye ayrılınca/çıkarılınca veya davet yetkisini kaybedince kişisel linkini geçersiz kılar. */
  async revokeIssuer(clanId: number, issuer: number, by: number) { const id = (await this.store.kvGet(`invuser:${clanId}:${issuer}`)) as string | undefined; if (id) await this.revoke(id, by); }
  /** Kod (kısa) veya token ile bulur. Sunucu tarafında tam eşleme; aktif değilse undefined. */
  async lookup(q: { code?: string; token?: string }): Promise<InvRec | undefined> {
    let id: string | undefined; if (q.token && /^[A-Za-z0-9_-]{20,64}$/.test(q.token)) id = (await this.store.kvGet(`invtok:${sha(q.token)}`)) as string | undefined; else if (q.code && /^[A-Za-z0-9]{4,8}$/.test(q.code)) id = (await this.store.kvGet(`invcode:${q.code.toUpperCase()}`)) as string | undefined;
    const r = id ? await this.inv(id) : undefined; return r && r.active ? r : undefined;
  }
  async invitesOf(clanId: number): Promise<InvRec[]> { const out: InvRec[] = []; for (const id of ((await this.store.kvGet(`invclan:${clanId}`)) as string[] | undefined) || []) { const r = await this.inv(id); if (r) out.push(r); } return out; }

  // ---------------------------------------------------------------- kaynak (attribution) ve istatistik
  async attrApplied(a: Omit<Attr, 'id' | 'joinedAt' | 'first'>) {
    await this.store.kvUpdate(`attr:${a.clanId}`, (c: Attr[] | undefined) => { const l = c || []; const first = !l.some((x) => x.applicantId === a.applicantId); if (l.some((x) => x.applicantId === a.applicantId && x.appliedAt === a.appliedAt)) return l; return [...l, { ...a, id: `${a.clanId}-${a.applicantId}-${a.appliedAt}`, first }].slice(-2000); });
  }
  /** Katılım: ilgili başvurunun doğrulanmış kaynağını sabitler. Tekil sayım yalnız ilk geçerli katılımda (first). */
  async attrJoined(clanId: number, applicantId: number, appliedAt: number): Promise<Attr | undefined> {
    let hit: Attr | undefined; await this.store.kvUpdate(`attr:${clanId}`, (c: Attr[] | undefined) => (c || []).map((x) => { if (x.applicantId === applicantId && x.appliedAt === appliedAt && !x.joinedAt) { x.joinedAt = this.now(); hit = x; } return x; })); return hit;
  }
  async attrs(clanId: number): Promise<Attr[]> { return ((await this.store.kvGet(`attr:${clanId}`)) as Attr[] | undefined) || []; }
  async audit(clanId: number, by: number, type: string, data: any) { await this.store.kvUpdate(`apaudit:${clanId}`, (c: any[] | undefined) => [...(c || []), { ts: this.now(), by, type, data }].slice(-500)); }
  async auditList(clanId: number): Promise<any[]> { return ((await this.store.kvGet(`apaudit:${clanId}`)) as any[] | undefined) || []; }
}
