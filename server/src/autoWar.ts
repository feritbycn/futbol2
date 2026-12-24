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
export interface AwRenew { on: boolean; by: number; max: number; count: number; pack: AwPack; status: 'ok' | 'insufficient' | 'confirm' | 'ended'; at: number }
export interface AwState {
  clanId: number; on: boolean; paused: boolean; left: number; bought: number; completed: number; started: string[]; done: string[]; spent: number; renewals: number;
  pack: AwPack | null; buyer: number; cycle: number; renew: AwRenew | null; stopped?: { by: string; reason: string; at: number }; at: number; created: number;
}
export interface AwLog { at: number; clanId: number; uid: number; kind: string; ok: boolean; detail?: string; pack?: string; diamonds?: number; before?: number; after?: number; left?: number; war?: string; reason?: string }
interface Deb { id: string; uid: number; clanId: number; amount: number; kind: 'buy' | 'renew'; at: number; ackAt?: number }
type Err = { error: string };
const DAY = 86_400_000;
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

export class AutoWar {
  private chain: Promise<unknown> = Promise.resolve();
  notify?: (uid: number, key: string, tpl: 'awRenewOk' | 'awRenewLow' | 'awRenewConfirm' | 'awRenewOff', params: Record<string, string | number>) => Promise<unknown>;
  audit?: (e: any) => void; build = ''; /** satın alma/yenileme sonrası hazır ekibin hemen rakip aramasına başlaması için sunucu tarafından atanır */ kick?: () => void | Promise<unknown>;
  /** V4.3.223: savaşın gerçek durumu (savaş kaydından). Sunucu, savaş biterken yeniden başlarsa tamamlanma bildirimi kaybolabilir; bakım bununla telafi eder. */ warOf?: (clanId: number, warId: string) => Promise<'done' | 'live' | 'none'>;
  constructor(private store: Store, private clans: { can(c: Clan, uid: number, p: any): boolean; getClan(id: number): Promise<Clan | undefined>; clanOf(uid: number): Promise<Clan | undefined> }, private now: () => number = Date.now) {}
  private run<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.then(() => undefined, () => undefined); return r; }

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
  async logOf(clanId?: number, n = 200): Promise<AwLog[]> { return (((await this.store.kvGet(clanId ? `autowar:log:${clanId}` : 'autowar:log:all')) as AwLog[] | undefined) || []).slice(-n).reverse(); }

  // ---------------------------------------------------------------- elmas (sunucu doğrulaması + bekleyen düşüm)
  private async debits(uid: number): Promise<Deb[]> { return ((await this.store.kvGet(`awdeb:${uid}`)) as Deb[] | undefined) || []; }
  /** Kullanılabilir elmas = son eşitlenen bakiye − henüz yansımamış (onaysız veya onaydan sonra eşitlenmemiş) düşümler. */
  async available(uid: number): Promise<{ balance: number; known: boolean }> {
    const prof = (await this.store.kvGet(`prof:${uid}`)) as { diamonds?: number; at?: number } | undefined; const known = typeof prof?.diamonds === 'number';
    const pend = (await this.debits(uid)).filter((d) => !d.ackAt || (prof?.at ?? 0) <= d.ackAt).reduce((a, d) => a + d.amount, 0);
    return { balance: Math.max(0, Math.floor(num(prof?.diamonds)) - pend), known };
  }
  private async addDebit(d: Deb) { await this.store.kvUpdate<Deb[]>(`awdeb:${d.uid}`, (c) => { const l = (c || []).filter((x) => !(x.ackAt && this.now() - x.ackAt > 30 * DAY)); if (l.some((x) => x.id === d.id)) return undefined; return [...l, d].slice(-100); }); }
  async pendingDebits(uid: number): Promise<Deb[]> { return (await this.debits(uid)).filter((d) => !d.ackAt); }
  async ackDebits(uid: number, ids: string[]): Promise<{ ok: true; acked: number }> { let n = 0; await this.store.kvUpdate<Deb[]>(`awdeb:${uid}`, (c) => { const t = this.now(); const l = (c || []).map((d) => { if (!d.ackAt && ids.includes(d.id)) { n++; return { ...d, ackAt: t }; } return d; }); return l; }); return { ok: true, acked: n }; }

  // ---------------------------------------------------------------- görünüm
  private canManage(c: Clan, uid: number) { return this.clans.can(c, uid, 'war'); }
  async view(uid: number) {
    const c = await this.clans.clanOf(uid); const cfg = await this.cfg(); if (!c) return { error: 'no_clan' } as Err;
    const st = (await this.state(c.id)) || null; const av = await this.available(uid); const adminOff = !!(await this.store.kvGet(`autowar:stop:${c.id}`));
    return { enabled: cfg.enabled && !adminOff, globalEnabled: cfg.enabled, adminStopped: adminOff, renewEnabled: cfg.renewEnabled, maxRenewCap: cfg.maxRenewCap, packs: cfg.packs, canManage: this.canManage(c, uid), build: this.build, why: await this.whyOf(c.id), balance: av.balance, balanceKnown: av.known, state: st ? this.pub(st, cfg) : null, now: this.now() };
  }
  private pub(s: AwState, cfg: AwCfg) {
    const inflight = this.open(s).length; const cur = cfg.packs.find((p) => p.id === s.pack?.id) || null;
    return { on: s.on, paused: s.paused, left: s.left, total: s.pack?.wars ?? s.bought, completed: s.completed, inflight, spent: s.spent, renewals: s.renewals, pack: s.pack, packNow: cur, buyer: s.buyer, stopped: s.stopped || null, renew: s.renew ? { on: s.renew.on, max: s.renew.max, count: s.renew.count, status: s.renew.status, by: s.renew.by, pack: s.renew.pack, changed: !!cur && (cur.diamonds !== s.renew.pack.diamonds || cur.wars !== s.renew.pack.wars) } : null };
  }

  // ---------------------------------------------------------------- satın alma
  async buy(uid: number, o: { packId: string; opId: string; renew?: boolean; maxRenew?: number }): Promise<any> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const cid = c.id;
      const fail = async (error: string, extra: Record<string, unknown> = {}) => { await this.log({ clanId: cid, uid, kind: 'buy_fail', ok: false, detail: error, pack: o.packId }); return { error, ...extra }; };
      if (!this.canManage(c, uid)) return fail('forbidden'); if (!/^[A-Za-z0-9_-]{8,64}$/.test(o.opId || '')) return fail('invalid');
      const dup = (await this.store.kvGet(`awop:${uid}:${o.opId}`)) as any; if (dup) return { ...dup, replay: true };
      const cfg = await this.cfg(); if (!cfg.enabled || (await this.store.kvGet(`autowar:stop:${cid}`))) return fail('disabled');
      const pack = cfg.packs.find((p) => p.id === o.packId); if (!pack) return fail('unknown_pack');
      const wantRenew = !!o.renew; if (wantRenew && !cfg.renewEnabled) return fail('renew_disabled');
      const maxRenew = Math.max(0, Math.min(1000, Math.floor(num(o.maxRenew)))); const s0 = (await this.state(cid)) || this.empty(cid);
      if (s0.left + pack.wars > cfg.maxWarsPerClan) return fail('limit_wars');
      if (cfg.maxActiveClans > 0 && !(s0.on && s0.left > 0)) { const act = (await this.allStates()).filter((x) => x.on && !x.paused && x.left > 0 && !x.stopped).length; if (act >= cfg.maxActiveClans) return fail('limit_clans'); }
      const av = await this.available(uid); if (av.balance < pack.diamonds) return fail('insufficient', { balance: av.balance, price: pack.diamonds, known: av.known });
      const t = this.now(); const before = av.balance;
      await this.addDebit({ id: `buy:${uid}:${o.opId}`, uid, clanId: cid, amount: pack.diamonds, kind: 'buy', at: t });
      const s = s0; s.on = true; s.paused = false; s.left += pack.wars; s.bought += pack.wars; s.spent += pack.diamonds; s.pack = pack; s.buyer = uid; delete s.stopped;
      if (wantRenew) s.renew = { on: true, by: uid, max: maxRenew, count: 0, pack, status: 'ok', at: t }; else if (s.renew) s.renew = { ...s.renew, on: false };
      await this.put(s);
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
        s.renew = { on: true, by: uid, max, count: s.renew?.count ?? 0, pack: cur, status: 'ok', at: t }; s.pack = cur; await this.put(s); await this.log({ clanId: c.id, uid, kind: 'renew_on', ok: true, pack: cur.id, detail: `max:${max}` });
      } else { if (s.renew) { s.renew = { ...s.renew, on: false, status: 'ok', at: t }; await this.put(s); } await this.log({ clanId: c.id, uid, kind: 'renew_off', ok: true }); }
      return { ok: true as const, state: this.pub(s, cfg) };
    });
  }
  async setPaused(uid: number, paused: boolean): Promise<any> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const cfg = await this.cfg(); const s = await this.state(c.id); if (!s || !s.on) return { error: 'no_pack' };
      if (!this.canManage(c, uid)) { await this.log({ clanId: c.id, uid, kind: 'pause_fail', ok: false, detail: 'forbidden' }); return { error: 'forbidden' }; }
      if (!paused && (!cfg.enabled || (await this.store.kvGet(`autowar:stop:${c.id}`)))) return { error: 'disabled' };
      s.paused = paused; await this.put(s); await this.log({ clanId: c.id, uid, kind: paused ? 'pause' : 'resume', ok: true, left: s.left }); return { ok: true as const, state: this.pub(s, cfg) };
    });
  }

  // ---------------------------------------------------------------- savaş motoru bağlantıları
  /** Otomatik ekip kurulabilir mi? (açık, duraklatılmamış, hak var, önceki ücretli savaş bitmiş) */
  async canStart(clanId: number): Promise<boolean> {
    const cfg = await this.cfg(); if (!cfg.enabled || (await this.store.kvGet(`autowar:stop:${clanId}`))) return false; const s = await this.state(clanId);
    return !!s && s.on && !s.paused && !s.stopped && s.left > 0; // V4.3.198: önceki savaşın bitmesi beklenmez; ekipler bağımsız arar, hak arama sırasında rezerve sayılır
  }
  /** V4.3.198: otomatik aramanın gerçek durumu (kullanıcıya ve yönetim loguna). Yalnız durum DEĞİŞİNCE loglanır. */
  static WHY: Record<string, string> = { waiting_members: 'Uygun üye bekleniyor.', members_busy: 'Üyeler devam eden savaşta veya arama kuyruğunda.', need_real: 'Yapay zekâ kuralı: ekip için yeterli gerçek üye yok.', ai_off: 'Yapay zekâ oyuncuları savaşa kapalı veya etkin değil.', server_error: 'Sunucu hatası; arama yeniden denenecek.', searching: 'Rakip aranıyor.', daily_limit: 'Günlük savaş limiti doldu.', no_rights: 'Savaş hakkı kalmadı.', last_wars: 'Son savaşlar bitince paket otomatik yenilenecek.', paused: 'Otomatik savaş duraklatıldı.', admin_off: 'Otomatik savaş yönetim tarafından durduruldu.', insufficient: 'Bakiye yetersiz; yenileme bekliyor.' };
  async setWhy(clanId: number, code: string, extra: Record<string, number> = {}): Promise<void> {
    const k = `autowar:why:${clanId}`; const cur = (await this.store.kvGet(k)) as { code: string; at: number; extra?: Record<string, number> } | undefined; const same = cur && cur.code === code && JSON.stringify(cur.extra || {}) === JSON.stringify(extra); if (same) return;
    await this.store.kvPut(k, { code, at: this.now(), extra }); if (!cur || cur.code !== code) await this.log({ clanId, uid: 0, kind: 'status', ok: code === 'searching', detail: `${code}: ${AutoWar.WHY[code] || code}${extra.eligible != null ? ` (uygun üye ${extra.eligible}${extra.members != null ? `; klan ${extra.members}, meşgul ${extra.busy ?? 0}, seçilebilir değil ${extra.optout ?? 0}, yasaklı ${extra.banned ?? 0}, doğrulanmamış ${extra.unverified ?? 0}, yapay zekâ ${extra.ai ?? 0}` : ''})` : ''} [sunucu ${this.build}]` });
  }
  async whyOf(clanId: number): Promise<{ code: string; text: string; extra?: Record<string, number> } | null> { const w = (await this.store.kvGet(`autowar:why:${clanId}`)) as { code: string; extra?: Record<string, number> } | undefined; return w ? { code: w.code, text: AutoWar.WHY[w.code] || w.code, extra: w.extra } : null; }
  /** V4.3.198+: işlem anında (satın alma / devam / yenileme) rakip aramayı SUNUCUDA hemen çalıştırır; yanıt güncel durumu taşır. Tekrar çağrı çift ekip kurmaz (kuyruktaki ücretli ekip rezerv sayılır). */
  async kickNow(uid: number): Promise<{ code: string; text: string; extra?: Record<string, number> } | null> {
    try { await this.kick?.(); } catch (e) { console.error('[autowar] kick', e); } const c = await this.clans.clanOf(uid); return c ? this.whyOf(c.id) : null;
  }
  async rights(clanId: number): Promise<number> { return (await this.state(clanId))?.left ?? 0; }
  async activeClans(): Promise<number[]> { const out: number[] = []; for (const s of await this.allStates()) if (s.on && !s.paused && s.left > 0 && s.clanId > 0 && (await this.canStart(s.clanId))) out.push(s.clanId); return out; }
  /** Savaş başarıyla kuruldu: hak tek kez düşer (savaş kimliğine göre idempotent). */
  async consume(clanId: number, warId: string): Promise<void> {
    await this.run(async () => { const s = await this.state(clanId); if (!s || s.started.includes(warId)) return; s.started.push(warId); s.started = s.started.slice(-400); s.left = Math.max(0, s.left - 1); await this.put(s); await this.log({ clanId, uid: 0, kind: 'war_start', ok: true, war: warId, left: s.left }); });
  }
  /** Savaş tamamlandı: sayaç artar; paket bittiyse yenileme dener. */
  async complete(clanId: number, warId: string): Promise<void> {
    await this.run(async () => {
      const s = await this.state(clanId); if (!s || !s.started.includes(warId) || s.done.includes(warId)) return; s.done.push(warId); s.done = s.done.slice(-400); s.completed++; await this.put(s);
      await this.log({ clanId, uid: 0, kind: 'war_done', ok: true, war: warId, left: s.left }); await this.renewIfDue(s);
    });
  }
  /** Sunucu hatası / yönetici iptali nedeniyle düşen savaş: hak iade edilir (tek kez). */
  async refund(clanId: number, warId: string, reason: string): Promise<boolean> {
    return this.run(async () => { const s = await this.state(clanId); if (!s || !s.started.includes(warId) || s.done.includes(warId)) return false; s.started = s.started.filter((x) => x !== warId); s.left += 1; await this.put(s); await this.log({ clanId, uid: 0, kind: 'refund', ok: true, war: warId, left: s.left, reason }); return true; });
  }

  // ---------------------------------------------------------------- otomatik yenileme
  private async renewIfDue(s: AwState): Promise<void> {
    const r = s.renew; if (!r || !r.on || r.status === 'ended' || s.left > 0 || this.open(s).length) return; const cfg = await this.cfg(); const cid = s.clanId;
    const off = async (why: string, kind: 'renew_cancel') => { r.on = false; r.status = 'ended'; await this.put(s); await this.log({ clanId: cid, uid: r.by, kind, ok: true, detail: why }); try { await this.notify?.(r.by, `awoff:${cid}:${s.cycle}:${why}`, 'awRenewOff', { n: r.count }); } catch { /* bildirim hatası yenilemeyi bozmaz */ } };
    if (!cfg.renewEnabled || !cfg.enabled || (await this.store.kvGet(`autowar:stop:${cid}`))) return; // yönetici kapattıysa beklet (iptal etme)
    if (r.max > 0 && r.count >= r.max) return void (await off('max', 'renew_cancel'));
    if (cfg.maxRenewCap > 0 && r.count >= cfg.maxRenewCap) return void (await off('cap', 'renew_cancel'));
    const c = await this.clans.getClan(cid); if (!c || !c.members[r.by] || !this.canManage(c, r.by)) return void (await off('member_left', 'renew_cancel'));
    const cur = cfg.packs.find((p) => p.id === r.pack.id); if (!cur) return void (await off('pack_removed', 'renew_cancel'));
    if (cur.diamonds !== r.pack.diamonds || cur.wars !== r.pack.wars) { if (r.status !== 'confirm') { r.status = 'confirm'; await this.put(s); await this.log({ clanId: cid, uid: r.by, kind: 'renew_confirm', ok: false, detail: `${r.pack.diamonds}->${cur.diamonds}` }); try { await this.notify?.(r.by, `awconf:${cid}:${s.cycle}`, 'awRenewConfirm', { price: cur.diamonds, wars: cur.wars }); } catch { /* */ } } return; }
    const key = `awren:${cid}:${s.cycle}`; /* aynı paket aynı dönemde ikinci kez yenilenmez: dönem numarası hak verilirken aynı kayıtta artar. Anahtar var ama dönem artmamışsa yenileme yarıda kalmıştır (sunucu yeniden başladı) → tamamlanır; düşüm aynı kimlikle tek kez yazılır */ const half = !!(await this.store.kvGet(key)); const paid = half && (await this.debits(r.by)).some((d) => d.id === `renew:${cid}:${s.cycle}`);
    const av = await this.available(r.by);
    if (!paid && av.balance < cur.diamonds) { if (r.status !== 'insufficient') { r.status = 'insufficient'; await this.put(s); await this.log({ clanId: cid, uid: r.by, kind: 'renew_fail', ok: false, detail: 'insufficient', pack: cur.id, before: av.balance }); try { await this.notify?.(r.by, `awlow:${cid}:${s.cycle}`, 'awRenewLow', { price: cur.diamonds }); } catch { /* */ } } return; }
    if (!half && !(await this.store.kvPutIfAbsent(key, { at: this.now(), by: r.by }))) return;
    await this.addDebit({ id: `renew:${cid}:${s.cycle}`, uid: r.by, clanId: cid, amount: cur.diamonds, kind: 'renew', at: this.now() });
    s.cycle++; s.left = cur.wars; s.bought += cur.wars; s.spent += cur.diamonds; s.renewals++; s.pack = cur; r.count++; r.status = 'ok'; r.pack = cur; await this.put(s);
    await this.log({ clanId: cid, uid: r.by, kind: 'renew', ok: true, pack: cur.id, diamonds: cur.diamonds, before: av.balance, after: av.balance - cur.diamonds, left: s.left });
    try { await this.notify?.(r.by, `awok:${cid}:${s.cycle}`, 'awRenewOk', { wars: cur.wars, price: cur.diamonds }); } catch { /* */ }
  }
  private open(s: AwState): string[] { const d = new Set(s.done); return s.started.filter((x) => !d.has(x)); }
  /** Bitmiş ama tamamlandı sayılmamış savaşlar sayılır; kaydı hiç oluşmamış savaşın hakkı iade edilir. Tekrar çağrı zararsız. */
  private async reconcile(s: AwState): Promise<void> {
    if (!this.warOf) return; let ch = false;
    for (const id of this.open(s)) { const st = await this.warOf(s.clanId, id); if (st === 'live') continue; ch = true;
      if (st === 'done') { s.done.push(id); s.done = s.done.slice(-400); s.completed++; } else { s.started = s.started.filter((x) => x !== id); s.left++; }
      await this.put(s); await this.log({ clanId: s.clanId, uid: 0, kind: st === 'done' ? 'war_done' : 'refund', ok: true, war: id, left: s.left, reason: st === 'done' ? 'telafi: sunucu yeniden başlarken sayılmamış' : 'savaş kaydı yok' }); }
    if (ch) s.at = this.now();
  }
  /** Dakikalık bakım: bekleyen yenilemeler (bakiye sonradan yeterli olduysa), ayrılan/yetkisini yitiren talimat sahibi. */
  async tick(): Promise<void> {
    await this.run(async () => {
      for (const s0 of await this.allStates()) { try { await this.tickOne(s0.clanId); } catch (e) { console.error('[autowar] tick', s0.clanId, e); } /* bir klanın hatası diğerlerini durdurmaz */ }
    });
  }
  private async tickOne(clanId: number): Promise<void> {
    const s = await this.state(clanId); if (!s) return; await this.reconcile(s); if (s.on) { if (await this.store.kvGet(`autowar:stop:${s.clanId}`)) await this.setWhy(s.clanId, 'admin_off'); else if (s.paused) await this.setWhy(s.clanId, 'paused'); else if (s.left <= 0) await this.setWhy(s.clanId, s.renew?.on && s.renew.status === 'insufficient' ? 'insufficient' : s.renew?.on && this.open(s).length ? 'last_wars' : 'no_rights'); } const r = s.renew; if (!r || !r.on) return;
    const c = await this.clans.getClan(s.clanId); if (!c || !c.members[r.by] || !this.canManage(c, r.by)) { r.on = false; r.status = 'ended'; await this.put(s); await this.log({ clanId: s.clanId, uid: r.by, kind: 'renew_cancel', ok: true, detail: 'member_left_or_no_perm' }); try { await this.notify?.(r.by, `awoff:${s.clanId}:${s.cycle}:perm`, 'awRenewOff', { n: r.count }); } catch { /* */ } return; }
    await this.renewIfDue(s);
  }

  // ---------------------------------------------------------------- yönetim paneli
  async adminList() {
    const cfg = await this.cfg(); const rows: any[] = [];
    for (const s of await this.allStates()) { const c = await this.clans.getClan(s.clanId).catch(() => undefined); const adm = (await this.store.kvGet(`autowar:stop:${s.clanId}`)) as any; rows.push({ clanId: s.clanId, name: c?.name || `#${s.clanId}`, tag: (c as any)?.tag || '', ...this.pub(s, cfg), adminStopped: !!adm, adminReason: adm?.reason || '', at: s.at }); }
    rows.sort((a, b) => b.at - a.at); return { cfg, clans: rows, active: rows.filter((r) => r.on && !r.paused && r.left > 0 && !r.adminStopped).length, totalSpent: rows.reduce((a, r) => a + r.spent, 0), totalLeft: rows.reduce((a, r) => a + r.left, 0) };
  }
  async adminStop(clanId: number, stop: boolean, reason: string, by: string): Promise<any> {
    return this.run(async () => {
      if (stop) { if ((reason || '').trim().length < 3) return { error: 'reason_required' }; await this.store.kvPut(`autowar:stop:${clanId}`, { by, reason: reason.trim().slice(0, 200), at: this.now() }); } else await this.store.kvDel(`autowar:stop:${clanId}`);
      await this.log({ clanId, uid: 0, kind: stop ? 'admin_stop' : 'admin_resume', ok: true, reason: reason?.slice(0, 200), detail: by }); return { ok: true as const };
    });
  }
  async adminRenewOff(clanId: number, by: string): Promise<any> {
    return this.run(async () => { const s = await this.state(clanId); if (!s?.renew) return { error: 'not_found' }; s.renew = { ...s.renew, on: false, status: 'ended' }; await this.put(s); await this.log({ clanId, uid: 0, kind: 'admin_renew_off', ok: true, detail: by }); return { ok: true as const }; });
  }
}
