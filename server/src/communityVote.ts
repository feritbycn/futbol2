// V4.3.180 — Topluluk Öneri ve Oylama sistemi. Tek otorite sunucu: öneri durumları, oylama seçenekleri, süre, uygunluk (seviye) ve oy kaydı burada doğrulanır.
// Aynı hesap bir oylamada yalnız bir kez oy kullanır (kvPutIfAbsent). Oylama başladıktan sonra seçenekler değişmez. Yönetim işlemleri denetim kaydına yazılır.
import type { Store } from './store';

export const SUG_STATES = ['reviewing', 'approved', 'rejected', 'merged', 'voting', 'won', 'developing', 'shipped'] as const;
export type SugState = (typeof SUG_STATES)[number];
export const SUG_TR: Record<SugState, string> = { reviewing: 'İnceleniyor', approved: 'Onaylandı', rejected: 'Reddedildi', merged: 'Birleştirildi', voting: 'Oylamada', won: 'Oylamayı Kazandı', developing: 'Geliştiriliyor', shipped: 'Oyuna Eklendi' };
export type PollState = 'scheduled' | 'active' | 'paused' | 'ended' | 'cancelled';
export interface CvCfg { enabled: boolean; minLevel: number; defaultDays: number; defaultCount: number; suggestMax: number }
export const CV_DEFAULTS: CvCfg = { enabled: false, minLevel: 5, defaultDays: 7, defaultCount: 3, suggestMax: 3 };
export interface Sug { id: string; uid: number; username: string; team?: string; hist?: [SugState, number][]; title: string; desc: string; state: SugState; at: number; updatedAt: number; mergedInto?: string; note?: string; pollId?: string }
export interface Poll { id: string; title: string; desc: string; options: string[]; startAt: number; endAt: number; state: PollState; minLevel: number; createdBy: string; createdAt: number; endedAt?: number; cancelReason?: string; winner?: string | null; tie?: boolean; final?: Record<string, number>; earlyEnd?: boolean; announced?: boolean; pausedAt?: number; edits?: Record<string, { title: string; desc: string }> }
export interface Reward { id: string; pollId: string; sugId: string; uid: number; username: string; team: string; gold: number; at: number; by: string; reason: string; batch: string; originalTitle: string; originalDesc: string; editedTitle: string; editedDesc: string; votes: number; pct: number }
type Err = { error: string };
const DAY = 86_400_000;
const clean = (v: any, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/javascript:/gi, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);

export class CommunityVote {
  audit?: (e: Record<string, any>) => void | Promise<void>;
  notify?: (uid: number, key: string, tpl: 'cvoteStart' | 'cvoteEnd', p: Record<string, string | number>) => Promise<void>;
  /** Kazanan duyurusu: oyun haberlerine yazılır. */
  announceWinner?: (p: { id: string; title: string; short: string; detail: string }) => Promise<void>;
  levelOf?: (uid: number) => Promise<number>;
  /** Kullanıcının GÜNCEL takım adı (yoksa yedek). Sahiplik her zaman değişmez kullanıcı ID'siyle tutulur. */
  teamOf?: (uid: number, fallback: string) => Promise<string>;
  /** Altın ödülü: sunucu kontrollü hediye hakkı yazar; toplu kimlik döner. */
  grantGold?: (uid: number, gold: number, title: string, by: string) => Promise<string>;
  notifyWin?: (uid: number, key: string, p: Record<string, string | number>) => Promise<void>;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private au(path: string, by: string, target: string, reason: string, before: any, after: any) { void this.store.kvUpdate<any[]>('cvote:log', (c) => [...(c || []), { at: this.now(), by, action: path, target, reason: String(reason || '').slice(0, 300), detail: after ?? null }].slice(-3000)).catch(() => undefined); try { void this.audit?.({ method: 'GAME', path, admin: by, target, reason: String(reason || '').slice(0, 300), before, after, status: 200 }); } catch { /* denetim hatası işlemi bozmaz */ } }

