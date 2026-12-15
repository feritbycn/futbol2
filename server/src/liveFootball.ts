// V4.0.4.1 — Gerçek futbol favori takım canlı skoru: katalog (private gerçek ad / public özgün ad), izinli kaynaklar, ortak önbellek, test merkezi.
// Kural: üretimde kaynak izni + test + takım eşlemesi doğrulanmadan hiçbir skor yayınlanmaz; test verisi ayrı anahtar alanındadır ve gerçek önbelleğe/bildirime karışmaz.
// Oyun içi kurgusal maç verisiyle (maç motoru, widget) HİÇBİR bağı yoktur.
import type { Store } from './store';
import { safeGet, validateUrl, type Fetched } from './ssrf';
import { slCrestByRef } from '@fi/shared';
import { LF_SEED } from './liveSeed';
import { LF_PROVIDERS } from './liveProviders';

export type TStatus = 'taslak' | 'yayinda' | 'gizli' | 'arsiv';
export type MStatus = 'planned' | 'live' | 'ht' | 'ft' | 'postponed' | 'cancelled' | 'abandoned' | 'unknown';
/** V4.0.7: onaylı takım paket içindeki temsili armayla eşleşirse sabit varlık kimliği döner ('asset:<id>'; dış URL yok); aksi halde yüklenen arma. */
export function teamVisual(t: { realName?: string; nameApproved?: boolean; crest?: string; primaryColor?: string; secondaryColor?: string }): { crest: string | null; primaryColor: string | null; secondaryColor: string | null } {
  const c = t.nameApproved ? slCrestByRef(t.realName) : undefined;
  if (c) return { crest: `asset:${c.id}`, primaryColor: t.primaryColor || c.colors[0] || null, secondaryColor: t.secondaryColor || c.colors[1] || null };
  return { crest: t.crest ? `/api/lf/crest/${t.crest}` : null, primaryColor: t.primaryColor || null, secondaryColor: t.secondaryColor || null };
}
export interface LfTeam { id: string; realName: string; alts: string[]; publicName: string; publicShort: string; country: string; league?: string; category: 'M' | 'F'; crest?: string; primaryColor?: string; secondaryColor?: string; selectionEnabled?: boolean; order: number; status: TStatus; nameApproved: boolean; rightsOk: boolean; providerIds: Record<string, string>; sourceId?: string; backupSourceId?: string; refUrl?: string; touched?: boolean; keepData: 'show' | 'pause'; version: number; createdAt: number; updatedAt: number }
export interface Mapping { matches?: string; id?: string; homeId?: string; homeName?: string; awayId?: string; awayName?: string; homeScore?: string; awayScore?: string; status?: string; minute?: string; extra?: string; startUtc?: string; league?: string; goals?: string; verifiedAt?: string; statusMap?: Record<string, MStatus>; goal?: { id?: string; side?: string; player?: string; playerId?: string; minute?: string; kind?: string; cancelled?: string }; selectors?: Record<string, string> }
export interface LfSource { id: string; name: string; type: 'json' | 'html' | 'embed' | 'manual'; url: string; permission: { ok: boolean; note: string; playerNames?: boolean; commercial?: boolean }; mapping: Mapping; matchBy: 'providerTeamId' | 'name'; allowedParams: string[]; params: Record<string, string>; tz: string; intervalSec: 15 | 30 | 60 | 120; minIntervalSec: number; timeoutMs: number; enabled: boolean; priority: number; backupId?: string; version: number; history: { version: number; at: number; by: string; cfg: any }[]; lastTest?: TestResult; publishedVersion?: number; createdAt: number; updatedAt: number; paused?: boolean }
export interface TestResult { at: number; ok: boolean; kind: 'ok' | 'access_error' | 'mapping_error' | 'invalid_score' | 'no_match' | 'stale' | 'unsupported'; http?: number; ms?: number; matched?: boolean; match?: Norm; missing: string[]; err?: string; sample?: string; verified: boolean }
export interface Goal { id: string; side: 'home' | 'away'; player?: string; playerId?: string; minute: number; extra?: number; kind: 'normal' | 'penalty' | 'own'; cancelled: boolean }
export interface Norm { providerMatchId: string; homeId?: string; homeName?: string; awayId?: string; awayName?: string; startUtc?: number; league?: string; home: number; away: number; status: MStatus; minute?: number; extra?: number; verifiedAt: number; sourceId: string; goals?: Goal[] }
export interface Pref { teamId?: string; pin: boolean; onlyLive: boolean; pre: boolean; showResult: boolean; anim: boolean; sound: boolean; vibrate: boolean; notif: { start: boolean; goal: boolean; ht: boolean; ft: boolean }; hiddenMatches: string[]; offFor: string[]; at: number }
export const DEFAULT_PREF = (): Pref => ({ pin: true, onlyLive: true, pre: false, showResult: true, anim: true, sound: false, vibrate: false, notif: { start: false, goal: false, ht: false, ft: false }, hiddenMatches: [], offFor: [], at: 0 });
export interface LfCfg { enabled: boolean; allowedHosts: string[]; testers: number[]; ports: number[] }
export const DEFAULT_CFG: LfCfg = { enabled: false, allowedHosts: [], testers: [], ports: [443] };
const RESULT_MS = 15 * 60_000, PRE_MS = 10 * 60_000, STALE_MS = 3 * 60_000;
const BAD = /(^|[.\[\]])(__proto__|constructor|prototype)([.\[\]]|$)/;
const PATH = /^[A-Za-z0-9_$.\[\]-]{1,120}$/;
/** Güvenli alan yolu: yalnız nokta/indeks; prototip anahtarları yok; kod çalıştırılmaz. */
export function pick(o: any, path?: string): any { if (!path || !PATH.test(path) || BAD.test(path)) return undefined; let cur = o; for (const k of path.replace(/\[(\d+)\]/g, '.$1').split('.')) { if (cur == null || typeof cur !== 'object') return undefined; if (!Object.prototype.hasOwnProperty.call(cur, k)) return undefined; cur = cur[k]; } return cur; }
const num = (v: any) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const MS: Record<string, MStatus> = { scheduled: 'planned', planned: 'planned', ns: 'planned', live: 'live', inplay: 'live', '1h': 'live', '2h': 'live', ht: 'ht', halftime: 'ht', ft: 'ft', finished: 'ft', ended: 'ft', postponed: 'postponed', canceled: 'cancelled', cancelled: 'cancelled', abandoned: 'abandoned', suspended: 'abandoned' };
const norm = (s: string) => s.normalize('NFKC').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// ---- sınırlı HTML adapter: etiket, .sınıf, #kimlik ve boşlukla alt-seçici. Karmaşık/JS ile üretilen sayfa için açık hata verir.
export function htmlSelect(html: string, sel: string): string | undefined {
  if (!/^[A-Za-z0-9_.#\- ]{1,80}$/.test(sel)) return undefined; const parts = sel.trim().split(/\s+/); let scope = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  for (const p of parts) { const m = /^([A-Za-z0-9]*)(?:#([\w-]+))?(?:\.([\w-]+))?$/.exec(p); if (!m) return undefined; const tag = m[1] || '[a-zA-Z0-9]+'; const re = new RegExp(`<(${tag})\\b([^>]*)>([\\s\\S]*?)</\\1>`, 'gi'); let found: string | undefined; let x: RegExpExecArray | null;
    while ((x = re.exec(scope))) { const attrs = x[2]; if (m[2] && !new RegExp(`\\bid=["']${m[2]}["']`).test(attrs)) continue; if (m[3] && !new RegExp(`\\bclass=["'][^"']*\\b${m[3]}\\b[^"']*["']`).test(attrs)) continue; found = x[3]; break; } if (found === undefined) return undefined; scope = found; }
  return scope.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim().slice(0, 200);
}

export class LiveFootball {
  private chain: Promise<unknown> = Promise.resolve(); private seq = 0;
  constructor(private store: Store, private now: () => number = Date.now, private fetcher: (url: string, o: { allowedHosts: string[]; timeoutMs: number; ports: number[]; headers?: Record<string, string> }) => Promise<Fetched> = (u, o) => safeGet(u, o), private secrets: (id: string) => string | undefined = () => undefined) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<LfCfg> { return { ...DEFAULT_CFG, ...(((await this.store.kvGet('lf:cfg')) ?? {}) as Partial<LfCfg>) }; }
  async setCfg(p: Partial<LfCfg>, actor: string, reason: string) { if (!reason || reason.length < 3) return { ok: false as const, err: 'reason_required' }; const before = await this.cfg(); const after: LfCfg = { ...before, ...p, allowedHosts: (p.allowedHosts ?? before.allowedHosts).map((h) => String(h).toLowerCase().trim()).filter((h) => /^[a-z0-9.-]{3,100}$/.test(h)), testers: (p.testers ?? before.testers).map(Number).filter(Number.isFinite), ports: [443] }; await this.store.kvPut('lf:cfg', after); await this.audit('cfg', actor, reason, before, after); return { ok: true as const, cfg: after }; }
  async audit(action: string, actor: string, reason: string, before: unknown, after: unknown, ref = '') { const at = this.now(); await this.store.kvPut(`lf:aud:${String(at).padStart(15, '0')}:${++this.seq}`, { at, action, actor, reason, ref, before, after }); }
  async auditLog(limit = 100) { return (await this.store.kvList('lf:aud:')).map((r) => r.value as any).sort((a, b) => b.at - a.at).slice(0, limit); }

  // ================= TAKIM KATALOĞU
  async teams(): Promise<LfTeam[]> { return (await this.store.kvList('lf:team:')).map((r) => r.value as LfTeam).sort((a, b) => a.order - b.order || a.publicName.localeCompare(b.publicName, 'tr')); }
  async team(id: string): Promise<LfTeam | undefined> { return this.store.kvGet(`lf:team:${id}`); }
  private async nextTeamId() { const n = (((await this.store.kvGet('lf:teamseq')) as number | undefined) ?? 0) + 1; await this.store.kvPut('lf:teamseq', n); return `FT-${String(n).padStart(5, '0')}`; }
  /** 58 takım: idempotent (gerçek ad+ülke anahtarı), mevcut admin düzenlemelerinin üstüne yazmaz, hepsi TASLAK. */
  async seed(actor = 'system'): Promise<{ added: number; skipped: number }> {
    return this.lock(async () => { let added = 0, skipped = 0; const teams = await this.teams();
      for (const [real, pub, short, country] of LF_SEED) { const key = `lf:seedkey:${norm(real)}:${norm(country)}`; if (await this.store.kvGet(key)) { skipped++; continue; } if (teams.some((t) => norm(t.realName) === norm(real) && t.country === country) || teams.some((t) => t.publicShort === short)) { await this.store.kvPut(key, 1); skipped++; continue; }
        const now = this.now(); const id = await this.nextTeamId(); const t: LfTeam = { id, realName: real, alts: [], publicName: pub, publicShort: short, country, category: 'M', order: 1000 + added, status: 'taslak', nameApproved: false, rightsOk: false, providerIds: {}, keepData: 'show', version: 1, createdAt: now, updatedAt: now }; await this.store.kvPut(`lf:team:${id}`, t); await this.store.kvPut(key, id); teams.push(t); added++; }
      if (added) await this.audit('seed', actor, 'başlangıç kataloğu', null, { added }); return { added, skipped }; });
  }

  /** 58 takımlık sağlayıcı listesi: idempotent. Mevcut kayıtlar silinmez; yalnız EKSİK alanlar (kaynak sayfa, sağlayıcı ID) doldurulur.
   *  Durum, ad onayı, hak onayı, özgün ad ve kullanıcı tercihleri değişmez. Hiç düzenlenmemiş taslakta (sürüm 1) kısa ad farkı güncellenir; aksi halde çakışma olarak raporlanır.
   *  Kaynak kaydı: izin bekliyor, kapalı, durdurulmuş; takımlar yayına ancak admin onayı + izin + doğrulama sonrası çıkar. */
  async importProviders(rows: [string, string, string, string, string, number, string][] = LF_PROVIDERS, opts: { apply: boolean; actor: string } = { apply: true, actor: 'system' }) {
    return this.lock(async () => {
      const out = { rows: rows.length, add: 0, update: 0, same: 0, errors: [] as { line: number; err: string }[], conflicts: [] as { line: number; err: string }[] };
      const CC: Record<string, string> = { TR: 'Türkiye', ES: 'İspanya', GB: 'İngiltere', DE: 'Almanya', FR: 'Fransa', IT: 'İtalya', PT: 'Portekiz', NL: 'Hollanda', SA: 'Suudi Arabistan', US: 'ABD' };
      const HOST: Record<string, RegExp> = { sofascore: /(^|\.)sofascore\.com$/ };
      const srcIds = new Map<string, string>(); const teams = await this.teams(); const now = this.now();
      for (let i = 0; i < rows.length; i++) { const [real, pub, short, cc, prov, pid, url] = rows[i]; const line = i + 1;
        if (!real || !pub || !/^[A-Z0-9]{2,5}$/.test(short) || !CC[cc] || !/^[a-z0-9_-]{2,30}$/.test(prov) || !Number.isInteger(pid) || pid <= 0) { out.errors.push({ line, err: 'bad_row' }); continue; }
        let u: URL; try { u = new URL(url); } catch { out.errors.push({ line, err: 'bad_url' }); continue; } if (u.protocol !== 'https:' || u.username || u.password || !(HOST[prov] || /./).test(u.hostname)) { out.errors.push({ line, err: 'bad_url' }); continue; }
        const sid = `src-${prov}`; if (!srcIds.has(prov)) { srcIds.set(prov, sid); if (opts.apply && !(await this.source(sid))) { const base = `https://${u.hostname.replace(/^www\./, 'www.')}`; await this.store.kvPut(`lf:src:${sid}`, { id: sid, name: `${prov} (referans — izin bekliyor)`, type: 'html', url: base, permission: { ok: false, note: 'Sağlayıcı izni bekleniyor' }, mapping: {}, matchBy: 'providerTeamId', allowedParams: [], params: {}, tz: 'UTC', intervalSec: 30, minIntervalSec: 30, timeoutMs: 8000, enabled: false, paused: true, priority: 100, version: 1, history: [], createdAt: now, updatedAt: now } satisfies LfSource); await this.audit('source_import', opts.actor, 'sağlayıcı kaynağı taslak', null, { id: sid }, sid); } }
        const idStr = String(pid); const cur = teams.find((t) => t.providerIds[sid] === idStr) || teams.find((t) => norm(t.realName) === norm(real) && t.country === CC[cc]);
        if (!cur) { out.add++; if (opts.apply) { if (teams.some((t) => t.publicShort === short || norm(t.publicName) === norm(pub))) { out.add--; out.conflicts.push({ line, err: 'short_or_name_taken' }); continue; } const id = await this.nextTeamId(); const t: LfTeam = { id, realName: real, alts: [], publicName: pub, publicShort: short, country: CC[cc], category: 'M', order: 1000 + i, status: 'taslak', nameApproved: false, rightsOk: false, providerIds: { [sid]: idStr }, sourceId: sid, refUrl: url, keepData: 'show', version: 1, createdAt: now, updatedAt: now }; await this.store.kvPut(`lf:team:${id}`, t); await this.store.kvPut(`lf:seedkey:${norm(real)}:${norm(CC[cc])}`, id); teams.push(t); } continue; }
        const nx: LfTeam = { ...cur, providerIds: { ...cur.providerIds } }; let ch = false;
        if (!nx.providerIds[sid]) { nx.providerIds[sid] = idStr; ch = true; } else if (nx.providerIds[sid] !== idStr) out.conflicts.push({ line, err: 'provider_id_differs' });
        if (!nx.sourceId) { nx.sourceId = sid; ch = true; } if (!nx.refUrl) { nx.refUrl = url; ch = true; }
        if (cur.publicShort !== short) { if (cur.status === 'taslak' && !cur.touched && !teams.some((t) => t.id !== cur.id && t.publicShort === short)) { nx.publicShort = short; ch = true; } else out.conflicts.push({ line, err: 'short_differs' }); }
        if (ch) { out.update++; if (opts.apply) { nx.version = cur.version + 1; nx.updatedAt = now; await this.store.kvPut(`lf:team:${cur.id}`, nx); teams[teams.findIndex((t) => t.id === cur.id)] = nx; } } else out.same++; }
      if (opts.apply && (out.add || out.update)) await this.audit('providers_import', opts.actor, 'sağlayıcı listesi', null, { add: out.add, update: out.update }, '');
      return out; });
  }
  /** CSV önizleme/içe aktarma: tekil kısa ad ve (gerçek ad+ülke) çakışması raporlanır. */
  async importCsv(csv: string, opts: { apply: boolean; actor: string }): Promise<{ rows: number; add: number; errors: { line: number; err: string }[]; conflicts: { line: number; err: string }[]; applied: number }> {
    const lines = csv.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim()); const out = { rows: Math.max(0, lines.length - 1), add: 0, errors: [] as any[], conflicts: [] as any[], applied: 0 }; const teams = await this.teams(); const shorts = new Set(teams.map((t) => t.publicShort)); const reals = new Set(teams.map((t) => `${norm(t.realName)}|${t.country}`)); const todo: string[][] = [];
    for (let i = 1; i < lines.length; i++) { const c = lines[i].split(','); const [real, pub, short, country] = c.map((x) => (x || '').trim()); if (!real || !pub || !short || !country) { out.errors.push({ line: i + 1, err: 'eksik_alan' }); continue; } if (!/^[A-Z0-9]{2,5}$/.test(short)) { out.errors.push({ line: i + 1, err: 'kisaltma_gecersiz' }); continue; }
      if (shorts.has(short)) { out.conflicts.push({ line: i + 1, err: 'kisaltma_cakisiyor' }); continue; } if (reals.has(`${norm(real)}|${country}`)) { out.conflicts.push({ line: i + 1, err: 'takim_zaten_var' }); continue; } shorts.add(short); reals.add(`${norm(real)}|${country}`); todo.push([real, pub, short, country]); out.add++; }
    if (opts.apply) await this.lock(async () => { for (const [real, pub, short, country] of todo) { const now = this.now(); const id = await this.nextTeamId(); await this.store.kvPut(`lf:team:${id}`, { id, realName: real, alts: [], publicName: pub, publicShort: short, country, category: 'M', order: 2000, status: 'taslak', nameApproved: false, rightsOk: false, providerIds: {}, keepData: 'show', version: 1, createdAt: now, updatedAt: now } as LfTeam); out.applied++; } if (out.applied) await this.audit('csv_import', opts.actor, 'csv', null, { applied: out.applied }); });
    return out;
  }
  async saveTeam(t: Partial<LfTeam> & { id?: string }, actor: string): Promise<{ ok: true; team: LfTeam } | { ok: false; err: string }> {
    return this.lock(async () => { const cur = t.id ? await this.team(t.id) : undefined; if (t.id && !cur) return { ok: false as const, err: 'not_found' }; const m = { ...(cur || {}), ...t } as LfTeam;
      for (const k of ['primaryColor', 'secondaryColor'] as const) if (m[k] != null && m[k] !== '' && !/^#[0-9a-fA-F]{6}$/.test(String(m[k]))) return { ok: false as const, err: 'bad_color' };
      if (!m.realName || !m.publicName || !/^[A-Z0-9]{2,5}$/.test(m.publicShort || '') || !m.country) return { ok: false as const, err: 'bad_input' }; if (norm(m.realName) === norm(m.publicName)) return { ok: false as const, err: 'public_name_equals_real' };
      if (m.refUrl) { const v = validateUrl(m.refUrl, ['*'], [443]); try { const u = new URL(m.refUrl); if (u.protocol !== 'https:' || u.username || u.password || (v.ok === false && v.err !== 'host_not_allowed')) return { ok: false as const, err: 'bad_ref_url' }; } catch { return { ok: false as const, err: 'bad_ref_url' }; } }
      const all = await this.teams(); if (all.some((x) => x.id !== m.id && x.publicShort === m.publicShort)) return { ok: false as const, err: 'short_taken' }; if (all.some((x) => x.id !== m.id && norm(x.publicName) === norm(m.publicName))) return { ok: false as const, err: 'public_name_taken' };
      if (all.some((x) => x.id !== m.id && norm(x.realName) === norm(m.realName) && x.country === m.country && x.category === (m.category || 'M') && JSON.stringify(x.providerIds) === JSON.stringify(m.providerIds || {}))) return { ok: false as const, err: 'duplicate_team' };
      if (cur && (t as any).status && (t as any).status !== cur.status) return { ok: false as const, err: 'use_status_action' }; // durum yalnız publish/hide/archive eylemleriyle
      const now = this.now(); const dflt: any = { alts: [], category: 'M', order: 1000, nameApproved: false, rightsOk: false, providerIds: {}, keepData: 'show' }; const out: LfTeam = { ...dflt, ...m, id: cur?.id || (await this.nextTeamId()), version: (cur?.version ?? 0) + 1, createdAt: cur?.createdAt ?? now, updatedAt: now, status: cur?.status ?? 'taslak', touched: true };
      if (!cur) out.status = 'taslak'; await this.store.kvPut(`lf:team:${out.id}`, out); await this.audit(cur ? 'team_edit' : 'team_add', actor, '', cur ? { ...cur, realName: '***' } : null, { ...out, realName: '***' }, out.id); return { ok: true as const, team: out }; });
  }
  /** Yayın koşulları: onaylı özgün ad, hak/marka incelemesi, kaynak seçili+yayınlı+izinli+testi başarılı ve takım eşlemesi doğrulanmış. */
  async publishCheck(id: string): Promise<{ ok: boolean; missing: string[] }> {
    const t = await this.team(id); if (!t) return { ok: false, missing: ['not_found'] }; const m: string[] = []; if (!t.nameApproved) m.push('name_not_approved'); if (!t.rightsOk) m.push('rights_not_confirmed'); const s = t.sourceId ? await this.source(t.sourceId) : undefined;
    if (!s) m.push('no_source'); else { if (!s.permission.ok) m.push('source_permission_missing'); if (!s.enabled) m.push('source_disabled'); if (!t.providerIds[s.id] && s.matchBy === 'providerTeamId') m.push('provider_id_missing'); if (!s.lastTest?.verified || s.lastTest.at < 1) m.push('source_not_verified'); if (!s.publishedVersion) m.push('source_not_published'); }
    return { ok: m.length === 0, missing: m };
  }
  async setStatus(id: string, to: TStatus, actor: string, reason: string): Promise<{ ok: true; team: LfTeam } | { ok: false; err: string; missing?: string[] }> {
    return this.lock(async () => { const t = await this.team(id); if (!t) return { ok: false as const, err: 'not_found' }; if (!reason || reason.length < 3) return { ok: false as const, err: 'reason_required' };
      if (to === 'yayinda') { const c = await this.publishCheck(id); if (!c.ok) return { ok: false as const, err: 'publish_blocked', missing: c.missing }; }
      const before = t.status; t.status = to; t.version++; t.updatedAt = this.now(); await this.store.kvPut(`lf:team:${id}`, t); await this.audit('team_status', actor, reason, { status: before }, { status: to }, id); return { ok: true as const, team: t }; });
  }
  /** V4.0.6: takım seçimini aç/kapat (tekil veya toplu). preview=true yazmaz. Canlı skor durumundan bağımsız. */
  async setSelection(o: { ids: string[]; enabled: boolean; reason: string; preview?: boolean }, actor: string): Promise<{ ok: true; changed: { id: string; name: string; from: boolean; to: boolean }[]; applied: boolean } | { ok: false; err: string }> {
    return this.lock(async () => { if (!Array.isArray(o.ids) || !o.ids.length || o.ids.length > 500) return { ok: false as const, err: 'bad_input' }; if (!o.preview && (!o.reason || o.reason.length < 3)) return { ok: false as const, err: 'reason_required' };
      const ch: { id: string; name: string; from: boolean; to: boolean }[] = []; const ts: LfTeam[] = []; for (const id of o.ids) { const t = await this.team(id); if (!t) continue; const from = this.isSelectable(t); if (from !== !!o.enabled) { ch.push({ id, name: t.publicName, from, to: !!o.enabled }); ts.push(t); } }
      if (o.preview) return { ok: true as const, changed: ch, applied: false };
      for (const t of ts) { const b = this.isSelectable(t); t.selectionEnabled = !!o.enabled; t.version++; t.updatedAt = this.now(); await this.store.kvPut(`lf:team:${t.id}`, t); await this.audit('team_selection', actor, o.reason, { selectionEnabled: b }, { selectionEnabled: !!o.enabled }, t.id); }
      return { ok: true as const, changed: ch, applied: true }; });
  }
  async crestPut(id: string, mime: string, b64: string, actor: string): Promise<{ ok: true; crest: string } | { ok: false; err: string }> {
    const t = await this.team(id); if (!t) return { ok: false, err: 'not_found' }; const v = validateCrest(mime, b64); if (!v.ok) return v; const cid = `${id}-${(t.version || 1)}-${this.now().toString(36)}`; await this.store.kvPut(`lf:crest:${cid}`, { mime: v.mime, b64: v.b64 });
    return this.lock(async () => { const cur = (await this.team(id))!; const before = cur.crest; cur.crest = cid; cur.version++; cur.updatedAt = this.now(); await this.store.kvPut(`lf:team:${id}`, cur); await this.audit('team_crest', actor, 'logo yüklendi', { crest: before || null }, { crest: cid, mime: v.mime }, id); return { ok: true as const, crest: cid }; });
  }
  async crestDel(id: string, actor: string): Promise<{ ok: boolean; err?: string }> { return this.lock(async () => { const t = await this.team(id); if (!t) return { ok: false, err: 'not_found' }; const before = t.crest; delete t.crest; t.version++; t.updatedAt = this.now(); await this.store.kvPut(`lf:team:${id}`, t); await this.audit('team_crest', actor, 'logo kaldırıldı', { crest: before || null }, { crest: null }, id); return { ok: true }; }); }
  async crestGet(cid: string): Promise<{ mime: string; buf: Buffer } | undefined> { if (!/^[A-Za-z0-9_.-]{3,80}$/.test(cid)) return undefined; const c = (await this.store.kvGet(`lf:crest:${cid}`)) as { mime: string; b64: string } | undefined; return c ? { mime: c.mime, buf: Buffer.from(c.b64, 'base64') } : undefined; }
  /** Genel (public) model: YALNIZ onaylı görünen alanlar. Gerçek ad, alternatifler, sağlayıcı kimlikleri, kaynak ve logo URL'si asla çıkmaz. */
  /** V4.0.6: takım seçimi, canlı skor yayınından BAĞIMSIZDIR. Seçilebilir = yönetim seçimi açtı ve arşivlenmedi. Katalog, /lf/me ve setPref bu tek fonksiyonu kullanır. */
  isSelectable(t: LfTeam) { return (t.selectionEnabled ?? t.status === 'yayinda') && t.status !== 'arsiv'; } // alan hiç ayarlanmamışsa (V4.0.5 öncesi) yayındaki takımlar seçilebilir kalır; açık false/true her zaman önceliklidir
  pubTeam(t: LfTeam) { const v = teamVisual(t); return { id: t.id, name: t.publicName, short: t.publicShort, country: t.country, league: t.league, category: t.category, crest: v.crest, primaryColor: v.primaryColor, secondaryColor: v.secondaryColor, order: t.order, live: t.status === 'yayinda' }; }
  async catalog(q: { q?: string; country?: string; league?: string } = {}) { const n = q.q ? norm(q.q) : ''; return (await this.teams()).filter((t) => this.isSelectable(t) && (!n || norm(t.publicName).includes(n) || norm(t.publicShort).includes(n)) && (!q.country || t.country === q.country) && (!q.league || t.league === q.league)).map((t) => this.pubTeam(t)); }

  // ================= KAYNAKLAR
  async sources(): Promise<LfSource[]> { return (await this.store.kvList('lf:src:')).map((r) => r.value as LfSource).sort((a, b) => a.priority - b.priority); }
  async source(id: string): Promise<LfSource | undefined> { return this.store.kvGet(`lf:src:${id}`); }
  async saveSource(s: Partial<LfSource> & { id?: string }, actor: string): Promise<{ ok: true; source: LfSource } | { ok: false; err: string }> {
    return this.lock(async () => { const cur = s.id ? await this.source(s.id) : undefined; if (s.id && !cur) return { ok: false as const, err: 'not_found' }; const m = { ...(cur || {}), ...s } as LfSource; const c = await this.cfg();
      if (!m.name || !['json', 'html', 'embed', 'manual'].includes(m.type)) return { ok: false as const, err: 'bad_input' }; if (m.type !== 'manual') { const v = validateUrl(m.url, c.allowedHosts, c.ports); if (!v.ok) return { ok: false as const, err: v.err }; }
      const mp = m.mapping || {}; for (const k of Object.keys(mp)) { const v = (mp as any)[k]; if (typeof v === 'string' && m.type === 'json' && k !== 'selectors' && !PATH.test(v)) return { ok: false as const, err: 'bad_mapping_path' }; if (typeof v === 'string' && BAD.test(v)) return { ok: false as const, err: 'bad_mapping_path' }; }
      const iv = [15, 30, 60, 120].includes(Number(m.intervalSec)) ? (Number(m.intervalSec) as 15 | 30 | 60 | 120) : 30; const minI = Math.max(15, Number(m.minIntervalSec) || 30); const eff = iv === 15 && !(m.minIntervalSec && Number(m.minIntervalSec) <= 15) ? 30 : (Math.max(iv, minI) as 15 | 30 | 60 | 120);
      const now = this.now(); const sd: any = { permission: { ok: false, note: '' }, mapping: {}, matchBy: 'providerTeamId', allowedParams: [], params: {}, tz: 'UTC', timeoutMs: 8000, enabled: false, priority: 100, history: [] }; const out: LfSource = { ...sd, ...m, intervalSec: eff as any, minIntervalSec: minI, id: cur?.id || `SRC-${(((await this.store.kvGet('lf:srcseq')) as number | undefined) ?? 0) + 1}`, version: (cur?.version ?? 0) + 1, createdAt: cur?.createdAt ?? now, updatedAt: now };
      if (!cur) await this.store.kvPut('lf:srcseq', Number(out.id.slice(4))); out.history = [{ version: out.version, at: now, by: actor, cfg: { url: out.url, mapping: out.mapping, intervalSec: out.intervalSec, params: out.params, matchBy: out.matchBy } }, ...(cur?.history || [])].slice(0, 20);
      out.timeoutMs = Math.min(15000, Math.max(1000, out.timeoutMs)); if (cur && (cur.url !== out.url || JSON.stringify(cur.mapping) !== JSON.stringify(out.mapping))) { out.lastTest = undefined; out.publishedVersion = undefined; } // yapılandırma değişti → yeniden test + yayın gerekir
      await this.store.kvPut(`lf:src:${out.id}`, out); await this.audit(cur ? 'source_edit' : 'source_add', actor, '', cur ? { v: cur.version } : null, { v: out.version, url: out.url }, out.id); return { ok: true as const, source: out }; });
  }
  async rollbackSource(id: string, version: number, actor: string): Promise<{ ok: boolean; err?: string }> { return this.lock(async () => { const s = await this.source(id); if (!s) return { ok: false, err: 'not_found' }; const h = s.history.find((x) => x.version === version); if (!h) return { ok: false, err: 'version_not_found' }; s.url = h.cfg.url; s.mapping = h.cfg.mapping; s.intervalSec = h.cfg.intervalSec; s.params = h.cfg.params; s.matchBy = h.cfg.matchBy; s.version++; s.lastTest = undefined; s.publishedVersion = undefined; s.updatedAt = this.now(); await this.store.kvPut(`lf:src:${id}`, s); await this.audit('source_rollback', actor, `v${version}`, null, { to: version }, id); return { ok: true }; }); }
  async publishSource(id: string, actor: string): Promise<{ ok: boolean; err?: string }> { return this.lock(async () => { const s = await this.source(id); if (!s) return { ok: false, err: 'not_found' }; if (!s.permission.ok) return { ok: false, err: 'permission_not_confirmed' }; if (!s.lastTest?.verified) return { ok: false, err: 'test_not_verified' }; s.publishedVersion = s.version; s.enabled = true; await this.store.kvPut(`lf:src:${id}`, s); await this.audit('source_publish', actor, '', null, { v: s.version }, id); return { ok: true }; }); }
  async stopSource(id: string, actor: string, on: boolean) { return this.lock(async () => { const s = await this.source(id); if (!s) return { ok: false, err: 'not_found' }; s.paused = on; await this.store.kvPut(`lf:src:${id}`, s); await this.audit('source_pause', actor, on ? 'durdur' : 'devam', null, { paused: on }, id); return { ok: true }; }); }

  // ================= AYRIŞTIRMA + DOĞRULAMA
  private parseJson(body: string, s: LfSource): { items: Norm[]; err?: string } {
    let j: any; try { j = JSON.parse(body); } catch { return { items: [], err: 'invalid_json' }; } const mp = s.mapping; const arr = mp.matches ? pick(j, mp.matches) : j; if (!Array.isArray(arr)) return { items: [], err: 'matches_path_not_array' }; const out: Norm[] = [];
    for (const it of arr.slice(0, 500)) { const sm = mp.statusMap || {}; const raw = String(pick(it, mp.status) ?? '').toLowerCase(); const st = sm[raw] || sm[String(pick(it, mp.status))] || MS[raw] || 'unknown'; const hs = num(pick(it, mp.homeScore)), as = num(pick(it, mp.awayScore));
      const goals: Goal[] | undefined = mp.goals && mp.goal ? ((pick(it, mp.goals) as any[]) || []).slice(0, 40).map((g: any, i: number) => ({ id: String(pick(g, mp.goal!.id) ?? `g${i}`), side: String(pick(g, mp.goal!.side)).toLowerCase() === 'away' ? 'away' as const : 'home' as const, player: s.permission.playerNames ? (pick(g, mp.goal!.player) as string | undefined) : undefined, playerId: pick(g, mp.goal!.playerId) as string | undefined, minute: num(pick(g, mp.goal!.minute)), kind: ({ penalty: 'penalty', own: 'own', og: 'own', pen: 'penalty' } as Record<string, 'penalty' | 'own'>)[String(pick(g, mp.goal!.kind)).toLowerCase()] || 'normal' as const, cancelled: !!pick(g, mp.goal!.cancelled) })).filter((g) => Number.isFinite(g.minute)) : undefined;
      const start = pick(it, mp.startUtc); out.push({ providerMatchId: String(pick(it, mp.id) ?? ''), homeId: pick(it, mp.homeId) != null ? String(pick(it, mp.homeId)) : undefined, homeName: pick(it, mp.homeName), awayId: pick(it, mp.awayId) != null ? String(pick(it, mp.awayId)) : undefined, awayName: pick(it, mp.awayName), startUtc: start != null ? (typeof start === 'number' ? (start < 1e12 ? start * 1000 : start) : Date.parse(String(start))) : undefined, league: pick(it, mp.league), home: hs, away: as, status: st, minute: Number.isFinite(num(pick(it, mp.minute))) ? num(pick(it, mp.minute)) : undefined, extra: Number.isFinite(num(pick(it, mp.extra))) ? num(pick(it, mp.extra)) : undefined, verifiedAt: this.now(), sourceId: s.id, goals }); }
    return { items: out };
  }
  private parseHtml(body: string, s: LfSource): { items: Norm[]; err?: string } {
    const q = s.mapping.selectors || {}; if (!q.homeScore || !q.awayScore) return { items: [], err: 'selectors_missing' }; const g = (k: string) => (q[k] ? htmlSelect(body, q[k]) : undefined); const hs = num(g('homeScore')), as = num(g('awayScore')); if (g('homeScore') === undefined) return { items: [], err: 'selector_not_found' };
    const raw = (g('status') || '').toLowerCase(); const st = (s.mapping.statusMap || {})[raw] || MS[raw] || 'unknown'; const mn = num((g('minute') || '').replace(/[^0-9]/g, ''));
    return { items: [{ providerMatchId: g('id') || 'html-1', homeId: g('homeId'), homeName: g('homeName'), awayId: g('awayId'), awayName: g('awayName'), home: hs, away: as, status: st, minute: Number.isFinite(mn) ? mn : undefined, verifiedAt: this.now(), sourceId: s.id }] };
  }
  /** Doğrulama: takım eşlemesi (rastgele ilk maç yok), geçerli skor, makul dakika. */
  verify(items: Norm[], t: LfTeam, s: LfSource): { match?: Norm; kind: TestResult['kind']; missing: string[] } {
    if (!items.length) return { kind: 'no_match', missing: [] }; const pid = t.providerIds[s.id]; const names = [t.realName, ...t.alts].map(norm);
    const isMine = (n: Norm) => (s.matchBy === 'providerTeamId' ? !!pid && (n.homeId === pid || n.awayId === pid) : names.includes(norm(n.homeName || '')) || names.includes(norm(n.awayName || ''))); const mine = items.filter(isMine);
    if (!mine.length) return { kind: items.some((n) => n.homeId || n.homeName) ? 'no_match' : 'mapping_error', missing: [] };
    const order: Record<MStatus, number> = { live: 0, ht: 0, planned: 1, ft: 2, postponed: 3, cancelled: 3, abandoned: 3, unknown: 4 }; const m = [...mine].sort((a, b) => order[a.status] - order[b.status] || (a.startUtc ?? 0) - (b.startUtc ?? 0))[0]; const missing: string[] = [];
    if (!m.providerMatchId) missing.push('id'); if (!(m.homeId || m.homeName)) missing.push('home'); if (!(m.awayId || m.awayName)) missing.push('away'); if (m.status === 'unknown') missing.push('status');
    const scoreNeeded = ['live', 'ht', 'ft', 'abandoned'].includes(m.status); if (scoreNeeded && (!Number.isInteger(m.home) || !Number.isInteger(m.away) || m.home < 0 || m.away < 0 || m.home > 30 || m.away > 30)) return { kind: 'invalid_score', missing, match: m };
    if (m.status === 'live' && (m.minute === undefined || m.minute < 0 || m.minute > 130)) missing.push('minute'); if (missing.includes('id') || missing.includes('status')) return { kind: 'mapping_error', missing, match: m }; return { kind: 'ok', missing, match: m };
  }
  private async fetchSource(s: LfSource): Promise<Fetched> { const c = await this.cfg(); if (s.type === 'manual') return { ok: false, status: 0, ms: 0, body: '', contentType: '', err: 'manual_source' }; const u = new URL(s.url); for (const [k, v] of Object.entries(s.params || {})) if (s.allowedParams.includes(k)) u.searchParams.set(k, v); const key = this.secrets(s.id); return this.fetcher(u.toString(), { allowedHosts: c.allowedHosts, timeoutMs: s.timeoutMs, ports: c.ports, headers: key ? { authorization: `Bearer ${key}` } : undefined }); }
  private parse(f: Fetched, s: LfSource) { return s.type === 'html' ? this.parseHtml(f.body, s) : s.type === 'json' ? this.parseJson(f.body, s) : { items: [] as Norm[], err: 'unsupported' }; }
  /** Bağlantıyı test et / veriyi önizle. Kullanıcıya bildirim GÖNDERMEZ, yayınlanan skoru DEĞİŞTİRMEZ. Maç yoksa verified=false. */
  async testSource(id: string, teamId: string | undefined, actor: string): Promise<TestResult> {
    const s = await this.source(id); const base = (r: Partial<TestResult>): TestResult => ({ at: this.now(), ok: false, kind: 'access_error', missing: [], verified: false, ...r });
    if (!s) return base({ err: 'not_found' }); if (s.type === 'embed') return base({ kind: 'unsupported', err: 'embed_view_only' }); if (s.type === 'manual') return base({ kind: 'unsupported', err: 'manual_test_via_test_center' });
    if (!s.permission.ok) return base({ kind: 'access_error', err: 'permission_required' }); // izin onaylanmadan dış siteye istek atılmaz
    const f = await this.fetchSource(s); let r: TestResult; if (!f.ok) r = base({ http: f.status, ms: f.ms, err: f.err, kind: 'access_error' }); else {
      const p = this.parse(f, s); const sample = f.body.slice(0, 600).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] as string)); if (p.err) r = base({ http: f.status, ms: f.ms, kind: p.err === 'unsupported' ? 'unsupported' : 'mapping_error', err: p.err, sample });
      else { const t = teamId ? await this.team(teamId) : undefined; if (!t) r = base({ ok: true, http: f.status, ms: f.ms, kind: 'ok', matched: false, missing: ['team_for_match'], sample, err: 'team_not_selected' });
        else { const v = this.verify(p.items, t, s); const old = v.match && v.match.status === 'live' && v.match.startUtc && this.now() - v.match.startUtc > 4 * 3600_000; const kind = old ? 'stale' : v.kind; r = base({ ok: kind === 'ok' || kind === 'no_match', http: f.status, ms: f.ms, kind, matched: !!v.match, match: v.match, missing: v.missing, sample, verified: kind === 'ok' && v.missing.length === 0 }); } } }
    // maç yoksa bağlantı başarılı olabilir ama doğrulama yapılmış sayılmaz
    await this.lock(async () => { const cur = await this.source(id); if (cur) { cur.lastTest = r; await this.store.kvPut(`lf:src:${id}`, cur); await this.audit('source_test', actor, r.kind, null, { kind: r.kind, http: r.http }, id); } }); return r;
  }
}

