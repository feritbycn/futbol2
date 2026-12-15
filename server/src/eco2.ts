// V4.0.9 Aşama 70: iki para birimli ekonomi — geçiş bayrağı, dry-run raporu, istemci uzlaştırma kayıtları. CANLI geçiş yalnız kurucu onayı ile açılır (varsayılan KAPALI).
import { ECO2_DEFAULTS, validateEco2, dryRun, type Eco2Cfg, type DryReport } from '@fi/shared';
import type { Store } from './store';
export class Eco2 {
  audit?: (e: any) => void; constructor(private store: Store, private now: () => number = Date.now) {}
  async cfg(): Promise<Eco2Cfg> { return { ...ECO2_DEFAULTS, ...(((await this.store.kvGet('eco2:cfg')) as Partial<Eco2Cfg> | undefined) || {}) }; }
  pub(c: Eco2Cfg) { return { live: c.live, rate: c.rate, version: c.version }; }
  /** Dry-run: sunucuda bilinen (istemci beyanlı) profil bakiyeleri üzerinden; HİÇBİR ŞEYİ DEĞİŞTİRMEZ. */
  async dry(): Promise<DryReport & { note: string; migrated: number }> {
    const c = await this.cfg(); const list: any[] = []; let migrated = 0;
    for (const u of await this.store.listUsers()) { const p = (await this.store.kvGet(`prof:${u.id}`)) as any; const rep = await this.store.kvGet(`eco2:rep:${u.id}`); if (rep) migrated++; if (p) list.push({ id: u.id, money: p.money, gold: p.gold, diamonds: p.diamonds, migrated: !!rep }); }
    return { ...dryRun(list, c.rate), migrated, note: 'Bakiyeler istemcinin son eşitlemede bildirdiği değerlerdir (oyun ilerlemesi istemcide tutulur); gerçek geçiş her cihazda ilk girişte uygulanır ve burada uzlaştırılır.' };
  }
  async setCfg(p: { live?: boolean; rate?: number; reason?: string; ack?: boolean }, by: string): Promise<{ ok: true; cfg: Eco2Cfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: Eco2Cfg = { ...b }; if (p.rate !== undefined) { if (b.live && p.rate !== b.rate) return { ok: false, err: 'rate_locked_when_live' }; n.rate = p.rate; }
    if (p.live !== undefined) { if (p.live && !p.ack) return { ok: false, err: 'dry_run_ack_required' }; n.live = p.live; if (p.live) { n.approvedBy = by; n.approvedAt = this.now(); } } const bad = validateEco2(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; n.reason = String(p.reason).trim().slice(0, 300); await this.store.kvPut('eco2:cfg', n); this.audit?.({ method: 'GAME', path: 'eco2.cfg', admin: by, before: b, after: n, reason: n.reason }); return { ok: true, cfg: n };
  }
  /** İstemci geçiş raporu (idempotent: ilk kayıt kazanır). */
  async report(uid: number, r: { before: { money: number; gold: number; diamonds: number }; after: { money: number; diamonds: number }; rate: number; at: number }): Promise<{ ok: true; dup: boolean } | { ok: false; err: string }> {
    const num = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0; const b = r?.before, a = r?.after; if (!b || !a || ![b.money, b.gold, b.diamonds, a.money, a.diamonds].every(num)) return { ok: false, err: 'invalid' };
    const c = await this.cfg(); if (!c.live) return { ok: false, err: 'not_live' }; const exp = b.diamonds + Math.ceil(b.gold / c.rate); const flags: string[] = []; if (a.diamonds !== exp) flags.push('diamond_mismatch'); if (a.money !== b.money) flags.push('money_mismatch');
    const first = await this.store.kvPutIfAbsent(`eco2:rep:${uid}`, { uid, at: this.now(), before: b, after: a, rate: r.rate, flags }); if (!first) return { ok: true, dup: true }; if (flags.length) this.audit?.({ method: 'GAME', path: 'eco2.mismatch', admin: 'system', after: { uid, flags, b, a } }); return { ok: true, dup: false };
  }
  async status() { const rows = (await this.store.kvList('eco2:rep:')).map((x) => x.value as any); const t = { users: rows.length, moneyBefore: 0, moneyAfter: 0, goldBefore: 0, diamondsBefore: 0, diamondsAfter: 0, mismatches: rows.filter((r) => r.flags?.length).length }; for (const r of rows) { t.moneyBefore += r.before.money; t.moneyAfter += r.after.money; t.goldBefore += r.before.gold; t.diamondsBefore += r.before.diamonds; t.diamondsAfter += r.after.diamonds; } return { ...t, mismatchList: rows.filter((r) => r.flags?.length).slice(0, 50) }; }
}
