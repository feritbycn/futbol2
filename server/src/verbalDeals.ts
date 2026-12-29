// V4.0.7 Aşama 20/21/22 — Kapalı transfer döneminde SÖZLÜ ÖN ANLAŞMA + yeni risk sistemi (sunucu otoritesi).
// Kurallar (Aşama 21, eski %10/%50/%10→%5→%2 kurallarının yerine geçer):
//  • Başlangıç riski her benzersiz anlaşma (oyuncu+futbolcu+dönem) için 5..15 arası EŞİT olasılıklı TAMSAYI; bir kez çekilir ve kalıcı saklanır (yenileme/iptal-yeniden açma ile değişmez).
//  • Her yeni, geçerli, anlamlı daha avantajlı GERÇEK rakip teklif riski +5 yüzde puan artırır ve 1 tek kullanımlık reklam hakkı açar.
//  • Doğrulanmış her ödüllü reklam riski −5 yüzde puan düşürür; taban %5, tavan %50; en düşük riskte reklam devre dışıdır (hak harcanmaz).
//  • Değerlendirme penceresi dolunca sunucu TEK SEFER rastgele karar verir: p(başka kulüp) = risk/100. Karar değişmez olay olarak kaydedilir; yeni gerçek olay olmadıkça tekrar çekilmez.
//  • Sahte rakip yok: rakip yalnız gerçek, farklı bir oyuncu hesabından (çağıran doğrular) gelir.
import type { Store } from './store';
import { randomInt, randomUUID } from 'node:crypto';

export interface VdCfg { v: number; enabled: boolean; startMin: number; startMax: number; rivalStep: number; adStep: number; floor: number; cap: number; rightsPerRival: number; dailyAdLimit: number; evalWindowMin: number; minRaisePct: number; maxActive: number; reserve: boolean; adsEnabled: boolean }
export const VD_DEFAULTS: VdCfg = { v: 1, enabled: true, startMin: 5, startMax: 15, rivalStep: 5, adStep: 5, floor: 5, cap: 50, rightsPerRival: 1, dailyAdLimit: 20, evalWindowMin: 10, minRaisePct: 5, maxActive: 5, reserve: false, adsEnabled: true };
const n = (v: any, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x * 100) / 100)) : d; };
export function mergeVd(base: VdCfg, o: any): { ok: true; cfg: VdCfg } | { ok: false; err: string } {
  const x = o || {}; const c: VdCfg = { ...base }; const b = (k: 'enabled' | 'reserve' | 'adsEnabled') => { if (typeof x[k] === 'boolean') c[k] = x[k]; }; b('enabled'); b('reserve'); b('adsEnabled');
  c.startMin = Math.round(n(x.startMin, 0, 100, base.startMin)); c.startMax = Math.round(n(x.startMax, 0, 100, base.startMax)); c.rivalStep = Math.round(n(x.rivalStep, 0, 50, base.rivalStep)); c.adStep = Math.round(n(x.adStep, 0, 50, base.adStep));
  c.floor = Math.round(n(x.floor, 0, 100, base.floor)); c.cap = Math.round(n(x.cap, 1, 100, base.cap)); c.rightsPerRival = Math.round(n(x.rightsPerRival, 0, 5, base.rightsPerRival)); c.dailyAdLimit = Math.round(n(x.dailyAdLimit, 0, 200, base.dailyAdLimit));
  c.evalWindowMin = n(x.evalWindowMin, 1, 1440, base.evalWindowMin); c.minRaisePct = n(x.minRaisePct, 0, 100, base.minRaisePct); c.maxActive = Math.round(n(x.maxActive, 1, 50, base.maxActive));
  if (c.startMin > c.startMax) return { ok: false, err: 'start_range' }; if (c.floor > c.cap) return { ok: false, err: 'floor_cap' }; if (c.startMin < c.floor || c.startMax > c.cap) return { ok: false, err: 'start_outside_bounds' };
  return { ok: true, cfg: c };
}
export interface Offer { fee: number; salary: number; seasons: number; signing: number }
export const offerScore = (o: Offer) => o.fee + o.salary * 52 * o.seasons * 0.5 + o.signing;
export type VdState = 'verbal' | 'rival' | 'ready' | 'chosen_other' | 'completed' | 'cancelled' | 'expired';
export interface Rival { id: string; uid: number; club: string; offer: Offer; at: number; status: 'live' | 'withdrawn' | 'lost' | 'won' }
export interface Decision { at: number; risk: number; stayProb: number; roll: number; outcome: 'stay' | 'other'; rivalId: string; rulesV: number }
export interface Deal { id: string; uid: number; playerId: string; playerName: string; fromClub: string; periodId: string; state: VdState; offer: Offer; initialRisk: number; risk: number; adRights: number; adsUsed: number; rivals: Rival[]; rivalPeak: Record<number, number>; evalEndsAt?: number; decisions: Decision[]; rulesV: number; createdAt: number; updatedAt: number; hist: { at: number; ev: string; note: string }[] }
export interface VdEvent { id: string; uid: number; dealId: string; playerId: string; type: 'rival_offer' | 'risk_up' | 'risk_down' | 'chose_other' | 'stays' | 'window_open' | 'ready' | 'completed' | 'cancelled'; text: string; at: number; read: boolean; link: string }
export type VdErr = 'disabled' | 'window_open' | 'max_active' | 'exists' | 'not_found' | 'forbidden' | 'bad_input' | 'bad_state' | 'self_rival' | 'not_better' | 'no_rights' | 'at_floor' | 'ads_off' | 'unverified' | 'duplicate' | 'daily_limit' | 'closed' | 'no_funds' | 'squad_full' | 'not_ready' | 'window_closed';
const FIN: VdState[] = ['chosen_other', 'completed', 'cancelled', 'expired'];
const okOffer = (o: any): o is Offer => o && [o.fee, o.salary, o.seasons, o.signing].every((v) => Number.isFinite(v) && v >= 0) && o.seasons >= 1 && o.seasons <= 6 && o.fee <= 1e10;

