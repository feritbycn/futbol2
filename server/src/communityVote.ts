// V4.3.180 — Topluluk Öneri ve Oylama sistemi. Tek otorite sunucu: öneri durumları, oylama seçenekleri, süre, uygunluk (seviye) ve oy kaydı burada doğrulanır.
// Aynı hesap bir oylamada yalnız bir kez oy kullanır (kvPutIfAbsent). Oylama başladıktan sonra seçenekler değişmez. Yönetim işlemleri denetim kaydına yazılır.
import type { Store } from './store';

export const SUG_STATES = ['reviewing', 'approved', 'rejected', 'merged', 'voting', 'won', 'developing', 'shipped'] as const;
export type SugState = (typeof SUG_STATES)[number];
export const SUG_TR: Record<SugState, string> = { reviewing: 'İnceleniyor', approved: 'Onaylandı', rejected: 'Reddedildi', merged: 'Birleştirildi', voting: 'Oylamada', won: 'Oylamayı Kazandı', developing: 'Geliştiriliyor', shipped: 'Oyuna Eklendi' };
export type PollState = 'scheduled' | 'active' | 'ended' | 'cancelled';
export interface CvCfg { enabled: boolean; minLevel: number; defaultDays: number; defaultCount: number; suggestMax: number }
export const CV_DEFAULTS: CvCfg = { enabled: false, minLevel: 5, defaultDays: 7, defaultCount: 3, suggestMax: 3 };
export interface Sug { id: string; uid: number; username: string; title: string; desc: string; state: SugState; at: number; updatedAt: number; mergedInto?: string; note?: string; pollId?: string }
export interface Poll { id: string; title: string; desc: string; options: string[]; startAt: number; endAt: number; state: PollState; minLevel: number; createdBy: string; createdAt: number; endedAt?: number; cancelReason?: string; winner?: string | null; tie?: boolean; final?: Record<string, number>; earlyEnd?: boolean; announced?: boolean }
type Err = { error: string };
const DAY = 86_400_000;
const clean = (v: any, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/javascript:/gi, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);

export class CommunityVote {
  audit?: (e: Record<string, any>) => void | Promise<void>;
  notify?: (uid: number, key: string, tpl: 'cvoteStart' | 'cvoteEnd', p: Record<string, string | number>) => Promise<void>;
  /** Kazanan duyurusu: oyun haberlerine yazılır. */
  announceWinner?: (p: { id: string; title: string; short: string; detail: string }) => Promise<void>;
  levelOf?: (uid: number) => Promise<number>;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private au(path: string, by: string, target: string, reason: string, before: any, after: any) { try { void this.audit?.({ method: 'GAME', path, admin: by, target, reason: String(reason || '').slice(0, 300), before, after, status: 200 }); } catch { /* denetim hatası işlemi bozmaz */ } }

  async cfg(): Promise<CvCfg> { return { ...CV_DEFAULTS, ...(((await this.store.kvGet('cvote:cfg')) as Partial<CvCfg> | undefined) || {}) }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: CvCfg } | Err> {
    return this.lock(async () => {
      const b = await this.cfg(); const n = { ...b }; const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
      if (p?.enabled !== undefined) { if (typeof p.enabled !== 'boolean') return { error: 'invalid:enabled' }; n.enabled = p.enabled; }
      for (const [k, lo, hi] of [['minLevel', 1, 100], ['defaultDays', 1, 60], ['defaultCount', 2, 6], ['suggestMax', 1, 20]] as const) if (p?.[k] !== undefined) { if (!int(p[k], lo, hi)) return { error: `invalid:${k}` }; (n as any)[k] = p[k]; }
      await this.store.kvPut('cvote:cfg', n); this.au('cvote.cfg', by, 'cfg', String(p?.reason || 'ayar'), b, n); return { ok: true as const, cfg: n };
    });
  }

