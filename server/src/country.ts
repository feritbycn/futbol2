// V4.3.263 — Profil ülkesi. Kullanıcının KENDİ seçimidir: IP/GPS/ad üzerinden tahmin yapılmaz. Yalnız gösterim içindir; lig, dil, fiyat, bölge ve maç hesabı bu kaydı okumaz.
// Kayıt sunucudadır (kv cty:u:{uid}); cihaz değişse de kalır. İstatistikler yalnız gerçek hesap, günlük aktiflik ve kayıt tarihi kayıtlarından hesaplanır.
import { isCountry } from '@fi/shared';
import type { Store } from './store';
export interface CtyRec { c: string; at: number; n: number; h: { from: string; to: string; at: number }[] }
export interface CtyCfg { days: number }
type Err = { error: string; nextAt?: number }; const DAY = 86_400_000; const dayOf = (t: number) => Math.floor((t + 3 * 3_600_000) / DAY); const key = (u: number) => `cty:u:${u}`;
export interface CtyRow { c: string; total: number; today: number; d7: number; d30: number; active: number; fresh: number; pct: number }
export class Countries {
  audit?: (e: any) => void; private mem: Map<number, string> | null = null; private loading: Promise<Map<number, string>> | null = null;
  constructor(private store: Store, private now: () => number = Date.now) {}
  async cfg(): Promise<CtyCfg> { const c = (await this.store.kvGet('cty:cfg')) as CtyCfg | undefined; return { days: Number.isInteger(c?.days) ? c!.days : 7 }; }
  async setCfg(b: any, by: string): Promise<{ ok: true; cfg: CtyCfg } | Err> { const days = Number(b?.days); const reason = String(b?.reason || '').trim(); if (!Number.isInteger(days) || days < 0 || days > 365) return { error: 'invalid:days' }; if (reason.length < 3) return { error: 'reason_required' }; const before = await this.cfg(); await this.store.kvPut('cty:cfg', { days }); this.audit?.({ method: 'PUT', path: '/admin/countries/cfg', admin: by, before, after: { days }, reason: reason.slice(0, 200), status: 200 }); return { ok: true, cfg: { days } }; }
  private all(): Promise<Map<number, string>> { if (this.mem) return Promise.resolve(this.mem); this.loading ||= this.store.kvList('cty:u:').then((l) => { const m = new Map<number, string>(); for (const x of l) if (isCountry((x.value as CtyRec)?.c)) m.set(Number(String(x.key).split(':')[2]), (x.value as CtyRec).c); this.mem = m; return m; }).finally(() => { this.loading = null; }); return this.loading; }
  forget(uid: number) { this.mem?.delete(uid); }
  async of(uid: number): Promise<{ c: string | null; nextAt: number; days: number }> { const r = (await this.store.kvGet(key(uid))) as CtyRec | undefined; const { days } = await this.cfg(); return { c: r?.c || null, nextAt: r ? r.at + days * DAY : 0, days }; }
  /** İlk seçim ve sonraki değişiklikler ücretsizdir; iki değişiklik arasında ayarlanan gün kadar beklenir. Denetim ve yazma tek atomik işlemdir. */
  async set(uid: number, c: unknown): Promise<{ ok: true; c: string; nextAt: number } | Err> {
    if (!isCountry(c)) return { error: 'invalid_country' }; const { days } = await this.cfg(); const t = this.now(); let out: { ok: true; c: string; nextAt: number } | Err = { error: 'invalid_country' }; let from = '';
    await this.store.kvUpdate<CtyRec>(key(uid), (r) => { if (r?.c === c) { out = { error: 'same' }; return undefined; } if (r && t < r.at + days * DAY) { out = { error: 'cooldown', nextAt: r.at + days * DAY }; return undefined; } from = r?.c || ''; out = { ok: true, c, nextAt: t + days * DAY }; return { c, at: t, n: (r?.n || 0) + 1, h: [{ from, to: c, at: t }, ...(r?.h || [])].slice(0, 30) }; });
    if ('ok' in out) { (await this.all()).set(uid, c); await this.store.kvUpdate<any[]>('cty:log', (l) => [{ uid, from, to: c, at: t }, ...(l || [])].slice(0, 500)); this.sc = null; } return out;
  }
  /** Oyunculara açık tek bilgi: kimlik → seçtiği ülke kodu. */
  async flags(ids: number[]): Promise<Record<number, string>> { const m = await this.all(); const o: Record<number, string> = {}; for (const i of ids.slice(0, 200)) { const c = m.get(i); if (c) o[i] = c; } return o; }

