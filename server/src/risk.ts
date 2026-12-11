// V3/20: Kural tabanlı risk/hile motoru. Risk puanı otomatik BAN DEĞİLDİR; vaka açar, belirsiz kazancı karantinaya alır.
// Tüm eşikler ayarlanabilir (RiskCfg, sürümlü) — başlangıç değerleri öneridir, gerçek ekonomiyle kalibre edilmelidir.
import type { Store } from './store';
import type { CentralLedger, Currency } from './ledger';
export type Level = 'low' | 'medium' | 'high' | 'critical';
export type CaseStatus = 'open' | 'reviewing' | 'clean' | 'confirmed' | 'appeal';
export interface SourceRule { max: number; /** doğrulama gerekir mi (sunucu olayı/anahtar) */ needsEvent: boolean }
export interface RiskCfg { version: number; reviewThreshold: number; fiveXFactor: number; perMinuteLimit: number; smallSumWindowMs: number; smallSumLimit: number; decayPerDay: number; sources: Record<string, SourceRule> }
export const DEFAULT_RISK_CFG: RiskCfg = { version: 1, reviewThreshold: 100_000, fiveXFactor: 5, perMinuteLimit: 20, smallSumWindowMs: 3_600_000, smallSumLimit: 250_000, decayPerDay: 10,
  sources: { ad: { max: 150, needsEvent: true }, match: { max: 20_000, needsEvent: true }, prize: { max: 300_000, needsEvent: true }, sale: { max: 5_000_000, needsEvent: true }, sponsor: { max: 50_000, needsEvent: true }, ticket: { max: 100_000, needsEvent: true }, refund: { max: 100_000, needsEvent: true }, admin: { max: 1_000_000, needsEvent: false }, donation: { max: 500_000, needsEvent: true } } };
