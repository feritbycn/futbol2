// V4.0.4.1 — canlı maç önbelleği, olay (gol) tespiti, kullanıcı tercihleri, genel görünüm ve admin Test Merkezi.
import type { Store } from './store';
import type { LiveFootball, LfTeam, LfSource, Norm, MStatus, Goal, Pref } from './liveFootball';
import { DEFAULT_PREF } from './liveFootball';

export interface LfEvent { id: string; kind: 'goal' | 'goal_cancel' | 'score_fix' | 'start' | 'ht' | 'ft'; side?: 'home' | 'away'; at: number; minute?: number; score: [number, number]; player?: string }
export interface View { teamId: string; match: Norm; events: LfEvent[]; firstSeenAt: number; ftAt?: number; updatedAt: number; sourceId: string; test?: boolean; testId?: string; awayTeamId?: string }
const RESULT_MS = 15 * 60_000, PRE_MS = 10 * 60_000, STALE_MS = 3 * 60_000;
export const NEUTRAL = { name: 'Rakip Takım', short: 'RKP', neutral: true as const, crest: null };
export const LABEL = 'GERÇEK MAÇ • Temsili takım isimleri';
const norm = (s: string) => String(s || '').normalize('NFKC').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Kaynak aralığı politikası (sn): bilinen maç yok → 30 dk (maçı kaçırmamak için; 6 saat yalnız en yakın maç 24 saatten uzaksa), maç günü 30 dk,
 *  başlamadan 10 dk önce 60 sn, planlı başlama çevresinde (±5 dk) canlı aralık, canlı = kaynak ayarı, devre arası 60 sn, bitişte kısa doğrulama. Kaynak sınırı daha yavaşsa o uygulanır.
 *  Bir sonraki kontrol, başlamadan ~10 dk öncesine denk gelecek şekilde ayrıca kısaltılır (30 dk rutini yüzünden maç kaçmaz). */
export function pollDelaySec(src: Pick<LfSource, 'intervalSec' | 'minIntervalSec'>, m?: { status: MStatus; startUtc?: number }, now = Date.now()): number {
  const lim = Math.max(src.intervalSec, src.minIntervalSec || 15);
  if (!m) return 1800;
  if (m.status === 'planned') { if (!m.startUtc) return 1800; const d = m.startUtc - now; if (d > 24 * 3600_000) return 6 * 3600; if (d > 10 * 60_000) return Math.max(Math.min(1800, Math.round((d - 10 * 60_000) / 1000)), lim); if (d > -5 * 60_000 && d <= 60_000) return lim; return Math.max(60, lim); }
  if (m.status === 'live') return lim; if (m.status === 'ht') return Math.max(60, lim); if (m.status === 'ft') return Math.max(300, lim); return 3600;
}
export class LiveMatches {
  private seq = 0; private chain: Promise<unknown> = Promise.resolve();
  /** emit: gerçek (test olmayan, bazlama sonrası) olaylar için bildirim kancası. */
  emit?: (teamId: string, ev: LfEvent, v: View) => void;
  constructor(private lf: LiveFootball, private store: Store, private now: () => number = Date.now, private rnd: () => number = Math.random) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  async view(teamId: string): Promise<View | undefined> { return this.store.kvGet(`lf:view:${teamId}`); }

