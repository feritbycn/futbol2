// V4.3.193: Ücretli Otomatik Savaş (savaş hakkı paketi + otomatik yenileme talimatı).
// Kişisel elmas bakiyesi istemci kaydında tutulur; sunucu `prof:{uid}.diamonds` (son eşitleme) değerini doğrular ve
// "bekleyen elmas düşümü" (awdeb) kaydı açar. İstemci düşümü yerel bakiyesine bir kez uygular ve onaylar; onay + sonraki
// eşitlemeye kadar sunucu aynı tutarı bakiyeden düşmüş sayar (çift harcama olmaz). Hak = bir klan savaşının tamamı.
import type { Store } from './store';
import type { Clan } from './clan';

export interface AwPack { id: string; wars: number; diamonds: number }
export interface AwCfg { enabled: boolean; packs: AwPack[]; renewEnabled: boolean; maxRenewCap: number; maxWarsPerClan: number; maxActiveClans: number }
export const AW_DEFAULTS: AwCfg = {
  enabled: true, renewEnabled: true, maxRenewCap: 0, maxWarsPerClan: 200, maxActiveClans: 0,
  packs: [{ id: 'p1', wars: 1, diamonds: 3 }, { id: 'p5', wars: 5, diamonds: 13 }, { id: 'p10', wars: 10, diamonds: 25 }, { id: 'p20', wars: 20, diamonds: 45 }, { id: 'p50', wars: 50, diamonds: 100 }],
};
export interface AwRenew { on: boolean; by: number; max: number; count: number; pack: AwPack; status: 'ok' | 'insufficient' | 'confirm' | 'ended'; at: number; /** V4.3.224: talimatın neden bittiği */ end?: string }
export interface AwState {
  clanId: number; on: boolean; paused: boolean; left: number; bought: number; completed: number; started: string[]; done: string[]; spent: number; renewals: number;
  pack: AwPack | null; buyer: number; cycle: number; renew: AwRenew | null; stopped?: { by: string; reason: string; at: number }; at: number; created: number;
  /** V4.3.224: hak verilmiş ama elmas düşümü henüz deftere yazılmamış işlemler. Hakla AYNI kayıtta tutulur → sunucu hangi anda kapanırsa kapansın hak ve elmas birbirinden kopmaz. */ owed?: (Deb & { key?: string })[];
  /** son satın alma işlem kimlikleri (yanıt kaybolursa ikinci kez işlenmez) */ ops?: string[]; lastRenew?: { id: string; at: number; wars: number; diamonds: number }; lastFail?: { at: number; code: string }; /** son deneme sunucu hatasıyla kesildi (sonraki başarılı bakımda silinir) */ bad?: boolean;
}
interface RenewOp { id?: string; at: number; by: number; pack?: AwPack; phase?: 'started' | 'done' | 'refunded' }
export interface AwLog { at: number; clanId: number; uid: number; kind: string; ok: boolean; detail?: string; pack?: string; diamonds?: number; before?: number; after?: number; left?: number; war?: string; reason?: string }
interface Deb { id: string; uid: number; clanId: number; amount: number; kind: 'buy' | 'renew'; at: number; ackAt?: number }
type Err = { error: string };
const DAY = 86_400_000; const KEEP = 400; export const AW_TICK_MS = 15_000;
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

