// V4.3.15: KARŞILIKLI OTOMATİK KARAKTER SOHBETİ. Senaryolar (chatConvData.ts + admin eklemeleri) sunucuda tek kuyrukla oynatılır.
// - Aynı anda tek konuşma; konuşma sürerken bağımsız otomatik mesajlar araya girmez.
// - Cevap süreleri değişkendir; her adım atomik "kiralama" ile alınır → birden fazla oyuncu aynı mesajı iki kez göndermez.
// - Son 100 otomatik mesajda aynı/çok benzer metin yok; aynı senaryo 7 gün içinde tekrarlanmaz; uygun senaryo yoksa beklenir.
// - Durum kv'de tutulur: sayfa yenilense de sunucu yeniden başlasa da konuşma kaldığı yerden devam eder. Sistem kapalıyken bekleyen mesaj gönderilmez.
import type { Store } from './store';
import { normText, similar } from './chatPool';
import { botCtx, scenarioFits } from './chatCtx';
export type ConvLine = [number, string];
export interface Scenario { id: string; topic: string; lines: ConvLine[]; enabled: boolean; custom?: boolean }
export interface ConvCfg { enabled: boolean; conv: boolean; indep: boolean; global: boolean; clan: boolean; r1: [number, number]; r2: [number, number]; rn: [number, number]; newMin: number; newMax: number; maxLen: number; dailyMax: number; reuseDays: number; recentN: number }
export const CONV_DEFAULTS: ConvCfg = { enabled: true, conv: true, indep: true, global: true, clan: true, r1: [15, 60], r2: [20, 90], rn: [15, 120], newMin: 3, newMax: 15, maxLen: 6, dailyMax: 300, reuseDays: 7, recentN: 100 };
const DAY = 86_400_000, LEASE = 45_000;
const rnd = (a: number, b: number) => a + Math.random() * Math.max(0, b - a);
/** Karakter başına kalıcı yazım tarzı (içerik değişmez; yalnız yazım): 0 düz, 1 Türkçe karaktersiz, 2 noktalamasız, 3 kısaltmalı, 4 küçük yazım hatası. */
export function styleOf(uid: number): number { return Math.abs(Math.round(uid) * 2654435761 >>> 0) % 5; }
export function applyStyle(text: string, style: number, seed = 0): string {
  let t = text;
  if (style === 1) t = t.replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
  else if (style === 2) t = t.replace(/[?!.,:;]+/g, '').trim();
  else if (style === 3) t = t.replace(/\bsağ ol\b/g, 'saol').replace(/\btamam\b/g, 'tmm').replace(/\bteşekkürler\b/g, 'tşk').replace(/\bmerhaba\b/g, 'mrb').replace(/\bbence\b/g, 'bnc').replace(/\bbi şey\b/g, 'bişey');
  else if (style === 4) { const w = t.split(' '); const i = w.findIndex((x, k) => x.length > 5 && (k + seed) % 2 === 0); if (i >= 0) { const x = w[i]; const j = 2 + (seed % Math.max(1, x.length - 4)); w[i] = x.slice(0, j) + x[j + 1] + x[j] + x.slice(j + 2); t = w.join(' '); } }
  return t.slice(0, 300);
}
const st0Asker = (pool: any[], _roles: number[]) => pool[0]?.id;
export class ChatConv {
  /** builtin: [id, konu, satırlar][] */
  constructor(private store: Store, private builtin: [string, string, [number, string][]][], private now: () => number = Date.now) {}
  audit: (e: any) => void = () => undefined;
  clean?: (t: string) => Promise<boolean>;
  async cfg(): Promise<ConvCfg> { const c = ((await this.store.kvGet('chatconv:cfg')) as Partial<ConvCfg>) || {}; return { ...CONV_DEFAULTS, ...c }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: ConvCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' };
    const b = await this.cfg(); const c = p.cfg || {}; const n: ConvCfg = JSON.parse(JSON.stringify(b)); const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    for (const k of ['enabled', 'conv', 'indep', 'global', 'clan'] as const) if (c[k] !== undefined) { if (typeof c[k] !== 'boolean') return { ok: false, err: 'invalid:' + k }; n[k] = c[k]; }
    for (const k of ['r1', 'r2', 'rn'] as const) if (c[k] !== undefined) { const v = c[k]; if (!Array.isArray(v) || v.length !== 2 || !int(v[0], 3, 600) || !int(v[1], 3, 900) || v[0] > v[1]) return { ok: false, err: 'invalid:' + k }; n[k] = [v[0], v[1]]; }
    if (c.newMin !== undefined || c.newMax !== undefined) { const a = c.newMin ?? n.newMin, z = c.newMax ?? n.newMax; if (!int(a, 1, 240) || !int(z, 1, 480) || a > z) return { ok: false, err: 'invalid:new' }; n.newMin = a; n.newMax = z; }
    if (c.maxLen !== undefined) { if (!int(c.maxLen, 2, 6)) return { ok: false, err: 'invalid:maxLen' }; n.maxLen = c.maxLen; }
    if (c.dailyMax !== undefined) { if (!int(c.dailyMax, 0, 5000)) return { ok: false, err: 'invalid:dailyMax' }; n.dailyMax = c.dailyMax; }
    if (c.reuseDays !== undefined) { if (!int(c.reuseDays, 0, 90)) return { ok: false, err: 'invalid:reuseDays' }; n.reuseDays = c.reuseDays; }
    await this.store.kvPut('chatconv:cfg', n); this.audit({ method: 'GAME', path: 'chat.conv.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 });
    if (!n.enabled || !n.conv) await this.store.kvDel('chatconv:state'); // kapatılınca bekleyen mesaj gönderilmez
    return { ok: true, cfg: n };
  }
  // ── senaryolar ──
  async scenarios(): Promise<Scenario[]> {
    const off = new Set<string>(((await this.store.kvGet('chatconv:off')) as string[]) || []); const ov = new Map<string, any>((await this.store.kvList('chatconv:edit:')).map((x) => [x.key.slice(14), x.value]));
    const b: Scenario[] = this.builtin.map(([id, topic, lines]) => { const e = ov.get(id); return { id, topic: e?.topic || topic, lines: e?.lines || lines, enabled: !off.has(id) }; });
    const cu: Scenario[] = (await this.store.kvList('chatconv:custom:')).map((x) => ({ ...(x.value as any), custom: true }));
    return [...b, ...cu];
  }
  private valid(lines: any): ConvLine[] | null {
    if (!Array.isArray(lines) || lines.length < 2 || lines.length > 6) return null; const out: ConvLine[] = [];
    for (const l of lines) { const r = Number(Array.isArray(l) ? l[0] : l?.role), t = String((Array.isArray(l) ? l[1] : l?.text) ?? '').replace(/[<>]/g, '').trim(); if (![0, 1, 2, 3].includes(r) || t.length < 2 || t.length > 200 || /https?:|www\.|@/i.test(t)) return null; out.push([r, t]); }
    if (new Set(out.map((x) => x[0])).size < 2) return null; if (out[0][0] !== 0) return null; for (let i = 1; i < out.length; i++) if (out[i][0] === out[i - 1][0]) return null; // aynı karakter art arda konuşmaz, kendi sorusunu cevaplamaz
    return out;
  }
  async save(p: any, by: string): Promise<{ ok: boolean; err?: string; id?: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const lines = this.valid(p.lines); if (!lines) return { ok: false, err: 'invalid_lines' }; const topic = String(p.topic || 'özel').slice(0, 60);
    if (p.clean !== false && this.clean) for (const l of lines) if (!(await this.clean(l[1]).catch(() => true))) return { ok: false, err: 'content_blocked' };
    let id = String(p.id || ''); if (id && this.builtin.some((b) => b[0] === id)) { await this.store.kvPut(`chatconv:edit:${id}`, { topic, lines }); } else { if (!id) id = 'CX-' + Date.now().toString(36); else if (!/^CX-[A-Za-z0-9]{1,20}$/.test(id)) return { ok: false, err: 'bad_id' }; const cur = ((await this.store.kvGet(`chatconv:custom:${id}`)) as any) || {}; await this.store.kvPut(`chatconv:custom:${id}`, { id, topic, lines, enabled: cur.enabled !== false }); }
    this.audit({ method: 'GAME', path: 'chat.conv.save', admin: by, reason: String(p.reason).slice(0, 200), after: { id, topic }, status: 200 }); return { ok: true, id };
  }
  async toggle(id: string, enabled: boolean, by: string): Promise<boolean> {
    if (this.builtin.some((b) => b[0] === id)) { await this.store.kvUpdate<string[]>('chatconv:off', (c) => { const s = new Set(c || []); if (enabled) s.delete(id); else s.add(id); return [...s]; }); }
    else { const k = `chatconv:custom:${id}`; const cur = (await this.store.kvGet(k)) as any; if (!cur) return false; await this.store.kvPut(k, { ...cur, enabled }); }
    this.audit({ method: 'GAME', path: 'chat.conv.toggle', admin: by, after: { id, enabled }, status: 200 }); return true;
  }
  // ── tekrar engeli ──
  private async recent(): Promise<{ n: string; at: number }[]> { return ((await this.store.kvGet('chatconv:recent')) as any[]) || []; }
  /** Bağımsız (havuz) mesajlar da son-100 listesine yazılır → iki sistem birbirini tekrar etmez. */
  async note(text: string, uid?: number): Promise<void> { const c = await this.cfg(); const n = normText(text); if (uid) await this.store.kvPut('chatconv:last', { uid, at: this.now() }); await this.store.kvUpdate<any[]>('chatconv:recent', (cur) => [{ n, at: this.now() }, ...(cur || [])].slice(0, Math.max(1, c.recentN))); }
  private dupe(rec: { n: string }[], text: string): boolean { const n = normText(text); return rec.some((r) => r.n === n || similar(r.n, n, 80)); }
  private delay(c: ConvCfg, idx: number): number { const r = idx === 1 ? c.r1 : idx === 2 ? c.r2 : c.rn; return Math.round(rnd(r[0], r[1]) * 1000); }
  async active(): Promise<any | null> { return ((await this.store.kvGet('chatconv:state')) as any) || null; }
  async busy(): Promise<boolean> { const s = await this.active(); const c = await this.cfg(); if (!c.enabled || !c.conv) return false; if (s) return true; const q = ((await this.store.kvGet('chatconv:quiet')) as number | undefined) || 0; return this.now() < q; /* konuşma bitince kısa süre başka otomatik mesaj araya girmez */ }
  /** Son otomatik mesajı yazan karakter ve zamanı (art arda aynı karakter yazmasın). */
  async last(): Promise<{ uid: number; at: number } | null> { return ((await this.store.kvGet('chatconv:last')) as any) || null; }
  /** Kuyruğu bir adım ilerletir. Dönüş: 'sent' | 'wait' | 'off' | 'none'. rows: otomatik karakterler (uid, club/name, logo, tag). */
  async tick(rows: any[], post: (r: any, body: string, meta: { sid: string }) => Promise<void>): Promise<'sent' | 'wait' | 'off' | 'none'> {
    const c = await this.cfg(); if (!c.enabled || !c.conv || !c.global) { if (await this.active()) await this.store.kvDel('chatconv:state'); return 'off'; }
    const t = this.now(); const day = new Date(t + 3 * 3600_000).toISOString().slice(0, 10); const dk = `chatconv:day:${day}`; const used = ((await this.store.kvGet(dk)) as number | undefined) || 0; if (used >= c.dailyMax) return 'wait';
    let st = await this.active();
    if (!st) {
      const na = ((await this.store.kvGet('chatconv:newAt')) as number | undefined) || 0; if (t < na) return 'wait'; const ls = await this.last(); if (ls && t - ls.at < 30_000) return 'wait'; /* bağımsız mesajın hemen ardına konuşma başlamaz */
      const pool0 = [...rows].sort(() => Math.random() - 0.5); if (ls && pool0.length > 3) { const k = pool0.findIndex((r) => r.id === ls.uid); if (k >= 0 && k < 3) { const [x] = pool0.splice(k, 1); pool0.push(x); } } /* son yazan ilk 3 konuşmacıdan çıkarılır; doğrulama bu sıraya göre yapılır */ const sc = await this.pick(c, t, rows.length, pool0, rows); if (!sc) { await this.store.kvPut('chatconv:newAt', t + 5 * 60_000); return 'wait'; }
      const roles = [...new Set(sc.lines.map((l) => l[0]))]; const pool = pool0; if (ls && pool.length > roles.length) { const k = pool.findIndex((r) => r.id === ls.uid); if (k >= 0 && k < roles.length) { const [x] = pool.splice(k, 1); pool.push(x); } } /* son yazan karakter ilk konuşmacı olmaz */ const chars = roles.map((_, i) => pool[i].id); const tok = Math.random().toString(36).slice(2) + t;
      const made = await this.store.kvUpdate<any>('chatconv:state', (cur) => cur || { sid: sc.id, lines: sc.lines.slice(0, c.maxLen), roles, chars, step: 0, next: t, tok, startedAt: t, lease: t + LEASE });
      if (!made || made.tok !== tok) return 'wait'; /* başka işçi başlattı */
      await this.store.kvUpdate<any>('chatconv:mem', (cur) => { const m = { ...(cur || {}) }; const uid = String(st0Asker(pool, roles)); m[uid] = [...(m[uid] || []).filter((x: any) => t - x.at < DAY), { t: sc.topic, at: t }]; for (const k of Object.keys(m)) if (!m[k].length) delete m[k]; return m; });
      await this.store.kvUpdate<any>('chatconv:used', (cur) => { const m = { ...(cur || {}) }; for (const k of Object.keys(m)) if (t - m[k] > 60 * DAY) delete m[k]; m[sc.id] = t; return m; });
      await this.store.kvUpdate<any>('chatconv:stats', (cur) => ({ ...(cur || {}), started: ((cur || {}).started || 0) + 1 }));
      st = made;
    }
    if (t < st.next) return 'wait';
    const tok = Math.random().toString(36).slice(2) + t; const idx = st.step;
    const claim = await this.store.kvUpdate<any>('chatconv:state', (cur) => { if (!cur || cur.step !== idx || cur.next > t) return cur; return { ...cur, step: idx + 1, next: t + LEASE, ctok: tok }; });
    if (!claim || claim.ctok !== tok) return 'wait';
    const line = st.lines[idx]; const role = st.roles.indexOf(line[0]); const row = rows.find((r) => r.id === st.chars[role]); /* roller konuşma boyunca sabit: karakter artık yoksa konuşma yarıda kesilir, başkası devralmaz */
    const end = async (done: boolean) => { await this.store.kvDel('chatconv:state'); await this.store.kvPut('chatconv:quiet', this.now() + 90_000); await this.store.kvPut('chatconv:newAt', this.now() + Math.round(rnd(c.newMin, c.newMax) * 60_000)); await this.store.kvUpdate<any>('chatconv:stats', (cur) => ({ ...(cur || {}), [done ? 'completed' : 'aborted']: ((cur || {})[done ? 'completed' : 'aborted'] || 0) + 1 })); };
    if (!row) { await end(false); return 'none'; }
    const body = applyStyle(line[1], styleOf(row.id), idx + Number(String(st.sid).replace(/\D/g, '') || 0));
    if (this.clean && !(await this.clean(body).catch(() => true))) { await end(false); return 'none'; }
    await post(row, body, { sid: st.sid });
    await this.store.kvPut(dk, used + 1); await this.note(line[1], row.id);
    await this.store.kvUpdate<any[]>('chatconv:hist', (cur) => [{ ts: t, sid: st.sid, idx, uid: row.id, name: String(row.club || row.name || ''), body }, ...(cur || [])].slice(0, 300));
    if (idx + 1 >= st.lines.length) await end(true);
    else await this.store.kvUpdate<any>('chatconv:state', (cur) => (cur && cur.ctok === tok ? { ...cur, next: this.now() + this.delay(c, idx + 1) } : cur));
    return 'sent';
  }
  private async pick(c: ConvCfg, t: number, nChars: number, pool: any[] = [], allRows: any[] = []): Promise<Scenario | null> {
    const mem = ((await this.store.kvGet('chatconv:mem')) as Record<string, { t: string; at: number }[]>) || {}; const ctxs = pool.map((r) => botCtx(r, allRows)); const lastU = await this.last();
    const all = (await this.scenarios()).filter((s) => s.enabled); const used = ((await this.store.kvGet('chatconv:used')) as Record<string, number>) || {}; const rec = await this.recent(); const cut = t - c.reuseDays * DAY;
    let cand = all.filter((s) => !(used[s.id] && used[s.id] > cut) && new Set(s.lines.map((l) => l[0])).size <= nChars);
    for (let k = 0; k < 60 && cand.length; k++) { const s = cand[Math.floor(Math.random() * cand.length)]; cand = cand.filter((x) => x !== s); const lines = s.lines.slice(0, c.maxLen); const rl = [...new Set(lines.map((l) => l[0]))]; const fit = !pool.length || scenarioFits(s.topic, lines, rl, rl.map((_, i) => ctxs[i]), rl.map((_, i) => (mem[String(pool[i].id)] || []).filter((m) => t - m.at < DAY).map((m) => m.t))); if (fit !== true && fit.ok === false) continue; if (lines.every((l) => !this.dupe(rec, l[1]))) { const seen = new Set<string>(); let ok = true; for (const l of lines) { const n = normText(l[1]); if (seen.has(n)) ok = false; seen.add(n); } if (ok) return s; } }
    return null; // uygun senaryo yok → spam yapmadan bekle
  }
  async stats() {
    const c = await this.cfg(); const sc = await this.scenarios(); const st = ((await this.store.kvGet('chatconv:stats')) as any) || {}; const t = this.now(); const day = new Date(t + 3 * 3600_000).toISOString().slice(0, 10); const used = ((await this.store.kvGet('chatconv:used')) as Record<string, number>) || {};
    return { cfg: c, total: sc.length, enabled: sc.filter((s) => s.enabled).length, custom: sc.filter((s) => s.custom).length, started: st.started || 0, completed: st.completed || 0, aborted: st.aborted || 0, today: ((await this.store.kvGet(`chatconv:day:${day}`)) as number) || 0, active: await this.active(), usedLastDays: Object.values(used).filter((x) => x > t - c.reuseDays * DAY).length };
  }
  async history(): Promise<any[]> { return ((await this.store.kvGet('chatconv:hist')) as any[]) || []; }
  async list(q: string, page: number, size = 40): Promise<{ total: number; rows: Scenario[] }> { const all = (await this.scenarios()).filter((s) => !q || (s.id + ' ' + s.topic + ' ' + s.lines.map((l) => l[1]).join(' ')).toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr'))); return { total: all.length, rows: all.slice((page - 1) * size, page * size) }; }
}