export interface Credit { opId: string; accountId: string; source: string; amount: number; currency?: Currency; eventKey?: string; eventVerified?: boolean; fromClient?: boolean; testData?: boolean; clientClock?: boolean; counterparty?: string; sourceId?: string; legitBulk?: boolean }
export interface Signal { rule: string; points: number; why: string }
export interface Decision { action: 'allow' | 'reject' | 'quarantine'; score: number; level: Level; signals: Signal[]; caseId?: string }
export const levelOf = (n: number): Level => (n >= 75 ? 'critical' : n >= 50 ? 'high' : n >= 25 ? 'medium' : 'low');
export class RiskEngine {
  constructor(private store: Store, private ledger: CentralLedger, private now: () => number = Date.now) {}
  async cfg(): Promise<RiskCfg> { return { ...DEFAULT_RISK_CFG, ...(((await this.store.kvGet('risk:cfg')) as Partial<RiskCfg>) || {}) }; }
  /** Sürümlü ayar değişikliği (geçmiş sürümler saklanır). */
  async setCfg(patch: Partial<RiskCfg>, actor: string) { const c = await this.cfg(); const n = { ...c, ...patch, version: c.version + 1 }; await this.store.kvPut(`risk:cfg:v${n.version}`, { ...n, actor, at: this.now() }); await this.store.kvPut('risk:cfg', n); return n; }
  async score(c: Credit): Promise<{ score: number; signals: Signal[]; reject?: string }> {
    const cfg = await this.cfg(); const sg: Signal[] = []; const add = (rule: string, points: number, why: string) => sg.push({ rule, points, why });
    if (!Number.isSafeInteger(c.amount) || c.amount <= 0) return { score: 100, signals: [{ rule: 'invalid_amount', points: 100, why: 'negatif/ondalık/taşan miktar' }], reject: 'invalid' };
    const src = cfg.sources[c.source];
    if (!src) add('unknown_source', 60, `kaynak tablosunda yok: ${c.source}`); // kaynağı doğrulanamayan 1 TL bile kabul edilmez
    else {
      if (c.amount > src.max * cfg.fiveXFactor) return { score: 100, signals: [{ rule: 'over_5x', points: 100, why: `${c.amount} > ${cfg.fiveXFactor}× izinli ${src.max}` }], reject: 'over_limit' };
      if (c.amount > src.max) add('over_source_max', 40, `izinli üst sınır ${src.max} aşıldı`);
      if (src.needsEvent && !(c.eventKey && c.eventVerified)) add('no_verified_event', 55, 'sunucu olayı/işlem anahtarı doğrulanamadı');
    }
    if (c.fromClient) add('client_balance', 60, 'istemci bakiye farkı');
    if (c.testData) add('test_data', 70, 'test verisi üretimde');
    if (c.clientClock) add('client_clock', 30, 'istemci saatine dayalı');
    if (c.amount >= cfg.reviewThreshold && !(src && c.eventVerified && c.amount <= src.max)) add('high_value', 50, `${cfg.reviewThreshold}+ doğrulanmamış tutar`);
    const t = this.now(); const hist = await this.ledger.entriesOf(c.accountId);
    const recent = hist.filter((e) => e.amount > 0 && e.at > t - 60_000);
    if (!c.legitBulk && recent.length >= cfg.perMinuteLimit) add('burst', 45, `1 dakikada ${recent.length + 1} işlem`);
    const smallItem = cfg.reviewThreshold / 10; /* yalnız 'küçük' işlemler toplanır: tek büyük doğrulanmış ödül toplama girmez */ const small = hist.filter((e) => e.amount > 0 && e.amount < smallItem && e.at > t - cfg.smallSumWindowMs).reduce((s, e) => s + e.amount, 0) + (c.amount < smallItem ? c.amount : 0); if (!c.legitBulk && small > cfg.smallSumLimit) add('small_sum', 35, `pencere toplamı ${small}`);
    if (c.counterparty) { const back = (await this.ledger.entriesOf(c.counterparty)).some((e) => e.counterparty === c.accountId && e.amount > 0 && e.at > t - 86_400_000); if (back) add('circular', 50, 'döngüsel transfer/bağış'); }
    if (c.eventKey && !(await this.store.kvPutIfAbsent(`risk:evt:${c.eventKey}`, c.opId))) { const first = await this.store.kvGet(`risk:evt:${c.eventKey}`); if (first !== c.opId) add('duplicate_event', 80, 'aynı ödül/SSV/makbuz anahtarı ikinci kez'); }
    return { score: Math.min(100, sg.reduce((s, x) => s + x.points, 0)), signals: sg };
  }
  /** Kredi öncesi karar: kesin geçersiz → reddet; belirsiz/yüksek → karantina (temiz bakiye etkilenmez); aksi → deftere yaz. Aynı opId idempotent. */
  async credit(c: Credit): Promise<Decision & { entryId?: string }> {
    const prev = await this.store.kvGet(`risk:dec:${c.opId}`); if (prev) return prev as Decision;
    const r = await this.score(c); const level = levelOf(r.score); let dec: Decision;
    if (r.reject) dec = { action: 'reject', score: r.score, level, signals: r.signals };
    else if (r.score >= 50) { const caseId = await this.openCase(c, r.score, r.signals); await this.store.kvPut(`risk:q:${c.opId}`, { ...c, caseId, at: this.now() }); dec = { action: 'quarantine', score: r.score, level, signals: r.signals, caseId }; }
    else { const p = await this.ledger.post({ opId: c.opId, accountId: c.accountId, currency: c.currency || 'TL', amount: c.amount, category: c.source, sourceType: 'risk_checked', sourceId: c.sourceId || c.eventKey || c.opId, counterparty: c.counterparty }); dec = { action: p.ok ? 'allow' : 'reject', score: r.score, level, signals: r.signals }; if (r.score >= 25) dec.caseId = await this.openCase(c, r.score, r.signals); }
    await this.store.kvPut(`risk:dec:${c.opId}`, dec); return dec;
  }
  /** Aynı hesap+kaynak için tek açık vaka (duplicate sinyaller birleşir). */
  private async openCase(c: Credit, score: number, signals: Signal[]): Promise<string> {
    const id = `RC:${c.accountId}:${c.source}`; const ex = (await this.store.kvGet(`risk:case:${id}`)) as any;
    const rec = ex && ex.status !== 'clean' ? { ...ex, score: Math.max(ex.score, score), level: levelOf(Math.max(ex.score, score)), signals: [...ex.signals, ...signals.filter((s) => !ex.signals.some((x: Signal) => x.rule === s.rule))], ops: [...new Set([...ex.ops, c.opId])], amount: ex.amount + c.amount, updatedAt: this.now() }
      : { id, accountId: c.accountId, source: c.source, score, level: levelOf(score), signals, ops: [c.opId], amount: c.amount, status: 'open' as CaseStatus, priority: c.amount >= 100_000 ? 'critical' : levelOf(score), createdAt: this.now(), updatedAt: this.now(), history: [] as any[], restriction: null as any };
    await this.store.kvPut(`risk:case:${id}`, rec); return id;
  }
  /** Zamanla azalan etkin risk (puan doğrudan ceza değildir). */
  async effective(caseId: string): Promise<number> { const c = (await this.store.kvGet(`risk:case:${caseId}`)) as any; if (!c) return 0; return Math.max(0, c.score - Math.floor((this.now() - c.updatedAt) / 86_400_000) * (await this.cfg()).decayPerDay); }
  async cases(f: { status?: CaseStatus; accountId?: string; level?: Level; minAmount?: number } = {}) { return ((await this.store.kvList('risk:case:')).map((r) => r.value) as any[]).filter((c) => (!f.status || c.status === f.status) && (!f.accountId || c.accountId === f.accountId) && (!f.level || c.level === f.level) && (f.minAmount === undefined || c.amount >= f.minAmount)).sort((a, b) => b.score - a.score || b.createdAt - a.createdAt); }
  /** Yönetici işlemi: kimlik+zaman+önce/sonra+gerekçe zorunlu; geçmiş silinmez. Yüksek etkili işlemler (ters işlem, kalıcı ban) en az 'risk.approve' rolü ister. */
  async act(caseId: string, admin: { name: string; roles?: string[] }, action: 'review' | 'clear' | 'confirm' | 'appeal' | 'restrict_market' | 'warn' | 'tempban' | 'permaban' | 'release' | 'reverse', reason: string, opts: { until?: number; approvedBy?: string; ledgerId?: string } = {}) {
    const c = (await this.store.kvGet(`risk:case:${caseId}`)) as any; if (!c) return { ok: false, err: 'not_found' }; if (!reason || reason.length < 3) return { ok: false, err: 'reason_required' };
    const high = ['permaban', 'reverse'].includes(action); if (high && (!opts.approvedBy || opts.approvedBy === admin.name)) return { ok: false, err: 'second_approval_required' };
    if (action === 'permaban' && c.status !== 'confirmed') return { ok: false, err: 'evidence_required' };
    const before = { status: c.status, restriction: c.restriction }; let out: any = {};
    if (action === 'review') c.status = 'reviewing'; if (action === 'clear') { c.status = 'clean'; c.restriction = null; } if (action === 'confirm') c.status = 'confirmed'; if (action === 'appeal') c.status = 'appeal';
    if (action === 'restrict_market') c.restriction = { type: 'market', until: opts.until ?? this.now() + 7 * 86_400_000 }; if (action === 'tempban') c.restriction = { type: 'ban', until: opts.until ?? this.now() + 3 * 86_400_000 }; if (action === 'permaban') c.restriction = { type: 'ban', until: null };
    if (action === 'release') { for (const op of c.ops) { const q = (await this.store.kvGet(`risk:q:${op}`)) as Credit | undefined; if (q) { const p = await this.ledger.post({ opId: op, accountId: q.accountId, currency: q.currency || 'TL', amount: q.amount, category: q.source, sourceType: 'risk_released', sourceId: q.sourceId || op }); out = p; await this.store.kvDel(`risk:q:${op}`); } } c.status = 'clean'; }
    if (action === 'reverse' && opts.ledgerId) out = await this.ledger.reverse(opts.ledgerId, admin.name, reason);
    c.history.push({ by: admin.name, at: this.now(), action, reason, before, after: { status: c.status, restriction: c.restriction }, approvedBy: opts.approvedBy }); c.updatedAt = this.now();
    await this.store.kvPut(`risk:case:${caseId}`, c); await this.store.kvPut(`risk:audit:${String(this.now()).padStart(15, '0')}:${caseId}:${action}`, c.history[c.history.length - 1]); return { ok: true, case: c, out };
  }
  async restricted(accountId: string, type: 'market' | 'ban'): Promise<boolean> { const t = this.now(); return (await this.cases({ accountId })).some((c) => c.restriction && (c.restriction.type === type || (type === 'market' && c.restriction.type === 'ban')) && (c.restriction.until === null || c.restriction.until > t)); }
  /** Hile parası transfer zinciri: vakadaki işlemlerden ilgili hesaptan çıkan hareketleri izler. */
  async chain(caseId: string, depth = 5): Promise<{ from: string; to: string; amount: number; ledgerId: string }[]> {
    const c = (await this.store.kvGet(`risk:case:${caseId}`)) as any; if (!c) return []; const out: any[] = []; const seen = new Set<string>(); let frontier = [c.accountId];
    for (let d = 0; d < depth && frontier.length; d++) { const next: string[] = []; for (const a of frontier) for (const e of await this.ledger.entriesOf(a)) if (e.amount < 0 && e.counterparty && !seen.has(e.ledgerId)) { seen.add(e.ledgerId); out.push({ from: a, to: e.counterparty, amount: -e.amount, ledgerId: e.ledgerId }); next.push(e.counterparty); } frontier = next; }
    return out;
  }
}