  // ---------- kullanıcı tercihleri (kayıtlı hesapta)
  async pref(uid: number): Promise<Pref> { const p = (await this.store.kvGet(`lf:pref:${uid}`)) as Partial<Pref> | undefined; const d = DEFAULT_PREF(); return { ...d, ...(p || {}), notif: { ...d.notif, ...(p?.notif || {}) } }; }
  async setPref(uid: number, patch: Partial<Pref> & { teamId?: string | null }): Promise<{ ok: true; pref: Pref } | { ok: false; err: string }> {
    return this.lock(async () => { const cur = await this.pref(uid); let teamId = cur.teamId; if ('teamId' in patch) { if (patch.teamId) { const t = await this.lf.team(patch.teamId); if (!t || !this.lf.isSelectable(t)) return { ok: false as const, err: 'team_not_selectable' }; teamId = t.id; } else teamId = undefined; }
      const b = (k: keyof Pref) => (typeof (patch as any)[k] === 'boolean' ? (patch as any)[k] : (cur as any)[k]); const n = { ...cur.notif, ...(patch.notif || {}) };
      const out: Pref = { ...cur, teamId, pin: b('pin'), onlyLive: b('onlyLive'), pre: b('pre'), showResult: b('showResult'), anim: b('anim'), sound: b('sound'), vibrate: b('vibrate'), notif: { start: !!n.start, goal: !!n.goal, ht: !!n.ht, ft: !!n.ft }, at: this.now() };
      if (teamId !== cur.teamId) { out.hiddenMatches = []; out.offFor = []; } // favori değişince eski maç durumu temizlenir
      await this.store.kvPut(`lf:pref:${uid}`, out); return { ok: true as const, pref: out }; });
  }
  async hideMatch(uid: number, matchId: string, on = true) { return this.lock(async () => { const p = await this.pref(uid); const s = new Set(p.hiddenMatches); on ? s.add(matchId) : s.delete(matchId); p.hiddenMatches = [...s].slice(-200); await this.store.kvPut(`lf:pref:${uid}`, p); return p; }); }

  // ---------- kaynak yenileme (kaynak başına TEK sorgu; tüm takipçiler önbellekten okur)
  async refreshSource(srcId: string, force = false): Promise<{ ran: boolean; reason?: string; updated: string[] }> {
    const s = await this.lf.source(srcId); const c = await this.lf.cfg(); if (!s || !c.enabled || !s.enabled || s.paused || !s.publishedVersion) return { ran: false, reason: 'inactive', updated: [] };
    const ns = (await this.store.kvGet(`lf:fail:${srcId}`)) as { n: number; until: number } | undefined; const now = this.now(); if (!force && ns && ns.until > now) return { ran: false, reason: 'backoff', updated: [] };
    const nx = (await this.store.kvGet(`lf:next:${srcId}`)) as number | undefined; if (!force && nx && nx > now) return { ran: false, reason: 'not_due', updated: [] };
    const teams = (await this.lf.teams()).filter((t) => t.status === 'yayinda' && (t.sourceId === srcId || t.backupSourceId === srcId)); if (!teams.length) return { ran: false, reason: 'no_teams', updated: [] };
    const f: any = await (this.lf as any).fetchSource(s); const rnd = this.rnd();
    if (!f.ok) { const n = (ns?.n ?? 0) + 1; const back = Math.min(900, s.intervalSec * 2 ** Math.min(n, 6)) * (0.8 + rnd * 0.4); const until = now + Math.max(back * 1000, (f.retryAfter || 0) * 1000, n >= 5 ? 600_000 : 0); await this.store.kvPut(`lf:fail:${srcId}`, { n, until, err: f.err, at: now }); return { ran: true, reason: f.err || 'fetch_failed', updated: [] }; }
    const p = (this.lf as any).parse(f, s) as { items: Norm[]; err?: string }; if (p.err) { await this.store.kvPut(`lf:fail:${srcId}`, { n: (ns?.n ?? 0) + 1, until: now + 120_000, err: p.err, at: now }); return { ran: true, reason: p.err, updated: [] }; }
    await this.store.kvDel(`lf:fail:${srcId}`); const updated: string[] = [];
    for (const t of teams) { if (t.sourceId !== srcId) continue; const v = this.lf.verify(p.items, t, s); if (!v.match || v.kind !== 'ok') continue; await this.apply(t, v.match, srcId); updated.push(t.id); }
    const cur = updated.length ? (await this.view(updated[0]))?.match : undefined; await this.store.kvPut(`lf:next:${srcId}`, now + pollDelaySec(s, cur, now) * 1000); return { ran: true, updated };
  }
  /** Yeni veriyi uygular. İlk senkronizasyon BAZLAMADIR (olay üretmez); yinelenen olay üretilmez; iptal/düzeltme ayrı olay. */
  private async apply(t: LfTeam, m: Norm, srcId: string, test?: { id: string }) {
    await this.lock(async () => { const key = test ? `lf:tview:${test.id}` : `lf:view:${t.id}`; const prev = (await this.store.kvGet(key)) as View | undefined; const sameMatch = prev && prev.match.providerMatchId === m.providerMatchId; const baseline = !sameMatch; const now = this.now();
      const v: View = sameMatch ? { ...prev!, match: m, updatedAt: now } : { teamId: t.id, match: m, events: [], firstSeenAt: now, updatedAt: now, sourceId: srcId, test: !!test, testId: test?.id };
      const add = (e: Omit<LfEvent, 'at' | 'score'>) => { if (v.events.some((x) => x.id === e.id)) return; const ev: LfEvent = { ...e, at: now, score: [m.home, m.away] }; v.events.push(ev); if (!baseline && !test) this.emit?.(t.id, ev, v); };
      if (!baseline) { const p = prev!.match; const side = (k: 'home' | 'away') => (k === 'home' ? m.home - p.home : m.away - p.away);
        for (const k of ['home', 'away'] as const) { const d = side(k); const pk = k === 'home' ? p.home : p.away; if (d > 0 && Number.isFinite(d)) for (let i = 1; i <= d; i++) { const idx = pk + i; const gid = m.goals?.find((g) => g.side === k && !g.cancelled)?.id; add({ id: `${m.providerMatchId}:goal:${k}:${idx}`, kind: 'goal', side: k, minute: m.minute }); void gid; } else if (d < 0) add({ id: `${m.providerMatchId}:fix:${k}:${pk}>${pk + d}`, kind: m.goals?.some((g) => g.cancelled) ? 'goal_cancel' : 'score_fix', side: k }); }
        if (p.status !== 'live' && m.status === 'live') add({ id: `${m.providerMatchId}:start`, kind: 'start' }); if (p.status !== 'ht' && m.status === 'ht') add({ id: `${m.providerMatchId}:ht`, kind: 'ht' }); if (p.status !== 'ft' && m.status === 'ft') add({ id: `${m.providerMatchId}:ft`, kind: 'ft' }); }
      if (m.status === 'ft' && !v.ftAt) v.ftAt = now; v.events = v.events.slice(-100); await this.store.kvPut(key, v); });
  }