  // ---------- yönetim ----------
  private sc: { k: string; at: number; v: any } | null = null;
  /** from/to: İstanbul günü (gün numarası), ikisi de dahil. */
  async stats(from: number, to: number) {
    const td = dayOf(this.now()); const k = `${from}:${to}:${td}`; if (this.sc && this.sc.k === k && this.now() - this.sc.at < 20_000 && this.now() >= this.sc.at) return this.sc.v; const [users, m, dl, sl] = await Promise.all([this.store.listUsers(), this.all(), this.store.kvList('dau:'), this.store.kvList('seen:')]);
    const dau = new Map<number, number[]>(); for (const x of dl) { const d = Number(String(x.key).split(':')[1]); if (Number.isInteger(d) && Array.isArray((x.value as any)?.ids)) dau.set(d, (x.value as any).ids); } const real = new Set(users.map((u) => u.id)); const uniq = (a: number, b: number) => { const s = new Set<number>(); for (const [d, ids] of dau) if (d >= a && d <= b) for (const i of ids) if (real.has(i)) s.add(i); return s; };
    const S = { today: uniq(td, td), d7: uniq(td - 6, td), d30: uniq(td - 29, td), active: uniq(from, to) }; const by = new Map<string, CtyRow>(); const row = (c: string) => { let r = by.get(c); if (!r) by.set(c, (r = { c, total: 0, today: 0, d7: 0, d30: 0, active: 0, fresh: 0, pct: 0 })); return r; };
    for (const u of users) { const r = row(m.get(u.id) || ''); r.total++; const d = dayOf(u.createdAt); if (d >= from && d <= to) r.fresh++; for (const q of ['today', 'd7', 'd30', 'active'] as const) if (S[q].has(u.id)) r[q]++; } const n = users.length; for (const r of by.values()) r.pct = n ? Math.round((r.total / n) * 1000) / 10 : 0;
    const a24 = new Map<string, number>(); for (const x of sl) { const u = Number(String(x.key).split(':')[1]); const c = m.get(u); if (c && real.has(u) && this.now() - Number(x.value) <= DAY) a24.set(c, (a24.get(c) || 0) + 1); } const top24 = [...a24].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]; const none = by.get('') || null; by.delete(''); const rows = [...by.values()].sort((x, y) => y.total - x.total || y.d7 - x.d7 || x.c.localeCompare(y.c));
    const v = { at: this.now(), from, to, today: td, rows, none, sum: { users: n, chosen: n - (none?.total || 0), none: none?.total || 0, top: rows[0] ? { c: rows[0].c, n: rows[0].total } : null, top24: top24 ? { c: top24[0], n: top24[1] } : null, countries: rows.length }, dauFrom: dau.size ? Math.min(...dau.keys()) : null, cfg: await this.cfg() }; this.sc = { k, at: this.now(), v }; return v;
  }
  async players(c: string, x: { name(u: number): Promise<string>; level(u: number): Promise<number> }) { if (!isCountry(c)) return { error: 'invalid_country' }; const m = await this.all(); const ids = [...m].filter(([, v]) => v === c).map(([u]) => u); const l = (await Promise.all(ids.map(async (u) => { const r = await this.store.byId(u); return r ? { uid: u, user: r.username, name: await x.name(u), level: await x.level(u), createdAt: r.createdAt, seen: Number(await this.store.kvGet(`seen:${u}`)) || 0, at: ((await this.store.kvGet(key(u))) as CtyRec | undefined)?.at || 0 } : null; }))).filter(Boolean) as any[]; return { c, total: l.length, items: l.sort((a, b) => b.seen - a.seen).slice(0, 500) }; }
  async log() { return ((await this.store.kvGet('cty:log')) as any[] | undefined) || []; }
}
