// V4.3.154 — Reklam kaldırma (yalnız ZORUNLU geçiş reklamı) + geçiş reklamı ayarları.
// Hak SUNUCUDA hesaba bağlıdır; süre sunucu saatiyle hesaplanır (telefon saati etkisiz). Satın alma Google Play ile doğrulanır; aynı jeton bir kez uygulanır.
// Ödüllü reklamlar ve onların ödülleri bu pakette DEĞİŞMEZ (yalnız geçiş reklamı devre dışı kalır).
import type { Store } from './store';
import { verdictIssue, type PlayVerifier, type PlayVerdict, type SecFn } from './shop';

type Err = { error: string };
export const DAY = 86_400_000;
/** Play Console'da oluşturulacak ürün kimlikleri. 30/90 gün: TÜKETİLEBİLİR tek seferlik ürün (yeniden alınabilsin, abonelik YOK). Kalıcı: tüketilmez (yalnız onaylanır). */
export const ADFREE_SKUS = { adfree_30d: { days: 30, permanent: false }, adfree_90d: { days: 90, permanent: false }, adfree_permanent: { days: 0, permanent: true } } as const;
export type AdFreeSku = keyof typeof ADFREE_SKUS;
export const isSku = (s: string): s is AdFreeSku => Object.prototype.hasOwnProperty.call(ADFREE_SKUS, s);
export interface AdFreeCfg { v: number; enabled: boolean; startLevel: number; every: number; unitId: string; sale: Record<AdFreeSku, boolean> }
export const DEFAULT_CFG: AdFreeCfg = { v: 1, enabled: true, startLevel: 6, every: 7, unitId: '', sale: { adfree_30d: true, adfree_90d: true, adfree_permanent: true } };
export interface Rec { id: string; kind: 'play' | 'admin'; sku: string; token?: string; orderId?: string; days: number; permanent: boolean; t: number; state: 'granted' | 'refunded' | 'revoked'; ack: boolean; consumed: boolean; by?: string; reason?: string; endedAt?: number }
export interface Ent { active: boolean; permanent: boolean; until: number; remainingMs: number; sources: number }
type Audit = (e: Record<string, any>) => Promise<void>;
const UNIT_RE = /^ca-app-pub-\d{10,20}\/\d{6,15}$/;

