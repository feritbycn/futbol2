// V3/19: Merkezi, yalnız-ekle (append-only) ekonomi defteri.
// Her finansal hareket: sunucuda doğrulama + atomik bakiye güncellemesi (kvUpdate = PG'de transaction/satır kilidi) + benzersiz operationId (idempotent) + değişmez kayıt.
// Düzeltme = ters kayıt (orijinal silinmez/değişmez). Gerçek satın alma makbuzu burada TUTULMAZ (purchases.ts, ayrı ve redakte). İstemci bakiye farkı kabul edilmez.
import type { Store } from './store';
export type Currency = 'TL' | 'GOLD' | 'DIAMOND' | 'CLAN' | 'ESCROW' | 'SX';
export const CURRENCIES: Currency[] = ['TL', 'GOLD', 'DIAMOND', 'CLAN', 'ESCROW', 'SX'];
export type Verification = 'verified' | 'unverified' | 'migrated';
export interface LedgerEntry {
  ledgerId: string; opId: string; accountId: string; teamId?: string; clanId?: string | null; currency: Currency; amount: number; before: number; after: number;
  category: string; sourceType: string; sourceId: string; counterparty?: string; group?: string; at: number; verification: Verification; status: 'posted' | 'reversal';
  riskCase?: string; policy: string; reverses?: string; reason?: string; actor?: string;
}
export type LErr = 'bad_input' | 'insufficient' | 'overflow' | 'not_found' | 'already_reversed' | 'bad_currency';
export const POLICY = 'v1';
export const MAX_AMOUNT = 1_000_000_000_000; // tek hareket üst sınırı
const pad = (n: number, w = 12) => String(n).padStart(w, '0');
/** 'sys:' hesapları kaynak/havuz (mint/ödül havuzu/pazar komisyonu) olduğundan eksiye inebilir; kullanıcı/klan/escrow hesapları inemez. */
const canGoNegative = (acct: string) => acct.startsWith('sys:');
export class CentralLedger {
  constructor(private store: Store, private now: () => number = Date.now) {}
  private async nextSeq(): Promise<number> { const v = await this.store.kvUpdate<number>('cl:seq', (c) => (c ?? 0) + 1); return v as number; }
  async balance(acct: string, cur: Currency): Promise<number> { return ((await this.store.kvGet(`cl:bal:${acct}:${cur}`)) as { b: number } | undefined)?.b ?? 0; }
  private valid(e: { accountId: string; currency: string; amount: number; opId: string }): LErr | null {
    if (!e.opId || !e.accountId || typeof e.opId !== 'string' || e.opId.length > 200) return 'bad_input'; if (!CURRENCIES.includes(e.currency as Currency)) return 'bad_currency';
    if (!Number.isSafeInteger(e.amount) || e.amount === 0) return 'bad_input'; if (Math.abs(e.amount) > MAX_AMOUNT) return 'overflow'; return null;
  }
  /** Tek hareket. Aynı opId ikinci kez yazılmaz (dup:true, mevcut kayıt döner). Yetersiz bakiyede hiçbir iz kalmaz. */
  async post(e: Omit<LedgerEntry, 'ledgerId' | 'before' | 'after' | 'at' | 'status' | 'policy' | 'verification'> & { verification?: Verification; status?: LedgerEntry['status'] }): Promise<{ ok: boolean; err?: LErr; dup?: boolean; entry?: LedgerEntry }> {
    const bad = this.valid(e); if (bad) return { ok: false, err: bad };
    if (!(await this.store.kvPutIfAbsent(`cl:op:${e.opId}`, 'pending'))) { const id = await this.store.kvGet(`cl:op:${e.opId}`); const ex = id && id !== 'pending' ? ((await this.store.kvGet(`cl:e:${id}`)) as LedgerEntry | undefined) : undefined; return { ok: true, dup: true, entry: ex }; }
    let before = 0, after = 0, denied = false;
    await this.store.kvUpdate<{ b: number; v: number }>(`cl:bal:${e.accountId}:${e.currency}`, (c) => { const b = c?.b ?? 0; const n = b + e.amount; if (!Number.isSafeInteger(n) || (n < 0 && !canGoNegative(e.accountId))) { denied = true; return undefined; } before = b; after = n; return { b: n, v: (c?.v ?? 0) + 1 }; });
    if (denied) { await this.store.kvDel(`cl:op:${e.opId}`); return { ok: false, err: 'insufficient' }; }
    const seq = await this.nextSeq(); const ledgerId = `L${pad(seq)}`;
    const entry: LedgerEntry = { ...e, ledgerId, before, after, at: this.now(), verification: e.verification || 'verified', status: e.status || 'posted', policy: POLICY } as LedgerEntry;
    await this.store.kvPut(`cl:e:${ledgerId}`, entry); await this.store.kvPut(`cl:a:${e.accountId}:${pad(seq)}`, ledgerId); await this.store.kvPut(`cl:op:${e.opId}`, ledgerId);
    return { ok: true, entry };
  }
  /** Çift taraflı transfer (satış, bağış, escrow, klan): iki kayıt aynı `group`ta; ikincisi başarısızsa birinci ters kayıtla geri alınır. */
  async transfer(o: { opId: string; from: string; to: string; currency: Currency; amount: number; category: string; sourceType: string; sourceId: string; teamId?: string; clanId?: string | null }): Promise<{ ok: boolean; err?: LErr; dup?: boolean; group?: string }> {
    if (!Number.isSafeInteger(o.amount) || o.amount <= 0 || o.from === o.to) return { ok: false, err: 'bad_input' }; const group = `G:${o.opId}`;
    const d = await this.post({ opId: `${o.opId}:out`, accountId: o.from, currency: o.currency, amount: -o.amount, category: o.category, sourceType: o.sourceType, sourceId: o.sourceId, counterparty: o.to, group, teamId: o.teamId, clanId: o.clanId });
    if (!d.ok) return { ok: false, err: d.err }; if (d.dup) return { ok: true, dup: true, group };
    const c = await this.post({ opId: `${o.opId}:in`, accountId: o.to, currency: o.currency, amount: o.amount, category: o.category, sourceType: o.sourceType, sourceId: o.sourceId, counterparty: o.from, group });
    if (!c.ok) { await this.reverse(d.entry!.ledgerId, 'system', 'transfer_rollback'); return { ok: false, err: c.err }; }
    return { ok: true, group };
  }
  /** Düzeltme = ters kayıt: orijinal DEĞİŞMEZ; bağlantı + gerekçe + yönetici kaydı. Bir kayıt yalnız bir kez geri alınır. */
  async reverse(ledgerId: string, actor: string, reason: string): Promise<{ ok: boolean; err?: LErr; entry?: LedgerEntry }> {
    const orig = (await this.store.kvGet(`cl:e:${ledgerId}`)) as LedgerEntry | undefined; if (!orig || orig.status === 'reversal') return { ok: false, err: 'not_found' };
    if (!reason || !actor) return { ok: false, err: 'bad_input' };
    if (!(await this.store.kvPutIfAbsent(`cl:rev:${ledgerId}`, { actor, reason, at: this.now() }))) return { ok: false, err: 'already_reversed' };
    const r = await this.post({ opId: `rev:${ledgerId}`, accountId: orig.accountId, teamId: orig.teamId, clanId: orig.clanId, currency: orig.currency, amount: -orig.amount, category: 'reversal', sourceType: 'ledger', sourceId: ledgerId, counterparty: orig.counterparty, group: orig.group, status: 'reversal', reverses: ledgerId, reason, actor });
    if (!r.ok) await this.store.kvDel(`cl:rev:${ledgerId}`); return r;
  }
  /** Açılış bakiyesi: tek sefer, 'migrated' doğrulama durumuyla; geçmiş uydurulmaz. */
  async openAccount(acct: string, cur: Currency, amount: number, verification: Verification = 'migrated') { if (amount === 0) return { ok: true, skipped: true }; return this.post({ opId: `open:${acct}:${cur}`, accountId: acct, currency: cur, amount, category: 'opening', sourceType: 'migration', sourceId: `${acct}:${cur}`, verification }); }
  async entriesOf(acct: string): Promise<LedgerEntry[]> { const ids = (await this.store.kvList(`cl:a:${acct}:`)).map((r) => r.value as string); const out: LedgerEntry[] = []; for (const id of ids) { const e = (await this.store.kvGet(`cl:e:${id}`)) as LedgerEntry | undefined; if (e) out.push(e); } return out.sort((a, b) => (a.ledgerId < b.ledgerId ? -1 : 1)); }
  /** Mutabakat: açılış + hareketler toplamı = bakiye. Bozukluk → vaka kaydı (otomatik düzeltme YOK). */
  async reconcile(acct: string): Promise<{ ok: boolean; mismatches: { currency: Currency; expected: number; actual: number; caseId: string }[]; checked: number }> {
    const es = await this.entriesOf(acct); const mm: { currency: Currency; expected: number; actual: number; caseId: string }[] = [];
    for (const cur of CURRENCIES) { const own = es.filter((e) => e.currency === cur); if (!own.length && !(await this.balance(acct, cur))) continue; const expected = own.reduce((t, e) => t + e.amount, 0), actual = await this.balance(acct, cur);
      const chain = own.every((e, i) => e.after === e.before + e.amount && (i === 0 || own[i - 1].after === e.before)); if (expected !== actual || !chain) { const caseId = `C:${acct}:${cur}:${this.now()}`; await this.store.kvPut(`cl:case:${caseId}`, { acct, cur, expected, actual, chain, at: this.now(), status: 'open' }); mm.push({ currency: cur, expected, actual, caseId }); } }
    return { ok: mm.length === 0, mismatches: mm, checked: es.length };
  }
  /** Filtreli, sayfalı sorgu (en yeni önce). Sayfa imleci: son ledgerId. 300 kayda kırpma yok. */
  async query(f: { accountId?: string; clanId?: string; teamId?: string; from?: number; to?: number; category?: string; currency?: Currency; min?: number; max?: number; verification?: Verification; related?: string; before?: string; limit?: number }): Promise<{ items: LedgerEntry[]; next?: string }> {
    const lim = Math.min(200, Math.max(1, f.limit || 50)); const src = f.accountId ? await this.entriesOf(f.accountId) : ((await this.store.kvList('cl:e:')).map((r) => r.value as LedgerEntry).sort((a, b) => (a.ledgerId < b.ledgerId ? -1 : 1)));
    const ok = (e: LedgerEntry) => (!f.clanId || e.clanId === f.clanId) && (!f.teamId || e.teamId === f.teamId) && (f.from === undefined || e.at >= f.from) && (f.to === undefined || e.at <= f.to) && (!f.category || e.category === f.category) && (!f.currency || e.currency === f.currency) && (f.min === undefined || Math.abs(e.amount) >= f.min) && (f.max === undefined || Math.abs(e.amount) <= f.max) && (!f.verification || e.verification === f.verification) && (!f.related || e.sourceId === f.related || e.group === f.related) && (!f.before || e.ledgerId < f.before);
    const all = src.filter(ok).reverse(); const items = all.slice(0, lim); return { items, next: all.length > lim ? items[items.length - 1].ledgerId : undefined };
  }
  /** Güvenli CSV: formül enjeksiyonuna karşı hücre öneki, virgül/tırnak kaçışı; kişisel veri (IP/cihaz/mesaj) bulunmaz. */
  static csv(items: LedgerEntry[]): string {
    const cell = (v: unknown) => { let s = v === undefined || v === null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cols = ['ledgerId', 'opId', 'accountId', 'teamId', 'clanId', 'currency', 'amount', 'before', 'after', 'category', 'sourceType', 'sourceId', 'counterparty', 'group', 'at', 'verification', 'status', 'reverses', 'reason'];
    return [cols.join(','), ...items.map((e) => cols.map((c) => cell((e as any)[c])).join(','))].join('\n');
  }
}
