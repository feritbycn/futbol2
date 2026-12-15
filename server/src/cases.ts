// V4.0.6 Aşama 2 — Ceza vakaları + KURUCU ONAYI. Yetkili yalnız PENDING vaka açar; hiçbir talep tek başına ban/susturma/uyarı uygulamaz.
// Karar (onay/ret/değiştirerek onay/ek kanıt) yalnız kurucudan; sürüm kontrolü + kilit + idempotency ile tek sefer işlenir. Uygulama başarısızsa 'apply_failed' (başarı gösterilmez).
import type { Store } from './store';
import type { Roles, GPerm } from './roles';
import { ROLE_META } from './roles';

export const CATS: Record<string, [string, string]> = { abuse: ['Küfür/hakaret', 'Abuse/insults'], spam: ['Spam', 'Spam'], threat: ['Tehdit', 'Threat'], harassment: ['Taciz', 'Harassment'], hate: ['Nefret söylemi', 'Hate speech'], cheat: ['Hile şüphesi', 'Suspected cheating'], fraud: ['Dolandırıcılık', 'Fraud'], impersonation: ['Yetkili taklidi', 'Staff impersonation'], other: ['Diğer', 'Other'] };
export const DURATIONS = [60, 360, 720, 1440, 4320, 10080, 21600, 43200] as const; // dk: 1sa,6sa,12sa,1g,3g,7g,15g,30g
export const MAX_CUSTOM_MIN = 365 * 24 * 60;
export type SanType = 'warn' | 'mute' | 'ban';
export type CaseStatus = 'pending' | 'more_evidence' | 'approved' | 'applied' | 'apply_failed' | 'rejected' | 'withdrawn';
export interface Ev { kind: 'chat' | 'report' | 'suspect'; ref: string; snap: any; at: number }
export interface Sanc { type: SanType; minutes: number | null }
export interface Dec { at: number; by: number; byName: string; decision: 'approve' | 'reject' | 'modify' | 'more_evidence' | 'lift' | 'appeal_accept' | 'appeal_reject'; reason: string; before: Sanc | null; after: Sanc | null; status: CaseStatus }
export interface Case { id: string; no: string; target: number; targetName: string; requester: number; requesterName: string; requesterRole: string; category: string; desc: string; evidence: Ev[]; req: Sanc; status: CaseStatus; version: number; createdAt: number; updatedAt: number; origin: 'game' | 'report' | 'suspect'; dupOf?: string; related: string[]; decisions: Dec[]; pre: { at: number; by: number; byName: string; text: string }[]; conflict?: { by: number; at: number; note: string }; sanctionId?: string; appeal?: { at: number; text: string; status: 'open' | 'accepted' | 'rejected'; by?: number; reason?: string }; reportId?: number }
export interface Sanction { id: string; caseId: string; no: string; uid: number; type: SanType; startAt: number; until: number | null; status: 'active' | 'expired' | 'lifted' | 'apply_failed' | 'cancelled_appeal'; category: string; endedAt?: number }
type Err = { error: string };
export interface Appliers { warn(uid: number, info: { caseNo: string }): Promise<void>; mute(uid: number, until: number | null): Promise<void>; ban(uid: number, until: number | null, info: { reason: string; by: string; caseNo: string; category: string }): Promise<void>; unban(uid: number): Promise<void>; notify(uid: number, key: string, tpl: 'penaltyReq' | 'penaltyDecision' | 'sanction', text: string, ack?: boolean): Promise<void>; kick?(uid: number): void }
const pad = (n: number, w = 6) => String(n).padStart(w, '0');
const PERM_OF: Record<SanType, GPerm> = { warn: 'penalty.warn.request', mute: 'penalty.mute.request', ban: 'penalty.ban.request' };
const sameSan = (a: Sanc | null, b: Sanc | null) => !!a && !!b && a.type === b.type && a.minutes === b.minutes;

