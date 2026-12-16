// Aşama 86: benzersiz takım adı. Kayıt sunucudadır (kv `cname:k:<anahtar>` → sahip); talep kvPutIfAbsent ile atomiktir,
// eş zamanlı iki istekten yalnız ilki alır. Mevcut aynı isimli kayıtlar zorla değiştirilmez (backfill: ilk kayıt sahibi alır, diğerleri "çakışma" listesine yazılır).
import type { Store } from './store';
import { screen } from './chatSafety';

export interface CnCfg { min: number; max: number; banned: string[]; reserved: string[]; version: number }
export const CN_DEFAULTS: CnCfg = { min: 3, max: 24, banned: [], reserved: ['admin', 'moderator', 'moderatör', 'kurucu', 'yönetici', 'yonetici', 'destek ekibi', 'destek', 'support', 'founder', 'yetkili', 'resmi', 'moderatörü', 'moderatoru', 'moderator'], version: 1 };
const INVIS = /[\u0000-\u001f\u007f-\u009f­͏؜ᅟᅠ឴឵᠋-᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ]/g;
export const clean = (raw: unknown) => String(raw ?? '').normalize('NFKC').replace(INVIS, '').replace(/\s+/g, ' ').trim();
/** Karşılaştırma anahtarı: büyük/küçük harf (Türkçe İ/ı dahil), boşluk ve Unicode farkları yok sayılır. */
export const keyOf = (v: string) => clean(v).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/\s+/g, ' ');
export type CnState = { state: 'ok'; value: string } | { state: 'taken'; value: string; suggestions: string[] } | { state: 'invalid'; reason: string; value: string };
export class ClubNames {
  audit: (e: any) => void = () => undefined; simNames: () => Promise<string[]> = async () => [];
  constructor(private store: Store, private now: () => number = Date.now) {}
  async cfg(): Promise<CnCfg> { return { ...CN_DEFAULTS, ...(((await this.store.kvGet('cname:cfg')) as Partial<CnCfg>) || {}) }; }
  async setCfg(p: Partial<CnCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: CnCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n = { ...b };
    if (p.min !== undefined) { if (!Number.isInteger(p.min) || p.min < 2 || p.min > 20) return { ok: false, err: 'invalid:min' }; n.min = p.min; }
    if (p.max !== undefined) { if (!Number.isInteger(p.max) || p.max < 6 || p.max > 40) return { ok: false, err: 'invalid:max' }; n.max = p.max; }
    if (n.min > n.max) return { ok: false, err: 'invalid:range' };
    for (const k of ['banned', 'reserved'] as const) if (p[k] !== undefined) { if (!Array.isArray(p[k]) || p[k]!.length > 500) return { ok: false, err: `invalid:${k}` }; n[k] = [...new Set(p[k]!.map((x) => keyOf(String(x))).filter(Boolean))]; }
    n.version = b.version + 1; await this.store.kvPut('cname:cfg', n); this.audit({ method: 'GAME', path: 'clubname.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  /** Yalnız biçim/yasak kuralları (veritabanına bakmaz). */
  async validate(raw: unknown): Promise<{ ok: true; value: string } | { ok: false; reason: string; value: string }> {
    const c = await this.cfg(); const v = clean(raw); const n = [...v].length; const orig = String(raw ?? '');
    if (INVIS.test(orig.normalize('NFKC').replace(/\s+/g, ' ').trim()) || /[​-‏⁠﻿]/.test(orig)) return { ok: false, reason: 'invisible', value: v };
    if (n < c.min || n > c.max) return { ok: false, reason: 'length', value: v };
    if (!/^[\p{L}\p{N} .'\-]+$/u.test(v)) return { ok: false, reason: 'chars', value: v };
    const k = keyOf(v); if (c.reserved.some((w) => k === w || k.split(' ').includes(w))) return { ok: false, reason: 'impersonation', value: v };
    if (!screen(v).ok || c.banned.some((w) => w && k.includes(w))) return { ok: false, reason: 'banned_word', value: v };
    return { ok: true, value: v };
  }
  async ownerOf(name: string): Promise<{ uid: number; name: string; at: number } | undefined> { return (await this.store.kvGet(`cname:k:${keyOf(name)}`)) as any; }
  private async free(uid: number, name: string) { const o = await this.ownerOf(name); if (o) return o.uid === uid; const k = keyOf(name); return !(await this.simNames()).some((s) => keyOf(s) === k); }
  async check(uid: number, raw: unknown, withSuggestions = true): Promise<CnState> {
    const v = await this.validate(raw); if (!v.ok) return { state: 'invalid', reason: v.reason, value: v.value };
    if (await this.free(uid, v.value)) return { state: 'ok', value: v.value };
    return { state: 'taken', value: v.value, suggestions: withSuggestions ? await this.suggest(uid, v.value) : [] };
  }
  async suggest(uid: number, base: string): Promise<string[]> {
    const c = await this.cfg(); const out: string[] = []; const cand = [`${base} FK`, `${base} SK`, `${base} 2`, `${base} United`, `${base} 1905`, `${base} Spor`, `${base} 3`, `${base} City`];
    for (const x of cand) { if (out.length >= 4) break; const t = x.length > c.max ? `${base.slice(0, Math.max(c.min, c.max - (x.length - base.length)))}${x.slice(base.length)}`.trim() : x; if ((await this.validate(t)).ok && (await this.free(uid, t)) && !out.includes(t)) out.push(t); }
    return out;
  }
  /** Atomik talep: yalnız ilk başarılı işlem alır. Önceki adı serbest bırakır. */
  async claim(uid: number, raw: unknown, ctx: { source?: string; actor?: string; reason?: string } = {}): Promise<{ ok: true; value: string; changed: boolean } | { ok: false; err: 'invalid' | 'taken'; reason?: string }> {
    const v = await this.validate(raw); if (!v.ok) return { ok: false, err: 'invalid', reason: v.reason }; const k = keyOf(v.value);
    if ((await this.simNames()).some((s) => keyOf(s) === k)) return { ok: false, err: 'taken' };
    const first = await this.store.kvPutIfAbsent(`cname:k:${k}`, { uid, name: v.value, at: this.now() });
    if (!first) { const o = await this.ownerOf(v.value); if (!o || o.uid !== uid) return { ok: false, err: 'taken' }; await this.store.kvPut(`cname:k:${k}`, { ...o, name: v.value }); }
    const prev = (await this.store.kvGet(`cname:u:${uid}`)) as { key: string; name: string } | undefined;
    await this.store.kvPut(`cname:u:${uid}`, { key: k, name: v.value });
    if (prev && prev.key !== k) { const po = (await this.store.kvGet(`cname:k:${prev.key}`)) as any; if (po?.uid === uid) await this.store.kvDel(`cname:k:${prev.key}`); }
    const changed = !prev || prev.name !== v.value; if (changed) { await this.store.kvUpdate<any[]>(`cname:h:${uid}`, (c) => [{ at: this.now(), from: prev?.name || '', to: v.value, by: ctx.actor || `player:${uid}`, source: ctx.source || 'app', reason: ctx.reason || '' }, ...(c || [])].slice(0, 50)); this.audit({ method: 'GAME', path: 'clubname.change', admin: ctx.actor || `player:${uid}`, target: uid, before: { name: prev?.name || '' }, after: { name: v.value }, reason: ctx.reason || ctx.source || 'oyuncu değişikliği', status: 200 }); }
    return { ok: true, value: v.value, changed };
  }
  async history(uid: number) { return ((await this.store.kvGet(`cname:h:${uid}`)) as any[] | undefined) || []; }
  /** Mevcut kayıtlardan (profil eşitlemesi) kayıt defterini doldurur; adları DEĞİŞTİRMEZ, ücret almaz. */
  async backfill(): Promise<{ owned: number; dup: number }> {
    const us = (await this.store.listUsers()).sort((a, b) => a.createdAt - b.createdAt); let owned = 0, dup = 0;
    for (const u of us) { const c = await this.store.clubOf(u.id); const p = (await this.store.kvGet(`prof:${u.id}`)) as { club?: string } | undefined; const nm = (p?.club || c?.name || '').trim(); if (!nm) continue; const r = await this.adopt(u.id, nm); if (r === 'owned') owned++; else if (r === 'dup') dup++; }
    return { owned, dup };
  }
  /** Oyuncu kendi adını bildirir (eşitleme): kayıt yoksa alır; çakışırsa isim DEĞİŞTİRİLMEZ, çakışma listesine yazılır. */
  async adopt(uid: number, raw: unknown): Promise<'owned' | 'dup' | 'skip'> {
    const v = clean(raw); if (!v) return 'skip'; const k = keyOf(v); const o = await this.ownerOf(v); if (o) { if (o.uid === uid) return 'owned'; await this.store.kvPut(`cname:dup:${uid}`, { uid, name: v, ownerUid: o.uid, at: this.now() }); return 'dup'; }
    const first = await this.store.kvPutIfAbsent(`cname:k:${k}`, { uid, name: v, at: this.now() }); if (!first) { await this.store.kvPut(`cname:dup:${uid}`, { uid, name: v, ownerUid: (await this.ownerOf(v))?.uid || 0, at: this.now() }); return 'dup'; }
    await this.store.kvPut(`cname:u:${uid}`, { key: k, name: v }); return 'owned';
  }
  async dups() { return (await this.store.kvList('cname:dup:')).map((r) => r.value); }
  async search(q: string, limit = 50) { const k = keyOf(q); const all = (await this.store.kvList('cname:k:')).map((r) => r.value as any); return all.filter((x) => !k || keyOf(x.name).includes(k)).sort((a, b) => a.name.localeCompare(b.name, 'tr')).slice(0, limit); }
}