  async cfg(): Promise<CvCfg> { return { ...CV_DEFAULTS, ...(((await this.store.kvGet('cvote:cfg')) as Partial<CvCfg> | undefined) || {}) }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: CvCfg } | Err> {
    return this.lock(async () => {
      const b = await this.cfg(); const n = { ...b }; const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
      if (p?.enabled !== undefined) { if (typeof p.enabled !== 'boolean') return { error: 'invalid:enabled' }; n.enabled = p.enabled; }
      for (const [k, lo, hi] of [['minLevel', 1, 100], ['defaultDays', 1, 60], ['defaultCount', 2, 6], ['suggestMax', 1, 20]] as const) if (p?.[k] !== undefined) { if (!int(p[k], lo, hi)) return { error: `invalid:${k}` }; (n as any)[k] = p[k]; }
      await this.store.kvPut('cvote:cfg', n); this.au('cvote.cfg', by, 'cfg', String(p?.reason || 'ayar'), b, n); return { ok: true as const, cfg: n };
    });
  }

  private mark(s: Sug, st: SugState) { if (s.state !== st || !(s.hist || []).some((h) => h[0] === st)) (s.hist ||= []).push([st, this.now()]); s.state = st; s.updatedAt = this.now(); }
  // ------------------------------------------------------------ öneriler
  private async sugs(): Promise<Sug[]> { return ((await this.store.kvGet('cvote:sugs')) as Sug[] | undefined) || []; }
  private async saveSugs(l: Sug[]) { await this.store.kvPut('cvote:sugs', l.slice(-2000)); }
  async submit(uid: number, username: string, p: any): Promise<{ ok: true; sug: Sug } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(); if (!c.enabled) return { error: 'closed' };
      const title = clean(p?.title, 80), desc = clean(p?.desc, 600); if (title.length < 4) return { error: 'invalid:title' }; if (desc.length < 10) return { error: 'invalid:desc' };
      const l = await this.sugs(); const t = this.now(); const mine = l.filter((x) => x.uid === uid && t - x.at < DAY); if (mine.length >= c.suggestMax) return { error: 'daily_limit' };
      if (l.some((x) => x.uid === uid && x.title.toLowerCase() === title.toLowerCase() && x.state !== 'rejected')) return { error: 'duplicate' };
      const s: Sug = { id: `S${t.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, uid, username, title, desc, state: 'reviewing', at: t, updatedAt: t, hist: [['reviewing', t]] }; try { s.team = String((await this.teamOf?.(uid, username)) || username).slice(0, 40); } catch { s.team = username; } l.push(s); await this.saveSugs(l); return { ok: true as const, sug: s };
    });
  }
  /** Herkese görünen öneriler: yalnız yönetim onayından sonrakiler (reddedilen/inceleniyor/birleştirilen gizli). Kendi önerilerini her durumda görür. */
  async publicList(uid: number): Promise<{ items: any[]; mine: Sug[] }> {
    const l = await this.sugs();
    /* V4.3.212: bitmiş/iptal edilmiş oylamalarda yer alan öneriler oyuncu listesinde görünmez (kayıtlar yönetim panelinde durur); yeniden oylamaya alınırsa görünür. */
    const past = new Set((await this.polls()).filter((p) => p.state === 'ended' || p.state === 'cancelled').flatMap((p) => p.options));
    const pub = l.filter((x) => (x.state === 'voting' || (x.state !== 'won' && !past.has(x.id))) && ['approved', 'voting', 'won', 'developing', 'shipped'].includes(x.state)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100).map((x) => ({ id: x.id, title: x.title, desc: x.desc, state: x.state, stateTr: SUG_TR[x.state], at: x.at, updatedAt: x.updatedAt }));
    return { items: pub, mine: l.filter((x) => x.uid === uid).sort((a, b) => b.at - a.at).slice(0, 30).map((x) => ({ ...x, stateTr: SUG_TR[x.state] })) as any };
  }
  /** Yönetimin kendi eklediği öneri: kullanıcı sahibi yoktur (uid 0), doğrudan onaylı olur; ödül/sıralamaya girmez. */
  async adminAdd(p: any, by: string): Promise<{ ok: true; sug: Sug } | Err> {
    return this.lock(async () => {
      const title = clean(p?.title, 80), desc = clean(p?.desc, 600); if (title.length < 4) return { error: 'invalid:title' }; if (desc.length < 4) return { error: 'invalid:desc' };
      const l = await this.sugs(); if (l.some((x) => x.uid === 0 && x.title.toLowerCase() === title.toLowerCase() && !['rejected', 'merged'].includes(x.state))) return { error: 'duplicate' };
      const t = this.now(); const s: Sug = { id: `S${t.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, uid: 0, username: 'Yönetim', team: 'Yönetim', title, desc, state: 'approved', at: t, updatedAt: t, hist: [['reviewing', t], ['approved', t]], note: `Yönetim: ${by}` };
      l.push(s); await this.saveSugs(l); this.au('cvote.sug.add', by, s.id, title, null, { title }); return { ok: true as const, sug: s };
    });
  }
  async adminSugs(state?: string) { const all = await this.sugs(); const tm = await this.tmap(all); const l = all.filter((x) => !state || x.state === state).sort((a, b) => b.at - a.at); return l.map((x) => ({ ...x, stateTr: SUG_TR[x.state], teamNow: tm.get(x.uid) || x.team || x.username, owners: this.ownersOf(all, x.id).map((o) => ({ ...o, team: tm.get(o.uid) || o.team })) })); }
  async moderate(id: string, p: any, by: string): Promise<{ ok: true; sug: Sug } | Err> {
    return this.lock(async () => {
      const l = await this.sugs(); const s = l.find((x) => x.id === id); if (!s) return { error: 'unknown' }; const b = { ...s }; const st = String(p?.state || '') as SugState; if (!SUG_STATES.includes(st)) return { error: 'invalid:state' };
      if (['voting', 'won'].includes(st) || (s.state === 'voting' && st !== 'voting')) return { error: 'state_locked' }; // oylama durumu yalnız oylama akışından değişir
      if (st === 'merged') { const into = l.find((x) => x.id === String(p?.mergedInto || '')); if (!into || into.id === s.id || ['rejected', 'merged'].includes(into.state)) return { error: 'invalid:mergedInto' }; s.mergedInto = into.id; }
      if (['developing', 'shipped'].includes(st) && !['won', 'developing', 'shipped'].includes(s.state)) return { error: 'not_winner' };
      if (st === 'rejected' && clean(p?.reason, 200).length < 3) return { error: 'reason_required' };
      this.mark(s, st); if (p?.note !== undefined) s.note = clean(p.note, 300); await this.saveSugs(l); this.au('cvote.sug', by, id, String(p?.reason || st), { state: b.state }, { state: st, mergedInto: s.mergedInto }); return { ok: true as const, sug: s };
    });
  }

  // ------------------------------------------------------------ oylamalar
  /** Özellik açık ve şu an süren bir oylama var mı. */
  async isOpen(): Promise<boolean> { const t = this.now(); return (await this.cfg()).enabled && (await this.polls()).some((x) => x.state === 'active' && t < x.endAt); }
  private async polls(): Promise<Poll[]> { return ((await this.store.kvGet('cvote:polls')) as Poll[] | undefined) || []; }
  private async savePolls(l: Poll[]) { await this.store.kvPut('cvote:polls', l.slice(-200)); }
  private votesKey(id: string) { return `cvote:votes:${id}`; }
  private async tally(p: Poll): Promise<Record<string, number>> {
    const out: Record<string, number> = {}; for (const o of p.options) out[o] = 0; const v = ((await this.store.kvGet(this.votesKey(p.id))) as Record<string, string> | undefined) || {}; for (const o of Object.values(v)) if (o in out) out[o]++; return out;
  }
  async create(p: any, by: string): Promise<{ ok: true; poll: Poll } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(); const t = this.now(); const polls = await this.polls(); if (polls.some((x) => x.state === 'active' || x.state === 'scheduled' || x.state === 'paused')) return { error: 'poll_active' };
      const title = clean(p?.title, 80), desc = clean(p?.desc, 400); if (title.length < 4) return { error: 'invalid:title' }; if (desc.length < 4) return { error: 'invalid:desc' };
      const ids: string[] = Array.isArray(p?.options) ? [...new Set<string>(p.options.map(String))] : []; if (ids.length < 2 || ids.length > 6) return { error: 'invalid:options' };
      const sugs = await this.sugs(); for (const id of ids) { const s = sugs.find((x) => x.id === id); if (!s || s.state !== 'approved') return { error: 'option_not_approved' }; }
      const startAt = p?.startAt ? Number(p.startAt) : t; const days = p?.days !== undefined ? Number(p.days) : c.defaultDays; const endAt = p?.endAt ? Number(p.endAt) : startAt + days * DAY;
      if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt || endAt - startAt > 60 * DAY) return { error: 'invalid:dates' }; if (startAt > t + 90 * DAY) return { error: 'invalid:dates' };
      const edits: Record<string, { title: string; desc: string }> = {}; if (p?.edits && typeof p.edits === 'object') for (const id of ids) { const e = p.edits[id]; if (!e) continue; const et = clean(e.title, 80), ed = clean(e.desc, 600); if (et.length < 4 || ed.length < 4) return { error: 'invalid:edit' }; edits[id] = { title: et, desc: ed }; }
      const minLevel = p?.minLevel !== undefined ? Number(p.minLevel) : c.minLevel; if (!Number.isInteger(minLevel) || minLevel < 1 || minLevel > 100) return { error: 'invalid:minLevel' };
      const poll: Poll = { id: `P${t.toString(36)}${Math.floor(Math.random() * 1e3).toString(36)}`, title, desc, options: ids, startAt: startAt > t + 60_000 ? startAt : Math.min(startAt, t), endAt, state: startAt > t + 60_000 ? 'scheduled' : 'active', minLevel, createdBy: by, createdAt: t, ...(Object.keys(edits).length ? { edits } : {}) };
      polls.push(poll); await this.savePolls(polls); for (const s of sugs) if (ids.includes(s.id)) { this.mark(s, 'voting'); s.pollId = poll.id; } await this.saveSugs(sugs);
      this.au('cvote.create', by, poll.id, title, null, { options: ids, endAt, minLevel, edited: Object.keys(edits) }); return { ok: true as const, poll };
    });
  }
  async cancel(id: string, reason: string, by: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => {
      const r = clean(reason, 300); if (r.length < 3) return { error: 'reason_required' }; const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || (p.state !== 'active' && p.state !== 'scheduled' && p.state !== 'paused')) return { error: 'not_active' };
      p.state = 'cancelled'; p.cancelReason = r; p.endedAt = this.now(); p.final = await this.tally(p); await this.savePolls(polls); await this.releaseOptions(p); this.au('cvote.cancel', by, id, r, null, { final: p.final }); return { ok: true as const };
    });
  }
  /** Aktif oylamayı geçici pasife alır: oyunculara görünmez, oy alınmaz, süre durur. Oylar ve seçenekler korunur. */
  async pause(id: string, reason: string, by: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const r = clean(reason, 300); if (r.length < 3) return { error: 'reason_required' }; const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || p.state !== 'active') return { error: 'not_active' };
      p.state = 'paused'; p.pausedAt = this.now(); await this.savePolls(polls); this.au('cvote.pause', by, id, r, null, { pausedAt: p.pausedAt }); return { ok: true as const }; });
  }
  async resume(id: string, by: string): Promise<{ ok: true; endAt: number } | Err> {
    return this.lock(async () => { const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || p.state !== 'paused') return { error: 'not_paused' };
      const t = this.now(); const gap = Math.max(0, t - (p.pausedAt || t)); p.endAt += gap; p.state = 'active'; delete p.pausedAt; await this.savePolls(polls); this.au('cvote.resume', by, id, 'yeniden aktif', null, { endAt: p.endAt, extendedMs: gap }); return { ok: true as const, endAt: p.endAt }; });
  }
  private async releaseOptions(p: Poll, keep?: string | null) { const sugs = await this.sugs(); for (const s of sugs) if (p.options.includes(s.id) && s.state === 'voting') { this.mark(s, keep && s.id === keep ? 'won' : 'approved'); } await this.saveSugs(sugs); }
  /** Süresi dolan oylamayı sonuçlandırır (veya yönetici erken bitirir). Eşitlikte kazanan atanmaz; yönetici yeniden oylama başlatır. */
  private async finish(p: Poll, early: boolean, by?: string) {
    const f = await this.tally(p); const max = Math.max(0, ...Object.values(f)); const top = Object.keys(f).filter((k) => f[k] === max); p.final = f; p.endedAt = this.now(); p.state = 'ended'; p.earlyEnd = early; p.tie = max > 0 && top.length > 1; p.winner = max > 0 && top.length === 1 ? top[0] : null;
    await this.releaseOptions(p, p.winner); if (by) this.au('cvote.end', by, p.id, 'erken sonlandırma', null, { winner: p.winner });
  }
  async end(id: string, by: string): Promise<{ ok: true; poll: Poll } | Err> {
    return this.lock(async () => { const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || (p.state !== 'active' && p.state !== 'paused')) return { error: 'not_active' }; delete p.pausedAt; await this.finish(p, true, by); await this.savePolls(polls); await this.after(p); return { ok: true as const, poll: p }; });
  }
  private async after(p: Poll) {
    if (p.announced) return; p.announced = true; const polls = await this.polls(); const q = polls.find((x) => x.id === p.id); if (q) { q.announced = true; await this.savePolls(polls); }
    if (p.winner) { const s = (await this.sugs()).find((x) => x.id === p.winner); if (s) { try { await this.announceWinner?.({ id: p.id, title: 'Topluluk Oylamasını Kazanan Öneri', short: s.title, detail: `${s.title} — ${s.desc}`.slice(0, 700) }); } catch { /* haber hatası sonucu bozmaz */ } } }
  }
  /** Zamanlayıcı: süresi dolan oylamaları kapatır. */
  async settle(): Promise<void> {
    await this.lock(async () => { const t = this.now(); const polls = await this.polls(); let ch = false; const done: Poll[] = []; for (const p of polls) if (p.state === 'scheduled' && t >= p.startAt) { p.state = 'active'; ch = true; this.au('cvote.start', 'system', p.id, p.title, null, { scheduled: true }); } for (const p of polls) if (p.state === 'active' && t >= p.endAt) { await this.finish(p, false); done.push(p); ch = true; } if (ch) await this.savePolls(polls); for (const p of done) await this.after(p); });
  }
  /** Bir önerinin kayıtlı sahipleri: kendisi + ona birleştirilen tüm öneri sahipleri (değişmez kullanıcı ID'leri). */
  ownersOf(sugs: Sug[], id: string): { uid: number; username: string; sugId: string; team: string }[] {
    const out: { uid: number; username: string; sugId: string; team: string }[] = []; const seen = new Set<string>(); const walk = (sid: string) => { if (seen.has(sid)) return; seen.add(sid); const s = sugs.find((x) => x.id === sid); if (!s) return; if (s.uid > 0 && !out.some((o) => o.uid === s.uid)) out.push({ uid: s.uid, username: s.username, sugId: s.id, team: s.team || s.username }); for (const c of sugs) if (c.mergedInto === sid) walk(c.id); }; walk(id); return out;
  }
  private async tmap(sugs: Sug[]): Promise<Map<number, string>> { const m = new Map<number, string>(); for (const s of sugs) if (s.uid > 0 && !m.has(s.uid)) { let n = s.team || s.username; try { n = String((await this.teamOf?.(s.uid, n)) || n); } catch { /* yedek ad */ } m.set(s.uid, n); } return m; }
  private view(p: Poll, sugs: Sug[], f: Record<string, number>, showCounts: boolean, tm?: Map<number, string>) {
    const total = Object.values(f).reduce((a, b) => a + b, 0);
    return { id: p.id, title: p.title, desc: p.desc, startAt: p.startAt, endAt: p.endAt, state: p.state, minLevel: p.minLevel, total, winner: p.winner ?? null, tie: !!p.tie, cancelReason: p.cancelReason, endedAt: p.endedAt,
      options: p.options.map((id) => { const s = sugs.find((x) => x.id === id); const e = p.edits?.[id]; const v = f[id] || 0; const ow = this.ownersOf(sugs, id); const team = ow.map((o) => tm?.get(o.uid) || o.team).join(', ') || 'Yönetim';
        return { id, title: e?.title || s?.title || '?', desc: e?.desc || s?.desc || '', by: team, votes: showCounts ? v : 0, pct: showCounts && total ? Math.round((v / total) * 1000) / 10 : 0 }; }) };
  }
  /** Oyuncu görünümü. Sonuçlar (oy sayısı/yüzde) yalnız oy verdikten sonra veya oylama bittikten sonra görünür. */
  async me(uid: number): Promise<any> {
    await this.settle(); const c = await this.cfg(); const t = this.now(); const polls = await this.polls(); const sugs = await this.sugs(); const tm = await this.tmap(sugs); const lvl = (await this.levelOf?.(uid)) ?? 1;
    const act = c.enabled ? polls.find((x) => x.state === 'active') : undefined; let voted: string | null = null; let out: any = { enabled: c.enabled, minLevel: c.minLevel, level: lvl, active: null, history: [] };
    if (act) { const v = ((await this.store.kvGet(this.votesKey(act.id))) as Record<string, string> | undefined) || {}; voted = v[String(uid)] || null; const f = await this.tally(act);
      out.active = { ...this.view(act, sugs, f, true, tm), voted, canVote: lvl >= act.minLevel && !voted, eligible: lvl >= act.minLevel, left: Math.max(0, act.endAt - t), optionsCount: act.options.length };
      try { if (lvl >= act.minLevel) await this.notify?.(uid, `cvs:${act.id}`, 'cvoteStart', { title: act.title }); } catch { /* bildirim hatası akışı bozmaz */ } }
    const hist = polls.filter((x) => x.state !== 'active' && x.state !== 'scheduled' && x.state !== 'paused').sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0)).slice(0, 20); const hv: any[] = [];
    for (const p of hist) { hv.push(this.view(p, sugs, p.final || (await this.tally(p)), true, tm)); try { if (p.state === 'ended' && lvl >= p.minLevel) await this.notify?.(uid, `cve:${p.id}`, 'cvoteEnd', { title: p.title }); } catch { /* */ } }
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
    await this.settle(); const polls = await this.polls(); const sugs = await this.sugs(); const tm = await this.tmap(sugs); const rw = await this.rewards(); const out: any[] = [];
    for (const p of polls.slice().reverse()) { const v: any = this.view(p, sugs, p.state === 'active' ? await this.tally(p) : p.final || (await this.tally(p)), true, tm); const wsug = p.winner ? sugs.find((x) => x.id === p.winner) : undefined; out.push({ ...v, createdBy: p.createdBy, earlyEnd: !!p.earlyEnd, owners: p.winner ? this.ownersOf(sugs, p.winner).map((o) => ({ ...o, team: tm.get(o.uid) || o.team, rewarded: rw.some((r) => r.pollId === p.id && r.uid === o.uid) })) : [], winnerState: wsug?.state || null, winnerStateTr: wsug ? SUG_TR[wsug.state] : null, rewarded: p.winner ? rw.filter((r) => r.pollId === p.id).length : 0 }); }
    return out;
  }
  /** Eşitlik sonrası yeniden oylama: yalnız eşitlikteki seçeneklerle yeni oylama başlatır. */
  async rerun(id: string, by: string): Promise<{ ok: true; poll: Poll } | Err> {
    const polls = await this.polls(); const p = polls.find((x) => x.id === id); if (!p || p.state !== 'ended' || !p.tie || !p.final) return { error: 'not_tie' };
    const max = Math.max(...Object.values(p.final)); const ids = Object.keys(p.final).filter((k) => p.final![k] === max);
    return this.create({ title: `${p.title} (Yeniden Oylama)`, desc: p.desc, options: ids, edits: p.edits }, by);
  }

  // ------------------------------------------------------------ ödüller (V4.3.186)
  async rewards(): Promise<Reward[]> { return ((await this.store.kvGet('cvote:rewards')) as Reward[] | undefined) || []; }
  /** Kazanan önerinin kayıtlı sahiplerine altın ödülü. Sunucu doğrular; (oylama, kullanıcı) başına yalnız bir kez verilir; birleştirilmiş önerilerde sahipler ve miktarlar yöneticiden gelir. */
  async award(pollId: string, p: any, by: string): Promise<{ ok: true; given: Reward[] } | Err> {
    return this.lock(async () => {
      const polls = await this.polls(); const poll = polls.find((x) => x.id === pollId); if (!poll || poll.state !== 'ended' || !poll.winner) return { error: 'no_winner' };
      const reason = clean(p?.reason, 200); if (reason.length < 3) return { error: 'reason_required' }; if (p?.confirm !== true) return { error: 'confirm_required' };
      const gr: any[] = Array.isArray(p?.grants) ? p.grants : []; if (!gr.length || gr.length > 10) return { error: 'invalid:grants' };
      const sugs = await this.sugs(); const owners = this.ownersOf(sugs, poll.winner); const seen = new Set<number>(); const list: { uid: number; gold: number }[] = [];
      for (const g of gr) { const uid = Number(g?.uid), gold = Number(g?.gold); if (!Number.isInteger(uid) || seen.has(uid) || !owners.some((o) => o.uid === uid)) return { error: 'invalid:owner' }; if (!Number.isInteger(gold) || gold < 1 || gold > 1_000_000_000) return { error: 'invalid:gold' }; seen.add(uid); list.push({ uid, gold }); }
      if (!this.grantGold) return { error: 'unavailable' };
      const f = poll.final || (await this.tally(poll)); const tot = Object.values(f).reduce((a, b) => a + b, 0); const votes = f[poll.winner] || 0; const pct = tot ? Math.round((votes / tot) * 1000) / 10 : 0; const ws = sugs.find((x) => x.id === poll.winner); const ed = poll.edits?.[poll.winner];
      for (const g of list) if (await this.store.kvGet(`cvote:rw:${pollId}:${g.uid}`)) return { error: 'already_rewarded' };
      const tm = await this.tmap(sugs); const given: Reward[] = []; const t = this.now();
      for (const g of list) {
        const key = `cvote:rw:${pollId}:${g.uid}`; if (!(await this.store.kvPutIfAbsent(key, t))) return given.length ? { ok: true as const, given } : { error: 'already_rewarded' };
        const o = owners.find((x) => x.uid === g.uid)!; const src = sugs.find((x) => x.id === o.sugId) || ws; let batch = '';
        try { batch = await this.grantGold(g.uid, g.gold, 'Topluluk Oylaması ödülü', by); } catch { await this.store.kvDel(key); return { error: 'grant_failed' }; }
        const r: Reward = { id: `R${t.toString(36)}${g.uid}`, pollId, sugId: o.sugId, uid: g.uid, username: o.username, team: tm.get(g.uid) || o.team, gold: g.gold, at: t, by, reason, batch, originalTitle: src?.title || '', originalDesc: src?.desc || '', editedTitle: ed?.title || ws?.title || '', editedDesc: ed?.desc || ws?.desc || '', votes, pct };
        await this.store.kvUpdate<Reward[]>('cvote:rewards', (c) => [...(c || []), r].slice(-5000)); given.push(r);
        this.au('cvote.award', by, `${pollId}:${g.uid}`, reason, null, { gold: g.gold, sug: o.sugId, batch });
        try { await this.notifyWin?.(g.uid, `cvw:${pollId}`, { title: r.editedTitle, gold: g.gold }); } catch { /* bildirim hatası ödülü bozmaz */ }
      }
      return { ok: true as const, given };
    });
  }
  async rewardLog() { const rw = (await this.rewards()).slice().reverse(); const sugs = await this.sugs(); return rw.map((r) => ({ ...r, devState: SUG_TR[sugs.find((x) => x.id === r.sugId)?.state || 'won'] || '' })); }
  async actionLog() { return (((await this.store.kvGet('cvote:log')) as any[] | undefined) || []).slice(-300).reverse(); }
  // ------------------------------------------------------------ topluluk katkı sıralaması
  private evTime(s: Sug, st: SugState): number | undefined { const h = (s.hist || []).find((x) => x[0] === st); if (h) return h[1]; const rank = ['reviewing', 'approved', 'voting', 'won', 'developing', 'shipped']; const need = st === 'approved' ? ['approved', 'voting', 'won', 'developing', 'shipped'] : st === 'voting' ? ['voting', 'won', 'developing', 'shipped'] : st === 'won' ? ['won', 'developing', 'shipped'] : ['shipped']; void rank; return need.includes(s.state) ? s.updatedAt : undefined; }
  /** period: week | month | all. Her sayı, ilgili olayın (gönderim/onay/oylama/kazanma/oyuna ekleme/ödül) gerçekleştiği döneme göre sayılır. */
  async rank(period: string) {
    const t = this.now(); const from = period === 'week' ? t - 7 * DAY : period === 'month' ? t - 30 * DAY : 0; const inP = (x?: number) => x !== undefined && x >= from; const sugs = await this.sugs(); const rw = await this.rewards(); const tm = await this.tmap(sugs);
    const m = new Map<number, { uid: number; username: string; team: string; submitted: number; approved: number; voted: number; won: number; shipped: number; gold: number }>();
    const row = (uid: number, username: string) => { let r = m.get(uid); if (!r) { r = { uid, username, team: tm.get(uid) || username, submitted: 0, approved: 0, voted: 0, won: 0, shipped: 0, gold: 0 }; m.set(uid, r); } return r; };
    for (const s of sugs) { if (s.uid <= 0) continue; const r = row(s.uid, s.username); if (inP(s.at)) r.submitted++; if (inP(this.evTime(s, 'approved'))) r.approved++; if (inP(this.evTime(s, 'voting'))) r.voted++; if (inP(this.evTime(s, 'won'))) r.won++; if (inP(this.evTime(s, 'shipped'))) r.shipped++; }
    for (const x of rw) if (inP(x.at)) row(x.uid, x.username).gold += x.gold;
    return [...m.values()].filter((r) => r.submitted + r.approved + r.voted + r.won + r.shipped + r.gold > 0).sort((a, b) => b.shipped - a.shipped || b.won - a.won || b.gold - a.gold || b.submitted - a.submitted).slice(0, 100);
  }
  async userHistory(uid: number) {
    const sugs = await this.sugs(); const polls = await this.polls(); const rw = (await this.rewards()).filter((r) => r.uid === uid); const mine = sugs.filter((x) => x.uid === uid).sort((a, b) => b.at - a.at); const tm = await this.tmap(sugs);
    const res: any[] = []; for (const p of polls) for (const o of p.options) { const s = mine.find((x) => x.id === o); if (!s) continue; const f = p.final || (p.state === 'active' ? await this.tally(p) : {}); const tot = Object.values(f).reduce((a, b) => a + b, 0); res.push({ pollId: p.id, pollTitle: p.title, state: p.state, sugId: o, votes: f[o] || 0, pct: tot ? Math.round(((f[o] || 0) / tot) * 1000) / 10 : 0, won: p.winner === o, at: p.endedAt || p.createdAt }); }
    return { uid, team: tm.get(uid) || mine[0]?.team || '', sugs: mine.map((x) => ({ id: x.id, title: x.title, desc: x.desc, state: x.state, stateTr: SUG_TR[x.state], at: x.at, mergedInto: x.mergedInto || null })), polls: res, rewards: rw, totalGold: rw.reduce((a, r) => a + r.gold, 0) };
  }
}