/** V4.0.6: logo doğrulama — MIME + magic byte; SVG yalnız güvenli alt küme (betik/olay/harici bağ yok). Maks 256 KB. */
export function validateCrest(mime: string, b64: string): { ok: true; mime: string; b64: string } | { ok: false; err: string } {
  if (typeof b64 !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 350_000) return { ok: false, err: 'bad_file' }; const buf = Buffer.from(b64, 'base64'); if (buf.length < 16 || buf.length > 256 * 1024) return { ok: false, err: 'bad_size' };
  if (mime === 'image/png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? { ok: true, mime, b64 } : { ok: false, err: 'magic_mismatch' };
  if (mime === 'image/webp') return buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP' ? { ok: true, mime, b64 } : { ok: false, err: 'magic_mismatch' };
  if (mime === 'image/svg+xml') { const t = buf.toString('utf8'); if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(t) || /<\s*(script|foreignObject|iframe|object|embed|use|image|a|style|animate|set|link)\b/i.test(t) || /\bon\w+\s*=/i.test(t) || /(javascript:|data:|https?:|\/\/|@import|url\s*\(\s*['"]?\s*[^#'")\s])/i.test(t.replace(/xmlns(:\w+)?="[^"]*"/g, ''))) return { ok: false, err: 'unsafe_svg' }; return { ok: true, mime, b64 }; }
  return { ok: false, err: 'bad_type' };
}