export class AutoWar {
  private chain: Promise<unknown> = Promise.resolve();
  notify?: (uid: number, key: string, tpl: 'awRenewOk' | 'awRenewLow' | 'awRenewConfirm' | 'awRenewOff', params: Record<string, string | number>) => Promise<unknown>;
  audit?: (e: any) => void; build = ''; /** satın alma/yenileme sonrası hazır ekibin hemen rakip aramasına başlaması için sunucu tarafından atanır */ kick?: () => void | Promise<unknown>;
  /** V4.3.223: savaşın gerçek durumu (savaş kaydından). Sunucu, savaş biterken yeniden başlarsa tamamlanma bildirimi kaybolabilir; bakım bununla telafi eder. */ warOf?: (clanId: number, warId: string) => Promise<'done' | 'live' | 'none'>;
  /** V4.3.224: süren ücretli savaşlar (hak düşümü kaydı kaybolduysa telafi için); rezerve ekip sayısı; ad; elmas iadesi */
  liveWars?: () => Promise<{ id: string; clans: number[] }[]>; reservedOf?: (clanId: number) => Promise<number>; nameOf?: (uid: number) => Promise<string>; credit?: (uid: number, id: string, amount: number, reason: string) => Promise<unknown>;
  nextTick = 0;
  constructor(private store: Store, private clans: { can(c: Clan, uid: number, p: any): boolean; getClan(id: number): Promise<Clan | undefined>; clanOf(uid: number): Promise<Clan | undefined> }, private now: () => number = Date.now) {}
  private run<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.then(() => undefined, () => undefined); return r; }

  /** Bildirim hiçbir zaman beklenmez: yavaş ya da hatalı bildirim yenilemeyi ve diğer klanları durdurmaz. */
  private tell(uid: number, key: string, tpl: 'awRenewOk' | 'awRenewLow' | 'awRenewConfirm' | 'awRenewOff', params: Record<string, string | number>) { try { void Promise.resolve(this.notify?.(uid, key, tpl, params)).catch(() => undefined); } catch { /* */ } }
  /** Rakip aramasını hemen tetikler (kilit dışında, beklemeden). */
  private kickSoon() { void Promise.resolve().then(() => this.kick?.()).catch((e) => console.error('[autowar] kick', e)); }

  // ---------------------------------------------------------------- ayarlar
  async cfg(): Promise<AwCfg> {
    const c = ((await this.store.kvGet('autowar:cfg')) as Partial<AwCfg> | undefined) || {};
    return { ...AW_DEFAULTS, ...c, packs: Array.isArray(c.packs) && c.packs.length ? c.packs : AW_DEFAULTS.packs };
  }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: AwCfg } | Err> {
    return this.run(async () => {
      const cur = await this.cfg(); const nx: AwCfg = { ...cur }; const int = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
      if (p.enabled !== undefined) { if (typeof p.enabled !== 'boolean') return { error: 'invalid:enabled' }; nx.enabled = p.enabled; }
      if (p.renewEnabled !== undefined) { if (typeof p.renewEnabled !== 'boolean') return { error: 'invalid:renewEnabled' }; nx.renewEnabled = p.renewEnabled; }
      if (p.maxRenewCap !== undefined) { if (!int(p.maxRenewCap, 0, 1000)) return { error: 'invalid:maxRenewCap' }; nx.maxRenewCap = p.maxRenewCap; }
      if (p.maxWarsPerClan !== undefined) { if (!int(p.maxWarsPerClan, 1, 10000)) return { error: 'invalid:maxWarsPerClan' }; nx.maxWarsPerClan = p.maxWarsPerClan; }
      if (p.maxActiveClans !== undefined) { if (!int(p.maxActiveClans, 0, 100000)) return { error: 'invalid:maxActiveClans' }; nx.maxActiveClans = p.maxActiveClans; }
      if (p.packs !== undefined) {
        if (!Array.isArray(p.packs) || p.packs.length < 1 || p.packs.length > 12) return { error: 'invalid:packs' }; const ids = new Set<string>(); const out: AwPack[] = [];
        for (const x of p.packs) { if (!x || typeof x.id !== 'string' || !/^[a-z0-9_-]{1,16}$/i.test(x.id) || ids.has(x.id) || !int(x.wars, 1, 1000) || !int(x.diamonds, 0, 100000)) return { error: 'invalid:packs' }; ids.add(x.id); out.push({ id: x.id, wars: x.wars, diamonds: x.diamonds }); }
        nx.packs = out;
      }
      await this.store.kvPut('autowar:cfg', nx); this.audit?.({ method: 'GAME', path: 'autowar.cfg', admin: by, before: cur, after: nx, status: 200 }); return { ok: true as const, cfg: nx };
    });
  }

  // ---------------------------------------------------------------- durum
  private empty(clanId: number): AwState { const t = this.now(); return { clanId, on: false, paused: false, left: 0, bought: 0, completed: 0, started: [], done: [], spent: 0, renewals: 0, pack: null, buyer: 0, cycle: 0, renew: null, at: t, created: t }; }
  async state(clanId: number): Promise<AwState | null> { return ((await this.store.kvGet(`autowar:c:${clanId}`)) as AwState | undefined) || null; }
  private async put(s: AwState) { s.at = this.now(); await this.store.kvPut(`autowar:c:${s.clanId}`, s); }
  async allStates(): Promise<AwState[]> { return (await this.store.kvList('autowar:c:')).map((x) => x.value as AwState).filter((x) => x && typeof x.clanId === 'number'); }
  private async log(e: Omit<AwLog, 'at'>) {
    const row: AwLog = { at: this.now(), ...e };
    await this.store.kvUpdate<AwLog[]>(`autowar:log:${e.clanId}`, (c) => [...(c || []), row].slice(-300)); await this.store.kvUpdate<AwLog[]>('autowar:log:all', (c) => [...(c || []), row].slice(-1500));
    this.audit?.({ method: 'GAME', path: `autowar.${e.kind}`, actorUid: e.uid || undefined, target: e.clanId, after: { ok: e.ok, pack: e.pack, diamonds: e.diamonds, before: e.before, after: e.after, left: e.left, war: e.war, detail: e.detail, reason: e.reason }, status: e.ok ? 200 : 400 });
  }
  /** V4.3.196: doğrulamada reddedilen istek yönetim loguna parametre adı ve nedeniyle yazılır (elmas/hak etkilenmez). */
  async reject(uid: number, route: string, field: string, reason: string, pack?: string): Promise<void> {
    try { const c = await this.clans.clanOf(uid); await this.log({ clanId: c?.id ?? 0, uid, kind: `${route}_invalid`, ok: false, detail: `${field}: ${reason}`.slice(0, 160), pack: pack ? String(pack).slice(0, 16) : undefined }); } catch { /* log yazılamasa da yanıt döner */ }
  }
  /** Yönetim için açık Türkçe kayıt metni. */
  static KIND: Record<string, string> = { buy: 'Paket satın alındı', buy_fail: 'Satın alma reddedildi', buy_invalid: 'Geçersiz satın alma isteği', renew_invalid: 'Geçersiz yenileme isteği', req_invalid: 'Geçersiz istek', renew: 'Paket otomatik yenilendi', renew_fail: 'Yenileme yapılamadı', renew_on: 'Otomatik yenileme açıldı', renew_off: 'Otomatik yenileme kapatıldı', renew_cancel: 'Yenileme talimatı bitti', renew_confirm: 'Fiyat değişti, onay bekleniyor', renew_repair: 'Yarım kalan yenileme onarıldı', renew_refund: 'Yarım kalan yenilemenin elması iade edildi', debit_repair: 'Eksik elmas düşümü tamamlandı', war_start: 'Savaş kuruldu, hak düştü', war_done: 'Savaş tamamlandı', start_repair: 'Eksik hak düşümü onarıldı', done_repair: 'Eksik savaş tamamlanma kaydı onarıldı', refund: 'Savaş hakkı iade edildi', pause: 'Duraklatıldı', resume: 'Devam ettirildi', pause_fail: 'Duraklatma reddedildi', status: 'Durum değişti', admin_stop: 'Yönetim durdurdu', admin_resume: 'Yönetim devam ettirdi', admin_renew_off: 'Yönetim yenilemeyi kapattı' };
  static REASON: Record<string, string> = { insufficient: 'Elmas bakiyesi yetersiz', balance_unknown: 'Hesabın elmas bakiyesi sunucuya henüz eşitlenmemiş', max: 'Kullanıcının seçtiği yenileme limiti doldu', cap: 'Yönetimin belirlediği yenileme limiti doldu', member_left: 'Talimatı veren kullanıcı klandan ayrıldı veya savaş yetkisini kaybetti', member_left_or_no_perm: 'Talimatı veren kullanıcı klandan ayrıldı veya savaş yetkisini kaybetti', pack_removed: 'Paket satıştan kaldırıldı', confirm: 'Paket fiyatı veya içeriği değişti; kullanıcı onayı bekleniyor', renew_admin_off: 'Yenileme yönetim tarafından kapalı', admin: 'Yönetim iptal etti', server_error: 'Sunucu hatası; otomatik yeniden denenecek', forbidden: 'Yetki yok', disabled: 'Otomatik Savaş kapalı', unknown_pack: 'Paket bulunamadı', limit_wars: 'Klanın saklayabileceği hak sınırı', limit_clans: 'Aktif klan sınırı', renew_disabled: 'Otomatik yenileme kapalı', invalid: 'Geçersiz işlem kimliği' };
  static describe(l: AwLog) { return { ...l, kindText: AutoWar.KIND[l.kind] || l.kind, detailText: l.detail ? AutoWar.REASON[l.detail] || l.detail : undefined }; }
  async logOf(clanId?: number, n = 200): Promise<AwLog[]> { return (((await this.store.kvGet(clanId ? `autowar:log:${clanId}` : 'autowar:log:all')) as AwLog[] | undefined) || []).slice(-n).reverse(); }

  // ---------------------------------------------------------------- elmas (sunucu doğrulaması + bekleyen düşüm)
  private async debits(uid: number): Promise<Deb[]> { return ((await this.store.kvGet(`awdeb:${uid}`)) as Deb[] | undefined) || []; }
  /** Kullanılabilir elmas = son eşitlenen bakiye − henüz yansımamış (onaysız veya onaydan sonra eşitlenmemiş) düşümler. */
  async available(uid: number): Promise<{ balance: number; known: boolean }> {
    const prof = (await this.store.kvGet(`prof:${uid}`)) as { diamonds?: number; at?: number } | undefined; const known = typeof prof?.diamonds === 'number';
    const pend = (await this.debits(uid)).filter((d) => !d.ackAt || (prof?.at ?? 0) <= d.ackAt).reduce((a, d) => a + d.amount, 0);
    return { balance: Math.max(0, Math.floor(num(prof?.diamonds)) - pend - ((await this.heldOf?.(uid)) || 0)), known };
  }
  private async addDebit(d: Deb) { await this.store.kvUpdate<Deb[]>(`awdeb:${d.uid}`, (c) => { const cur = c || []; if (cur.some((x) => x.id === d.id)) return undefined; /* onaysız düşüm hiçbir zaman silinmez; yalnız onaylı ve eskimiş kayıtlar temizlenir */ const acked = cur.filter((x) => x.ackAt && this.now() - x.ackAt <= 30 * DAY).slice(-200); const keep = new Set(acked.map((x) => x.id)); return [...cur.filter((x) => !x.ackAt || keep.has(x.id)), d]; }); }
  /** Bekleyen düşümler (en eski önce, en çok 50): onay isteği 50 kimlik kabul eder; fazlası sonraki istekte gelir. */
  async pendingDebits(uid: number, max = 50): Promise<Deb[]> { return (await this.debits(uid)).filter((d) => !d.ackAt).slice(0, max); }
  async ackDebits(uid: number, ids: string[]): Promise<{ ok: true; acked: number }> { let n = 0; await this.store.kvUpdate<Deb[]>(`awdeb:${uid}`, (c) => { const t = this.now(); const l = (c || []).map((d) => { if (!d.ackAt && ids.includes(d.id)) { n++; return { ...d, ackAt: t }; } return d; }); return l; }); return { ok: true, acked: n }; }

  // ---------------------------------------------------------------- görünüm
  private canManage(c: Clan, uid: number) { return this.clans.can(c, uid, 'war'); }
  async view(uid: number) {
    const c = await this.clans.clanOf(uid); const cfg = await this.cfg(); if (!c) return { error: 'no_clan' } as Err;
    const st = (await this.state(c.id)) || null; const av = await this.available(uid); const adminOff = !!(await this.store.kvGet(`autowar:stop:${c.id}`));
    return { enabled: cfg.enabled && !adminOff, globalEnabled: cfg.enabled, adminStopped: adminOff, renewEnabled: cfg.renewEnabled, maxRenewCap: cfg.maxRenewCap, packs: cfg.packs, canManage: this.canManage(c, uid), build: this.build, why: st ? await this.whyNow(st, cfg) : await this.whyOf(c.id), balance: av.balance, balanceKnown: av.known, state: st ? this.pub(st, cfg) : null, now: this.now() };
  }
  private pub(s: AwState, cfg: AwCfg) {
    const inflight = this.open(s).length; const cur = cfg.packs.find((p) => p.id === s.pack?.id) || null;
    return { on: s.on, paused: s.paused, left: s.left, total: s.pack?.wars ?? s.bought, completed: s.completed, inflight, spent: s.spent, renewals: s.renewals, pack: s.pack, packNow: cur, buyer: s.buyer, stopped: s.stopped || null, renew: s.renew ? { on: s.renew.on, max: s.renew.max, count: s.renew.count, status: s.renew.status, by: s.renew.by, pack: s.renew.pack, changed: !!cur && (cur.diamonds !== s.renew.pack.diamonds || cur.wars !== s.renew.pack.wars) } : null };
  }

  // ---------------------------------------------------------------- satın alma
  /** V4.3.248: app.ts bağlar. */ sec?: import('./shop').SecFn; heldOf?: (uid: number) => Promise<number>;
  async buy(uid: number, o: { packId: string; opId: string; renew?: boolean; maxRenew?: number; price?: number }): Promise<any> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const cid = c.id;
      const fail = async (error: string, extra: Record<string, unknown> = {}) => { await this.log({ clanId: cid, uid, kind: 'buy_fail', ok: false, detail: error, pack: o.packId }); return { error, ...extra }; };
      if (!this.canManage(c, uid)) return fail('forbidden'); if (!/^[A-Za-z0-9_-]{8,64}$/.test(o.opId || '')) return fail('invalid');
      const dup = (await this.store.kvGet(`awop:${uid}:${o.opId}`)) as any; if (dup) return { ...dup, replay: true };
      { const sx = await this.state(cid); if (sx?.ops?.includes(o.opId)) { await this.flush(sx); return { ok: true as const, state: this.pub(sx, await this.cfg()), balance: (await this.available(uid)).balance, replay: true }; } } /* işlem yazılmış ama yanıt kaydı yarım kalmış */
      const cfg = await this.cfg(); if (!cfg.enabled || (await this.store.kvGet(`autowar:stop:${cid}`))) return fail('disabled');
      const pack = cfg.packs.find((p) => p.id === o.packId); if (!pack) return fail('unknown_pack'); if (o.price !== undefined && o.price !== pack.diamonds) { const old = ((await this.store.kvGet('autowar:prices')) as Record<string, number[]> | undefined)?.[pack.id] || []; const was = old.includes(o.price); await this.sec?.({ uid, kind: was ? 'price_stale' : 'price_manip', op: 'Otomatik Savaş paketi', product: `${pack.wars} savaş`, server: pack.diamonds, client: o.price, diff: o.price - pack.diamonds, tx: o.opId, dk: `${pack.id}:${o.price}`, src: 'Klan', reason: was ? 'Cihaz eski fiyatı gösteriyordu; güncel fiyat gönderildi' : 'Cihazın bildirdiği fiyat sunucudaki fiyattan farklı', risk: was ? 'low' : o.price < pack.diamonds ? 'high' : 'low', result: was ? 'safe' : 'blocked' }); return fail('price_changed', { price: pack.diamonds }); } await this.store.kvUpdate<Record<string, number[]>>('autowar:prices', (c) => (c?.[pack.id]?.includes(pack.diamonds) ? undefined : { ...(c || {}), [pack.id]: [...(c?.[pack.id] || []), pack.diamonds].slice(-10) }));
      const wantRenew = !!o.renew; if (wantRenew && !cfg.renewEnabled) return fail('renew_disabled');
      const maxRenew = Math.max(0, Math.min(1000, Math.floor(num(o.maxRenew)))); const s0 = (await this.state(cid)) || this.empty(cid);
      if (s0.left + pack.wars > cfg.maxWarsPerClan) return fail('limit_wars');
      if (cfg.maxActiveClans > 0 && !(s0.on && s0.left > 0)) { const act = (await this.allStates()).filter((x) => x.on && !x.paused && x.left > 0 && !x.stopped).length; if (act >= cfg.maxActiveClans) return fail('limit_clans'); }
      const av = await this.available(uid); if (av.balance < pack.diamonds) return fail('insufficient', { balance: av.balance, price: pack.diamonds, known: av.known });
      const t = this.now(); const before = av.balance;
      const s = s0; s.owed = [...(s.owed || []), { id: `buy:${uid}:${o.opId}`, uid, clanId: cid, amount: pack.diamonds, kind: 'buy', at: t }]; s.ops = [...(s.ops || []), o.opId].slice(-50); s.on = true; s.paused = false; s.left += pack.wars; s.bought += pack.wars; s.spent += pack.diamonds; s.pack = pack; s.buyer = uid; delete s.stopped;
      if (wantRenew) s.renew = { on: true, by: uid, max: maxRenew, count: 0, pack, status: 'ok', at: t }; else if (s.renew) s.renew = { ...s.renew, on: false };
      delete s.bad; await this.put(s); await this.flush(s);
      const res = { ok: true as const, state: this.pub(s, cfg), balance: before - pack.diamonds, debit: { id: `buy:${uid}:${o.opId}`, amount: pack.diamonds } };
      await this.store.kvPut(`awop:${uid}:${o.opId}`, res); await this.log({ clanId: cid, uid, kind: 'buy', ok: true, pack: pack.id, diamonds: pack.diamonds, before, after: before - pack.diamonds, left: s.left });
      if (wantRenew) await this.log({ clanId: cid, uid, kind: 'renew_on', ok: true, pack: pack.id, detail: `max:${maxRenew}` });
      return res;
    });
  }

  // ---------------------------------------------------------------- yönetim: yenileme / duraklat
  async setRenew(uid: number, o: { on: boolean; maxRenew?: number; confirm?: boolean }): Promise<any> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const cfg = await this.cfg(); const s = await this.state(c.id); if (!s || !s.pack) return { error: 'no_pack' };
      if (!this.canManage(c, uid)) { await this.log({ clanId: c.id, uid, kind: 'renew_fail', ok: false, detail: 'forbidden' }); return { error: 'forbidden' }; }
      const t = this.now();
      if (o.on) {
        if (!cfg.renewEnabled) return { error: 'renew_disabled' };
        const cur = cfg.packs.find((p) => p.id === s.pack!.id); if (!cur) return { error: 'pack_removed' };
        const changed = cur.diamonds !== (s.renew?.pack.diamonds ?? s.pack.diamonds) || cur.wars !== (s.renew?.pack.wars ?? s.pack.wars);
        if (changed && !o.confirm) return { error: 'confirm_required', pack: cur };
        const max = Math.max(0, Math.min(1000, Math.floor(num(o.maxRenew ?? s.renew?.max))));
        /* kapalı ya da limiti dolmuş talimat yeniden açılınca sayaç sıfırdan başlar; açık talimatta (fiyat onayı) sürer */ const live = !!s.renew?.on && s.renew.status !== 'ended'; s.renew = { on: true, by: uid, max, count: live ? s.renew!.count : 0, pack: cur, status: 'ok', at: t }; s.pack = cur; await this.put(s); await this.log({ clanId: c.id, uid, kind: 'renew_on', ok: true, pack: cur.id, detail: `max:${max}` }); await this.renewIfDue(s);
      } else { if (s.renew) { s.renew = { ...s.renew, on: false, status: 'ok', at: t }; await this.put(s); } await this.log({ clanId: c.id, uid, kind: 'renew_off', ok: true }); }
      return { ok: true as const, state: this.pub(s, cfg) };
    });
  }
  async setPaused(uid: number, paused: boolean): Promise<any> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const cfg = await this.cfg(); const s = await this.state(c.id); if (!s || !s.on) return { error: 'no_pack' };
      if (!this.canManage(c, uid)) { await this.log({ clanId: c.id, uid, kind: 'pause_fail', ok: false, detail: 'forbidden' }); return { error: 'forbidden' }; }
      if (!paused && (!cfg.enabled || (await this.store.kvGet(`autowar:stop:${c.id}`)))) return { error: 'disabled' };
      s.paused = paused; await this.put(s); await this.log({ clanId: c.id, uid, kind: paused ? 'pause' : 'resume', ok: true, left: s.left }); if (!paused) await this.renewIfDue(s); return { ok: true as const, state: this.pub(s, cfg) };
    });
  }

  // ---------------------------------------------------------------- savaş motoru bağlantıları
  /** Otomatik ekip kurulabilir mi? (açık, duraklatılmamış, hak var, önceki ücretli savaş bitmiş) */
  async canStart(clanId: number): Promise<boolean> {
    const cfg = await this.cfg(); if (!cfg.enabled || (await this.store.kvGet(`autowar:stop:${clanId}`))) return false; const s = await this.state(clanId);
    return !!s && s.on && !s.paused && !s.stopped && s.left > 0; // V4.3.198: önceki savaşın bitmesi beklenmez; ekipler bağımsız arar, hak arama sırasında rezerve sayılır
  }
  /** V4.3.198: otomatik aramanın gerçek durumu (kullanıcıya ve yönetim loguna). Yalnız durum DEĞİŞİNCE loglanır. */
  static WHY: Record<string, string> = { waiting_members: 'Uygun üye bekleniyor.', members_busy: 'Üyeler devam eden savaşta veya arama kuyruğunda.', need_real: 'Yapay zekâ kuralı: ekip için yeterli gerçek üye yok.', ai_off: 'Yapay zekâ oyuncuları savaşa kapalı veya etkin değil.', server_error: 'Sunucu hatası; arama yeniden denenecek.', searching: 'Rakip aranıyor.', daily_limit: 'Günlük savaş limiti doldu.', no_rights: 'Savaş hakkı kalmadı.', last_wars: 'Son savaşlar sürüyor; savaş hakkı bitti.', paused: 'Otomatik savaş duraklatıldı.', admin_off: 'Otomatik savaş yönetim tarafından durduruldu.', insufficient: 'Bakiye yetersiz; yenileme bekliyor. Elmas yeterli olunca kendiliğinden devam eder.', renewing: 'Paket yenileniyor.', repairing: 'Yarım kalan yenileme onarılıyor.', confirm: 'Paket fiyatı değişti; yenileme için onay bekleniyor.', renew_limit: 'Yenileme limiti doldu.', renew_ended: 'Otomatik yenileme sona erdi; savaş hakkı kalmadı.', renew_admin_off: 'Otomatik yenileme yönetim tarafından kapalı.', system_off: 'Otomatik Savaş şu an kapalı.' };
  async setWhy(clanId: number, code: string, extra: Record<string, number> = {}): Promise<void> {
    const k = `autowar:why:${clanId}`; const cur = (await this.store.kvGet(k)) as { code: string; at: number; extra?: Record<string, number> } | undefined; const same = cur && cur.code === code && JSON.stringify(cur.extra || {}) === JSON.stringify(extra); if (same) return;
    await this.store.kvPut(k, { code, at: this.now(), extra }); if (!cur || cur.code !== code) await this.log({ clanId, uid: 0, kind: 'status', ok: code === 'searching', detail: `${code}: ${AutoWar.WHY[code] || code}${extra.eligible != null ? ` (uygun üye ${extra.eligible}${extra.members != null ? `; klan ${extra.members}, meşgul ${extra.busy ?? 0}, seçilebilir değil ${extra.optout ?? 0}, yasaklı ${extra.banned ?? 0}, doğrulanmamış ${extra.unverified ?? 0}, yapay zekâ ${extra.ai ?? 0}` : ''})` : ''} [sunucu ${this.build}]` });
  }
  async whyOf(clanId: number): Promise<{ code: string; text: string; extra?: Record<string, number> } | null> { const w = (await this.store.kvGet(`autowar:why:${clanId}`)) as { code: string; extra?: Record<string, number> } | undefined; return w ? { code: w.code, text: AutoWar.WHY[w.code] || w.code, extra: w.extra } : null; }
  /** V4.3.198+: işlem anında (satın alma / devam / yenileme) rakip aramayı SUNUCUDA hemen çalıştırır; yanıt güncel durumu taşır. Tekrar çağrı çift ekip kurmaz (kuyruktaki ücretli ekip rezerv sayılır). */
  async kickNow(uid: number): Promise<{ code: string; text: string; extra?: Record<string, number> } | null> {
    try { await this.kick?.(); } catch (e) { console.error('[autowar] kick', e); } const c = await this.clans.clanOf(uid); return c ? this.whyOf(c.id) : null;
  }
  /** Kullanıcıya gösterilen durum: hak bittiyse kayıttan anlık hesaplanır; "0 hak" hiçbir zaman açıklamasız kalmaz. */
  private idle(s: AwState, cfg: AwCfg): string | null {
    if (s.paused) return 'paused'; if (!cfg.enabled) return 'system_off'; if (s.owed?.length) return 'repairing'; if (s.left > 0) return null; const r = s.renew;
    if (r?.on && r.status !== 'ended') return s.bad ? 'server_error' : r.status === 'insufficient' ? 'insufficient' : r.status === 'confirm' ? 'confirm' : !cfg.renewEnabled ? 'renew_admin_off' : 'renewing';
    if (this.open(s).length) return 'last_wars'; return r?.end === 'max' || r?.end === 'cap' ? 'renew_limit' : r?.status === 'ended' ? 'renew_ended' : 'no_rights';
  }
  private async whyNow(s: AwState, cfg: AwCfg) { if (await this.store.kvGet(`autowar:stop:${s.clanId}`)) return { code: 'admin_off', text: AutoWar.WHY.admin_off }; const k = s.on ? this.idle(s, cfg) : null; if (k) return { code: k, text: AutoWar.WHY[k] }; const w = await this.whyOf(s.clanId); return w && AutoWar.EMPTY.has(w.code) && s.left > 0 ? { code: 'active', text: 'Otomatik savaş aktif.' } : w; }
  /** yalnız hak yokken geçerli durumlar (hak gelince eski metin gösterilmez) */ static EMPTY = new Set(['no_rights', 'last_wars', 'renewing', 'repairing', 'insufficient', 'confirm', 'renew_limit', 'renew_ended', 'renew_admin_off', 'system_off', 'paused', 'admin_off']);
  async rights(clanId: number): Promise<number> { return (await this.state(clanId))?.left ?? 0; }
  async activeClans(): Promise<number[]> { const out: number[] = []; for (const s of await this.allStates()) if (s.on && !s.paused && s.left > 0 && s.clanId > 0 && (await this.canStart(s.clanId))) out.push(s.clanId); return out; }
  private mk = (cid: number, wid: string) => `awwar:${cid}:${wid}`;
  private async knows(s: AwState, warId: string): Promise<boolean> { return s.started.includes(warId) || s.done.includes(warId) || !!(await this.store.kvGet(this.mk(s.clanId, warId))); }
  /** Geçmiş temizliği: yalnız TAMAMLANMIŞ savaşlar listeden çıkar ve savaş başına kalıcı işaret bırakır; süren savaş hiçbir zaman silinmez. */
  private async trim(s: AwState): Promise<void> { if (s.done.length <= KEEP) return; const drop = s.done.slice(0, s.done.length - KEEP); for (const id of drop) await this.store.kvPut(this.mk(s.clanId, id), { st: 'done' }); const d = new Set(drop); s.done = s.done.slice(-KEEP); s.started = s.started.filter((x) => !d.has(x)); }
  private take(s: AwState, warId: string) { s.started.push(warId); s.left = Math.max(0, s.left - 1); }
  private finish(s: AwState, warId: string) { s.done.push(warId); if (s.completed < s.bought - s.left) s.completed++; }
  /** Savaş başarıyla kuruldu: hak tek kez düşer (savaş kimliğine göre idempotent). Son hak kullanıldıysa paket hemen yenilenir; süren savaşlar beklenmez. */
  async consume(clanId: number, warId: string): Promise<void> {
    await this.run(async () => { const s = await this.state(clanId); if (!s || (await this.knows(s, warId))) return; this.take(s, warId); await this.put(s); await this.log({ clanId, uid: 0, kind: 'war_start', ok: true, war: warId, left: s.left }); await this.safeRenew(s); });
  }
  /** Savaş tamamlandı: sayaç bir kez artar. */
  async complete(clanId: number, warId: string): Promise<void> {
    await this.run(async () => {
      const s = await this.state(clanId); if (!s || s.done.includes(warId)) return; if (!s.started.includes(warId)) { if (await this.knows(s, warId)) return; this.take(s, warId); await this.log({ clanId, uid: 0, kind: 'start_repair', ok: true, war: warId, left: s.left }); } this.finish(s, warId); await this.trim(s); await this.put(s);
      await this.log({ clanId, uid: 0, kind: 'war_done', ok: true, war: warId, left: s.left }); await this.safeRenew(s);
    });
  }
  /** Sunucu hatası / yönetici iptali nedeniyle düşen savaş: hak iade edilir (tek kez). */
  async refund(clanId: number, warId: string, reason: string): Promise<boolean> {
    return this.run(async () => { const s = await this.state(clanId); if (!s || !s.started.includes(warId) || s.done.includes(warId)) return false; await this.giveBack(s, warId); await this.log({ clanId, uid: 0, kind: 'refund', ok: true, war: warId, left: s.left, reason }); return true; });
  }

  // ---------------------------------------------------------------- otomatik yenileme
  /** Yenileme hatası çağıranı (savaş kurulumu, diğer klanlar) etkilemez; sonraki bakımda yeniden denenir. */
  private async safeRenew(s: AwState): Promise<void> { try { await this.renewIfDue(s); } catch (e) { console.error('[autowar] renew', s.clanId, e); await this.failed(s.clanId, e); } }
  private async failed(clanId: number, e: unknown): Promise<void> { try { const s = await this.state(clanId); if (s && !s.bad) { s.bad = true; s.lastFail = { at: this.now(), code: 'server_error' }; await this.put(s); await this.log({ clanId, uid: 0, kind: 'renew_fail', ok: false, detail: 'server_error', reason: String((e as any)?.message || e).slice(0, 160) }); } await this.setWhy(clanId, 'server_error'); } catch { /* depo da erişilemez durumda: sonraki bakım */ } }
  /** Hakla birlikte yazılmış elmas düşümlerini deftere işler. Aynı kimlik ikinci kez yazılmaz; yarıda kalırsa bakım tamamlar. */
  private async flush(s: AwState, repair = false): Promise<void> {
    if (!s.owed?.length) return; for (const { key, ...d } of s.owed) { await this.addDebit(d); if (key) await this.store.kvPut(key, { id: d.id, at: d.at, by: d.uid, phase: 'done' } as RenewOp); if (repair) await this.log({ clanId: s.clanId, uid: d.uid, kind: 'debit_repair', ok: true, diamonds: d.amount, reason: d.id }); }
    delete s.owed; await this.put(s);
  }
  private async renewIfDue(s: AwState): Promise<void> {
    if (s.left > 0) return; /* rezerve (rakip arayan) ekiplerin hakkı da "left" içindedir: 0 ise tüm haklar kullanılmıştır, süren savaşların bitmesi beklenmez */
    const cid = s.clanId, key = `awren:${cid}:${s.cycle}`, id = `renew:${cid}:${s.cycle}`; const cfg = await this.cfg(); const c = await this.clans.getClan(cid);
    const op = (await this.store.kvGet(key)) as RenewOp | undefined; const half = !!op && op.phase !== 'refunded'; const deb = half ? (await this.debits(op!.by)).find((d) => d.id === id) : undefined;
    if (deb) { /* eski sürümde elmas düşülmüş, hak verilmeden sunucu kapanmış: eksik hak tanımlanır, elmas yeniden düşülmez; klan artık yoksa elmas iade edilir */
      if (!c) { await this.store.kvPut(key, { ...op!, id, phase: 'refunded' }); /* düşüm kaydı durur, karşılığı iade yönergesiyle verilir: cihaz düşümü uygulamış olsa da olmasa da net sonuç sıfırdır */ await this.credit?.(deb.uid, id, deb.amount, 'Yarım kalan Otomatik Savaş yenilemesinin iadesi'); await this.log({ clanId: cid, uid: deb.uid, kind: 'renew_refund', ok: true, diamonds: deb.amount, reason: id }); return; }
      const pack = op!.pack || [s.renew?.pack, s.pack, ...cfg.packs].find((p) => p && p.diamonds === deb.amount) || s.pack!; if (s.renew?.on) s.renew.count++; await this.grant(s, pack, deb.uid, id, key, false); await this.log({ clanId: cid, uid: deb.uid, kind: 'renew_repair', ok: true, pack: pack.id, left: s.left, reason: id }); return;
    }
    const r = s.renew; if (!r || !r.on || r.status === 'ended' || s.paused) return;
    const off = async (why: string) => { r.on = false; r.status = 'ended'; r.end = why; s.lastFail = { at: this.now(), code: why }; await this.put(s); await this.log({ clanId: cid, uid: r.by, kind: 'renew_cancel', ok: true, detail: why }); this.tell(r.by, `awoff:${cid}:${s.cycle}:${why}`, 'awRenewOff', { n: r.count }); };
    if (!cfg.renewEnabled || !cfg.enabled || (await this.store.kvGet(`autowar:stop:${cid}`))) return; // yönetici kapattıysa beklet (iptal etme)
    if (r.max > 0 && r.count >= r.max) return void (await off('max'));
    if (cfg.maxRenewCap > 0 && r.count >= cfg.maxRenewCap) return void (await off('cap'));
    if (!c || !c.members[r.by] || !this.canManage(c, r.by)) return void (await off('member_left'));
    const cur = cfg.packs.find((p) => p.id === r.pack.id); if (!cur) return void (await off('pack_removed'));
    if (cur.diamonds !== r.pack.diamonds || cur.wars !== r.pack.wars) { if (r.status !== 'confirm') { r.status = 'confirm'; s.lastFail = { at: this.now(), code: 'confirm' }; await this.put(s); await this.log({ clanId: cid, uid: r.by, kind: 'renew_confirm', ok: false, detail: `${r.pack.diamonds}->${cur.diamonds}` }); this.tell(r.by, `awconf:${cid}:${s.cycle}`, 'awRenewConfirm', { price: cur.diamonds, wars: cur.wars }); } return; }
    const av = await this.available(r.by);
    if (av.balance < cur.diamonds) { const code = av.known ? 'insufficient' : 'balance_unknown'; if (r.status !== 'insufficient' || s.lastFail?.code !== code) { const first = r.status !== 'insufficient'; r.status = 'insufficient'; s.lastFail = { at: this.now(), code }; await this.put(s); await this.log({ clanId: cid, uid: r.by, kind: 'renew_fail', ok: false, detail: code, pack: cur.id, before: av.balance, reason: id }); if (first) this.tell(r.by, `awlow:${cid}:${s.cycle}`, 'awRenewLow', { price: cur.diamonds }); } return; }
    await this.store.kvPut(key, { id, at: this.now(), by: r.by, pack: cur, phase: 'started' } as RenewOp); // işlem kaydı: buradan sonra kapanırsa hiçbir şey düşmemiştir, aynı kimlikle yeniden denenir
    r.count++; r.status = 'ok'; r.pack = cur; await this.grant(s, cur, r.by, id, key, true);
    if (half) await this.log({ clanId: cid, uid: r.by, kind: 'renew_repair', ok: true, pack: cur.id, left: s.left, reason: id });
    await this.log({ clanId: cid, uid: r.by, kind: 'renew', ok: true, pack: cur.id, diamonds: cur.diamonds, before: av.balance, after: av.balance - cur.diamonds, left: s.left, reason: id });
    this.tell(r.by, `awok:${cid}:${s.cycle}`, 'awRenewOk', { wars: cur.wars, price: cur.diamonds });
  }
  /** Hak + düşüm borcu + dönem artışı TEK yazmadır: ya hepsi olur ya hiçbiri. */
  private async grant(s: AwState, pack: AwPack, uid: number, id: string, key: string, charge: boolean): Promise<void> {
    const t = this.now(); s.cycle++; s.left += pack.wars; s.bought += pack.wars; s.spent += pack.diamonds; s.renewals++; s.pack = pack; s.lastRenew = { id, at: t, wars: pack.wars, diamonds: pack.diamonds }; delete s.bad; if (s.renew?.on && s.renew.status === 'insufficient') s.renew.status = 'ok'; if (charge) s.owed = [...(s.owed || []), { id, uid, clanId: s.clanId, amount: pack.diamonds, kind: 'renew', at: t, key }];
    await this.put(s); if (charge) await this.flush(s); else await this.store.kvPut(key, { id, at: t, by: uid, pack, phase: 'done' } as RenewOp); this.kickSoon();
  }
  private async giveBack(s: AwState, warId: string): Promise<void> { await this.store.kvPut(this.mk(s.clanId, warId), { st: 'refund' }); s.started = s.started.filter((x) => x !== warId); s.left += 1; await this.put(s); }
  private open(s: AwState): string[] { const d = new Set(s.done); return s.started.filter((x) => !d.has(x)); }
  /** Gerçek savaş kayıtlarıyla karşılaştırma: bitmiş ama sayılmamış savaşlar sayılır, düşmemiş haklar düşer, kaydı hiç oluşmamış savaşın hakkı iade edilir. Yalnız sayaç işler: puan/ödül üretmez. */
  private async reconcile(s: AwState, live: string[]): Promise<void> {
    for (const id of live) if (!(await this.knows(s, id))) { this.take(s, id); await this.put(s); await this.log({ clanId: s.clanId, uid: 0, kind: 'start_repair', ok: true, war: id, left: s.left }); }
    if (!this.warOf) return;
    for (const id of this.open(s)) { const st = await this.warOf(s.clanId, id); if (st === 'live') continue;
      if (st === 'done') { this.finish(s, id); await this.trim(s); await this.put(s); await this.log({ clanId: s.clanId, uid: 0, kind: 'done_repair', ok: true, war: id, left: s.left }); }
      else { await this.giveBack(s, id); await this.log({ clanId: s.clanId, uid: 0, kind: 'refund', ok: true, war: id, left: s.left, reason: 'savaş kaydı bulunamadı' }); } }
  }
  /** 15 saniyelik bakım (sunucu açılışında da çalışır): yarım kalan işlemler, eksik savaş kayıtları, bekleyen yenilemeler. */
  async tick(): Promise<void> {
    this.nextTick = this.now() + AW_TICK_MS;
    await this.run(async () => {
      const all = await this.allStates(); let live: { id: string; clans: number[] }[] = []; try { live = (await this.liveWars?.()) || []; } catch (e) { console.error('[autowar] liveWars', e); }
      for (const s0 of all) try { if (s0.owed?.length) { const s = await this.state(s0.clanId); if (s) await this.flush(s, true); } } catch (e) { console.error('[autowar] flush', s0.clanId, e); }
      for (const s0 of all) { try { await this.tickOne(s0.clanId, live.filter((w) => w.clans.includes(s0.clanId)).map((w) => w.id)); } catch (e) { console.error('[autowar] tick', s0.clanId, e); await this.failed(s0.clanId, e); } /* bir klanın hatası diğerlerini durdurmaz */ }
    });
  }
  private async tickOne(clanId: number, live: string[]): Promise<void> {
    const s = await this.state(clanId); if (!s) return; await this.reconcile(s, live); const r = s.renew;
    if (r?.on) { const c = await this.clans.getClan(clanId); if (!c || !c.members[r.by] || !this.canManage(c, r.by)) { r.on = false; r.status = 'ended'; r.end = 'member_left'; s.lastFail = { at: this.now(), code: 'member_left' }; await this.put(s); await this.log({ clanId, uid: r.by, kind: 'renew_cancel', ok: true, detail: 'member_left_or_no_perm' }); this.tell(r.by, `awoff:${clanId}:${s.cycle}:perm`, 'awRenewOff', { n: r.count }); } }
    await this.renewIfDue(s); if (s.bad) { delete s.bad; await this.put(s); }
    if (s.on) { const code = (await this.store.kvGet(`autowar:stop:${clanId}`)) ? 'admin_off' : this.idle(s, await this.cfg()); if (code) await this.setWhy(clanId, code); }
  }

  // ---------------------------------------------------------------- yönetim paneli
  async adminList() {
    const cfg = await this.cfg(); const rows: any[] = [];
    for (const s of await this.allStates()) { const c = await this.clans.getClan(s.clanId).catch(() => undefined); const adm = (await this.store.kvGet(`autowar:stop:${s.clanId}`)) as any; rows.push({ clanId: s.clanId, name: c?.name || `#${s.clanId}`, tag: (c as any)?.tag || '', ...this.pub(s, cfg), adminStopped: !!adm, adminReason: adm?.reason || '', at: s.at, ...(await this.adminExtra(s, cfg).catch(() => ({}))) }); }
    rows.sort((a, b) => b.at - a.at); return { cfg, clans: rows, active: rows.filter((r) => r.on && !r.paused && r.left > 0 && !r.adminStopped).length, totalSpent: rows.reduce((a, r) => a + r.spent, 0), totalLeft: rows.reduce((a, r) => a + r.left, 0) };
  }
  private async adminExtra(s: AwState, cfg: AwCfg) {
    const by = s.renew?.by || s.buyer; const av = by ? await this.available(by) : { balance: 0, known: false }; const pend = by ? (await this.debits(by)).filter((d) => !d.ackAt) : []; let missing = 0; if (this.warOf) for (const id of this.open(s)) if ((await this.warOf(s.clanId, id)) !== 'live') missing++;
    const op = (await this.store.kvGet(`awren:${s.clanId}:${s.cycle}`)) as RenewOp | undefined; const waiting = !!s.renew?.on && s.renew.status !== 'ended' && s.left <= 0; const why = await this.whyNow(s, cfg);
    return { by, byName: by ? await this.nameOf?.(by).catch(() => '') || '' : '', balance: av.balance, balanceKnown: av.known, reserved: (await this.reservedOf?.(s.clanId).catch(() => 0)) || 0, lastRenew: s.lastRenew || null, lastFail: s.lastFail ? { ...s.lastFail, text: AutoWar.REASON[s.lastFail.code] || s.lastFail.code } : null, pendingDebits: pend.length, pendingSum: pend.reduce((a, d) => a + d.amount, 0), missing, opId: op && op.phase !== 'refunded' ? `renew:${s.clanId}:${s.cycle}` : s.lastRenew?.id || '', opOpen: !!op && op.phase === 'started', nextTryAt: waiting ? this.nextTick : 0, why };
  }
  async adminStop(clanId: number, stop: boolean, reason: string, by: string): Promise<any> {
    return this.run(async () => {
      if (stop) { if ((reason || '').trim().length < 3) return { error: 'reason_required' }; await this.store.kvPut(`autowar:stop:${clanId}`, { by, reason: reason.trim().slice(0, 200), at: this.now() }); } else await this.store.kvDel(`autowar:stop:${clanId}`);
      await this.log({ clanId, uid: 0, kind: stop ? 'admin_stop' : 'admin_resume', ok: true, reason: reason?.slice(0, 200), detail: by }); return { ok: true as const };
    });
  }
  async adminRenewOff(clanId: number, by: string): Promise<any> {
    return this.run(async () => { const s = await this.state(clanId); if (!s?.renew) return { error: 'not_found' }; s.renew = { ...s.renew, on: false, status: 'ended', end: 'admin' }; await this.put(s); await this.log({ clanId, uid: 0, kind: 'admin_renew_off', ok: true, detail: by }); return { ok: true as const }; });
  }
}