export class VerbalDeals {
  private chain: Promise<unknown> = Promise.resolve();
  onEvent: (e: VdEvent) => void = () => undefined;
  /** rand: [0,1) — testlerde enjekte edilir; varsayılan kriptografik. */
  constructor(private store: Store, private now: () => number = Date.now, private rand: () => number = () => randomInt(0, 1_000_000) / 1_000_000, private pick: (lo: number, hi: number) => number = (lo, hi) => randomInt(lo, hi + 1)) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<VdCfg> { const o = await this.store.kvGet('vd:cfg'); if (!o) return { ...VD_DEFAULTS }; const r = mergeVd(VD_DEFAULTS, o); return r.ok ? { ...r.cfg, v: (o as any).v || 1 } : { ...VD_DEFAULTS }; }
  async setCfg(o: any, actor: string, reason: string): Promise<{ ok: true; cfg: VdCfg; activeDealsKeepRulesV: number } | { ok: false; err: string }> {
    if (!reason || reason.trim().length < 3) return { ok: false, err: 'reason_required' }; const cur = await this.cfg(); const r = mergeVd(cur, o); if (!r.ok) return r;
    const cfg = { ...r.cfg, v: cur.v + 1 }; await this.store.kvPut('vd:cfg', cfg); const h = ((await this.store.kvGet('vd:cfg:hist')) as any[]) || []; await this.store.kvPut('vd:cfg:hist', [{ at: this.now(), by: actor, reason: reason.slice(0, 200), before: cur, after: cfg }, ...h].slice(0, 50));
    await this.store.kvPutIfAbsent(`vd:rules:${cur.v}`, cur); await this.store.kvPut(`vd:rules:${cfg.v}`, cfg); return { ok: true, cfg, activeDealsKeepRulesV: cur.v }; // aktif anlaşmalar kendi kural sürümünü (rulesV) korur
  }
  private async rules(v: number, cur: VdCfg): Promise<VdCfg> { if (v === cur.v) return cur; const o = await this.store.kvGet(`vd:rules:${v}`); return o ? (o as VdCfg) : cur; }
  private dkey = (id: string) => `vd:deal:${id}`;
  async deal(id: string): Promise<Deal | undefined> { return (await this.store.kvGet(this.dkey(id))) as Deal | undefined; }
  private async put(d: Deal, ev?: string, note = '') { d.updatedAt = this.now(); if (ev) d.hist.push({ at: d.updatedAt, ev, note }); await this.store.kvPut(this.dkey(d.id), d); }
  async mine(uid: number): Promise<Deal[]> { return (await this.store.kvList('vd:deal:')).map((x) => x.value as Deal).filter((d) => d.uid === uid).sort((a, b) => b.updatedAt - a.updatedAt); }
  private async emit(d: Deal, type: VdEvent['type'], text: string): Promise<VdEvent> { const e: VdEvent = { id: randomUUID(), uid: d.uid, dealId: d.id, playerId: d.playerId, type, text, at: this.now(), read: false, link: `/deal/${d.id}?p=${encodeURIComponent(d.playerId)}` }; e.link += `&e=${e.id}`; await this.store.kvPut(`vd:ev:${d.uid}:${e.id}`, e); try { this.onEvent(e); } catch { /* bildirim hatası anlaşmayı bozmaz */ } return e; }
  async events(uid: number): Promise<VdEvent[]> { return (await this.store.kvList(`vd:ev:${uid}:`)).map((x) => x.value as VdEvent).sort((a, b) => b.at - a.at); }
  async markRead(uid: number, id: string) { const k = `vd:ev:${uid}:${id}`; const e = (await this.store.kvGet(k)) as VdEvent | undefined; if (e && !e.read) { e.read = true; await this.store.kvPut(k, e); } return !!e; }
  async unread(uid: number) { return (await this.events(uid)).filter((e) => !e.read).length; }