  // ---------- genel görünüm (public): gerçek ad/sağlayıcı alanı yok
  private async side(t: LfTeam | undefined, srcId: string, id?: string, name?: string) {
    if (t) return { id: t.id, name: t.publicName, short: t.publicShort, crest: t.crest ? `/api/lf/crest/${t.crest}` : null, primaryColor: t.primaryColor || null, secondaryColor: t.secondaryColor || null, neutral: false };
    const key = `lf:rival:${srcId}:${id || norm(name || '')}`; if (srcId !== 'test' && !(await this.store.kvGet(key))) await this.store.kvPut(key, { srcId, id, name, at: this.now() }); return { ...NEUTRAL }; // bilinmeyen rakip: nötr etiket + admin eşleme kuyruğu
  }
  private async publicTeamFor(srcId: string, id?: string, name?: string): Promise<LfTeam | undefined> { const all = (await this.lf.teams()).filter((t) => t.status === 'yayinda' || t.status === 'gizli'); if (id) { const t = all.find((x) => x.providerIds[srcId] === id); if (t) return t; } if (name) return all.find((x) => [x.realName, ...x.alts].map(norm).includes(norm(name))); return undefined; }
  async publicView(uid: number): Promise<{ enabled: boolean; visible: boolean; reason?: string; pref: Pref; match?: any; events?: LfEvent[]; label: string; test?: boolean }> {
    const cfg = await this.lf.cfg(); const pref = await this.pref(uid); const out = { enabled: cfg.enabled, visible: false, pref, label: LABEL } as any;
    // V4.0.6: test ataması (lf:tpref) gerçek favoriden ayrıdır; yalnız test hesabı + test görünümü varsa devreye girer.
    let t: LfTeam | undefined; let v: View | undefined; let isTest = false;
    if (cfg.testers.includes(uid)) { const tp = (await this.store.kvGet(`lf:tpref:${uid}`)) as { teamId?: string } | undefined; const tt = tp?.teamId ? await this.lf.team(tp.teamId) : undefined; if (tt) { const tv = (await this.store.kvList('lf:tview:')).map((r) => r.value as View).filter((x) => x.teamId === tt.id || x.match.homeId === tt.id || x.match.awayId === tt.id).sort((a, b) => b.updatedAt - a.updatedAt)[0]; if (tv) { t = tt; v = tv; isTest = true; } } }
    if (!t) { if (!pref.teamId) return { ...out, reason: 'no_team' }; if (!pref.pin) return { ...out, reason: 'pin_off' }; t = await this.lf.team(pref.teamId); if (!t) return { ...out, reason: 'team_missing' }; }
    if (!v) { if (!cfg.enabled) return { ...out, reason: 'feature_off' }; if (t.status === 'arsiv' || (t.status === 'gizli' && t.keepData === 'pause')) return { ...out, reason: t.status === 'gizli' ? 'team_paused' : 'team_archived', unavailable: true }; if (t.status !== 'yayinda' && t.status !== 'gizli') return { ...out, reason: 'no_match' }; v = await this.view(t.id); }
    if (!v) return { ...out, reason: 'no_match' }; const m = v.match; if (pref.hiddenMatches.includes(m.providerMatchId) || pref.offFor.includes(m.providerMatchId)) return { ...out, reason: 'hidden_for_match' }; const now = this.now(); const pf = isTest ? { ...pref, onlyLive: false, pre: true, showResult: true } : pref;
    let show = false; if (m.status === 'live' || m.status === 'ht') show = true; else if (m.status === 'planned') show = !pf.onlyLive && pf.pre && !!m.startUtc && m.startUtc - now <= PRE_MS && m.startUtc - now > -60_000 * 5; else if (m.status === 'ft') show = pf.showResult && !!v.ftAt && now - v.ftAt <= RESULT_MS; else if (m.status === 'postponed' || m.status === 'cancelled' || m.status === 'abandoned') show = pf.showResult && now - v.updatedAt <= RESULT_MS;
    if (!show) return { ...out, reason: 'no_live_match' };
    const homeT = isTest ? t : t.providerIds[v.sourceId] && m.homeId === t.providerIds[v.sourceId] ? t : await this.publicTeamFor(v.sourceId, m.homeId, m.homeName); const awayT = isTest ? (v.awayTeamId ? await this.lf.team(v.awayTeamId) : undefined) : t.providerIds[v.sourceId] && m.awayId === t.providerIds[v.sourceId] ? t : await this.publicTeamFor(v.sourceId, m.awayId, m.awayName);
    const src = await this.lf.source(v.sourceId); const stale = !isTest && m.status !== 'ft' && now - m.verifiedAt > STALE_MS * 1; const pn = isTest || !!src?.permission.playerNames; const goals = (m.goals || []).map((g: Goal) => ({ id: g.id, side: g.side, minute: g.minute, extra: g.extra, kind: g.kind, cancelled: g.cancelled, player: pn ? g.player : undefined, playerId: pn ? g.playerId : undefined }));
    const homeMine = isTest ? true : (!!m.homeId && m.homeId === t.providerIds[v.sourceId]) || homeT?.id === t.id; return { ...out, visible: true, test: isTest, match: { id: m.providerMatchId, mine: homeMine ? 'home' : 'away', home: isTest || m.homeId === t.providerIds[v.sourceId] || homeT?.id === t.id ? await this.side(t, v.sourceId) : await this.side(homeT, v.sourceId, m.homeId, m.homeName), away: isTest ? await this.side(awayT, 'test') : awayT?.id === t.id || m.awayId === t.providerIds[v.sourceId] ? await this.side(t, v.sourceId) : await this.side(awayT, v.sourceId, m.awayId, m.awayName), score: [m.home, m.away], status: m.status, minute: m.minute ?? null, extra: m.extra ?? null, startUtc: m.startUtc ?? null, league: m.league ?? null, verifiedAt: m.verifiedAt, stale, goals: goals.length || src?.mapping.goals ? goals : null, label: LABEL, test: isTest }, events: v.events.slice(-20).map((e) => ({ ...e })) };
  }

