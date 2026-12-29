// Test kullanıcısı yetkisi (maç arası beklemeyi atlama). Yetki yalnız yönetici tarafından verilir/kaldırılır; her kullanımda SUNUCU yetkiyi (açık, tarih aralığı) yeniden doğrular.
// Devam eden maçın kendi süresi/devre arası/manuel başlatma kuralı buradan etkilenmez: yalnız maç BİTTİKTEN sonraki bekleme atlanır (istemci tarafı yalnız bitmiş/bekleyen durumda çağırır).
import type { Store } from './store';
export interface TAcc { uid: number; enabled: boolean; skipWait: boolean; from?: number; to?: number; note?: string; by?: string; at: number; reason?: string; uses: number; lastUse?: number; revokedAt?: number; revokedBy?: string }
const key = (u: number) => `tacc:${u}`;
export class TestAccess {
  constructor(private store: Store, private now: () => number = Date.now, private audit: (e: any) => void = () => undefined) {}
  async get(uid: number): Promise<TAcc | undefined> { return (await this.store.kvGet(key(uid))) as TAcc | undefined; }
  active(a: TAcc | undefined, t = this.now()): boolean { return !!a && a.enabled && a.skipWait && (a.from == null || t >= a.from) && (a.to == null || t <= a.to); }
  async active2(uid: number): Promise<boolean> { return this.active(await this.get(uid)); }
  async status(uid: number) { const a = await this.get(uid); const t = this.now(); return { active: this.active(a, t), skipWait: !!a?.skipWait, from: a?.from ?? null, to: a?.to ?? null, remainingMs: a?.to != null ? Math.max(0, a.to - t) : null }; }
  /** Yönetici görünümü (kayıt + aktif mi). */
  async view(uid: number) { const a = await this.get(uid); return { access: a || null, active: this.active(a) }; }
  async grant(uid: number, p: { skipWait?: boolean; from?: number | null; to?: number | null; note?: string; reason?: string }, actor: string): Promise<{ ok: true; access: TAcc } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' };
    const num = (v: unknown) => (v == null || v === '' ? undefined : Number(v)); const from = num(p.from), to = num(p.to); if ((from != null && !Number.isFinite(from)) || (to != null && !Number.isFinite(to))) return { ok: false, err: 'bad_date' }; if (from != null && to != null && to <= from) return { ok: false, err: 'bad_range' }; if (to != null && to <= this.now()) return { ok: false, err: 'already_expired' };
    if (!(await this.store.byId(uid))) return { ok: false, err: 'not_found' };
    const before = await this.get(uid); const a: TAcc = { uid, enabled: true, skipWait: p.skipWait !== false, from, to, note: String(p.note || '').slice(0, 200) || undefined, by: actor, at: this.now(), reason: String(p.reason).slice(0, 200), uses: before?.uses ?? 0, lastUse: before?.lastUse };
    await this.store.kvPut(key(uid), a); this.audit({ method: 'GAME', path: before ? 'testaccess.update' : 'testaccess.grant', admin: actor, target: uid, before: before ? { enabled: before.enabled, from: before.from, to: before.to } : null, after: { enabled: true, from, to }, reason: a.reason, status: 200 }); return { ok: true, access: a };
  }
  async revoke(uid: number, reason: string, actor: string): Promise<{ ok: true } | { ok: false; err: string }> {
    if (!reason || String(reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const a = await this.get(uid); if (!a) return { ok: false, err: 'not_found' };
    await this.store.kvPut(key(uid), { ...a, enabled: false, revokedAt: this.now(), revokedBy: actor }); this.audit({ method: 'GAME', path: 'testaccess.revoke', admin: actor, target: uid, before: { enabled: a.enabled, from: a.from, to: a.to }, after: { enabled: false }, reason: String(reason).slice(0, 200), status: 200 }); return { ok: true };
  }
  /** Oyuncu "Sonraki Maça Geç" kullanır. Aynı anahtar (maç) için tekrar çağrı idempotenttir; yetkisiz çağrı reddedilir ve denetime yazılır. */
  async use(uid: number, matchKey: string): Promise<{ ok: true; dup: boolean } | { ok: false; err: 'not_authorized' | 'bad_key' }> {
    matchKey = String(matchKey || '').normalize('NFKD').replace(/[^\w:.-]/g, '_').slice(0, 80); /* takım adı/kimliğinde boşluk, Türkçe harf vb. olsa da anahtar geçerli olur */
    if (!matchKey) return { ok: false, err: 'bad_key' };
    const a = await this.get(uid); if (!this.active(a)) { this.audit({ method: 'GAME', path: 'testaccess.reject', admin: `player:${uid}`, target: uid, reason: a ? (a.enabled ? 'süresi dolmuş veya henüz başlamamış' : 'yetki kaldırılmış') : 'yetki yok', status: 403 }); return { ok: false, err: 'not_authorized' }; }
    const first = await this.store.kvPutIfAbsent(`taccuse:${uid}:${matchKey}`, this.now()); if (!first) return { ok: true, dup: true };
    await this.store.kvUpdate<TAcc>(key(uid), (c) => (c ? { ...c, uses: (c.uses || 0) + 1, lastUse: this.now() } : c)); this.audit({ method: 'GAME', path: 'testaccess.use', admin: `player:${uid}`, target: uid, reason: `maç beklemesi atlandı (${matchKey})`, status: 200 }); return { ok: true, dup: false };
  }
  /** Test kariyeri: yetki hiç kullanıldıysa/aktifse normal sıralamadan ayrı tutulur. */
  async isolated(uid: number): Promise<boolean> { const a = await this.get(uid); return !!a && (this.active(a) || (a.uses || 0) > 0); }
}