  /** Anlaşma aç: yalnız transfer dönemi KAPALIYKEN. Başlangıç riski benzersiz (oyuncu,futbolcu,dönem) anahtarına bağlı tek sefer çekilir. */
  async open(uid: number, o: { playerId: string; playerName?: string; fromClub: string; periodId: string; offer: Offer; windowOpen: boolean }): Promise<{ ok: true; deal: Deal } | { ok: false; err: VdErr }> {
    return this.lock(async () => {
      const cfg = await this.cfg(); if (!cfg.enabled) return { ok: false, err: 'disabled' }; if (o.windowOpen) return { ok: false, err: 'window_open' }; if (!okOffer(o.offer) || !o.playerId || !o.periodId) return { ok: false, err: 'bad_input' };
      const mine = await this.mine(uid); if (mine.some((d) => d.playerId === o.playerId && d.periodId === o.periodId && !FIN.includes(d.state))) return { ok: false, err: 'exists' };
      if (mine.filter((d) => !FIN.includes(d.state)).length >= cfg.maxActive) return { ok: false, err: 'max_active' };
      const seedKey = `vd:seed:${uid}:${o.playerId}:${o.periodId}`; let seed = (await this.store.kvGet(seedKey)) as { risk: number } | undefined;
      if (!seed) { const risk = this.pick(cfg.startMin, cfg.startMax); if (await this.store.kvPutIfAbsent(seedKey, { risk, at: this.now() })) seed = { risk }; else seed = (await this.store.kvGet(seedKey)) as { risk: number }; }
      const prev = mine.find((d) => d.playerId === o.playerId && d.periodId === o.periodId); // iptal edip yeniden açma: şans ve görüşme geçmişi korunur
      const d: Deal = { id: randomUUID(), uid, playerId: o.playerId, playerName: o.playerName || o.playerId, fromClub: o.fromClub, periodId: o.periodId, state: 'verbal', offer: o.offer, initialRisk: seed.risk, risk: prev ? prev.risk : seed.risk, adRights: prev ? prev.adRights : 0, adsUsed: prev ? prev.adsUsed : 0, rivals: [], rivalPeak: prev ? { ...prev.rivalPeak } : {}, decisions: prev ? [...prev.decisions] : [], rulesV: cfg.v, createdAt: this.now(), updatedAt: this.now(), hist: [] };
      await this.put(d, 'open', `başlangıç riski %${d.initialRisk}`); return { ok: true, deal: d };
    });
  }
  async updateOffer(uid: number, id: string, offer: Offer): Promise<{ ok: true; deal: Deal } | { ok: false; err: VdErr }> {
    return this.lock(async () => { const d = await this.deal(id); if (!d || d.uid !== uid) return { ok: false, err: 'not_found' }; if (FIN.includes(d.state)) return { ok: false, err: 'closed' }; if (!okOffer(offer)) return { ok: false, err: 'bad_input' }; d.offer = offer; await this.put(d, 'update', 'teklif güncellendi (risk değişmez: gizli katsayı yok)'); return { ok: true, deal: d }; });
  }
  async withdraw(uid: number, id: string): Promise<{ ok: true } | { ok: false; err: VdErr }> {
    return this.lock(async () => { const d = await this.deal(id); if (!d || d.uid !== uid) return { ok: false, err: 'not_found' }; if (FIN.includes(d.state)) return { ok: false, err: 'closed' }; d.state = 'cancelled'; d.evalEndsAt = undefined; await this.put(d, 'cancel', 'oyuncu görüşmeden çekildi'); await this.emit(d, 'cancelled', `${d.playerName} görüşmesinden çekildin.`); return { ok: true }; });
  }
  /** Gerçek rakip teklif (farklı gerçek oyuncu hesabı; çağıran hesabın gerçekliğini ve kulübünü doğrular). */
  async rivalOffer(rivalUid: number, club: string, id: string, offer: Offer): Promise<{ ok: true; deal: Deal; counted: boolean } | { ok: false; err: VdErr }> {
    return this.lock(async () => {
      const cfg = await this.cfg(); const d = await this.deal(id); if (!d) return { ok: false, err: 'not_found' }; if (FIN.includes(d.state)) return { ok: false, err: 'closed' }; if (rivalUid === d.uid) return { ok: false, err: 'self_rival' }; if (!okOffer(offer)) return { ok: false, err: 'bad_input' };
      const rules = await this.rules(d.rulesV, cfg); const sc = offerScore(offer); const live = d.rivals.filter((r) => r.status === 'live'); const best = Math.max(offerScore(d.offer), ...live.map((r) => offerScore(r.offer)), ...Object.values(d.rivalPeak)); const need = best * (1 + rules.minRaisePct / 100);
      const mineLive = live.find((r) => r.uid === rivalUid); if (sc < need) { if (mineLive && sc > offerScore(mineLive.offer)) { mineLive.offer = offer; await this.put(d, 'rival_minor', 'küçük güncelleme: risk/hak üretmez'); return { ok: true, deal: d, counted: false }; } return { ok: false, err: 'not_better' }; }
      if (mineLive) mineLive.status = 'withdrawn'; const rv: Rival = { id: randomUUID(), uid: rivalUid, club, offer, at: this.now(), status: 'live' }; d.rivals.push(rv); d.rivalPeak[rivalUid] = Math.max(d.rivalPeak[rivalUid] || 0, sc);
      const before = d.risk; d.risk = Math.min(rules.cap, d.risk + rules.rivalStep); d.adRights += rules.rightsPerRival; // risk + bildirim atomik (aynı kilit, tek yazım)
      if (!d.evalEndsAt) { d.evalEndsAt = this.now() + rules.evalWindowMin * 60_000; } d.state = 'rival'; await this.put(d, 'rival', `${club} daha avantajlı teklif verdi; risk %${before} → %${d.risk}`);
      await this.emit(d, 'rival_offer', `Sözlü anlaştığın ${d.playerName} başka bir kulüpten teklif aldı. Risk %${before} → %${d.risk}. Değerlendirme: ${new Date(d.evalEndsAt).toISOString()}`); return { ok: true, deal: d, counted: true };
    });
  }
  async rivalWithdraw(rivalUid: number, id: string): Promise<{ ok: true } | { ok: false; err: VdErr }> {
    return this.lock(async () => { const d = await this.deal(id); if (!d) return { ok: false, err: 'not_found' }; const r = d.rivals.find((x) => x.uid === rivalUid && x.status === 'live'); if (!r) return { ok: false, err: 'not_found' }; r.status = 'withdrawn'; if (!d.rivals.some((x) => x.status === 'live')) { d.evalEndsAt = undefined; if (d.state === 'rival') d.state = 'verbal'; } await this.put(d, 'rival_withdraw', 'rakip çekildi: geçersiz teklif kazanamaz; risk/hak kayıtlı kurala göre korunur'); return { ok: true }; });
  }
  /** Ödüllü reklam: benzersiz rewardId (tekrar callback ödül vermez); sağlayıcı doğrulaması `verified` ile dışarıdan gelir. Risk −5, hak −1; en düşük riskte hak HARCANMAZ. */
  async watchAd(uid: number, id: string, rewardId: string, verified: boolean, free?: { limit: number }): Promise<{ ok: true; deal: Deal; before: number; after: number } | { ok: false; err: VdErr }> {
    return this.lock(async () => {
      const cfg = await this.cfg(); const d = await this.deal(id); if (!d || d.uid !== uid) return { ok: false, err: 'not_found' }; if (FIN.includes(d.state)) return { ok: false, err: 'closed' }; if (!cfg.adsEnabled) return { ok: false, err: 'ads_off' };
      if (!verified || !/^[\w.:-]{6,120}$/.test(rewardId || '')) return { ok: false, err: 'unverified' }; if (d.adRights < 1) return { ok: false, err: 'no_rights' }; const rules = await this.rules(d.rulesV, cfg); if (d.risk <= rules.floor) return { ok: false, err: 'at_floor' };
      const day = new Date(this.now() + 3 * 3600_000).toISOString().slice(0, 10); const dk = `vd:adday:${uid}:${day}`; const used = ((await this.store.kvGet(dk)) as number) || 0; if (used >= Math.min(cfg.dailyAdLimit, free?.limit ?? Infinity)) return { ok: false, err: 'daily_limit' };
      if (!(await this.store.kvPutIfAbsent(`vd:ad:${rewardId}`, { uid, id, at: this.now() }))) return { ok: false, err: 'duplicate' };
      const before = d.risk; d.risk = Math.max(rules.floor, d.risk - rules.adStep); d.adRights -= 1; if (!free) d.adsUsed += 1; await this.store.kvPut(dk, used + 1); await this.put(d, 'ad', `${free ? 'ücretsiz hak kullanıldı' : 'reklam doğrulandı'}; risk %${before} → %${d.risk}`);
      await this.emit(d, 'risk_down', `${d.playerName}: ${free ? 'ücretsiz hak kullanıldı' : 'reklam başarılı'}. Risk %${before} → %${d.risk}.`); return { ok: true, deal: d, before, after: d.risk };
    });
  }