export class AdFreeService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now, private verifier?: PlayVerifier, public audit: Audit = async () => {}) {}
  sec?: SecFn; testOk?: (uid: number) => Promise<boolean>;
  private async log(uid: number, o: { sku: string; token: string; orderId?: string }, code: string, reason: string, risk: 'medium' | 'high', play: string) { await this.sec?.({ uid, kind: 'fake_purchase', op: 'Reklam kaldırma satın alma', product: o.sku, tx: String(o.orderId || '').slice(0, 60) || undefined, dk: `${code}:${o.token.slice(-24)}`, src: 'Google Play', reason, risk, result: 'blocked', play, token: `${o.token.slice(0, 4)}…${o.token.slice(-4)}` }); }
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('adfree', f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  billingReady() { return !!this.verifier; }
  // ---- ayarlar
  async cfg(): Promise<AdFreeCfg> { const c = ((await this.store.kvGet('adfree:cfg')) || {}) as Partial<AdFreeCfg>; return { ...DEFAULT_CFG, ...c, sale: { ...DEFAULT_CFG.sale, ...(c.sale || {}) } }; }
  async setCfg(p: any, admin: string, reason: string): Promise<{ ok: true; cfg: AdFreeCfg } | Err> {
    if (!p || typeof p !== 'object') return { error: 'invalid' }; if (String(reason || '').trim().length < 3) return { error: 'reason_required' };
    const cur = await this.cfg(); const n: AdFreeCfg = { ...cur, sale: { ...cur.sale } };
    if (p.enabled !== undefined) { if (typeof p.enabled !== 'boolean') return { error: 'invalid' }; n.enabled = p.enabled; }
    if (p.startLevel !== undefined) { if (!Number.isInteger(p.startLevel) || p.startLevel < 1 || p.startLevel > 200) return { error: 'start_level_invalid' }; n.startLevel = p.startLevel; }
    if (p.every !== undefined) { if (!Number.isInteger(p.every) || p.every < 1 || p.every > 100) return { error: 'every_invalid' }; n.every = p.every; }
    if (p.unitId !== undefined) { const u = String(p.unitId).trim(); if (u !== '' && !UNIT_RE.test(u)) return { error: 'unit_invalid' }; n.unitId = u; }
    if (p.sale !== undefined) { if (!p.sale || typeof p.sale !== 'object') return { error: 'invalid' }; for (const k of Object.keys(p.sale)) { if (!isSku(k) || typeof p.sale[k] !== 'boolean') return { error: 'invalid' }; n.sale[k] = p.sale[k]; } }
    n.v = cur.v + 1; await this.store.kvPut('adfree:cfg', n); await this.audit({ admin, method: 'PUT', path: '/admin/adfree/cfg', status: 200, before: cur, after: n, reason }); return { ok: true, cfg: n };
  }
  /** İstemciye açık ayar (gizli veri yok). */
  /** V4.3.243: reklam arasında geçiş reklamı birimi gönderilmez → istemci reklam istemez; ayar (enabled) değişmez, ara bitince kendiliğinden sürer. */
  paused?: () => Promise<boolean>;
  async publicCfg() { const c = { ...(await this.cfg()) }; const adsPaused = !!(await this.paused?.()); if (adsPaused) c.unitId = ''; return { enabled: c.enabled, startLevel: c.startLevel, every: c.every, unitId: c.unitId, sale: c.sale, billing: this.billingReady(), serverNow: this.now(), ...(adsPaused ? { adsPaused } : {}), skus: Object.entries(ADFREE_SKUS).map(([sku, d]) => ({ sku, days: d.days, permanent: d.permanent })) }; }
  // ---- hak hesaplama: kayıtlardan TÜRETİLİR (iade/iptal tek kaydı düşürünce süre doğru yeniden hesaplanır)
  private async recs(uid: number): Promise<Rec[]> { return ((await this.store.kvGet(`adfree:u:${uid}`)) || []) as Rec[]; }
  static entOf(list: Rec[], now: number): Ent {
    const ok = list.filter((r) => r.state === 'granted'); const permanent = ok.some((r) => r.permanent); let cur = 0;
    for (const r of ok.filter((x) => !x.permanent).sort((a, b) => a.t - b.t)) cur = Math.max(r.t, cur) + r.days * DAY; // yeni süre mevcut bitişin ÜSTÜNE eklenir
    const until = permanent ? 0 : cur; const active = permanent || until > now; return { active, permanent, until, remainingMs: permanent ? 0 : Math.max(0, until - now), sources: ok.length };
  }
  async ent(uid: number): Promise<Ent> { return AdFreeService.entOf(await this.recs(uid), this.now()); }
  async me(uid: number) { const list = await this.recs(uid); const e = AdFreeService.entOf(list, this.now()); return { ok: true as const, ent: e, serverNow: this.now(), history: list.slice(-20).reverse().map((r) => ({ id: r.id, sku: r.sku, t: r.t, state: r.state, kind: r.kind, days: r.days, permanent: r.permanent })) }; }
  private async put(uid: number, list: Rec[]) { await this.store.kvPut(`adfree:u:${uid}`, list.slice(-200)); }
  // ---- satın alma doğrulama
  /** Satın alma: Play doğrular → kayıt (jeton tek sahipli, tek kullanımlık) → onay/tüketim. Başarı yalnız bu yanıttan sonra bildirilir. */
  async verify(uid: number, o: { sku: string; token: string; orderId?: string }): Promise<{ ok: true; ent: Ent; replay?: boolean } | Err> {
    if (!this.verifier) return { error: 'billing_not_configured' }; if (!isSku(o.sku)) return { error: 'unknown_sku' };
    return this.lock(async () => {
      const key = `adfree:pur:${o.token}`; const own = (await this.store.kvGet(key)) as { uid: number } | undefined; const list = await this.recs(uid);
      if (own) { if (own.uid !== uid) { await this.log(uid, o, 'other', `Ödeme belirteci başka hesapta kullanılmış (#${own.uid})`, 'high', 'Kayıtlı satın alma'); return { error: 'token_owned_by_other' }; } await this.finish(uid, list, o.token); return { ok: true as const, ent: AdFreeService.entOf(await this.recs(uid), this.now()), replay: true }; } // aynı satın alma ikinci kez UYGULANMAZ
      const cur = AdFreeService.entOf(list, this.now()); if (cur.permanent) return { error: 'already_permanent' }; // kalıcı sahibine yeni paket uygulanmaz (onaylanmaz: Play kendiliğinden iade eder)
      let v: PlayVerdict; try { v = await this.verifier!.verify(o.sku, o.token); } catch { return { error: 'billing_retry' }; } // geçici hata: hak VERİLMEZ, istemci tekrar dener
      if (v.state === 'pending') return { error: 'pending' }; if (!v.valid || v.state !== 'purchased') { await this.log(uid, o, 'invalid', 'Google Play bu ödeme kaydını doğrulamadı (sahte, iptal veya iade)', 'high', 'Geçersiz / iptal'); return { error: 'invalid_purchase' }; }
      const bad = await verdictIssue(v, uid, o.sku, this.testOk); if (bad) { await this.log(uid, { ...o, orderId: v.orderId || o.orderId }, bad.code, bad.why, bad.risk, 'Satın alındı'); return { error: bad.code === 'account_mismatch' ? 'token_owned_by_other' : 'invalid_purchase' }; }
      const d = ADFREE_SKUS[o.sku as AdFreeSku]; const rec: Rec = { id: `p:${o.token.slice(0, 24)}`, kind: 'play', sku: o.sku, token: o.token, orderId: String(o.orderId || '').slice(0, 80), days: d.days, permanent: d.permanent, t: this.now(), state: 'granted', ack: false, consumed: false };
      await this.store.kvPut(key, { uid }); list.push(rec); await this.put(uid, list); await this.finish(uid, list, o.token);
      return { ok: true as const, ent: AdFreeService.entOf(await this.recs(uid), this.now()) };
    });
  }
  /** Play'e onay (3 gün içinde şart) ve süreli ürünlerde tüketim (yeniden alınabilsin). Başarısızsa kayıt korunur; geri yükleme tekrar dener. */
  private async finish(uid: number, list: Rec[], token: string) {
    const r = list.find((x) => x.token === token); if (!r || r.state !== 'granted' || !this.verifier) return;
    try { if (!r.ack) { await this.verifier.acknowledge(token, r.sku); r.ack = true; } if (!r.permanent && !r.consumed) { await this.verifier.consume(token, r.sku); r.consumed = true; } } catch { /* sonra tekrar */ }
    await this.put(uid, list);
  }
  /** Geri yükleme: istemci cihazdaki (tüketilmemiş) alımları gönderir; sunucu hesabın haklarını döndürür. Hak zaten hesapta olduğundan yeniden kurulumda/başka cihazda da korunur. */
  async restore(uid: number, items: { sku: string; token: string; orderId?: string }[]): Promise<{ ok: true; ent: Ent; applied: number; errors: string[] }> {
    let applied = 0; const errors: string[] = [];
    for (const it of items.slice(0, 10)) { if (!it || !isSku(String(it.sku)) || typeof it.token !== 'string') continue; const r: any = await this.verify(uid, it); if (r.ok && !r.replay) applied++; else if (r.error && r.error !== 'already_permanent') errors.push(r.error); }
    await this.retryAcks(uid); return { ok: true, ent: await this.ent(uid), applied, errors };
  }
  private async retryAcks(uid: number) { await this.lock(async () => { const l = await this.recs(uid); for (const r of l) if (r.kind === 'play' && r.state === 'granted' && r.token && (!r.ack || (!r.permanent && !r.consumed))) await this.finish(uid, l, r.token); }); }
  // ---- yönetim
  async userView(uid: number) { const l = await this.recs(uid); const e = AdFreeService.entOf(l, this.now()); return { uid, ent: e, records: l.slice().reverse().map((r) => ({ ...r, token: r.token ? `${r.token.slice(0, 6)}…${r.token.slice(-4)}` : undefined, tokenFull: undefined })) }; }
  async recent(limit = 100) {
    const rows = (await this.store.kvList('adfree:u:')) as { key?: string; value: Rec[] }[]; const out: any[] = [];
    for (const r of rows) { const uid = Number(String(r.key || '').split(':').pop()); for (const x of r.value || []) out.push({ uid: uid || undefined, id: x.id, kind: x.kind, sku: x.sku, t: x.t, state: x.state, days: x.days, permanent: x.permanent, by: x.by, reason: x.reason, endedAt: x.endedAt, token: x.token ? `${x.token.slice(0, 6)}…${x.token.slice(-4)}` : undefined }); }
    return out.sort((a, b) => b.t - a.t).slice(0, limit);
  }
  async stats() { const all = await this.recent(5000); const active = new Set<number>(); const by: Record<string, number> = {}; for (const x of all) by[x.sku] = (by[x.sku] || 0) + (x.state === 'granted' ? 1 : 0); for (const uid of new Set(all.map((x) => x.uid))) { if (uid && (await this.ent(uid)).active) active.add(uid); } return { totalRecords: all.length, activeUsers: active.size, bySku: by, refunded: all.filter((x) => x.state === 'refunded').length }; }
  /** Yönetici: test hesabına/oyuncuya hak (kayıt 'admin' türündedir, geri alınabilir). */
  async adminGrant(uid: number, o: { days?: number; permanent?: boolean }, admin: string, reason: string): Promise<{ ok: true; ent: Ent } | Err> {
    if (String(reason || '').trim().length < 3) return { error: 'reason_required' }; if (!Number.isInteger(uid) || uid <= 0) return { error: 'invalid' }; const permanent = o.permanent === true; const days = permanent ? 0 : Number(o.days);
    if (!permanent && (!Number.isInteger(days) || days < 1 || days > 3650)) return { error: 'days_invalid' };
    return this.lock(async () => { const l = await this.recs(uid); const before = AdFreeService.entOf(l, this.now()); l.push({ id: `a:${this.now()}:${l.length}`, kind: 'admin', sku: permanent ? 'admin_permanent' : `admin_${days}d`, days, permanent, t: this.now(), state: 'granted', ack: true, consumed: true, by: admin, reason: String(reason).slice(0, 200) }); await this.put(uid, l); const after = AdFreeService.entOf(l, this.now());
      await this.audit({ admin, method: 'POST', path: `/admin/adfree/grant/${uid}`, status: 200, target: String(uid), before, after, reason }); return { ok: true as const, ent: after }; });
  }
  /** Yönetici: bir kaydı (admin hakkı veya iade/iptal edilen Play satın alması) kaldırır. */
  async adminEnd(uid: number, id: string, state: 'refunded' | 'revoked', admin: string, reason: string): Promise<{ ok: true; ent: Ent } | Err> {
    if (String(reason || '').trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const l = await this.recs(uid); const r = l.find((x) => x.id === id); if (!r) return { error: 'unknown_record' }; if (r.state !== 'granted') return { ok: true as const, ent: AdFreeService.entOf(l, this.now()) }; const before = AdFreeService.entOf(l, this.now());
      r.state = r.kind === 'admin' ? 'revoked' : state; r.endedAt = this.now(); await this.put(uid, l); const after = AdFreeService.entOf(l, this.now()); await this.audit({ admin, method: 'POST', path: `/admin/adfree/end/${uid}`, status: 200, target: String(uid), before, after, reason, record: id }); return { ok: true as const, ent: after }; });
  }
  /** Play iadesi/iptali: jeton ile bulunur ve hak kaldırılır (tek kez). */
  async refundToken(token: string, admin: string, reason: string): Promise<{ ok: true; ent: Ent } | Err> { const own = (await this.store.kvGet(`adfree:pur:${token}`)) as { uid: number } | undefined; if (!own) return { error: 'unknown_purchase' }; const r = (await this.recs(own.uid)).find((x) => x.token === token); if (!r) return { error: 'unknown_purchase' }; return this.adminEnd(own.uid, r.id, 'refunded', admin, reason); }
  /** Oyuncunun Play kayıtlarını yeniden doğrular: Play artık 'satın alınmış' demiyorsa (iade/iptal) hak kaldırılır. Play'in bildirim (RTDN) akışı DEĞİLDİR; yönetimden elle/periyodik tetiklenir. */
  async reconcile(uid: number, admin: string): Promise<{ ok: true; checked: number; ended: number; ent: Ent } | Err> {
    // Play, tüketilmiş eski jetonlar için 404/410 dönebilir: yanlışlıkla hak kaldırmamak için yalnız kalıcı veya yakın tarihli kayıtlar denetlenir.
    if (!this.verifier) return { error: 'billing_not_configured' }; const l = await this.recs(uid); let checked = 0, ended = 0;
    for (const r of l.filter((x) => x.kind === 'play' && x.state === 'granted' && x.token && (x.permanent || this.now() - x.t < 55 * DAY))) { try { const v = await this.verifier.verify(r.sku, r.token!); checked++; if (!v.valid && (v.state === 'canceled' || v.state === 'refunded')) { const e: any = await this.adminEnd(uid, r.id, 'refunded', admin, 'Play: iade/iptal (otomatik kontrol)'); if (e.ok) ended++; } } catch { /* geçici hata: dokunma */ } }
    return { ok: true, checked, ended, ent: await this.ent(uid) };
  }
}