export class Cases {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private roles: Roles, private ap: Appliers, private now: () => number = Date.now, private audit?: (e: Record<string, any>) => Promise<void>) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private async au(path: string, actor: number, actorName: string, target: number | string, reason: string, before: any, after: any, status = 200, extra: Record<string, any> = {}) { await this.audit?.({ method: 'GAME', path, admin: actorName, actorUid: actor, target, reason, before, after, status, ...extra }).catch(() => undefined); }
  private name = async (uid: number) => (await this.store.byId(uid))?.username || String(uid);
  private validSan(s: any): s is Sanc { if (!s || !['warn', 'mute', 'ban'].includes(s.type)) return false; if (s.type === 'warn') return s.minutes === null || s.minutes === undefined; if (s.minutes === null) return s.type === 'ban'; return Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes <= MAX_CUSTOM_MIN; }
  /** Kanıt GERÇEK kayıttan sunucuda doğrulanır; serbest metin kanıt sayılmaz. */
  private async evidence(e: any): Promise<Ev | Err> {
    if (!e || typeof e.ref !== 'string') return { error: 'invalid_evidence' };
    if (e.kind === 'chat') { const m = (await this.store.kvGet(`chatarc:${e.ref}`)) as any; if (!m) return { error: 'evidence_not_found' }; return { kind: 'chat', ref: e.ref, snap: { channel: m.channel, uid: m.uid, name: m.name, body: m.body, ts: m.ts }, at: this.now() }; }
    if (e.kind === 'report') { const l = ((await this.store.kvGet('soc:reports')) as any[]) || []; const r = l.find((x) => String(x.id) === e.ref); if (!r) return { error: 'evidence_not_found' }; return { kind: 'report', ref: e.ref, snap: { target: r.target, kind: r.kind, category: r.category, reason: r.reason, ctx: r.ctx, at: r.at }, at: this.now() }; }
    if (e.kind === 'suspect') { const c = await this.store.kvGet(`risk:case:${e.ref}`); if (!c) return { error: 'evidence_not_found' }; return { kind: 'suspect', ref: e.ref, snap: c, at: this.now() }; }
    return { error: 'invalid_evidence' };
  }
  private async prior(uid: number) { const out: Sanction[] = []; for (const x of await this.store.kvList('sanc:')) { const s = x.value as Sanction; if (s.uid === uid) out.push(s); } return out.sort((a, b) => b.startAt - a.startAt || b.id.localeCompare(a.id)); }
  async open(actor: number, o: { target: number; category: string; description: string; req: Sanc; evidence: any[]; opId: string; origin?: 'game' | 'report' | 'suspect'; reportId?: number; conflict?: string }): Promise<{ ok: true; id: string; no: string; dup?: boolean; link?: string } | Err> {
    const role = await this.roles.roleOf(actor); if (!role) return { error: 'forbidden' }; if (!this.validSan(o.req)) return { error: 'invalid_sanction' };
    if (!(await this.roles.can(actor, PERM_OF[o.req.type]))) return { error: 'forbidden' };
    if (o.req.type === 'ban' && o.req.minutes === null && role !== 'founder' && !(await this.roles.can(actor, 'penalty.ban.request'))) return { error: 'forbidden' };
    if (!(o.category in CATS)) return { error: 'invalid_category' }; const desc = String(o.description || '').trim(); if (desc.length < 10) return { error: 'description_required' };
    if (!o.opId || typeof o.opId !== 'string' || o.opId.length > 64) return { error: 'invalid_op' }; if (!Array.isArray(o.evidence) || !o.evidence.length || o.evidence.length > 10) return { error: 'evidence_required' };
    if (o.target === actor) return { error: 'self' }; if (await this.roles.isFounder(o.target)) return { error: 'target_founder' }; const tu = await this.store.byId(o.target); if (!tu) return { error: 'not_found' }; if (tu.guest) return { error: 'target_guest' };
    const evs: Ev[] = []; for (const e of o.evidence) { const v = await this.evidence(e); if ('error' in v) return v; if (v.kind === 'chat' && v.snap.uid !== o.target && o.origin !== 'report') return { error: 'evidence_target_mismatch' }; evs.push(v); }
    return this.lock(async () => {
      const opk = `case:op:${actor}:${o.opId}`; const prev = (await this.store.kvGet(opk)) as string | undefined; if (prev) { const c0 = (await this.store.kvGet(`case:${prev}`)) as Case; return { ok: true as const, id: c0.id, no: c0.no, dup: true }; }
      const key = evs.map((e) => `${e.kind}:${e.ref}`).sort().join('|'); const ex = (((await this.store.kvList('case:')).map((x) => x.value as any).filter((c) => c && c.id && c.target === o.target)) as Case[]).find((c) => ['pending', 'more_evidence', 'approved', 'applied'].includes(c.status) && c.evidence.some((e) => key.split('|').includes(`${e.kind}:${e.ref}`)));
      const seq = (((await this.store.kvGet('case:seq')) as number | undefined) || 0) + 1; await this.store.kvPut('case:seq', seq); const id = `c${pad(seq)}`; const t = this.now();
      const c: Case = { id, no: `C-${pad(seq)}`, target: o.target, targetName: tu.username, requester: actor, requesterName: await this.name(actor), requesterRole: role, category: o.category, desc: desc.slice(0, 1500), evidence: evs, req: { type: o.req.type, minutes: o.req.type === 'warn' ? null : o.req.minutes ?? null }, status: 'pending', version: 1, createdAt: t, updatedAt: t, origin: o.origin || 'game', related: ex ? [ex.id] : [], decisions: [], pre: [], reportId: o.reportId };
      if (o.conflict) c.conflict = { by: actor, at: t, note: String(o.conflict).slice(0, 200) };
      if (ex) { c.dupOf = ex.id; ex.related = [...new Set([...(ex.related || []), id])]; await this.store.kvPut(`case:${ex.id}`, ex); }
      await this.store.kvPut(`case:${id}`, c); await this.store.kvPut(opk, id);
      await this.au('case.open', actor, c.requesterName, c.target, desc.slice(0, 200), { status: null }, { status: 'pending', req: c.req }, 200, { caseId: id });
      for (const f of await this.roles.founderIds()) await this.ap.notify(f, `case:new:${id}:${f}`, 'penaltyReq', `${c.no} · ${CATS[c.category][0]}`, true).catch(() => undefined);
      return { ok: true as const, id, no: c.no, link: ex?.id };
    });
  }
  async get(id: string): Promise<Case | null> { return ((await this.store.kvGet(`case:${id}`)) as Case | undefined) || null; }
  async allCases(): Promise<Case[]> { return (await this.store.kvList('case:')).map((x) => x.value as any).filter((c) => c && c.id && c.no).sort((a, b) => b.createdAt - a.createdAt); }
  async list(actor: number, f: { status?: string; target?: number; requester?: number; category?: string; type?: string; evidence?: boolean; q?: string; from?: number; to?: number; limit?: number } = {}): Promise<{ total: number; items: any[]; counts: Record<string, number> } | Err> {
    const fo = await this.roles.isFounder(actor); const role = await this.roles.roleOf(actor); if (!role) return { error: 'forbidden' };
    const canSee = fo || (await this.roles.can(actor, 'case.prereview'));
    let l = (await this.allCases()).filter((c) => canSee || c.requester === actor); const counts: Record<string, number> = {}; for (const c of l) counts[c.status] = (counts[c.status] || 0) + 1;
    l = l.filter((c) => (!f.status || c.status === f.status) && (!f.target || c.target === f.target) && (!f.requester || c.requester === f.requester) && (!f.category || c.category === f.category) && (!f.type || c.req.type === f.type) && (f.evidence === undefined || (c.evidence.length > 0) === f.evidence) && (!f.from || c.createdAt >= f.from) && (!f.to || c.createdAt <= f.to) && (!f.q || `${c.no} ${c.targetName} ${c.requesterName}`.toLowerCase().includes(f.q.toLowerCase())));
    return { total: l.length, counts, items: l.slice(0, Math.min(200, f.limit || 50)).map((c) => ({ id: c.id, no: c.no, target: c.target, targetName: c.targetName, requester: c.requester, requesterName: c.requesterName, requesterRole: c.requesterRole, category: c.category, req: c.req, status: c.status, createdAt: c.createdAt, updatedAt: c.updatedAt, evidence: c.evidence.length, related: c.related.length, appeal: c.appeal?.status })) };
  }
  async detail(actor: number, id: string): Promise<any | Err> {
    const c = await this.get(id); if (!c) return { error: 'not_found' }; const fo = await this.roles.isFounder(actor);
    if (!fo && !(c.requester === actor) && !(await this.roles.can(actor, 'case.prereview'))) return { error: 'forbidden' };
    const prior = await this.prior(c.target); const rq = (await this.allCases()).filter((x) => x.requester === c.requester && x.id !== c.id); const similar = (await this.allCases()).filter((x) => x.id !== c.id && x.category === c.category && x.decisions.some((d) => d.decision === 'approve' || d.decision === 'modify' || d.decision === 'reject')).slice(0, 5).map((x) => ({ no: x.no, status: x.status, req: x.req, final: x.decisions.at(-1)?.after || null }));
    await this.au('case.view', actor, await this.name(actor), c.target, '', null, null, 200, { caseId: id }); // kanıta erişim de denetlenir
    return { case: c, prior, requesterStats: { total: rq.length, approved: rq.filter((x) => ['applied', 'approved'].includes(x.status)).length, rejected: rq.filter((x) => x.status === 'rejected').length }, similar, canDecide: fo };
  }
  async addEvidence(actor: number, id: string, o: { evidence: any[]; note?: string }): Promise<{ ok: true } | Err> {
    const evs: Ev[] = []; for (const e of o.evidence || []) { const v = await this.evidence(e); if ('error' in v) return v; evs.push(v); } if (!evs.length && !(o.note || '').trim()) return { error: 'empty' };
    return this.lock(async () => { const c = await this.get(id); if (!c) return { error: 'not_found' }; if (c.requester !== actor && !(await this.roles.can(actor, 'case.prereview')) && !(await this.roles.isFounder(actor))) return { error: 'forbidden' }; if (!['pending', 'more_evidence'].includes(c.status)) return { error: 'closed' };
      const known = new Set(c.evidence.map((e) => `${e.kind}:${e.ref}`)); for (const e of evs) if (!known.has(`${e.kind}:${e.ref}`)) c.evidence.push(e); if (o.note?.trim()) c.pre.push({ at: this.now(), by: actor, byName: await this.name(actor), text: `[ek bilgi] ${o.note.trim().slice(0, 500)}` });
      const was = c.status; if (c.status === 'more_evidence') c.status = 'pending'; c.version++; c.updatedAt = this.now(); await this.store.kvPut(`case:${id}`, c); await this.au('case.evidence', actor, await this.name(actor), c.target, '', { status: was }, { status: c.status, n: c.evidence.length }, 200, { caseId: id }); return { ok: true as const }; });
  }
  async prereview(actor: number, id: string, text: string): Promise<{ ok: true } | Err> {
    if (!(await this.roles.can(actor, 'case.prereview'))) return { error: 'forbidden' }; const tx = String(text || '').trim(); if (tx.length < 3) return { error: 'comment_required' };
    return this.lock(async () => { const c = await this.get(id); if (!c) return { error: 'not_found' }; if (c.requester === actor) return { error: 'own_case' }; if (!['pending', 'more_evidence'].includes(c.status)) return { error: 'closed' }; c.pre.push({ at: this.now(), by: actor, byName: await this.name(actor), text: tx.slice(0, 500) }); c.version++; c.updatedAt = this.now(); await this.store.kvPut(`case:${id}`, c); await this.au('case.prereview', actor, await this.name(actor), c.target, tx.slice(0, 200), null, null, 200, { caseId: id }); return { ok: true as const }; });
  }
  async withdraw(actor: number, id: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.get(id); if (!c) return { error: 'not_found' }; if (c.requester !== actor) return { error: 'forbidden' }; if (!['pending', 'more_evidence'].includes(c.status)) return { error: 'closed' }; const was = c.status; c.status = 'withdrawn'; c.version++; c.updatedAt = this.now(); await this.store.kvPut(`case:${id}`, c); await this.au('case.withdraw', actor, c.requesterName, c.target, '', { status: was }, { status: 'withdrawn' }, 200, { caseId: id }); return { ok: true as const }; });
  }
  private until(s: Sanc, at: number) { return s.type === 'warn' ? null : s.minutes === null ? null : at + s.minutes * 60_000; }
  /** KURUCU KARARI. Karar anında yetki, hedef durumu ve talep sürümü yeniden doğrulanır; eşzamanlı kararlarda yalnız biri işlenir. */
  async decide(actor: number, id: string, o: { decision: 'approve' | 'reject' | 'modify' | 'more_evidence'; reason: string; version: number; modified?: Sanc; selfConfirm?: boolean }): Promise<{ ok: true; status: CaseStatus; sanctionId?: string; applyError?: string } | Err> {
    if (!(await this.roles.isFounder(actor))) return { error: 'forbidden' }; const reason = String(o.reason || '').trim(); if (reason.length < 3) return { error: 'reason_required' }; if (!['approve', 'reject', 'modify', 'more_evidence'].includes(o.decision)) return { error: 'invalid_decision' };
    return this.lock(async () => {
      const c = await this.get(id); if (!c) return { error: 'not_found' }; if (c.version !== o.version) return { error: 'stale_version' }; if (c.status !== 'pending') return { error: 'not_pending' };
      if (c.requester === actor && !o.selfConfirm) return { error: 'self_confirm_required' };
      const aname = await this.name(actor); const t = this.now(); const before: Sanc = c.req; let after: Sanc | null = before;
      if (o.decision === 'modify') { if (!this.validSan(o.modified) || sameSan(o.modified, before)) return { error: 'invalid_sanction' }; after = { type: o.modified.type, minutes: o.modified.type === 'warn' ? null : o.modified.minutes ?? null }; }
      if (o.decision === 'reject' || o.decision === 'more_evidence') { const st: CaseStatus = o.decision === 'reject' ? 'rejected' : 'more_evidence'; c.decisions.push({ at: t, by: actor, byName: aname, decision: o.decision, reason, before, after: null, status: st }); c.status = st; c.version++; c.updatedAt = t; await this.store.kvPut(`case:${id}`, c); await this.au(`case.${o.decision}`, actor, aname, c.target, reason, { status: 'pending', req: before }, { status: st }, 200, { caseId: id });
        await this.ap.notify(c.requester, `case:dec:${id}:${c.version}`, 'penaltyDecision', `${c.no} · ${st === 'rejected' ? 'reddedildi' : 'ek kanıt isteniyor'}`, true).catch(() => undefined); return { ok: true as const, status: st }; }
      // onay: hedef durumu yeniden doğrula
      const tu = await this.store.byId(c.target); if (!tu) return { error: 'target_missing' }; if (after.type === 'ban' && tu.banned) return { error: 'already_banned' };
      const sid = `s${pad(((await this.store.kvGet('sanc:seq')) as number | undefined || 0) + 1)}`; await this.store.kvPut('sanc:seq', Number(sid.slice(1)));
      const san: Sanction = { id: sid, caseId: c.id, no: c.no, uid: c.target, type: after.type, startAt: t /* uygulandığı sunucu zamanı */, until: this.until(after, t), status: 'active', category: c.category };
      let err = ''; try { if (after.type === 'warn') await this.ap.warn(c.target, { caseNo: c.no }); else if (after.type === 'mute') await this.ap.mute(c.target, san.until); else { await this.ap.ban(c.target, san.until, { reason: CATS[c.category][0], by: `${aname} (kurucu onayı)`, caseNo: c.no, category: c.category }); this.ap.kick?.(c.target); } } catch (e) { err = String((e as Error)?.message || e).slice(0, 120); }
      const st: CaseStatus = err ? 'apply_failed' : 'applied'; san.status = err ? 'apply_failed' : 'active'; await this.store.kvPut(`sanc:${sid}`, san); c.sanctionId = sid;
      c.decisions.push({ at: t, by: actor, byName: aname, decision: o.decision, reason, before, after, status: st }); c.status = st; c.req = before; c.version++; c.updatedAt = t; await this.store.kvPut(`case:${id}`, c);
      await this.au(`case.${o.decision}`, actor, aname, c.target, reason, { status: 'pending', ban: tu.banned, req: before }, err ? { status: 'apply_failed', error: err } : { status: 'applied', sanction: { type: after.type, minutes: after.minutes, until: san.until } }, err ? 500 : 200, { caseId: id });
      await this.ap.notify(c.requester, `case:dec:${id}:${c.version}`, 'penaltyDecision', `${c.no} · ${err ? 'uygulama hatası' : 'onaylandı'}`, true).catch(() => undefined);
      if (!err) await this.ap.notify(c.target, `case:sanc:${sid}`, 'sanction', `${CATS[c.category][0]} · ${c.no}${san.until ? '' : ''}`, true).catch(() => undefined);
      return err ? { ok: true as const, status: st, sanctionId: sid, applyError: err } : { ok: true as const, status: st, sanctionId: sid };
    });
  }
  async activeSanctions(uid: number) { const t = this.now(); return (await this.prior(uid)).filter((s) => s.status === 'active' && (s.until === null || s.until > t)); }
  async history(uid: number) { return this.prior(uid); }
  /** Süre dolumu: zamanlayıcı gecikse de çağrılan her kontrolde bitiş zamanına bakılır (cihaz saati/oyun tarihi etkilemez). */
  async expireDue(): Promise<number> { const t = this.now(); let n = 0; for (const x of await this.store.kvList('sanc:')) { const s = x.value as Sanction; if (!s || !s.id || s.status !== 'active' || s.until === null || s.until > t) continue; await this.lock(async () => { const c = (await this.store.kvGet(`sanc:${s.id}`)) as Sanction; if (c.status !== 'active') return; c.status = 'expired'; c.endedAt = t; await this.store.kvPut(`sanc:${s.id}`, c);
      if (s.type === 'ban') { const other = (await this.prior(s.uid)).some((y) => y.id !== s.id && y.type === 'ban' && y.status === 'active'); if (!other) await this.ap.unban(s.uid).catch(() => undefined); } await this.au('sanction.expire', 0, 'sistem', s.uid, 'süre doldu', { status: 'active' }, { status: 'expired' }, 200, { caseId: s.caseId }); await this.ap.notify(s.uid, `case:exp:${s.id}`, 'sanction', `${s.no} · süre doldu`, false).catch(() => undefined); n++; }); } return n; }
  /** Kurucu: erken kaldırma / süre-kapsam değişimi dahil manuel karar. Önceki karar silinmez; 'lifted' ile 'expired' ayrı durumlardır. */
  async lift(actor: number, uid: number, o: { reason: string; sanctionId?: string }): Promise<{ ok: true } | Err> {
    if (!(await this.roles.isFounder(actor))) return { error: 'forbidden' }; if (String(o.reason || '').trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const act = await this.activeSanctions(uid); const s = o.sanctionId ? act.find((x) => x.id === o.sanctionId) : act[0]; const tu = await this.store.byId(uid); if (!tu) return { error: 'not_found' }; const aname = await this.name(actor);
      if (!s) { if (!tu.banned) return { error: 'nothing_to_lift' }; await this.ap.unban(uid); await this.au('sanction.lift', actor, aname, uid, o.reason, { ban: true, legacy: true }, { ban: false }, 200); return { ok: true as const }; } // vaka kaydı olmayan eski yasak
      const c = (await this.get(s.caseId))!; s.status = 'lifted'; s.endedAt = this.now(); await this.store.kvPut(`sanc:${s.id}`, s); if (s.type === 'ban') await this.ap.unban(uid); if (s.type === 'mute') await this.ap.mute(uid, this.now());
      c.decisions.push({ at: this.now(), by: actor, byName: aname, decision: 'lift', reason: o.reason.trim(), before: { type: s.type, minutes: s.until ? Math.round((s.until - s.startAt) / 60000) : null }, after: null, status: c.status }); c.version++; c.updatedAt = this.now(); await this.store.kvPut(`case:${c.id}`, c);
      await this.au('sanction.lift', actor, aname, uid, o.reason, { sanction: { type: s.type, until: s.until, status: 'active' } }, { status: 'lifted' }, 200, { caseId: c.id }); await this.ap.notify(uid, `case:lift:${s.id}`, 'sanction', `${s.no} · kaldırıldı`, true).catch(() => undefined); return { ok: true as const }; });
  }
  /** İtiraz: yalnız cezalanan hesap, vaka başına bir kez. Sonucu kurucu verir. */
  async appeal(uid: number, id: string, text: string): Promise<{ ok: true } | Err> {
    const tx = String(text || '').trim(); if (tx.length < 10) return { error: 'text_required' };
    return this.lock(async () => { const c = await this.get(id); if (!c || c.target !== uid) return { error: 'not_found' }; if (!['applied'].includes(c.status) || !c.sanctionId) return { error: 'not_appealable' }; if (c.appeal) return { error: 'already_appealed' }; c.appeal = { at: this.now(), text: tx.slice(0, 1000), status: 'open' }; c.version++; c.updatedAt = this.now(); await this.store.kvPut(`case:${id}`, c); await this.au('case.appeal', uid, await this.name(uid), uid, tx.slice(0, 200), null, { appeal: 'open' }, 200, { caseId: id });
      for (const f of await this.roles.founderIds()) await this.ap.notify(f, `case:app:${id}:${f}`, 'penaltyReq', `${c.no} · itiraz`, true).catch(() => undefined); return { ok: true as const }; });
  }
  async resolveAppeal(actor: number, id: string, o: { accept: boolean; reason: string }): Promise<{ ok: true } | Err> {
    if (!(await this.roles.isFounder(actor))) return { error: 'forbidden' }; if (String(o.reason || '').trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const c = await this.get(id); if (!c || !c.appeal) return { error: 'not_found' }; if (c.appeal.status !== 'open') return { error: 'already_resolved' }; const s = (await this.store.kvGet(`sanc:${c.sanctionId}`)) as Sanction; const aname = await this.name(actor);
      if (o.accept) { if (s.status === 'active') { s.status = 'cancelled_appeal'; s.endedAt = this.now(); await this.store.kvPut(`sanc:${s.id}`, s); if (s.type === 'ban') await this.ap.unban(s.uid); if (s.type === 'mute') await this.ap.mute(s.uid, this.now()); } }
      c.appeal = { ...c.appeal, status: o.accept ? 'accepted' : 'rejected', by: actor, reason: o.reason.trim() }; c.decisions.push({ at: this.now(), by: actor, byName: aname, decision: o.accept ? 'appeal_accept' : 'appeal_reject', reason: o.reason.trim(), before: { type: s.type, minutes: null }, after: null, status: c.status }); c.version++; c.updatedAt = this.now(); await this.store.kvPut(`case:${id}`, c);
      await this.au('case.appeal.resolve', actor, aname, c.target, o.reason, { appeal: 'open', sanction: s.status }, { appeal: o.accept ? 'accepted' : 'rejected' }, 200, { caseId: id }); await this.ap.notify(c.target, `case:appres:${id}`, 'sanction', `${c.no} · itiraz ${o.accept ? 'kabul edildi' : 'reddedildi'}`, true).catch(() => undefined); return { ok: true as const }; });
  }
  /** Kullanıcıya gösterilebilir ceza özeti (hassas kanıt/şikayetçi YOK). */
  async userView(uid: number) { const a = await this.activeSanctions(uid); return a.map((s) => ({ caseNo: s.no, caseId: s.caseId, type: s.type, category: CATS[s.category]?.[0] || s.category, startAt: s.startAt, until: s.until, appealable: true })); }
  async stats() { const l = await this.allCases(); const sc = (await this.store.kvList('sanc:')).map((x) => x.value as Sanction).filter((s) => s && s.id); const day = this.now() - 86_400_000; return { pending: l.filter((c) => c.status === 'pending').length, moreEvidence: l.filter((c) => c.status === 'more_evidence').length, appliedToday: sc.filter((s) => s.startAt >= day && s.status !== 'apply_failed').length, applyFailed: sc.filter((s) => s.status === 'apply_failed').length, appealsOpen: l.filter((c) => c.appeal?.status === 'open').length, activeStaff: (await this.roles.members()).filter((m) => m.status === 'active').length }; }
  /** Yönetim performansı: talep onayı ile başarılı uygulama AYRI sayılır; oranlarda payda 0 ise null (— gösterilir). Yüksek ceza sayısı ödül/terfi sebebi değildir. */
  async performance(f: { from?: number; to?: number; staff?: number } = {}) {
    const all = (await this.allCases()).filter((c) => (!f.from || c.createdAt >= f.from) && (!f.to || c.createdAt <= f.to)); const sc = (await this.store.kvList('sanc:')).map((x) => x.value as Sanction).filter((s) => s && s.id); const by = new Map<number, Case[]>(); for (const c of all) { if (f.staff && c.requester !== f.staff) continue; by.set(c.requester, [...(by.get(c.requester) || []), c]); }
    const med = (a: number[]) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); const m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2); }; const rate = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
    const rows = []; for (const [uid, cs] of by) { const first = (c: Case) => c.decisions.find((d) => ['approve', 'modify', 'reject', 'more_evidence'].includes(d.decision)); const times = cs.map((c) => { const d = first(c); return d ? d.at - c.createdAt : null; }).filter((x): x is number => x !== null);
      const approved = cs.filter((c) => c.decisions.some((d) => d.decision === 'approve' || d.decision === 'modify')).length; const rejected = cs.filter((c) => c.status === 'rejected').length; const mine = sc.filter((s) => cs.some((c) => c.id === s.caseId));
      const applied = mine.filter((s) => s.status !== 'apply_failed').length, failed = mine.filter((s) => s.status === 'apply_failed').length;
      rows.push({ uid, name: cs[0].requesterName, role: cs[0].requesterRole, opened: new Set(cs.map((c) => c.id)).size, approved, rejected, moreEvidence: cs.filter((c) => c.status === 'more_evidence').length, withdrawn: cs.filter((c) => c.status === 'withdrawn').length, pending: cs.filter((c) => c.status === 'pending').length, applied, applyFailed: failed, expired: mine.filter((s) => s.status === 'expired').length, appealCancelled: mine.filter((s) => s.status === 'cancelled_appeal').length, lifted: mine.filter((s) => s.status === 'lifted').length, approvalRate: rate(approved, approved + rejected), applySuccessRate: rate(applied, applied + failed), avgReviewMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null, medianReviewMs: med(times) }); }
    return { tz: 'Europe/Istanbul (UTC saklanır)', from: f.from || null, to: f.to || null, rows: rows.sort((a, b) => b.opened - a.opened) };
  }
  roleLabel(r: string) { return (ROLE_META as any)[r]?.label || r; }
}