  // ---------- admin Test Merkezi (yalnız test anahtar alanı; gerçek önbellek/bildirim/katalog/ekonomi etkilenmez)
  async testList(): Promise<View[]> { return (await this.store.kvList('lf:tview:')).map((r) => r.value as View); }
  async testCreate(o: { homeTeamId: string; awayTeamId?: string; status?: MStatus; home?: number; away?: number; minute?: number; startUtc?: number }, actor: string): Promise<{ ok: true; id: string } | { ok: false; err: string }> {
    const t = await this.lf.team(o.homeTeamId); if (!t) return { ok: false, err: 'team_not_found' }; const away = o.awayTeamId ? await this.lf.team(o.awayTeamId) : undefined; if (o.awayTeamId && !away) return { ok: false, err: 'away_not_found' }; if (away && away.id === t.id) return { ok: false, err: 'same_team' }; const id = `T${this.now().toString(36)}${++this.seq}`; const m: Norm = { providerMatchId: `test-${id}`, homeId: 'TEST-H', homeName: t.realName, awayId: 'TEST-A', awayName: away ? away.realName : 'Test Rakibi', home: o.home ?? 0, away: o.away ?? 0, status: o.status ?? 'planned', minute: o.minute, startUtc: o.startUtc ?? this.now() + 600_000, league: 'TEST', verifiedAt: this.now(), sourceId: 'test', goals: [] };
    const tt = { ...t, providerIds: { test: 'TEST-H' } } as LfTeam; await this.apply(tt, m, 'test', { id }); const v = (await this.store.kvGet(`lf:tview:${id}`)) as View; v.teamId = t.id; v.awayTeamId = away?.id; v.test = true; await this.store.kvPut(`lf:tview:${id}`, v); await this.lf.audit('test_create', actor, 'test maçı', null, { id, team: t.id }, id); return { ok: true, id };
  }

