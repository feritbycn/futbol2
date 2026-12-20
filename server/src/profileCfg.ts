import { isTeamLogoId } from '@fi/shared';
// V4.0.5 — Profil özelleştirme ücretleri (admin yönetimli, sunucuda otoriter) ve değişiklik kayıtları.
// Oyun parası (altın) istemcide tutulduğundan düşüm istemcide yapılır; ücreti SUNUCU belirler (fiyat sürümü eşleşmezse işlem reddedilir ve yeni fiyat döner),
// ad değişimi sunucuda atomik/idempotenttir (opId) ve her işlem değiştirilemez kayıt olarak saklanır. Gerçek para değildir.
import type { Store } from './store';
import { screen } from './chatSafety';

export type PKind = 'managerName' | 'avatar' | 'clubName' | 'teamLogo';
export interface ProfilePrices { managerName: number; avatar: number; clubName: number; teamLogo: number; firstAvatarFree: boolean; firstLogoFree: boolean; version: number; updatedAt: number }
export const DEFAULT_PRICES: ProfilePrices = { managerName: 50_000, avatar: 25_000, clubName: 100_000, teamLogo: 25_000, firstAvatarFree: true, firstLogoFree: true, version: 1, updatedAt: 0 };
export const MAX_PRICE = 100_000_000;
const NAME_RE = /^[\p{L}\p{N}_.]{3,16}$/u;
const CLUB_RE = /^[\p{L}\p{N} .'\-]{3,20}$/u;
export interface PLog { id: string; at: number; uid: number; kind: PKind; from: string; to: string; price: number; free: boolean; balBefore?: number; balAfter?: number; source: string; priceVersion: number; verified: false }
export const norm = (s: string) => s.normalize('NFKC').toLocaleLowerCase('tr').trim();

export class ProfileCfg {
  names?: import('./clubNames').ClubNames;
  constructor(private store: Store, private now: () => number = Date.now) {}
  async prices(): Promise<ProfilePrices> { return { ...DEFAULT_PRICES, ...(((await this.store.kvGet('pf:prices')) ?? {}) as Partial<ProfilePrices>) }; }
  async setPrices(p: Partial<ProfilePrices>, actor: string, reason: string): Promise<{ ok: true; prices: ProfilePrices } | { ok: false; err: string }> {
    if (!reason || reason.trim().length < 3) return { ok: false, err: 'reason_required' };
    const out = await this.store.kvUpdate<ProfilePrices>('pf:prices', (cur) => { const c = { ...DEFAULT_PRICES, ...(cur || {}) }; const n = { ...c };
      for (const k of ['managerName', 'avatar', 'clubName', 'teamLogo'] as const) if (p[k] !== undefined) { const v = Number(p[k]); if (!Number.isInteger(v) || v < 0 || v > MAX_PRICE) throw new Error('bad_price'); n[k] = v; }
      for (const k of ['firstAvatarFree', 'firstLogoFree'] as const) if (typeof p[k] === 'boolean') n[k] = p[k] as boolean;
      if (JSON.stringify({ ...n, version: 0, updatedAt: 0 }) === JSON.stringify({ ...c, version: 0, updatedAt: 0 })) return cur ?? c; n.version = c.version + 1; n.updatedAt = this.now(); return n; }).catch((e: Error) => e);
    if (out instanceof Error) return { ok: false, err: out.message === 'bad_price' ? 'bad_price' : 'internal' };
    const at = this.now(); await this.store.kvPut(`pf:aud:${String(at).padStart(15, '0')}:${Math.random().toString(36).slice(2, 6)}`, { at, actor, reason: reason.trim(), prices: out }); return { ok: true, prices: out as ProfilePrices };
  }
  async audit(n = 100) { return (await this.store.kvList('pf:aud:')).map((r) => r.value).sort((a: any, b: any) => b.at - a.at).slice(0, n); }
  async log(n = 200): Promise<PLog[]> { return (await this.store.kvList('pf:log:')).map((r) => r.value as PLog).sort((a, b) => b.at - a.at).slice(0, n); }
  async history(uid: number): Promise<PLog[]> { return ((await this.store.kvGet(`pf:hist:${uid}`)) as PLog[] | undefined) ?? []; }
  /** Ad uygunluğu (yalnız doğrulama, yazmaz). */
  async checkName(uid: number, kind: 'managerName' | 'clubName', raw: string): Promise<{ ok: true; value: string } | { ok: false; err: string }> {
    const v = String(raw ?? '').normalize('NFKC').trim().replace(/\s+/g, ' '); if (kind === 'managerName' ? !NAME_RE.test(v) : !CLUB_RE.test(v)) return { ok: false, err: 'bad_format' };
    const sc = screen(v); if (!sc.ok) return { ok: false, err: 'banned_word' };
    if (kind === 'clubName' && this.names) { const c = await this.names.check(uid, v, false); if (c.state === 'invalid') return { ok: false, err: c.reason === 'banned_word' ? 'banned_word' : 'bad_format' }; if (c.state === 'taken') return { ok: false, err: 'club_name_taken' }; return { ok: true, value: c.value }; }
    if (kind === 'managerName') { const u = await this.store.byName(v); if (u && u.id !== uid) return { ok: false, err: 'username_taken' }; }
    return { ok: true, value: v };
  }
  /** Ücretli değişikliği işler. Aynı opId iki kez işlenmez (aynı sonuç döner). Başarısızlık hiçbir şeyi değiştirmez. */
  async change(uid: number, b: { kind: PKind; to: string; from?: string; opId: string; priceVersion: number; first?: boolean; balBefore?: number; source?: string }): Promise<{ ok: true; price: number; free: boolean; id: string; replay?: boolean; value: string } | { ok: false; err: string; prices?: ProfilePrices }> {
    if (!b.opId || typeof b.opId !== 'string' || b.opId.length > 80) return { ok: false, err: 'bad_input' }; if (!['managerName', 'avatar', 'clubName', 'teamLogo'].includes(b.kind)) return { ok: false, err: 'bad_kind' };
    const key = `pf:op:${uid}:${b.opId}`; const prev = (await this.store.kvGet(key)) as any; if (prev) return { ...prev, replay: true };
    const pr = await this.prices(); if (Number(b.priceVersion) !== pr.version) return { ok: false, err: 'price_changed', prices: pr };
    let to = String(b.to ?? '').trim(); if (!to || to.length > 40) return { ok: false, err: 'bad_input' }; if (b.from !== undefined && String(b.from) === to) return { ok: false, err: 'same_value' };
    if (b.kind === 'managerName' || b.kind === 'clubName') { const c = await this.checkName(uid, b.kind, to); if (!c.ok) return c; to = c.value; } else if (!/^[A-Za-z0-9_-]{1,40}$/.test(to)) return { ok: false, err: 'bad_input' }; else if (b.kind === 'teamLogo' && !isTeamLogoId(to)) return { ok: false, err: 'bad_logo' };
    if (b.kind === 'clubName' && this.names) { const cl = await this.names.claim(uid, to, { source: 'profile' }); if (!cl.ok) return { ok: false, err: cl.err === 'taken' ? 'club_name_taken' : 'bad_format' }; to = cl.value; }
    const free = !!b.first && ((b.kind === 'avatar' && pr.firstAvatarFree) || (b.kind === 'teamLogo' && pr.firstLogoFree)); const price = free ? 0 : pr[b.kind];
    if (b.kind === 'managerName') { const r = await this.store.rename(uid, to); if (r !== true) return { ok: false, err: r === 'taken' ? 'username_taken' : 'not_found' }; }
    const at = this.now(); const id = `PC-${at.toString(36)}-${Math.random().toString(36).slice(2, 6)}`; const res = { ok: true as const, price, free, id, value: to };
    if (!(await this.store.kvPutIfAbsent(key, res))) return { ...((await this.store.kvGet(key)) as any), replay: true };
    const bal = typeof b.balBefore === 'number' && Number.isFinite(b.balBefore) ? Math.round(b.balBefore) : undefined;
    const e: PLog = { id, at, uid, kind: b.kind, from: String(b.from ?? ''), to, price, free, balBefore: bal, balAfter: bal === undefined ? undefined : bal - price, source: String(b.source || 'app').slice(0, 20), priceVersion: pr.version, verified: false };
    await this.store.kvPut(`pf:log:${String(at).padStart(15, '0')}:${id}`, e); await this.store.kvUpdate<PLog[]>(`pf:hist:${uid}`, (c) => [e, ...(c || [])].slice(0, 100)); return res;
  }
}
