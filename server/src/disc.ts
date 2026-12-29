// Disiplin / reklam ödülleri sunucu servisi: gerçek sunucu saatiyle (İstanbul günü) hak sayar, nonce ile tek ödül verir.
// Reklam tamamlanmadan ödül yok; süresi dolan/yarım kalan nonce hak tüketmez. Test modunda (ssv yok) commit() doğrudan çağrılabilir.
import { randomBytes } from 'crypto';
import * as S from '@fi/shared';
import type { Store } from './store';

type Err = { error: string };
export type AdCat = 'penalty' | 'health' | 'fitness' | 'morale' | 'training' | 'stadium' | 'scout' | 'clan' | 'analysis' | 'time' | 'rental' | 'daily' | 'lowpack' | 'gold' | 'diamond';
interface Pend { cat: AdCat; pid: string; pen?: string; kind?: S.PenaltyKind; exp: number }
interface UState { day: number; total: number; cats: Record<string, number>; players: string[]; byTarget: Record<string, number>; pen: Record<string, number>; penDay: Record<string, number>; pend: Record<string, Pend>; done: string[]; log: any[] }
const CAT_LIMIT = (cat: AdCat, c: S.DiscCfg) => (cat === 'penalty' ? c.catAdsPerDay : c.limits[cat]);
const RESERVE_MS = 10 * 60_000;