  /** Test oyuncusuna takımı atar (yayında olması gerekmez) ve test listesine ekler. Eski tercih yedeklenir; testRestore ile geri yüklenir. */
  async testAssign(uid: number, teamId: string, actor: string): Promise<{ ok: boolean; err?: string }> {
    if (!Number.isInteger(uid) || uid <= 0) return { ok: false, err: 'bad_user' }; const t = await this.lf.team(teamId); if (!t) return { ok: false, err: 'team_not_found' };
    // V4.0.6: GERÇEK favori takım tercihi (lf:pref) ASLA değişmez; test ataması ayrı anahtarda (lf:tpref) tutulur.
    return this.lock(async () => { const c = await this.lf.cfg(); if (!c.testers.includes(uid)) { const r = await this.lf.setCfg({ testers: [...c.testers, uid] } as any, actor, 'test kullanıcısı eklendi'); if (!r.ok) return { ok: false, err: (r as any).err }; }
      await this.store.kvPut(`lf:tpref:${uid}`, { teamId: t.id, at: this.now() }); await this.lf.audit('test_assign', actor, 'test takımı atandı (gerçek tercih etkilenmedi)', null, { uid, team: t.id }, String(uid)); return { ok: true }; });
  }
  async testRestore(uid: number, actor: string): Promise<{ ok: boolean; err?: string }> {
    return this.lock(async () => { const tp = await this.store.kvGet(`lf:tpref:${uid}`); const b: any = await this.store.kvGet(`lf:pbak:${uid}`); if (!tp && !b) return { ok: false, err: 'no_backup' };
      if (b) { const cur = await this.pref(uid); await this.store.kvPut(`lf:pref:${uid}`, { ...cur, teamId: b.teamId ?? undefined, pin: b.pin, onlyLive: b.onlyLive, hiddenMatches: b.hiddenMatches || [], offFor: b.offFor || [], at: this.now() }); await this.store.kvDel(`lf:pbak:${uid}`); } // eski (V4.0.5) yedeği taşıma
      if (tp) await this.store.kvDel(`lf:tpref:${uid}`); await this.lf.audit('test_restore', actor, 'test ataması kaldırıldı', null, { uid }, String(uid)); return { ok: true }; });
  }
  async testAction(id: string, action: string, actor: string): Promise<{ ok: boolean; err?: string; view?: View }> {
    const v = (await this.store.kvGet(`lf:tview:${id}`)) as View | undefined; if (!v) return { ok: false, err: 'not_found' }; const m: Norm = { ...v.match, verifiedAt: this.now() }; const A = action;
    if (A === 'start') { m.status = 'live'; m.minute = 1; m.home = 0; m.away = 0; m.goals = []; } else if (A === 'goal_home' || A === 'goal_away' || A === 'pen_home' || A === 'pen_away') { const side = A.endsWith('home') ? 'home' : 'away'; const gs = [...(m.goals || [])]; const n = gs.filter((g) => g.side === side && !g.cancelled).length; const NM = side === 'home' ? ['Test Golcü A', 'Test Golcü B', 'Test Golcü C'] : ['Rakip Golcü X', 'Rakip Golcü Y']; gs.push({ id: `tg${this.seq++}${this.now().toString(36)}`, side, player: NM[n % NM.length], playerId: `tp-${side}-${n % NM.length}`, minute: Math.max(1, m.minute ?? 1), kind: A.startsWith('pen') ? 'penalty' : 'normal', cancelled: false }); m.goals = gs; if (side === 'home') m.home++; else m.away++; }
    else if (A === 'cancel_goal_home' || A === 'cancel_goal_away') { const side = A.endsWith('home') ? 'home' : 'away'; const gs = [...(m.goals || [])]; for (let i = gs.length - 1; i >= 0; i--) if (gs[i].side === side && !gs[i].cancelled) { gs[i] = { ...gs[i], cancelled: true }; break; } m.goals = gs; if (side === 'home') m.home = Math.max(0, m.home - 1); else m.away = Math.max(0, m.away - 1); }
    else if (A === 'minute') m.minute = Math.min(130, (m.minute ?? 0) + 5); else if (A === 'ht') { m.status = 'ht'; m.minute = 45; } else if (A === 'second_half') { m.status = 'live'; m.minute = 46; } else if (A === 'end') { m.status = 'ft'; m.minute = 90; } else if (A === 'postpone') m.status = 'postponed'; else if (A === 'cancel') m.status = 'cancelled';
    else if (A === 'stale') m.verifiedAt = this.now() - 10 * 60_000; else if (A === 'disconnect') { m.verifiedAt = v.match.verifiedAt; } else if (A === 'reset') { await this.store.kvDel(`lf:tview:${id}`); await this.lf.audit('test_reset', actor, 'sıfırla', null, null, id); return { ok: true }; } else return { ok: false, err: 'unknown_action' };
    const t = await this.lf.team(v.teamId); if (!t) return { ok: false, err: 'team_not_found' }; await this.apply({ ...t, providerIds: { test: 'TEST-H' } } as LfTeam, m, 'test', { id }); if (A === 'stale' || A === 'disconnect') { const w = (await this.store.kvGet(`lf:tview:${id}`)) as View; w.match.verifiedAt = A === 'stale' ? this.now() - 10 * 60_000 : v.match.verifiedAt; await this.store.kvPut(`lf:tview:${id}`, w); }
    await this.lf.audit('test_action', actor, A, null, { id }, id); return { ok: true, view: (await this.store.kvGet(`lf:tview:${id}`)) as View };
  }
  async rivalQueue() { return (await this.store.kvList('lf:rival:')).map((r) => ({ key: r.key, ...(r.value as any) })); }
}
