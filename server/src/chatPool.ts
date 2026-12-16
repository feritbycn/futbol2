// OTOMATİK SOHBET HAVUZU: eski (bağlamlı şablon) + yeni (2.000 doğal mesaj) mesajlar tek havuzda; ortak tekrar engelleme.
// Sistem moderatörü duyuruları (chatSys.ts) bu havuzdan TAMAMEN ayrıdır. Geçmiş ve kullanım istatistikleri kalıcıdır (kv).
import type { Store } from './store';
export interface PoolMsg { id: string; src: 'new' | 'old'; category: string; topic: string; tg: string; type: string; tpl: string; text: string; norm: string; enabled: boolean; uses: number; lastAt: number; blocked: number; tok?: string }
export interface PoolCfg { newPct: number; mix: { soru: number; ipucu: number; sohbet: number }; textDays: number; topicDays: number; tplWindow: number; simPct: number; offCats: string[] }
export const POOL_DEFAULTS: PoolCfg = { newPct: 85, mix: { soru: 40, ipucu: 40, sohbet: 20 }, textDays: 60, topicDays: 7, tplWindow: 12, simPct: 75, offCats: [] };
const DAY = 86_400_000;
/** Yazım farkıyla tekrarı atlatmayı zorlaştırır: küçük harf, Türkçe karakter eşleme, noktalama ve boşluk sadeleştirme. */
export const normText = (s: string) => String(s).toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['bi', 'bir', 'mi', 'mu', 'var', 'ne', 'ben', 'sen', 'siz', 'bu', 'su', 'o', 've', 'ama', 'da', 'de', 'ki', 'icin', 'gibi', 'bence', 'arkadaslar', 'sizce']);
const toks = (n: string) => new Set(n.split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
/** Yakın anlamlı/yakın metin: anlamlı sözcük kümesi benzerliği (Jaccard) eşiği aşarsa aynı sayılır. */
export const similar = (a: string, b: string, pct: number) => { if (a === b) return true; const x = toks(a), y = toks(b); if (x.size < 3 || y.size < 3) return false; let i = 0; for (const w of x) if (y.has(w)) i++; return (i / (x.size + y.size - i)) * 100 >= pct; };
export type Legacy = { id: string; render: (ctx: any) => string }[];
export class ChatPool {
  constructor(private store: Store, private legacy: Legacy, private now: () => number = Date.now) {}
  audit: (e: any) => void = () => undefined;
  async cfg(): Promise<PoolCfg> { const c = ((await this.store.kvGet('cpool:cfg')) as Partial<PoolCfg>) || {}; return { ...POOL_DEFAULTS, ...c, mix: { ...POOL_DEFAULTS.mix, ...(c.mix || {}) }, offCats: Array.isArray(c.offCats) ? c.offCats : [] }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: PoolCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const c = p.cfg || {}; const n: PoolCfg = JSON.parse(JSON.stringify(b)); const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    if (c.newPct !== undefined) { if (!int(c.newPct, 0, 100)) return { ok: false, err: 'invalid:newPct' }; n.newPct = c.newPct; }
    if (c.mix !== undefined) { for (const k of ['soru', 'ipucu', 'sohbet'] as const) { if (c.mix[k] !== undefined) { if (!int(c.mix[k], 0, 100)) return { ok: false, err: 'invalid:mix' }; n.mix[k] = c.mix[k]; } } if (n.mix.soru + n.mix.ipucu + n.mix.sohbet <= 0) return { ok: false, err: 'invalid:mix' }; }
    if (c.textDays !== undefined) { if (!int(c.textDays, 1, 365)) return { ok: false, err: 'invalid:textDays' }; n.textDays = c.textDays; }
    if (c.topicDays !== undefined) { if (!int(c.topicDays, 0, 90)) return { ok: false, err: 'invalid:topicDays' }; n.topicDays = c.topicDays; }
    if (c.tplWindow !== undefined) { if (!int(c.tplWindow, 0, 50)) return { ok: false, err: 'invalid:tplWindow' }; n.tplWindow = c.tplWindow; }
    if (c.simPct !== undefined) { if (!int(c.simPct, 40, 100)) return { ok: false, err: 'invalid:simPct' }; n.simPct = c.simPct; }
    if (c.offCats !== undefined) { if (!Array.isArray(c.offCats) || c.offCats.length > 60 || c.offCats.some((x: any) => typeof x !== 'string' || x.length > 40)) return { ok: false, err: 'invalid:offCats' }; n.offCats = [...new Set<string>(c.offCats)]; }
    await this.store.kvPut('cpool:cfg', n); this.audit({ method: 'GAME', path: 'chat.pool.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  /** Eski şablonları havuz kaydı olarak ekler (var olan kayıt/istatistik korunur). */
  async ensureLegacy() { for (const [i, l] of this.legacy.entries()) { const m: PoolMsg = { id: l.id, src: 'old', category: 'eski', topic: `Eski mesaj ${i + 1}`, tg: `eski:${String(i + 1).padStart(2, '0')}`, type: 'sohbet', tpl: `eski_${String(i + 1).padStart(2, '0')}`, text: '', norm: '', enabled: true, uses: 0, lastAt: 0, blocked: 0 }; await this.store.kvPutIfAbsent(`cpool:m:${m.id}`, m); } }
  /** İçe aktarma: aynı ID ikinci kez eklenmez; normalize metni başka kayıtla aynıysa atlanır. Tekrar çalıştırmak güvenlidir. */
  async importRows(rows: { id: string; category: string; topic: string; tg: string; type: string; tpl: string; text: string }[]): Promise<{ added: number; existing: number; dupText: number; invalid: number }> {
    const r = { added: 0, existing: 0, dupText: 0, invalid: 0 };
    for (const x of rows) {
      const text = String(x?.text ?? '').replace(/[<>]/g, '').trim(); const id = String(x?.id ?? '').trim(); if (!/^[A-Za-z0-9_-]{1,32}$/.test(id) || text.length < 4 || text.length > 300 || /https?:|www\.|@/.test(text)) { r.invalid++; continue; }
      const type = ['soru', 'ipucu', 'sohbet'].includes(x.type) ? x.type : 'sohbet'; const norm = normText(text);
      if (await this.store.kvGet(`cpool:m:${id}`)) { r.existing++; continue; }
      if (!(await this.store.kvPutIfAbsent(`cpool:norm:${norm}`, id))) { r.dupText++; continue; }
      const m: PoolMsg = { id, src: 'new', category: String(x.category || 'genel').slice(0, 40), topic: String(x.topic || '').slice(0, 80), tg: String(x.tg || x.category || id).slice(0, 40), type, tpl: String(x.tpl || '').slice(0, 40), text, norm, enabled: true, uses: 0, lastAt: 0, blocked: 0 };
      if (await this.store.kvPutIfAbsent(`cpool:m:${id}`, m)) r.added++; else r.existing++;
    }
    return r;
  }
  /** V4.3.19: eski (kalitesiz) havuz satırlarını silmeden devre dışı bırakır; kullanım sayaçları ve kayıtlar korunur. */
  async retire(prefix: string): Promise<number> { let n = 0; for (const m of await this.all()) { if (m.src === 'new' && m.id.startsWith(prefix) && m.enabled) { await this.store.kvPut(`cpool:m:${m.id}`, { ...m, enabled: false }); n++; } } return n; }
  async all(): Promise<PoolMsg[]> { return (await this.store.kvList('cpool:m:')).map((x) => x.value as PoolMsg); }
  private async recent(): Promise<{ id: string; norm: string; cat: string; tpl: string; tg: string; at: number }[]> { return ((await this.store.kvGet('cpool:recent')) as any[]) || []; }
  /** Sıradaki uygun mesaj. commit=false: yalnız önizleme (hiçbir kayıt/istatistik değişmez). Uygun yoksa null → gönderim ertelenir. */
  async next(ctx: any, commit = true): Promise<{ id: string; text: string; src: string; category: string } | null> {
    const cfg = await this.cfg(); const t = this.now(); const pool = (await this.all()).filter((m) => m.enabled && !cfg.offCats.includes(m.category)); const rec = await this.recent(); const last = rec[0];
    const lastTpl = new Set(rec.slice(0, cfg.tplWindow).map((r) => r.tpl)); const textCut = t - cfg.textDays * DAY, topicCut = t - cfg.topicDays * DAY; const usedTopic = new Set(rec.filter((r) => r.at > topicCut).map((r) => r.tg));
    const render = (m: PoolMsg) => { if (m.src === 'new') return m.text; const l = this.legacy.find((x) => x.id === m.id); return l ? l.render(ctx) : ''; };
    const order: ('new' | 'old')[] = Math.random() * 100 < cfg.newPct ? ['new', 'old'] : ['old', 'new']; let blocked = 0;
    for (const src of order) {
      let cand = pool.filter((m) => m.src === src && (!m.lastAt || m.lastAt < textCut) && !usedTopic.has(m.tg) && !(last && last.cat === m.category && m.category !== 'eski') && !lastTpl.has(m.tpl));
      for (let k = 0; k < 30 && cand.length; k++) {
        let m: PoolMsg; if (src === 'new') { const w: Record<string, number> = { ...cfg.mix }; const have = new Set(cand.map((c) => c.type)); const ts = (['soru', 'ipucu', 'sohbet'] as const).filter((x) => have.has(x) && w[x] > 0); const pickT = ts.length ? ts : [...have]; let tot = pickT.reduce((a, x) => a + (w[x] || 1), 0); let r = Math.random() * tot; let ty = pickT[0]; for (const x of pickT) { r -= w[x] || 1; if (r <= 0) { ty = x; break; } } const sub = cand.filter((c) => c.type === ty); m = sub[Math.floor(Math.random() * sub.length)]; } else m = cand[Math.floor(Math.random() * cand.length)];
        const text = render(m); const norm = normText(text); cand = cand.filter((c) => c !== m); if (!text) continue;
        if (rec.some((r) => r.at > textCut && (r.norm === norm || similar(r.norm, norm, cfg.simPct)))) { blocked++; if (commit) await this.store.kvUpdate<PoolMsg>(`cpool:m:${m.id}`, (c) => (c ? { ...c, blocked: (c.blocked || 0) + 1 } : c)); continue; }
        if (!commit) return { id: m.id, text, src: m.src, category: m.category };
        const tok = Math.random().toString(36).slice(2) + t; const claimed = await this.store.kvUpdate<PoolMsg>(`cpool:m:${m.id}`, (c) => { if (!c || !c.enabled || (c.lastAt && c.lastAt >= textCut)) return c; return { ...c, lastAt: t, tok, uses: (c.uses || 0) + 1 }; }); // atomik: aynı mesajı iki işçi alamaz
        if (!claimed || claimed.tok !== tok) continue;
        await this.store.kvUpdate<any[]>('cpool:recent', (c) => [{ id: m.id, norm, cat: m.category, tpl: m.tpl, tg: m.tg, at: t }, ...(c || [])].slice(0, 400));
        await this.store.kvPut(`cpool:log:${String(t).padStart(15, '0')}:${m.id}`, { id: m.id, text, src: m.src, category: m.category, at: t });
        await this.store.kvUpdate<any>('cpool:stats', (c) => { const s = c || { sent: 0, sentNew: 0, sentOld: 0, blocked: 0 }; return { ...s, sent: s.sent + 1, sentNew: s.sentNew + (m.src === 'new' ? 1 : 0), sentOld: s.sentOld + (m.src === 'old' ? 1 : 0), blocked: s.blocked + blocked }; });
        return { id: m.id, text, src: m.src, category: m.category };
      }
    }
    if (commit && blocked) await this.store.kvUpdate<any>('cpool:stats', (c) => { const s = c || { sent: 0, sentNew: 0, sentOld: 0, blocked: 0 }; return { ...s, blocked: s.blocked + blocked }; });
    return null;
  }
  async view(q = '', page = 1) {
    const all = await this.all(); const nq = normText(q); const items = (nq ? all.filter((m) => m.id.toLowerCase().includes(q.toLowerCase()) || normText(m.text).includes(nq) || normText(m.topic).includes(nq) || m.category.includes(q)) : all).sort((a, b) => (a.id < b.id ? -1 : 1));
    const cats: Record<string, { total: number; on: number; uses: number }> = {}; for (const m of all) { const c = (cats[m.category] ||= { total: 0, on: 0, uses: 0 }); c.total++; if (m.enabled) c.on++; c.uses += m.uses || 0; }
    const logs = (await this.store.kvList('cpool:log:')).map((x) => x.value).sort((a: any, b: any) => b.at - a.at).slice(0, 50);
    return { cfg: await this.cfg(), stats: ((await this.store.kvGet('cpool:stats')) as any) || { sent: 0, sentNew: 0, sentOld: 0, blocked: 0 }, total: all.length, cats, count: items.length, items: items.slice((page - 1) * 50, page * 50).map((m) => ({ ...m, norm: undefined })), logs };
  }
  async editMsg(id: string, p: { enabled?: boolean; text?: string }, by: string): Promise<{ ok: boolean; err?: string }> {
    const cur = (await this.store.kvGet(`cpool:m:${id}`)) as PoolMsg | undefined; if (!cur) return { ok: false, err: 'not_found' }; const n = { ...cur };
    if (typeof p.enabled === 'boolean') n.enabled = p.enabled;
    if (p.text !== undefined) { if (cur.src === 'old') return { ok: false, err: 'legacy_text' }; const text = String(p.text).replace(/[<>]/g, '').trim(); if (text.length < 4 || text.length > 300 || /https?:|www\.|@/.test(text)) return { ok: false, err: 'invalid_text' }; const norm = normText(text); if (norm !== cur.norm) { if (!(await this.store.kvPutIfAbsent(`cpool:norm:${norm}`, id))) return { ok: false, err: 'duplicate' }; await this.store.kvDel(`cpool:norm:${cur.norm}`); } n.text = text; n.norm = norm; }
    await this.store.kvPut(`cpool:m:${id}`, n); this.audit({ method: 'GAME', path: 'chat.pool.msg', admin: by, before: { enabled: cur.enabled, text: cur.text }, after: { enabled: n.enabled, text: n.text }, id, status: 200 }); return { ok: true };
  }
}