  // ── Ödüllü reklam akışı (SSV): başlat → AdMob oynatır → sunucudan sunucuya SSV commit. İstemci "izledim" demesi ödül vermez. ──
  async adStart(uid: number, id: string): Promise<{ ok: true; nonce: string; expires: number; before: number; after: number } | { ok: false; err: VdErr }> {
    return this.lock(async () => { const cfg = await this.cfg(); const d = await this.deal(id); if (!d || d.uid !== uid) return { ok: false, err: 'not_found' }; if (FIN.includes(d.state)) return { ok: false, err: 'closed' }; if (!cfg.adsEnabled) return { ok: false, err: 'ads_off' }; const rules = await this.rules(d.rulesV, cfg);
      if (d.adRights < 1) return { ok: false, err: 'no_rights' }; if (d.risk <= rules.floor) return { ok: false, err: 'at_floor' }; const nonce = 'v' + randomUUID().replace(/-/g, ''); const exp = this.now() + 10 * 60_000; await this.store.kvPut(`vd:adn:${nonce}`, { uid, id, exp }); return { ok: true, nonce, expires: exp, before: d.risk, after: Math.max(rules.floor, d.risk - rules.adStep) }; });
  }
  /** V4.3.244 — Ücretsiz mod: reklam yok; hak ve günlük sınır aynı. */
  async freeUse(uid: number, id: string, limit: number) { return this.watchAd(uid, id, `free:${randomUUID()}`, true, { limit }); }
  async adCommitSsv(tx: string, uidStr: string, nonce: string, adUnit: string, expectedUnit: string): Promise<{ ok: true } | { ok: false; err: string }> {
    if (!expectedUnit || adUnit !== expectedUnit) return { ok: false, err: 'bad_ad_unit' }; const p = (await this.store.kvGet(`vd:adn:${nonce}`)) as { uid: number; id: string; exp: number } | undefined; if (!p) return { ok: false, err: 'unknown_nonce' }; if (String(p.uid) !== uidStr) return { ok: false, err: 'user_mismatch' }; if (p.exp <= this.now()) { await this.store.kvDel(`vd:adn:${nonce}`); return { ok: false, err: 'expired' }; }
    const r = await this.watchAd(p.uid, p.id, tx, true); await this.store.kvDel(`vd:adn:${nonce}`); return r.ok ? { ok: true } : { ok: false, err: r.err };
  }
  /** Süresi dolan değerlendirmeleri tek seferlik karara bağlar (oturum gerekmez; sweep tekrarında yeniden çekilmez). */
  async sweep(): Promise<number> {
    return this.lock(async () => {
      let c = 0; const t = this.now();
      for (const x of await this.store.kvList('vd:deal:')) { const d = x.value as Deal; if (FIN.includes(d.state) || !d.evalEndsAt || t < d.evalEndsAt) continue;
        const best = d.rivals.filter((r) => r.status === 'live').sort((a, b) => offerScore(b.offer) - offerScore(a.offer))[0];
        if (!best) { d.evalEndsAt = undefined; if (d.state === 'rival') d.state = 'verbal'; await this.put(d); continue; } // geçerli rakip yok → anlaşma gerçekleşmez, karar yok
        const roll = this.rand(); const other = roll < d.risk / 100; const dec: Decision = { at: t, risk: d.risk, stayProb: 100 - d.risk, roll, outcome: other ? 'other' : 'stay', rivalId: best.id, rulesV: d.rulesV }; d.decisions.push(dec); d.evalEndsAt = undefined;
        for (const r of d.rivals) if (r.status === 'live') r.status = other && r.id === best.id ? 'won' : 'lost';
        if (other) { d.state = 'chosen_other'; await this.put(d, 'decision', `başka kulüp tercih edildi (risk %${d.risk}, zar ${roll.toFixed(4)})`); await this.emit(d, 'chose_other', `${d.playerName} başka kulübü tercih etti (${best.club}).`); }
        else { d.state = 'verbal'; await this.put(d, 'decision', `anlaşmaya bağlı kaldı (risk %${d.risk}, zar ${roll.toFixed(4)})`); await this.emit(d, 'stays', `${d.playerName} seninle anlaşmaya bağlı kaldı.`); }
        c++; }
      return c;
    });
  }
  /** Transfer dönemi açılınca: aktif anlaşmalar 'ready' olur ve bildirim üretir (idempotent). */
  async onWindowOpen(periodId: string): Promise<number> { return this.lock(async () => { let c = 0; for (const x of await this.store.kvList('vd:deal:')) { const d = x.value as Deal; if (!['verbal', 'rival'].includes(d.state) || d.periodId === periodId) continue; if (d.state === 'rival') continue; d.state = 'ready'; await this.put(d, 'ready', 'transfer dönemi açıldı'); await this.emit(d, 'window_open', `Transfer dönemi açıldı: ${d.playerName} için anlaşmayı kesinleştirebilirsin.`); c++; } return c; }); }
  /** Kesinleştirme: `settle` (para/sahiplik/kadro) çağıran tarafından sağlanır; yalnız başarıda tamamlanır, tek ücret. Diğer geçersiz anlaşmalar kapanır. */
  async finalize(uid: number, id: string, windowOpen: boolean, settle: (d: Deal) => Promise<{ ok: true } | { ok: false; err: 'no_funds' | 'squad_full' | 'window_closed' | 'bad_state' }>): Promise<{ ok: true; deal: Deal } | { ok: false; err: VdErr }> {
    return this.lock(async () => {
      const d = await this.deal(id); if (!d || d.uid !== uid) return { ok: false, err: 'not_found' }; if (d.state === 'completed') return { ok: true, deal: d }; if (d.state !== 'ready') return { ok: false, err: 'not_ready' }; if (!windowOpen) return { ok: false, err: 'window_closed' };
      const r = await settle(d); if (!r.ok) return { ok: false, err: r.err as VdErr }; d.state = 'completed'; await this.put(d, 'completed', 'transfer kesinleşti'); await this.emit(d, 'completed', `${d.playerName} transferi tamamlandı.`);
      for (const x of await this.store.kvList('vd:deal:')) { const o = x.value as Deal; if (o.id !== d.id && o.playerId === d.playerId && !FIN.includes(o.state)) { o.state = 'cancelled'; o.evalEndsAt = undefined; await this.put(o, 'invalidated', 'futbolcu başka kulübe kesinleşti'); await this.emit(o, 'cancelled', `${o.playerName} başka bir kulübe transfer oldu; anlaşman geçersiz.`); } }
      return { ok: true, deal: d };
    });
  }
  // ── Takip listesi (Aşama 22): teklif/anlaşma kaynağı tek (`vd:deal`); manuel takip ayrı küme ──
  async watch(uid: number, playerId: string, on: boolean) { const k = `vd:watch:${uid}`; const w = new Set<string>(((await this.store.kvGet(k)) as string[]) || []); if (on) w.add(playerId); else w.delete(playerId); await this.store.kvPut(k, Array.from(w).slice(0, 200)); return Array.from(w); }
  async list(uid: number, filter: 'all' | 'watch' | 'offers' | 'verbal' | 'rival' | 'ready' | 'done' = 'all') {
    const deals = await this.mine(uid); const w = ((await this.store.kvGet(`vd:watch:${uid}`)) as string[]) || []; const rows: { kind: 'deal' | 'watch'; status: string; playerId: string; deal?: Deal }[] = deals.map((d) => ({ kind: 'deal', status: d.state, playerId: d.playerId, deal: d })); const dealP = new Set(deals.filter((d) => !FIN.includes(d.state)).map((d) => d.playerId));
    for (const p of w) if (!dealP.has(p)) rows.push({ kind: 'watch', status: 'watch', playerId: p });
    return rows.filter((r) => filter === 'all' || (filter === 'watch' && r.kind === 'watch') || (filter === 'offers' && r.deal && r.deal.state === 'verbal' && !r.deal.decisions.length) || (filter === 'verbal' && r.deal?.state === 'verbal') || (filter === 'rival' && r.deal?.state === 'rival') || (filter === 'ready' && r.deal?.state === 'ready') || (filter === 'done' && r.deal && FIN.includes(r.deal.state)));
  }
}
