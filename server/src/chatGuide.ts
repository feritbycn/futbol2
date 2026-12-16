// V4.3.20: Akıllı oyun rehberi — gerçek oyuncuların global/klan sohbetindeki oyun sorularını (yazım hatası, kısaltma, devam sorusu toleranslı) merkezi bilgi tabanından yanıtlar.
// Mevcut 2.000 bağımsız mesaj ve 2.115 karşılıklı sohbet sistemine EK olarak çalışır; gerçek oyuncu mesajlarını asla geciktirmez (yanıt ayrı, zamanlanmış işlerle gönderilir).
import type { Store } from './store';
import { Lexicon, tokens, fold } from './trNorm';
import { GUIDE_KB, THANKS_WORDS, type KbSeed } from './chatGuideKb';
export interface GuideCfg { enabled: boolean; global: boolean; clan: boolean; minSec: number; maxSec: number; extraMinSec: number; extraMaxSec: number; followMinSec: number; followMaxSec: number; maxPerQuestion: number; dailyMax: number; memorySec: number; typo: boolean; abbr: boolean; thanksReply: boolean; extraChance: number; minScore: number }
export const GUIDE_DEFAULTS: GuideCfg = { enabled: true, global: true, clan: true, minSec: 15, maxSec: 60, extraMinSec: 20, extraMaxSec: 90, followMinSec: 10, followMaxSec: 45, maxPerQuestion: 2, dailyMax: 300, memorySec: 300, typo: true, abbr: true, thanksReply: true, extraChance: 0.25, minScore: 0.55 };
export interface KbEntry extends KbSeed { cat?: string; enabled: boolean; src: 'sys' | 'admin'; at?: number; by?: string; edited?: boolean }
type Chan = 'global' | 'clan';
export interface Job { id: string; channel: Chan; clanId: number; uid: number; asker: string; msgId: number; body: string; entryId: string; kind: 'answer' | 'extra' | 'follow' | 'thanks' | 'clarify'; text: string; dueAt: number; at: number; state: 'pending' | 'sent' | 'skipped'; why?: string; score: number }
const STOP = new Set(['nasil', 'ne', 'mi', 'mu', 'var', 'olur', 'bi', 'bu', 'da', 'de', 've', 'ben', 'ki', 'icin', 'gibi', 'daha', 'bir', 'o', 'su', 'yok', 'ama', 'hem', 'mi', 'miyim', 'musun']);
const CUE = new Set(['nasil', 'ne', 'kac', 'nerede', 'nereden', 'nereye', 'neden', 'niye', 'kim', 'hangi', 'hangisi', 'mi', 'mu', 'napcam', 'zaman', 'acaba', 'nedir', 'nelerdir', 'kimler', 'nere', 'nerden', 'nrd', 'yardim', 'bilen', 'bilirmi']);
const esc = (n: number) => n.toLocaleString('tr-TR');
export class ChatGuide {
  clean?: (t: string) => Promise<boolean>; audit?: (e: any) => void; note?: (t: string, uid?: number) => Promise<void>;
  /** Güncel sunucu ayarlarından yer tutucu değerleri. */ facts?: () => Promise<Record<string, string>>;
  /** Global kanal için görünür otomatik karakterler. */ rows?: () => Promise<any[]>; clanTag?: (clanId: number) => Promise<string>;
  private cache?: { ver: number; lex: Lexicon; entries: { e: KbEntry; ph: { toks: string[]; set: Set<string> }[] }[]; df: Map<string, number>; N: number };
  constructor(private store: Store, private now: () => number = Date.now) {}
  async cfg(): Promise<GuideCfg> { const c = ((await this.store.kvGet('guide:cfg')) as Partial<GuideCfg>) || {}; return { ...GUIDE_DEFAULTS, ...c }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: GuideCfg } | { ok: false; err: string }> {
    const c = await this.cfg(); const n = { ...c } as any;
    for (const k of ['enabled', 'global', 'clan', 'typo', 'abbr', 'thanksReply']) if (p?.[k] !== undefined) { if (typeof p[k] !== 'boolean') return { ok: false, err: 'invalid:' + k }; n[k] = p[k]; }
    const rng: Record<string, [number, number]> = { minSec: [1, 3600], maxSec: [1, 3600], extraMinSec: [1, 3600], extraMaxSec: [1, 3600], followMinSec: [1, 3600], followMaxSec: [1, 3600], maxPerQuestion: [1, 3], dailyMax: [0, 5000], memorySec: [30, 3600] };
    for (const [k, [lo, hi]] of Object.entries(rng)) if (p?.[k] !== undefined) { const v = Math.round(Number(p[k])); if (!Number.isFinite(v) || v < lo || v > hi) return { ok: false, err: 'invalid:' + k }; n[k] = v; }
    for (const [a, b] of [['minSec', 'maxSec'], ['extraMinSec', 'extraMaxSec'], ['followMinSec', 'followMaxSec']]) if (n[a] > n[b]) return { ok: false, err: 'invalid:range:' + a };
    if (p?.extraChance !== undefined) { const v = Number(p.extraChance); if (!Number.isFinite(v) || v < 0 || v > 1) return { ok: false, err: 'invalid:extraChance' }; n.extraChance = v; }
    if (p?.minScore !== undefined) { const v = Number(p.minScore); if (!Number.isFinite(v) || v < 0.3 || v > 0.95) return { ok: false, err: 'invalid:minScore' }; n.minScore = v; }
    await this.store.kvPut('guide:cfg', n); await this.bump(); this.audit?.({ method: 'GAME', path: 'chat.guide.cfg', admin: by, status: 200 });
    if (!n.enabled || !n.global || !n.clan) await this.cancelPending(!n.enabled ? undefined : (!n.global ? 'global' : 'clan'), 'disabled'); return { ok: true, cfg: n };
  }
  private async bump() { await this.store.kvUpdate<number>('guide:ver', (c) => (c || 0) + 1); this.cache = undefined; }
  /* ---------- bilgi tabanı ---------- */
  async entries(all = false): Promise<KbEntry[]> {
    const ov = new Map<string, any>(); for (const x of await this.store.kvList('guide:kb:')) { const v = x.value as any; if (v?.id) ov.set(v.id, v); }
    const out: KbEntry[] = GUIDE_KB.map((s) => { const o = ov.get(s.id); return o ? { ...s, ...o, src: 'sys' as const, edited: true } : { ...s, enabled: true, src: 'sys' as const }; });
    for (const v of ov.values()) if (!GUIDE_KB.some((s) => s.id === v.id)) out.push({ ...v, src: 'admin' });
    return all ? out : out.filter((e) => e.enabled && e.a.length && e.phr.length);
  }
  async saveEntry(p: any, by: string): Promise<{ ok: true; entry: KbEntry } | { ok: false; err: string }> {
    const clean = (a: any, max: number, len: number) => (Array.isArray(a) ? a : []).map((x) => String(x ?? '').replace(/[<>]/g, '').trim()).filter((x) => x.length >= 2 && x.length <= len).slice(0, max);
    const phr = clean(p?.phr, 30, 140), a = clean(p?.a, 4, 220); if (!phr.length) return { ok: false, err: 'invalid:phr' }; if (!a.length) return { ok: false, err: 'invalid:a' };
    if ([...phr, ...a].some((x) => /https?:|www\.|@|\d{7}/.test(x))) return { ok: false, err: 'invalid:forbidden' };
    if (this.clean) for (const x of [...phr, ...a]) if (!(await this.clean(x).catch(() => true))) return { ok: false, err: 'invalid:moderation' };
    const id = String(p?.id || '').trim() || 'kb-x' + (this.now().toString(36)); if (!/^[a-z0-9-]{3,60}$/.test(id)) return { ok: false, err: 'invalid:id' };
    const prev = (await this.entries(true)).find((e) => e.id === id); const topic = String(p?.topic || prev?.topic || 'Genel').slice(0, 60); const label = String(p?.label || prev?.label || topic).slice(0, 60);
    const e: any = { id, topic, label, phr, a, parent: p?.parent ? String(p.parent) : prev?.parent, enabled: p?.enabled !== false, at: this.now(), by };
    await this.store.kvPut(`guide:kb:${id}`, e); await this.bump(); this.audit?.({ method: 'GAME', path: 'chat.guide.kb', admin: by, target: id, status: 200 }); return { ok: true, entry: { ...e, src: prev?.src || 'admin' } };
  }
  async setEntryEnabled(id: string, on: boolean, by: string) { const cur = (await this.entries(true)).find((e) => e.id === id); if (!cur) return false; await this.store.kvPut(`guide:kb:${id}`, { ...cur, enabled: on, at: this.now(), by }); await this.bump(); return true; }
  async removeAdminEntry(id: string, by: string) { const cur = (await this.entries(true)).find((e) => e.id === id); if (!cur || cur.src !== 'admin') return false; await this.store.kvDel(`guide:kb:${id}`); await this.bump(); this.audit?.({ method: 'GAME', path: 'chat.guide.kb.del', admin: by, target: id, status: 200 }); return true; }
  async abbrMap(): Promise<Record<string, string>> { return ((await this.store.kvGet('guide:abbr')) as Record<string, string>) || {}; }
  async setAbbr(variant: string, canon: string | null, by: string): Promise<{ ok: boolean; err?: string }> { const v = fold(String(variant || '')).replace(/[^a-z0-9]/g, ''); const c = canon === null ? null : fold(String(canon || '')).replace(/[^a-z0-9]/g, ''); if (v.length < 1 || v.length > 20 || (c !== null && (c.length < 2 || c.length > 24))) return { ok: false, err: 'invalid' }; const m = { ...(await this.abbrMap()) }; if (c === null) delete m[v]; else m[v] = c; await this.store.kvPut('guide:abbr', m); await this.bump(); this.audit?.({ method: 'GAME', path: 'chat.guide.abbr', admin: by, status: 200 }); return { ok: true }; }
  private async index() {
    const ver = ((await this.store.kvGet('guide:ver')) as number | undefined) || 0; if (this.cache && this.cache.ver === ver) return this.cache; const cfg = await this.cfg();
    const entries = await this.entries(); const vocab = new Set<string>(); for (const e of entries) for (const p of e.phr) for (const t of tokens(p)) if (!/^\d+$/.test(t) && t.length >= 3) vocab.add(t);
    const lex = new Lexicon(vocab, cfg.abbr ? await this.abbrMap() : {}); const df = new Map<string, number>(); let N = 0;
    const ix = entries.map((e) => ({ e, ph: e.phr.map((p) => { const toks = lex.norm(p); N++; for (const t of new Set(toks)) df.set(t, (df.get(t) || 0) + 1); return { toks, set: new Set(toks) }; }) }));
    this.cache = { ver, lex, entries: ix, df, N }; return this.cache;
  }
  private w(c: { df: Map<string, number>; N: number }, t: string) { const d = c.df.get(t); if (!d) return 0; const base = Math.log(1 + c.N / d); return STOP.has(t) ? base * 0.15 : base; }
  /** Soru metnini bilgi tabanındaki girdilerle karşılaştırır (en iyi 3 sonuç). */
  async match(text: string, only?: Set<string>): Promise<{ toks: string[]; hits: { e: KbEntry; score: number }[]; cue: boolean; domain: boolean }> {
    const cfg = await this.cfg(); const c = await this.index(); let toks = c.lex.norm(text);
    if (!cfg.typo) toks = tokens(text).map((t) => c.lex.canon(t)).filter(Boolean);
    // birleşik yazılmış soru eki: "oluomu" → olu + mu
    toks = toks.flatMap((t) => (t.length >= 5 && /(mi|mu)$/.test(t) && !c.df.has(t) ? [t.slice(0, -2), t.slice(-2)] : [t]));
    const Q = [...new Set(toks)]; const wq = Q.reduce((a, t) => a + this.w(c, t), 0); const cue = text.includes('?') || toks.some((t) => CUE.has(t)); const domain = Q.some((t) => this.w(c, t) > 0 && !STOP.has(t));
    const hits: { e: KbEntry; score: number }[] = [];
    if (wq > 0) for (const { e, ph } of c.entries) { if (e.thanks || (only && !only.has(e.id))) continue; let best = 0; for (const p of ph) { let inter = 0, wp = 0; for (const t of p.set) wp += this.w(c, t); for (const t of Q) if (p.set.has(t)) inter += this.w(c, t); if (!wp) continue; const s = 0.6 * (inter / wq) + 0.4 * (inter / wp); if (s > best) best = s; } if (best > 0) hits.push({ e, score: e.parent && !only ? best * 0.9 : best }); }
    hits.sort((a, b) => b.score - a.score); return { toks, hits: hits.slice(0, 3), cue, domain };
  }
  /* ---------- gözlem: gerçek oyuncu mesajı ---------- */
  private day() { return new Date(this.now() + 3 * 3600_000).toISOString().slice(0, 10); }
  private async stat(f: (s: any) => void) { await this.store.kvUpdate<any>(`guide:stats:${this.day()}`, (c) => { const s = c || { detected: 0, answered: 0, unanswered: 0, wrong: 0, sent: 0, topics: {} }; f(s); return s; }); }
  private rnd(lo: number, hi: number) { return Math.round((lo + Math.random() * (hi - lo)) * 1000); }
  async fill(text: string): Promise<string | null> { const f: Record<string, string> = this.facts ? await this.facts().catch(() => ({} as Record<string, string>)) : {}; let bad = false; const o = text.replace(/\{(\w+)\}/g, (_m, k) => { if (f[k] === undefined) { bad = true; return ''; } return f[k]; }); return bad ? null : o.replace(/\s+/g, ' ').trim(); }
  async observe(channel: Chan, clanId: number, uid: number, asker: string, body: string, msgId: number): Promise<{ queued: number; why?: string }> {
    const cfg = await this.cfg(); if (!cfg.enabled || !cfg[channel] || uid <= 0) return { queued: 0, why: 'off' }; const text = String(body || '').trim(); if (text.length < 3 || text.length > 300 || /^\s*@/.test(text)) return { queued: 0, why: 'skip' };
    if (this.clean && !(await this.clean(text).catch(() => true))) return { queued: 0, why: 'moderation' }; // küfürlü/yasaklı mesaja rehber cevabı verilmez
    if (!(await this.store.kvPutIfAbsent(`guide:done:${channel}:${clanId}:${msgId}`, this.now()))) return { queued: 0, why: 'dup' }; // aynı mesaja ikinci kez işlem yok
    const t = this.now(); const ck = `guide:ctx:${channel}:${clanId}:${uid}`; let ctx = (await this.store.kvGet(ck)) as any; if (ctx && t - ctx.at > cfg.memorySec * 1000) { await this.store.kvDel(ck); ctx = undefined; }
    const nt = tokens(text).map((x) => x.replace(/[^a-z0-9]/g, '')); const thanks = nt.length <= 4 && (THANKS_WORDS.some((w) => fold(w) === nt.join(' ')) || nt.some((x) => ['saol', 'sagol', 'tmm', 'tesekkurler', 'tesekkur', 'eyvallah', 'tsk', 'eyw', 'saolasin', 'tskler'].includes(x)));
    if (thanks) { if (!ctx) return { queued: 0, why: 'thanks_no_ctx' }; await this.store.kvDel(ck); await this.cancelFor(channel, clanId, uid, 'thanks'); if (!cfg.thanksReply) return { queued: 0, why: 'thanks_end' }; const ans = ['rica ederim', 'ne demek', 'rica ederim iyi oyunlar']; return { queued: await this.enqueue({ channel, clanId, uid, asker, msgId, body: text, entryId: ctx.entryId, kind: 'thanks', text: ans[t % 3], delay: this.rnd(cfg.followMinSec, cfg.followMaxSec), score: 1 }) }; }
    let only: Set<string> | undefined; let follow = false;
    if (ctx) { const all = await this.entries(); const top = all.find((e) => e.id === ctx.entryId); const par = top?.parent || top?.id; only = new Set(all.filter((e) => !e.thanks && (e.id === par || e.parent === par || (top?.cat && e.cat === top.cat) || (ctx.clar || []).includes(e.id))).map((e) => e.id)); follow = true; }
    let m = await this.match(text, only); let best = m.hits[0]; const th = follow ? cfg.minScore - 0.15 : cfg.minScore;
    if (follow && (!best || best.score < th)) { const g = await this.match(text); if (g.hits[0] && g.hits[0].score >= cfg.minScore) { m = g; best = g.hits[0]; follow = false; } }
    const isQ = m.cue || follow || (best && best.score >= 0.85 && m.toks.length <= 6);
    if (!isQ || !m.domain) return { queued: 0, why: 'not_question' };
    await this.stat((s) => { s.detected++; });
    if (!best || best.score < th) { await this.logUnanswered(channel, uid, text, m.toks); await this.stat((s) => { s.unanswered++; }); return { queued: 0, why: 'unanswered' }; }
    const second = m.hits[1]; if (!follow && second && second.e.topic !== best.e.topic && best.score - second.score < 0.05 && !ctx?.clar) { // belirsiz: kısa açıklama iste
      const q = `${best.e.label} konusunu mu yoksa ${second.e.label} konusunu mu soruyorsun?`; await this.cancelFor(channel, clanId, uid, 'new_topic'); await this.store.kvPut(ck, { entryId: best.e.id, at: t, clar: [best.e.id, second.e.id] });
      return { queued: await this.enqueue({ channel, clanId, uid, asker, msgId, body: text, entryId: best.e.id, kind: 'clarify', text: q, delay: this.rnd(cfg.minSec, cfg.maxSec), score: best.score }), why: 'clarify' }; }
    const used = await this.usedToday(); if (used >= cfg.dailyMax) return { queued: 0, why: 'daily_cap' };
    const ans = await this.fill(best.e.a[0]); if (!ans) { await this.logUnanswered(channel, uid, text, m.toks); await this.stat((s) => { s.unanswered++; }); return { queued: 0, why: 'no_facts' }; }
    if (!follow) await this.cancelFor(channel, clanId, uid, 'new_topic'); await this.store.kvPut(ck, { entryId: best.e.id, at: t });
    await this.stat((s) => { s.answered++; s.topics[best.e.topic] = (s.topics[best.e.topic] || 0) + 1; });
    let n = await this.enqueue({ channel, clanId, uid, asker, msgId, body: text, entryId: best.e.id, kind: follow ? 'follow' : 'answer', text: ans, delay: follow ? this.rnd(cfg.followMinSec, cfg.followMaxSec) : this.rnd(cfg.minSec, cfg.maxSec), score: best.score });
    if (cfg.maxPerQuestion >= 2 && best.e.a[1] && Math.random() < cfg.extraChance) { const ex = await this.fill(best.e.a[1]); if (ex && ex !== ans) n += await this.enqueue({ channel, clanId, uid, asker, msgId, body: text, entryId: best.e.id, kind: 'extra', text: ex, delay: this.rnd(cfg.minSec, cfg.maxSec) + this.rnd(cfg.extraMinSec, cfg.extraMaxSec), score: best.score }); }
    return { queued: n };
  }
  private async usedToday() { return ((await this.store.kvGet(`guide:day:${this.day()}`)) as number | undefined) || 0; }
  private async enqueue(p: { channel: Chan; clanId: number; uid: number; asker: string; msgId: number; body: string; entryId: string; kind: Job['kind']; text: string; delay: number; score: number }): Promise<number> {
    const t = this.now(); const id = `${t}-${Math.random().toString(36).slice(2, 7)}`; const j: Job = { id, channel: p.channel, clanId: p.clanId, uid: p.uid, asker: p.asker, msgId: p.msgId, body: p.body, entryId: p.entryId, kind: p.kind, text: p.text, dueAt: t + p.delay, at: t, state: 'pending', score: p.score };
    await this.store.kvPut(`guide:job:${id}`, j); return 1;
  }
  private async jobs(): Promise<Job[]> { return (await this.store.kvList('guide:job:')).map((x) => x.value as Job).filter((j) => j && j.id); }
  async cancelFor(channel: Chan, clanId: number, uid: number, why: string) { for (const j of await this.jobs()) if (j.state === 'pending' && j.channel === channel && j.clanId === clanId && j.uid === uid) await this.store.kvPut(`guide:job:${j.id}`, { ...j, state: 'skipped', why }); }
  async cancelPending(channel: Chan | undefined, why: string) { for (const j of await this.jobs()) if (j.state === 'pending' && (!channel || j.channel === channel)) await this.store.kvPut(`guide:job:${j.id}`, { ...j, state: 'skipped', why }); }
  /** Bekleyen (süresi dolmamış) rehber cevabı varsa bağımsız otomatik mesajlar ve yeni karşılıklı sohbetler beklemelidir. */
  async hold(channel: Chan = 'global'): Promise<boolean> { const t = this.now(); return (await this.jobs()).some((j) => j.state === 'pending' && j.channel === channel && t - j.at < 300_000); }
  private async logUnanswered(channel: Chan, uid: number, text: string, toks: string[]) {
    const key = toks.join(' ').slice(0, 80) || fold(text).slice(0, 80); const id = 'u' + [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36); const t = this.now();
    await this.store.kvUpdate<any>(`guide:unans:${id}`, (c) => ({ id, text: c?.text || text.slice(0, 200), norm: key, channel, firstAt: c?.firstAt || t, at: t, count: (c?.count || 0) + 1, status: c?.status || 'open', entryId: c?.entryId }));
  }
  /* ---------- gönderim ---------- */
  /** Zamanı gelen cevapları gönderir. Her gönderimden hemen önce konuşmanın güncel durumu yeniden kontrol edilir. */
  async tick(channel: Chan, clanId = 0, realMsgs?: () => Promise<any[]>): Promise<number> {
    const cfg = await this.cfg(); const t = this.now(); let sent = 0; const jobs = (await this.jobs()).filter((j) => j.state === 'pending' && j.channel === channel && j.clanId === clanId).sort((a, b) => a.dueAt - b.dueAt);
    for (const j of jobs) {
      if (t - j.at > 600_000) { await this.skip(j, 'expired'); continue; } if (j.dueAt > t) continue;
      if (!cfg.enabled || !cfg[channel]) { await this.skip(j, 'disabled'); continue; } if ((await this.usedToday()) >= cfg.dailyMax) { await this.skip(j, 'daily_cap'); continue; }
      if (!(await this.store.kvPutIfAbsent(`guide:claim:${j.id}`, t))) continue; // tek gönderici
      const why = await this.recheck(j, cfg, realMsgs); if (why) { await this.skip(j, why); continue; }
      const npc = await this.pickNpc(j); if (!npc) { await this.store.kvDel(`guide:claim:${j.id}`); continue; }
      const body = `@${j.asker} ${j.text}`.slice(0, 280); if (this.clean && !(await this.clean(body).catch(() => true))) { await this.skip(j, 'moderation'); continue; }
      await this.post(j, npc, body); await this.store.kvPut(`guide:job:${j.id}`, { ...j, state: 'sent' }); await this.store.kvUpdate<number>(`guide:day:${this.day()}`, (c) => (c || 0) + 1); await this.stat((s) => { s.sent++; });
      await this.store.kvPut(`guide:log:${String(t).padStart(15, '0')}:${j.id}`, { at: t, channel, uid: j.uid, asker: j.asker, q: j.body, entryId: j.entryId, kind: j.kind, text: j.text, npc: npc.name, score: j.score, id: j.id });
      sent++; await this.note?.(body, npc.uid).catch(() => undefined); break; // bir çağrıda en çok bir mesaj: art arda gereksiz mesaj yok
    }
    return sent;
  }
  private async skip(j: Job, why: string) { await this.store.kvPut(`guide:job:${j.id}`, { ...j, state: 'skipped', why }); }
  private async recheck(j: Job, cfg: GuideCfg, realMsgs?: () => Promise<any[]>): Promise<string | null> {
    const cur = await this.store.kvGet(`guide:job:${j.id}`) as Job | undefined; if (!cur || cur.state !== 'pending') return 'gone';
    const sentSame = (await this.jobs()).filter((x) => x.state === 'sent' && x.msgId === j.msgId && x.channel === j.channel && x.clanId === j.clanId && x.uid === j.uid).length; if (sentSame >= cfg.maxPerQuestion) return 'max_per_question';
    const recent = (await this.store.kvList('guide:log:')).map((x) => x.value as any).filter((x) => x && this.now() - x.at < 90_000 && x.channel === j.channel); if (j.kind !== 'extra' && j.kind !== 'follow' && j.kind !== 'thanks' && recent.some((x) => x.entryId === j.entryId && x.uid !== j.uid)) return 'dup_recent';
    if (j.kind === 'thanks' && recent.some((x) => x.uid === j.uid && x.kind === 'thanks')) return 'dup_thanks';
    if (realMsgs) { const ms = await realMsgs(); const after = ms.filter((m) => m && !m.sim && !m.sys && m.uid > 0 && m.uid !== j.uid && (m.ts || 0) > j.at - 0 && (m.id || 0) > j.msgId);
      const c = await this.index(); const e = (await this.entries()).find((x) => x.id === j.entryId); const keys = new Set((e ? c.lex.norm(j.text.replace(/\{\w+\}/g, '')) : []).filter((x) => this.w(c, x) > 0 && !STOP.has(x))); // gerçek oyuncu zaten doğru cevap verdiyse tekrar etme
      if (j.kind !== 'thanks' && j.kind !== 'clarify' && keys.size) for (const m of after) { const mt = new Set(c.lex.norm(String(m.body || ''))); let n = 0; for (const k of keys) if (mt.has(k)) n++; if (n >= Math.max(2, Math.ceil(keys.size * 0.5))) return 'real_answered'; }
      const mine = ms.filter((m) => m && m.uid === j.uid && (m.id || 0) > j.msgId); if (mine.length && j.kind !== 'thanks') { const nxt = await this.match(String(mine[mine.length - 1].body || ''), undefined); if (nxt.hits[0] && nxt.hits[0].e.topic !== (e?.topic || '') && nxt.hits[0].score >= cfg.minScore) return 'topic_changed'; } }
    return null;
  }
  private async pickNpc(j: Job): Promise<{ uid: number; name: string; logo: string; tag: string } | null> {
    if (j.channel === 'clan') { const tag = (await this.clanTag?.(j.clanId).catch(() => '')) || 'KLAN'; const k = 1 + (Math.abs(j.msgId) % 5); return { uid: -(j.clanId * 100 + k), name: `${tag}-${k}`, logo: '', tag }; }
    const rows = this.rows ? await this.rows().catch(() => []) : []; const last = (await this.store.kvGet('chatconv:last')) as { uid: number } | undefined; const used = new Set((await this.jobs()).filter((x) => x.msgId === j.msgId && x.state === 'sent').map((x) => (x as any).npc)); const c = rows.slice(0, 40).filter((r) => r && r.id !== last?.uid && !used.has(r.id)); if (!c.length) return null; const r = c[Math.floor(Math.random() * c.length)];
    await this.store.kvPut(`guide:job:${j.id}`, { ...j, npc: r.id } as any); return { uid: r.id, name: String(r.club || r.name).slice(0, 24), logo: r.logo || '', tag: r.tag || '' };
  }
  private async post(j: Job, n: { uid: number; name: string; logo: string; tag: string }, body: string) {
    const t = this.now();
    if (j.channel === 'global') { const seq = (await this.store.kvUpdate<number>('gchat:seq', (c) => (c ?? 0) + 1)) as number; await this.store.kvPut(`gchat:m:${String(seq).padStart(10, '0')}`, { id: seq, ts: t, uid: n.uid, name: n.name, body, sim: true, guide: true, logo: n.logo, tag: n.tag }); }
    else await this.store.kvUpdate<any[]>(`clanchat:${j.clanId}`, (cur) => { const l = cur || []; l.push({ id: (l[l.length - 1]?.id || 0) + 1, ts: t, uid: n.uid, name: n.name, body, sim: true, guide: true, tag: n.tag }); if (l.length > 300) l.shift(); return l; });
  }
  /* ---------- yönetim ---------- */
  async stats() { const d = ((await this.store.kvGet(`guide:stats:${this.day()}`)) as any) || { detected: 0, answered: 0, unanswered: 0, wrong: 0, sent: 0, topics: {} }; const logs = (await this.store.kvList('guide:log:')).map((x) => x.value as any); const wrong = logs.filter((x) => x.wrong).length; const tot: Record<string, number> = {}; for (const x of await this.store.kvList('guide:stats:')) for (const [k, v] of Object.entries(((x.value as any)?.topics) || {})) tot[k] = (tot[k] || 0) + (v as number); return { today: d, total: logs.length, wrong, top: Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([topic, n]) => ({ topic, n })), pending: (await this.jobs()).filter((j) => j.state === 'pending').length }; }
  async history(limit = 100) { return (await this.store.kvList('guide:log:')).map((x) => x.value as any).sort((a, b) => b.at - a.at).slice(0, limit); }
  async flagWrong(id: string, wrong: boolean, by: string) { for (const x of await this.store.kvList('guide:log:')) { const v = x.value as any; if (v?.id === id) { await this.store.kvPut(x.key, { ...v, wrong, flaggedBy: by }); await this.stat((s) => { s.wrong += wrong ? 1 : -1; }); return true; } } return false; }
  async unanswered() { return (await this.store.kvList('guide:unans:')).map((x) => x.value as any).filter((x) => x && x.status === 'open').sort((a, b) => b.count - a.count || b.at - a.at).slice(0, 200); }
  async answerUnanswered(id: string, p: { a: string; topic?: string }, by: string) { const u = (await this.store.kvGet(`guide:unans:${id}`)) as any; if (!u) return { ok: false as const, err: 'not_found' }; const r = await this.saveEntry({ id: 'kb-u-' + id, topic: p.topic || 'Eklenen cevap', label: p.topic || 'Eklenen cevap', phr: [u.text], a: [p.a] }, by); if (!r.ok) return r; await this.store.kvPut(`guide:unans:${id}`, { ...u, status: 'answered', entryId: r.entry.id, by }); return { ok: true as const, entry: r.entry }; }
  async ignoreUnanswered(id: string) { const u = (await this.store.kvGet(`guide:unans:${id}`)) as any; if (!u) return false; await this.store.kvPut(`guide:unans:${id}`, { ...u, status: 'ignored' }); return true; }
}