  // ------------------------------------------------------------ öneriler
  private async sugs(): Promise<Sug[]> { return ((await this.store.kvGet('cvote:sugs')) as Sug[] | undefined) || []; }
  private async saveSugs(l: Sug[]) { await this.store.kvPut('cvote:sugs', l.slice(-2000)); }
  async submit(uid: number, username: string, p: any): Promise<{ ok: true; sug: Sug } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(); if (!c.enabled) return { error: 'closed' };
      const title = clean(p?.title, 80), desc = clean(p?.desc, 600); if (title.length < 4) return { error: 'invalid:title' }; if (desc.length < 10) return { error: 'invalid:desc' };
      const l = await this.sugs(); const t = this.now(); const mine = l.filter((x) => x.uid === uid && t - x.at < DAY); if (mine.length >= c.suggestMax) return { error: 'daily_limit' };
      if (l.some((x) => x.uid === uid && x.title.toLowerCase() === title.toLowerCase() && x.state !== 'rejected')) return { error: 'duplicate' };
      const s: Sug = { id: `S${t.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, uid, username, title, desc, state: 'reviewing', at: t, updatedAt: t }; l.push(s); await this.saveSugs(l); return { ok: true as const, sug: s };
    });
  }
  /** Herkese görünen öneriler: yalnız yönetim onayından sonrakiler (reddedilen/inceleniyor/birleştirilen gizli). Kendi önerilerini her durumda görür. */
  async publicList(uid: number): Promise<{ items: any[]; mine: Sug[] }> {
    const l = await this.sugs(); const pub = l.filter((x) => ['approved', 'voting', 'won', 'developing', 'shipped'].includes(x.state)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100).map((x) => ({ id: x.id, title: x.title, desc: x.desc, state: x.state, stateTr: SUG_TR[x.state], at: x.at, updatedAt: x.updatedAt }));
    return { items: pub, mine: l.filter((x) => x.uid === uid).sort((a, b) => b.at - a.at).slice(0, 30).map((x) => ({ ...x, stateTr: SUG_TR[x.state] })) as any };
  }
  async adminSugs(state?: string) { const l = (await this.sugs()).filter((x) => !state || x.state === state).sort((a, b) => b.at - a.at); return l.map((x) => ({ ...x, stateTr: SUG_TR[x.state] })); }
  async moderate(id: string, p: any, by: string): Promise<{ ok: true; sug: Sug } | Err> {
    return this.lock(async () => {
      const l = await this.sugs(); const s = l.find((x) => x.id === id); if (!s) return { error: 'unknown' }; const b = { ...s }; const st = String(p?.state || '') as SugState; if (!SUG_STATES.includes(st)) return { error: 'invalid:state' };
      if (['voting', 'won'].includes(st) || (s.state === 'voting' && st !== 'voting')) return { error: 'state_locked' }; // oylama durumu yalnız oylama akışından değişir
      if (st === 'merged') { const into = l.find((x) => x.id === String(p?.mergedInto || '')); if (!into || into.id === s.id || ['rejected', 'merged'].includes(into.state)) return { error: 'invalid:mergedInto' }; s.mergedInto = into.id; }
      if (['developing', 'shipped'].includes(st) && !['won', 'developing', 'shipped'].includes(s.state)) return { error: 'not_winner' };
      if (st === 'rejected' && clean(p?.reason, 200).length < 3) return { error: 'reason_required' };
      s.state = st; s.updatedAt = this.now(); if (p?.note !== undefined) s.note = clean(p.note, 300); await this.saveSugs(l); this.au('cvote.sug', by, id, String(p?.reason || st), { state: b.state }, { state: st, mergedInto: s.mergedInto }); return { ok: true as const, sug: s };
    });
  }

  // ------------------------------------------------------------ oylamalar
  private async polls(): Promise<Poll[]> { return ((await this.store.kvGet('cvote:polls')) as Poll[] | undefined) || []; }
  private async savePolls(l: Poll[]) { await this.store.kvPut('cvote:polls', l.slice(-200)); }
  private votesKey(id: string) { return `cvote:votes:${id}`; }
  private async tally(p: Poll): Promise<Record<string, number>> {
    const out: Record<string, number> = {}; for (const o of p.options) out[o] = 0; const v = ((await this.store.kvGet(this.votesKey(p.id))) as Record<string, string> | undefined) || {}; for (const o of Object.values(v)) if (o in out) out[o]++; return out;
  }
  async create(p: any, by: string): Promise<{ ok: true; poll: Poll } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(); const t = this.now(); const polls = await this.polls(); if (polls.some((x) => x.state === 'active' || x.state === 'scheduled')) return { error: 'poll_active' };
      const title = clean(p?.title, 80), desc = clean(p?.desc, 400); if (title.length < 4) return { error: 'invalid:title' }; if (desc.length < 4) return { error: 'invalid:desc' };
      const ids: string[] = Array.isArray(p?.options) ? [...new Set<string>(p.options.map(String))] : []; if (ids.length < 2 || ids.length > 6) return { error: 'invalid:options' };
      const sugs = await this.sugs(); for (const id of ids) { const s = sugs.find((x) => x.id === id); if (!s || s.state !== 'approved') return { error: 'option_not_approved' }; }
      const startAt = p?.startAt ? Number(p.startAt) : t; const days = p?.days !== undefined ? Number(p.days) : c.defaultDays; const endAt = p?.endAt ? Number(p.endAt) : startAt + days * DAY;
      if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt || endAt - startAt > 60 * DAY) return { error: 'invalid:dates' }; if (startAt > t + 90 * DAY) return { error: 'invalid:dates' };
      const minLevel = p?.minLevel !== undefined ? Number(p.minLevel) : c.minLevel; if (!Number.isInteger(minLevel) || minLevel < 1 || minLevel > 100) return { error: 'invalid:minLevel' };
      const poll: Poll = { id: `P${t.toString(36)}${Math.floor(Math.random() * 1e3).toString(36)}`, title, desc, options: ids, startAt: startAt > t + 60_000 ? startAt : Math.min(startAt, t), endAt, state: startAt > t + 60_000 ? 'scheduled' : 'active', minLevel, createdBy: by, createdAt: t };
      polls.push(poll); await this.savePolls(polls); for (const s of sugs) if (ids.includes(s.id)) { s.state = 'voting'; s.pollId = poll.id; s.updatedAt = t; } await this.saveSugs(sugs);
      this.au('cvote.create', by, poll.id, title, null, { options: ids, endAt, minLevel }); return { ok: true as const, poll };
    });
  }
  async cancel(id: string, reason: string, by: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => {
      const r = clean(reason, 300); if (r.length < 3) return { error: 'reason_required' }; const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || (p.state !== 'active' && p.state !== 'scheduled')) return { error: 'not_active' };
      p.state = 'cancelled'; p.cancelReason = r; p.endedAt = this.now(); p.final = await this.tally(p); await this.savePolls(polls); await this.releaseOptions(p); this.au('cvote.cancel', by, id, r, null, { final: p.final }); return { ok: true as const };
    });
  }
  private async releaseOptions(p: Poll, keep?: string | null) { const sugs = await this.sugs(); for (const s of sugs) if (p.options.includes(s.id) && s.state === 'voting') { s.state = keep && s.id === keep ? 'won' : 'approved'; s.updatedAt = this.now(); } await this.saveSugs(sugs); }
  /** Süresi dolan oylamayı sonuçlandırır (veya yönetici erken bitirir). Eşitlikte kazanan atanmaz; yönetici yeniden oylama başlatır. */
  private async finish(p: Poll, early: boolean, by?: string) {
    const f = await this.tally(p); const max = Math.max(0, ...Object.values(f)); const top = Object.keys(f).filter((k) => f[k] === max); p.final = f; p.endedAt = this.now(); p.state = 'ended'; p.earlyEnd = early; p.tie = max > 0 && top.length > 1; p.winner = max > 0 && top.length === 1 ? top[0] : null;
    await this.releaseOptions(p, p.winner); if (by) this.au('cvote.end', by, p.id, 'erken sonlandırma', null, { winner: p.winner });
  }
  async end(id: string, by: string): Promise<{ ok: true; poll: Poll } | Err> {
    return this.lock(async () => { const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || p.state !== 'active') return { error: 'not_active' }; await this.finish(p, true, by); await this.savePolls(polls); await this.after(p); return { ok: true as const, poll: p }; });
  }
  private async after(p: Poll) {
    if (p.announced) return; p.announced = true; const polls = await this.polls(); const q = polls.find((x) => x.id === p.id); if (q) { q.announced = true; await this.savePolls(polls); }
    if (p.winner) { const s = (await this.sugs()).find((x) => x.id === p.winner); if (s) { try { await this.announceWinner?.({ id: p.id, title: 'Topluluk Oylamasını Kazanan Öneri', short: s.title, detail: `${s.title} — ${s.desc}`.slice(0, 700) }); } catch { /* haber hatası sonucu bozmaz */ } } }
  }
  /** Zamanlayıcı: süresi dolan oylamaları kapatır. */
  async settle(): Promise<void> {
    await this.lock(async () => { const t = this.now(); const polls = await this.polls(); let ch = false; const done: Poll[] = []; for (const p of polls) if (p.state === 'scheduled' && t >= p.startAt) { p.state = 'active'; ch = true; this.au('cvote.start', 'system', p.id, p.title, null, { scheduled: true }); } for (const p of polls) if (p.state === 'active' && t >= p.endAt) { await this.finish(p, false); done.push(p); ch = true; } if (ch) await this.savePolls(polls); for (const p of done) await this.after(p); });
  }
  private view(p: Poll, sugs: Sug[], f: Record<string, number>, showCounts: boolean) {
    const total = Object.values(f).reduce((a, b) => a + b, 0);
    return { id: p.id, title: p.title, desc: p.desc, startAt: p.startAt, endAt: p.endAt, state: p.state, minLevel: p.minLevel, total, winner: p.winner ?? null, tie: !!p.tie, cancelReason: p.cancelReason, endedAt: p.endedAt,
      options: p.options.map((id) => { const s = sugs.find((x) => x.id === id); const v = f[id] || 0; return { id, title: s?.title || '?', desc: s?.desc || '', votes: showCounts ? v : 0, pct: showCounts && total ? Math.round((v / total) * 1000) / 10 : 0 }; }) };
  }
  /** Oyuncu görünümü. Sonuçlar (oy sayısı/yüzde) yalnız oy verdikten sonra veya oylama bittikten sonra görünür. */
  async me(uid: number): Promise<any> {
    await this.settle(); const c = await this.cfg(); const t = this.now(); const polls = await this.polls(); const sugs = await this.sugs(); const lvl = (await this.levelOf?.(uid)) ?? 1;
    const act = c.enabled ? polls.find((x) => x.state === 'active') : undefined; let voted: string | null = null; let out: any = { enabled: c.enabled, minLevel: c.minLevel, level: lvl, active: null, history: [] };
    if (act) { const v = ((await this.store.kvGet(this.votesKey(act.id))) as Record<string, string> | undefined) || {}; voted = v[String(uid)] || null; const f = await this.tally(act);
      out.active = { ...this.view(act, sugs, f, !!voted), voted, canVote: lvl >= act.minLevel && !voted, eligible: lvl >= act.minLevel, left: Math.max(0, act.endAt - t), optionsCount: act.options.length };
      try { if (lvl >= act.minLevel) await this.notify?.(uid, `cvs:${act.id}`, 'cvoteStart', { title: act.title }); } catch { /* bildirim hatası akışı bozmaz */ } }
    const hist = polls.filter((x) => x.state !== 'active' && x.state !== 'scheduled').sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0)).slice(0, 20); const hv: any[] = [];
    for (const p of hist) { hv.push(this.view(p, sugs, p.final || (await this.tally(p)), true)); try { if (p.state === 'ended' && lvl >= p.minLevel) await this.notify?.(uid, `cve:${p.id}`, 'cvoteEnd', { title: p.title }); } catch { /* */ } }
    out.history = hv; return out;
  }
  async vote(uid: number, pollId: string, optionId: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(); if (!c.enabled) return { error: 'closed' }; const polls = await this.polls(); const p = polls.find((x) => x.id === pollId); if (!p || p.state !== 'active') return { error: 'not_active' };
      if (this.now() >= p.endAt) return { error: 'ended' }; if (!p.options.includes(optionId)) return { error: 'invalid:option' }; const lvl = (await this.levelOf?.(uid)) ?? 1; if (lvl < p.minLevel) return { error: 'level_low' };
      const ok = await this.store.kvPutIfAbsent(`cvote:voted:${p.id}:${uid}`, this.now()); if (!ok) return { error: 'already_voted' };
      const k = this.votesKey(p.id); const v = ((await this.store.kvGet(k)) as Record<string, string> | undefined) || {}; v[String(uid)] = optionId; await this.store.kvPut(k, v); return { ok: true as const };
    });
  }
  // ------------------------------------------------------------ yönetim
  async adminPolls() {
    await this.settle(); const polls = await this.polls(); const sugs = await this.sugs(); const out: any[] = [];
    for (const p of polls.slice().reverse()) out.push({ ...this.view(p, sugs, p.state === 'active' ? await this.tally(p) : p.final || (await this.tally(p)), true), createdBy: p.createdBy, earlyEnd: !!p.earlyEnd });
    return out;
  }
  /** Eşitlik sonrası yeniden oylama: yalnız eşitlikteki seçeneklerle yeni oylama başlatır. */
  async rerun(id: string, by: string): Promise<{ ok: true; poll: Poll } | Err> {
    const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || p.state !== 'ended' || !p.tie || !p.final) return { error: 'not_tie' };
    const max = Math.max(...Object.values(p.final)); const ids = Object.keys(p.final).filter((k) => p.final![k] === max);
    return this.create({ title: `${p.title} (Yeniden Oylama)`, desc: p.desc, options: ids }, by);
  }
}