export class DiscService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now, private isOfficial: (uid: number) => Promise<boolean> = async () => false, private runExt?: <T>(f: () => Promise<T>) => Promise<T>) {}
  private async bump(f: (d: any) => void) { const day = String(S.istDay(this.now())); const st = ((await this.store.kvGet('discstats')) || { days: {} }) as { days: Record<string, any> }; const d = (st.days[day] ||= { starts: 0, commits: 0, rejects: 0, reduced: 0, cats: {}, bought: {}, used: {}, diamonds: 0 }); f(d); const keys = Object.keys(st.days).sort(); for (const k of keys.slice(0, Math.max(0, keys.length - 62))) delete st.days[k]; await this.store.kvPut('discstats', st); }
  private async suspicious(uid: number, why: string) { const k = `discsus:${uid}`; const r = ((await this.store.kvGet(k)) || { n: 0, reasons: {} }) as any; r.n++; r.reasons[why] = (r.reasons[why] || 0) + 1; r.last = this.now(); await this.store.kvPut(k, r); await this.bump((d) => { d.rejects++; }); }
  /** Yönetim paneli: günlük ve aylık istatistik. Elmas/ürün verileri yerel kayıtta tutulduğundan burada YOKTUR. */
  async stats() { const st = ((await this.store.kvGet('discstats')) || { days: {} }) as { days: Record<string, any> }; const today = S.istDay(this.now()); const agg = (from: number) => { const o: any = { starts: 0, commits: 0, rejects: 0, reduced: 0, cats: {}, bought: {}, used: {}, diamonds: 0 }; for (const [k, v] of Object.entries(st.days)) if (Number(k) >= from) { o.diamonds += v.diamonds || 0; for (const [c, n] of Object.entries((v.bought || {}) as Record<string, number>)) o.bought[c] = (o.bought[c] || 0) + n; for (const [c, n] of Object.entries((v.used || {}) as Record<string, number>)) o.used[c] = (o.used[c] || 0) + n; o.starts += v.starts; o.commits += v.commits; o.rejects += v.rejects; o.reduced += v.reduced; for (const [c, n] of Object.entries(v.cats as Record<string, number>)) o.cats[c] = (o.cats[c] || 0) + n; } o.completionRate = o.starts ? Math.round((o.commits / o.starts) * 100) : 0; o.top = Object.entries(o.cats).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || null; o.topProduct = Object.entries(o.bought).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || null; o.usedTotal = Object.values(o.used as Record<string, number>).reduce((a, b) => a + b, 0); return o; }; return { today: agg(today), month: agg(today - 29), note: 'Reklam sayıları sunucu doğrulamalıdır. Ürün alım/kullanım ve harcanan elmas değerleri istemci bildirimlidir (yerel kayıttan yedekle gelir), doğrulanmamıştır.' }; }
  /** Envanter/geçmiş yedeği: cihaz değişiminde geri yüklenir. İçerik istemci bildirimlidir (doğrulanmamış); sunucu yalnız şekil ve üst sınırları doğrular. */
  async backupPut(uid: number, b: any): Promise<{ ok: true; seq: number } | Err> {
    return this.lock(async () => {
      const num = (v: any, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null); const seq = num(b?.seq, 1e9); if (seq === null || typeof b?.inv !== 'object' || !b.inv) return { error: 'invalid' };
      const cur = (await this.store.kvGet(`discbak:${uid}`)) as any; if (cur && seq < cur.seq) return { error: 'stale' };
      const inv: Record<string, number> = {}; for (const k of Object.keys(S.DISC_PRODUCTS)) { const v = num(b.inv[k], 999); if (v === null) { if (b.inv[k] === undefined) continue; return { error: 'invalid' }; } inv[k] = v; }
      const hist = (Array.isArray(b.hist) ? b.hist : []).slice(0, 80).map((h: any) => ({ id: String(h.id || '').slice(0, 12), t: Number(h.t) || 0, ty: String(h.ty || '').slice(0, 12), msg: String(h.msg || '').slice(0, 40), name: String(h.name || '').slice(0, 40), diamonds: num(h.diamonds, 1e5) || 0 }));
      const last = cur?.lastEv ?? 0; const evs = (Array.isArray(b.events) ? b.events : []).slice(0, 80).filter((e: any) => num(e?.n, 1e9) !== null && e.n > last); let lastEv = last;
      await this.bump((d) => { for (const e of evs) { lastEv = Math.max(lastEv, e.n); const key = String(e.msg || '').slice(0, 24); if (!(key in S.DISC_PRODUCTS)) continue; if (e.ty === 'buy') { d.bought[key] = (d.bought[key] || 0) + 1; d.diamonds += num(e.diamonds, 1e4) || 0; } else if (e.ty === 'product') d.used[key] = (d.used[key] || 0) + 1; } });
      await this.store.kvPut(`discbak:${uid}`, { seq, at: this.now(), inv, hist, appealsUsed: (Array.isArray(b.appealsUsed) ? b.appealsUsed : []).slice(-80).map((x: any) => String(x).slice(0, 80)), lastEv }); return { ok: true, seq };
    });
  }
  async backupGet(uid: number) { const b = (await this.store.kvGet(`discbak:${uid}`)) as any; return b ? { seq: b.seq, at: b.at, inv: b.inv, hist: b.hist, appealsUsed: b.appealsUsed, verified: false } : { seq: 0, inv: {}, hist: [], appealsUsed: [], verified: false }; }
  async suspects() { const l = await this.store.kvList('discsus:'); return l.map((x) => ({ uid: Number(x.key.split(':')[1]), ...(x.value as any) })).sort((a, b) => b.n - a.n).slice(0, 50); }
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.runExt) return this.runExt(f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<S.DiscCfg> { return S.mergeDiscCfg(await this.store.kvGet('disccfg')); }
  async setCfg(o: any): Promise<S.DiscCfg> { const c = S.mergeDiscCfg({ ...(await this.cfg()), ...o, limits: { ...(await this.cfg()).limits, ...(o?.limits || {}) }, reward: { ...(await this.cfg()).reward, ...(o?.reward || {}) }, adsRequired: { ...(await this.cfg()).adsRequired, ...(o?.adsRequired || {}) } }); await this.store.kvPut('disccfg', c); return c; }
  private async load(uid: number): Promise<UState> {
    const day = S.istDay(this.now()); const u = (await this.store.kvGet(`disc:${uid}`)) as UState | undefined;
    if (!u) return { day, total: 0, cats: {}, players: [], byTarget: {}, pen: {}, penDay: {}, pend: {}, done: [], log: [] };
    if (u.day !== day) { u.day = day; u.total = 0; u.cats = {}; u.players = []; u.byTarget = {}; u.penDay = {}; } // ceza ilerlemesi (pen) günler arası KALIR
    return u;
  }
  /** Klan desteği reklamı da genel günlük toplama dahildir (ClanService 'adday' sayacı). */
  private async clanAds(uid: number): Promise<number> { const a = (await this.store.kvGet(`adday:${uid}`)) as { day: number; n: number } | undefined; return a && a.day === S.istDay(this.now()) ? a.n : 0; }
  private save(uid: number, u: UState) { u.done = u.done.slice(-300); u.log = u.log.slice(0, 200); return this.store.kvPut(`disc:${uid}`, u); }
  async me(uid: number) { const c = await this.cfg(), u = await this.load(uid); const ca = await this.clanAds(uid); return { day: u.day, total: u.total + ca, clanAds: ca, cats: u.cats, players: u.players.length, progress: u.pen, resetInMs: S.resetInMs(this.now()), cfg: c, log: u.log.slice(0, 50) }; }

  /** Reklam başlatma: haklar KONTROL edilir ama tüketilmez; yalnız commit (doğrulanmış tamamlanma) tüketir. */
  async start(uid: number, o: { cat: AdCat; pid: string; pen?: string; kind?: S.PenaltyKind; official?: boolean }, free?: { limit: number }): Promise<{ nonce: string; need: number; progress: number; expires: number } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(), u = await this.load(uid), t = this.now(); const ca = await this.clanAds(uid); if (free) { if (o.cat === 'penalty') c.catAdsPerDay = Math.min(c.catAdsPerDay, free.limit); else c.limits[o.cat] = Math.min(c.limits[o.cat], free.limit); }
      const SPORT: AdCat[] = ['penalty', 'health', 'fitness', 'morale', 'training']; // sunucu resmi durumu kendi doğrular; istemci bayrağına güvenilmez
      if ((o.official || (SPORT.includes(o.cat) && (await this.isOfficial(uid)))) ) { await this.suspicious(uid, 'official_attempt'); return { error: 'official_forbidden' }; }
      if (!c.adsEnabled) return { error: 'ads_disabled' }; if (u.total + ca >= c.totalAdsPerDay) { await this.suspicious(uid, 'total_limit'); return { error: 'total_limit' }; } if ((u.cats[o.cat] || 0) >= CAT_LIMIT(o.cat, c)) return { error: 'category_limit' };
      let need = 1; let progress = 0;
      if (o.cat === 'penalty') {
        if (!o.pen || !o.kind) return { error: 'invalid' }; const chk = S.canComplete({ day: u.day, total: u.total + ca, cat: u.cats.penalty || 0, players: u.players }, o.pid, o.kind, u.pen[o.pen] || 0, c);
        if (!chk.ok) return { error: chk.reason || 'blocked' }; if ((u.penDay[o.pen] || 0) >= c.perPenaltyPerDay) return { error: 'penalty_daily_limit' }; need = S.adsNeeded(o.kind, c); progress = u.pen[o.pen] || 0;
      } else if (o.cat === 'fitness' || o.cat === 'morale') { if ((u.byTarget[`${o.cat}:${o.pid}`] || 0) >= 1) return { error: 'player_once' }; }
      for (const [k, p] of Object.entries(u.pend)) if (p.exp <= t) delete u.pend[k]; // süresi dolan rezervasyon hak tutmaz
      const live = Object.values(u.pend); if (u.total + ca + live.length >= c.totalAdsPerDay) { await this.suspicious(uid, 'parallel_total'); return { error: 'total_limit' }; } if ((u.cats[o.cat] || 0) + live.filter((p) => p.cat === o.cat).length >= CAT_LIMIT(o.cat, c)) return { error: 'category_limit' }; // bekleyen (oynatılan) reklamlar da hakkı tutar: paralel reklamla limit aşılamaz
      if (o.cat === 'penalty' && o.pen && live.some((p) => p.pen === o.pen)) return { error: 'ad_in_progress' }; if ((o.cat === 'fitness' || o.cat === 'morale') && live.some((p) => p.cat === o.cat && p.pid === o.pid)) return { error: 'ad_in_progress' };
      const nonce = 'd' + randomBytes(16).toString('hex'); u.pend[nonce] = { cat: o.cat, pid: o.pid, pen: o.pen, kind: o.kind, exp: t + RESERVE_MS, ...(free ? { free: true } : {}) }; await this.save(uid, u); if (!free) await this.bump((d) => { d.starts++; }); return { nonce, need, progress, expires: t + RESERVE_MS };
    });
  }
  /** V4.3.244 — Ücretsiz mod: aynı hak kontrolleri ve aynı günlük sayaçlar; reklam başlatma/tamamlama istatistiği ve reklam kaydı OLUŞMAZ (günlükte 'free'). */
  async free(uid: number, o: { cat: AdCat; pid: string; pen?: string; kind?: S.PenaltyKind }, limit: number) { const s = await this.start(uid, o, { limit }); if ('error' in s) return s; return this.commit(uid, s.nonce, undefined); }
  /** Doğrulanmış tamamlanma (SSV veya test modu). Aynı nonce ikinci kez ödül vermez; tx tekrarında da vermez. */
  /** Reklam yüklenemedi (no-fill) / kullanıcı kapattı / hata: rezervasyon bırakılır, hak tüketilmez. Tamamlanmış (ödüllenmiş) nonce iptal edilemez. */
  async cancel(uid: number, nonce: string): Promise<{ ok: true; released: boolean } | Err> { return this.lock(async () => { const u = await this.load(uid); if (u.done.includes(nonce)) return { error: 'already_done' }; const had = !!u.pend[nonce]; delete u.pend[nonce]; await this.save(uid, u); return { ok: true as const, released: had }; }); }
  /** İstemci SSV sonucunu bekler: 'done' = doğrulandı ve ödül işlendi, 'pending' = doğrulama bekleniyor, 'unknown' = süresi doldu/iptal. */
  async status(uid: number, nonce: string): Promise<{ state: 'done' | 'pending' | 'unknown'; reduced?: boolean; progress?: number; need?: number }> { const u = await this.load(uid); if (u.done.includes(nonce)) { const l = u.log.find((x) => x.id === nonce.slice(0, 8)); return { state: 'done', reduced: l?.reduced, progress: l?.progress, need: l?.need }; } const p = u.pend[nonce]; return p && p.exp > this.now() ? { state: 'pending' } : { state: 'unknown' }; }
  /** AdMob SSV geri çağrısı (imza /api/ads/ssv içinde doğrulanır): reklam birimi, kullanıcı (nonce'un sahibi) ve benzersiz transaction_id burada denetlenir. */
  async commitSsv(tx: string, uidStr: string, nonce: string, adUnit: string, expectedUnit: string) { if (!expectedUnit || adUnit !== expectedUnit) { await this.suspicious(Number(uidStr) || 0, 'bad_ad_unit'); return { error: 'bad_ad_unit' } as Err; } const uid = Number(uidStr); if (!Number.isInteger(uid) || uid <= 0) return { error: 'user_mismatch' } as Err; return this.commit(uid, nonce, tx); }
  async commit(uid: number, nonce: string, tx?: string): Promise<{ ok: true; reduced: boolean; progress: number; need: number; cat: AdCat } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(), u = await this.load(uid), t = this.now(); const p = u.pend[nonce]; const ca = await this.clanAds(uid); if (!c.adsEnabled) return { error: 'ads_disabled' };
      if (tx && u.done.includes(tx)) { await this.suspicious(uid, 'duplicate_tx'); return { error: 'duplicate' }; } if (!p) { await this.suspicious(uid, u.done.includes(nonce) ? 'duplicate_nonce' : 'unknown_nonce'); return { error: u.done.includes(nonce) ? 'duplicate' : 'unknown_nonce' }; } if (p.exp <= t) { delete u.pend[nonce]; await this.save(uid, u); return { error: 'expired' }; }
      if (u.total + ca >= c.totalAdsPerDay || (u.cats[p.cat] || 0) >= CAT_LIMIT(p.cat, c)) { delete u.pend[nonce]; await this.save(uid, u); return { error: 'limit' }; }
      delete u.pend[nonce]; u.done.push(nonce); if (tx) u.done.push(tx); u.total++; u.cats[p.cat] = (u.cats[p.cat] || 0) + 1; let reduced = true, progress = 1, need = 1;
      if (p.cat === 'penalty') { need = S.adsNeeded(p.kind!, c); progress = (u.pen[p.pen!] || 0) + 1; if (!u.players.includes(p.pid)) u.players.push(p.pid);
        if (progress >= need) { delete u.pen[p.pen!]; u.penDay[p.pen!] = 1; } else { u.pen[p.pen!] = progress; reduced = false; } }
      else if (p.cat === 'fitness' || p.cat === 'morale') u.byTarget[`${p.cat}:${p.pid}`] = 1;
      else if (p.cat === 'rental' || p.cat === 'daily' || p.cat === 'lowpack') u.byTarget[`ok:${p.cat}:${p.pid}`] = (p as any).free ? 2 : 1; // Aşama 28/30: doğrulanmış reklamın tek kullanımlık jetonu (ilgili servis tüketir)
      u.log.unshift({ t, id: nonce.slice(0, 8), cat: p.cat, pid: p.pid, pen: p.pen, progress, need, reduced, verified: (p as any).free ? 'free' : !!tx || 'test' }); await this.save(uid, u); await this.bump((d) => { if ((p as any).free) { d.free = (d.free || 0) + 1; return; } d.commits++; d.cats[p.cat] = (d.cats[p.cat] || 0) + 1; if (p.cat === 'penalty' && reduced) d.reduced++; }); return { ok: true, reduced, progress, need, cat: p.cat };
    });
  }
  /** Doğrulanmış (SSV/test commit) reklam jetonunu tek seferlik tüketir; yoksa false. Başka servis (kiralama, günlük bonus) ödülü yalnız bununla verir. */
  async consumeAd(uid: number, cat: 'rental' | 'daily' | 'lowpack', pid: string): Promise<false | 'ad' | 'free'> { return this.lock(async () => { const u = await this.load(uid); const k = `ok:${cat}:${pid}`; const v = u.byTarget[k]; if (!v) return false as const; delete u.byTarget[k]; await this.save(uid, u); return v === 2 ? 'free' as const : 'ad' as const; }); }
  /** Ceza doğal yoldan bitince ilerleme kapatılır. */
  async closePenalty(uid: number, pen: string) { return this.lock(async () => { const u = await this.load(uid); delete u.pen[pen]; await this.save(uid, u); return { ok: true }; }); }
}
