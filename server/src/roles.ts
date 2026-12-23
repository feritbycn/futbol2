// V4.0.6 Aşama 1 — Oyun içi global yönetim rolleri (KURUCU/YÖNETİCİ/ADMİN/MOD/DESTEK). Tek otorite sunucu.
// Kurucu kimliği kullanıcı ADINA değil sabit hesap ID'sine bağlıdır (FOUNDER_USER_IDS ortam değişkeni veya yönetim konsolundan owner ataması); oyun arayüzünden atanamaz.
// Rol her istekte yeniden okunur → kaldırma/askıya alma anında etkilidir (oturum yenilemeye gerek yok). Rol hiçbir oyun avantajı vermez.
import type { Store } from './store';

export type GameRole = 'founder' | 'manager' | 'admin' | 'mod' | 'support';
export const ROLE_ORDER: GameRole[] = ['founder', 'manager', 'admin', 'mod', 'support'];
export const ROLE_META: Record<GameRole, { tr: string; en: string; label: string; color: string }> = {
  founder: { tr: 'Kurucu', en: 'Founder', label: 'KURUCU', color: '#FFD15C' }, manager: { tr: 'Yönetici', en: 'Manager', label: 'YÖNETİCİ', color: '#FF7272' },
  admin: { tr: 'Admin', en: 'Admin', label: 'ADMİN', color: '#C595FF' }, mod: { tr: 'Moderatör', en: 'Moderator', label: 'MOD' /* V4.3.212: rozet kısa yazılır */, color: '#60BFFF' }, support: { tr: 'Destek', en: 'Support', label: 'DESTEK', color: '#5DDC92' },
};
export const GPERMS = ['player.search', 'profile.inspect', 'chat.reports', 'penalty.warn.request', 'penalty.mute.request', 'penalty.ban.request', 'evidence.add', 'case.prereview', 'logs.read', 'stats.read', 'support.manage', 'case.decide', 'roles.manage', 'promo.manage'] as const;
export type GPerm = (typeof GPERMS)[number];
/** Varsayılan en az yetki şablonu. Kurucu şablonları düzenleyebilir; 'case.decide' ve 'roles.manage' yalnız kurucuda sabittir (devredilemez). */
export const DEFAULT_TPL: Record<Exclude<GameRole, 'founder'>, GPerm[]> = {
  support: ['player.search', 'support.manage', 'penalty.warn.request', 'evidence.add'],
  mod: ['player.search', 'profile.inspect', 'chat.reports', 'penalty.warn.request', 'penalty.mute.request', 'evidence.add'],
  admin: ['player.search', 'profile.inspect', 'chat.reports', 'penalty.warn.request', 'penalty.mute.request', 'penalty.ban.request', 'evidence.add', 'case.prereview', 'support.manage', 'logs.read'],
  manager: ['player.search', 'profile.inspect', 'chat.reports', 'penalty.warn.request', 'penalty.mute.request', 'penalty.ban.request', 'evidence.add', 'case.prereview', 'logs.read', 'stats.read', 'support.manage'],
};
export const FOUNDER_ONLY: GPerm[] = ['case.decide', 'roles.manage', 'promo.manage'];
interface RoleRec { uid: number; role: GameRole; since: number; by: number; byName: string; duty?: string; until?: number; suspended?: boolean; deny?: GPerm[]; last?: number }
export interface RoleHist { n: number; at: number; uid: number; action: 'assign' | 'change' | 'suspend' | 'resume' | 'remove' | 'edit' | 'expire'; by: number; byName: string; reason: string; before: Partial<RoleRec> | null; after: Partial<RoleRec> | null }
type Err = { error: string };
const snap = (r?: RoleRec | null) => (r ? { role: r.role, until: r.until, suspended: !!r.suspended, deny: r.deny || [], duty: r.duty } : null);

export interface RoleLook { color?: string; chatColor?: string; icon?: 'crown' | 'shield' | 'star' | 'bolt' | 'heart' }
export interface BadgeCfg { sizeSm: number; sizeLg: number; glow: 'off' | 'low' | 'normal' | 'high'; hidden: string[]; chatColors: boolean; glowOn: boolean; roles: Partial<Record<GameRole, RoleLook>>; updatedAt?: number; by?: string }
export const BADGE_DEF: BadgeCfg = { sizeSm: 22, sizeLg: 64, glow: 'normal', hidden: [], chatColors: true, glowOn: true, roles: {} };
export class Roles {
  private chain: Promise<unknown> = Promise.resolve();
  private founders = new Set<number>();
  constructor(private store: Store, private now: () => number = Date.now, founderIds: number[] = [], private audit?: (e: Record<string, any>) => Promise<void>, private notify?: (uid: number, key: string, role: string, text: string) => Promise<void>, private onChange?: (uid: number) => void) { founderIds.forEach((i) => this.founders.add(i)); }
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  /** Kurucu kimlikleri: ortam + konsolda owner'ın tanımladığı kalıcı kayıtlar. Oyun içi rol atama yolu bunları değiştiremez. */
  /** V4.0.7 Aşama 19: rozet görünüm ayarı (yalnız yönetici ayarı; istemci yazamaz). */
  async badgeCfg(): Promise<BadgeCfg> { const c = ((await this.store.kvGet('role:badgecfg')) as Partial<BadgeCfg> | undefined) || {}; return { ...BADGE_DEF, ...c, hidden: Array.isArray(c.hidden) ? c.hidden : [], roles: { ...(c.roles || {}) } }; }
  async setBadgeCfg(p: Partial<BadgeCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: BadgeCfg } | Err> {
    if (!p.reason || String(p.reason).trim().length < 3) return { error: 'reason_required' }; const b = await this.badgeCfg(); const n: BadgeCfg = { ...b };
    if (p.sizeSm !== undefined) { if (!Number.isInteger(p.sizeSm) || p.sizeSm < 14 || p.sizeSm > 32) return { error: 'bad_size_sm' }; n.sizeSm = p.sizeSm; }
    if (p.sizeLg !== undefined) { if (!Number.isInteger(p.sizeLg) || p.sizeLg < 40 || p.sizeLg > 96) return { error: 'bad_size_lg' }; n.sizeLg = p.sizeLg; }
    if (p.glow !== undefined) { if (!['off', 'low', 'normal', 'high'].includes(p.glow)) return { error: 'bad_glow' }; n.glow = p.glow; }
    if (p.hidden !== undefined) { if (!Array.isArray(p.hidden) || p.hidden.some((x) => !['manager', 'admin', 'mod', 'support'].includes(x))) return { error: 'bad_hidden' }; n.hidden = [...new Set(p.hidden)]; }
    for (const k of ['chatColors', 'glowOn'] as const) if (p[k] !== undefined) { if (typeof p[k] !== 'boolean') return { error: `bad_${k}` }; n[k] = p[k] as boolean; }
    if (p.roles !== undefined) { const hex = /^#[0-9a-fA-F]{6}$/; const nr: BadgeCfg['roles'] = {}; for (const [r, v] of Object.entries(p.roles || {})) { if (!(r in ROLE_META) || !v || typeof v !== 'object') return { error: 'bad_roles' }; const lk = v as RoleLook; if ((lk.color && !hex.test(lk.color)) || (lk.chatColor && !hex.test(lk.chatColor)) || (lk.icon && !['crown', 'shield', 'star', 'bolt', 'heart'].includes(lk.icon))) return { error: 'bad_roles' }; nr[r as GameRole] = { ...(lk.color ? { color: lk.color } : {}), ...(lk.chatColor ? { chatColor: lk.chatColor } : {}), ...(lk.icon ? { icon: lk.icon } : {}) }; } n.roles = nr; }
    n.updatedAt = this.now(); n.by = by; await this.store.kvPut('role:badgecfg', n);
    await this.audit?.({ method: 'GAME', path: 'role.badge.cfg', admin: by, actorUi: by, before: b, after: n, reason: String(p.reason).trim().slice(0, 300) } as any); return { ok: true, cfg: n };
  }
  async founderIds(): Promise<number[]> { const k = ((await this.store.kvGet('role:founders')) as number[] | undefined) || []; return [...new Set([...this.founders, ...k])]; }
  async isFounder(uid: number) { return (await this.founderIds()).includes(uid); }
  async setFounder(uid: number, on: boolean, byConsole: string, reason: string): Promise<{ ok: true } | Err> {
    if (!(await this.store.byId(uid))) return { error: 'not_found' }; if (String(reason || '').trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const l = (((await this.store.kvGet('role:founders')) as number[] | undefined) || []).filter((x) => x !== uid); if (on) l.push(uid); if (!on && this.founders.has(uid)) return { error: 'env_founder' }; if (!on && !l.length && !this.founders.size) return { error: 'last_founder' }; await this.store.kvPut('role:founders', l); await this.hist({ uid, action: on ? 'assign' : 'remove', by: 0, byName: `console:${byConsole}`, reason, before: null, after: on ? { role: 'founder' } : null }); this.onChange?.(uid); return { ok: true as const }; });
  }
  private async rec(uid: number): Promise<RoleRec | null> {
    const r = (await this.store.kvGet(`role:u:${uid}`)) as RoleRec | undefined; if (!r) return null;
    if (r.until && r.until <= this.now()) { await this.store.kvDel(`role:u:${uid}`); await this.hist({ uid, action: 'expire', by: 0, byName: 'sistem', reason: 'görev süresi doldu', before: snap(r), after: null }); return null; }
    return r;
  }
  /** Etkin rol (askıdaki/süresi dolan → null). */
  async roleOf(uid: number): Promise<GameRole | null> { if (await this.isFounder(uid)) return 'founder'; const r = await this.rec(uid); return r && !r.suspended ? r.role : null; }
  async tpl(): Promise<Record<string, GPerm[]>> { const o = ((await this.store.kvGet('role:tpl')) as Record<string, GPerm[]> | undefined) || {}; return { ...DEFAULT_TPL, ...o }; }
  async permsOf(uid: number): Promise<GPerm[]> {
    const role = await this.roleOf(uid); if (!role) return []; if (role === 'founder') return [...GPERMS];
    const r = await this.rec(uid); const t = (await this.tpl())[role] || []; return t.filter((p) => !FOUNDER_ONLY.includes(p) && !(r?.deny || []).includes(p));
  }
  async can(uid: number, perm: GPerm) { return (await this.permsOf(uid)).includes(perm); }
  /** V4.3.15: tam yönetim ekibi listesi yalnız sistem sahibi (kurucu) veya kurucunun özel izin verdiği hesaplar içindir. */
  async canViewTeam(uid: number): Promise<boolean> { if (await this.isFounder(uid)) return true; return !!(await this.store.kvGet(`role:teamview:${uid}`)); }
  async setTeamView(actor: number, target: number, on: boolean, o: { reason: string; confirm: boolean }): Promise<{ ok: true } | { error: string }> {
    if (!(await this.isFounder(actor))) return { error: 'forbidden' }; if (!o.confirm || !o.reason || o.reason.trim().length < 3) return { error: 'invalid' }; if (!(await this.store.byId(target))) return { error: 'not_found' };
    if (on) await this.store.kvPut(`role:teamview:${target}`, { at: this.now(), by: actor, reason: o.reason.trim().slice(0, 300) }); else await this.store.kvDel(`role:teamview:${target}`);
    await this.audit?.({ method: 'GAME', path: on ? 'role.teamview.grant' : 'role.teamview.revoke', actorUid: actor, target, reason: o.reason.trim().slice(0, 300), status: 200 }).catch(() => undefined); return { ok: true };
  }
  async teamViewers(): Promise<{ id: number; username: string; at: number }[]> { const out: any[] = []; for (const x of await this.store.kvList('role:teamview:')) { const id = Number(String(x.key).split(':').pop()); const u = await this.store.byId(id); out.push({ id, username: u?.username || '?', at: (x.value as any)?.at || 0 }); } return out; }
  async me(uid: number) { const role = await this.roleOf(uid); const tg = role ? await this.tagOf(uid) : null; return { teamView: await this.canViewTeam(uid), role, label: role ? ROLE_META[role].label : null, color: tg?.color || null, chatColor: tg?.chatColor || null, icon: tg?.icon || null, perms: role ? await this.permsOf(uid) : [], founder: role === 'founder' }; }
  /** Sunucu üretimli etiket (kullanıcı adı/TAG/profil metni ile taklit edilemez). */
  async tagOf(uid: number): Promise<{ role: GameRole; label: string; color: string; chatColor: string; icon?: string } | null> { const r = await this.roleOf(uid); if (!r) return null; const lk = (await this.badgeCfg()).roles[r] || {}; const color = lk.color || ROLE_META[r].color; return { role: r, label: ROLE_META[r].label, color, chatColor: lk.chatColor || color, icon: lk.icon || (r === 'founder' ? 'crown' : 'shield') }; }
  async tagsOf(uids: number[]): Promise<Record<number, { role: GameRole; label: string; color: string; chatColor: string; icon?: string }>> { const o: Record<number, any> = {}; for (const u of [...new Set(uids)].slice(0, 500)) { const t = await this.tagOf(u); if (t) o[u] = t; } return o; }
  /** Halka açık yetkili listesi: yalnız aktif kullanıcı adı, rol ve görev tanımı. */
  async publicTeam() { const out: any[] = []; for (const f of await this.founderIds()) { const u = await this.store.byId(f); if (u && !u.banned) out.push({ id: f, username: u.username, role: 'founder', label: ROLE_META.founder.label, color: ROLE_META.founder.color }); }
    for (const x of await this.store.kvList('role:u:')) { const uid = Number(String(x.key).split(':').pop()); const r = await this.rec(uid); if (!r || r.suspended || out.some((o) => o.id === uid)) continue; const u = await this.store.byId(uid); if (u && !u.banned) out.push({ id: uid, username: u.username, role: r.role, label: ROLE_META[r.role].label, color: ROLE_META[r.role].color, duty: r.duty }); }
    return out.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.username.localeCompare(b.username)); }
  private async hist(h: Omit<RoleHist, 'n' | 'at'>) { const hd = ((await this.store.kvGet('role:histhead')) as number | undefined) || 0; const n = hd + 1; const rec: RoleHist = { n, at: this.now(), ...h }; await this.store.kvPut(`role:hist:${String(n).padStart(9, '0')}`, rec); await this.store.kvPut('role:histhead', n); await this.audit?.({ method: 'GAME', path: `role.${h.action}`, admin: h.byName, actorUid: h.by, target: h.uid, reason: h.reason, before: h.before, after: h.after, status: 200 }).catch(() => undefined); }
  async history(uid?: number, limit = 100) { const hd = ((await this.store.kvGet('role:histhead')) as number | undefined) || 0; const out: RoleHist[] = []; for (let n = hd; n >= 1 && out.length < limit; n--) { const h = (await this.store.kvGet(`role:hist:${String(n).padStart(9, '0')}`)) as RoleHist | undefined; if (h && (uid === undefined || h.uid === uid)) out.push(h); } return out; }
  /** Üye listesi (kurucu): rol sahipleri; arama kullanıcı adı veya ID ile. */
  async members() { const out: any[] = []; for (const f of await this.founderIds()) { const u = await this.store.byId(f); out.push({ id: f, username: u?.username || '?', role: 'founder', since: 0, status: 'active', fixed: true }); }
    for (const x of await this.store.kvList('role:u:')) { const uid = Number(String(x.key).split(':').pop()); const r = await this.rec(uid); if (!r) continue; const u = await this.store.byId(uid); out.push({ id: uid, username: u?.username || '?', role: r.role, since: r.since, by: r.byName, duty: r.duty, until: r.until, status: r.suspended ? 'suspended' : 'active', deny: r.deny || [] }); } return out; }
  async search(q: string) { const t = String(q || '').trim(); if (!t) return []; const out: any[] = []; const idn = /^\d+$/.test(t) ? Number(t) : 0; if (idn) { const u = await this.store.byId(idn); if (u) out.push(u); } const n = await this.store.byName(t); if (n && !out.some((o) => o.id === n.id)) out.push(n); const lo = t.toLowerCase(); if (out.length < 10) for (const u of (await this.store.listUsers()).filter((x) => x.username.toLowerCase().includes(lo)).slice(0, 10)) if (!out.some((o) => o.id === u.id)) out.push(u);
    const res: any[] = []; for (const u of out.slice(0, 10)) { const r = await this.rec(u.id); res.push({ id: u.id, username: u.username, guest: u.guest, banned: u.banned, role: (await this.roleOf(u.id)) || null, since: r?.since, by: r?.byName, status: r ? (r.suspended ? 'suspended' : 'active') : (await this.isFounder(u.id)) ? 'active' : null }); } return res; }
  /** Yönetim konsolu sahibi (admins.manage) kurucu hesap tanımlı değilken de rol verebilir/alabilir; işlem 'Konsol sahibi' adıyla geçmişe yazılır. Oyun içi kurucu rolü bu yolla VERİLMEZ. */
  static readonly CONSOLE_ACTOR = -1;
  private async who(actor: number) { return actor === Roles.CONSOLE_ACTOR ? 'Konsol sahibi' : (await this.store.byId(actor))?.username || String(actor); }
  private async guard(actor: number, reason: string, confirm: boolean): Promise<Err | null> { if (actor !== Roles.CONSOLE_ACTOR && !(await this.isFounder(actor))) return { error: 'forbidden' }; if (String(reason || '').trim().length < 3) return { error: 'reason_required' }; if (!confirm) return { error: 'confirm_required' }; return null; }
  async assign(actor: number, target: number, role: GameRole, o: { reason: string; confirm: boolean; duty?: string; until?: number; silent?: boolean }): Promise<{ ok: true } | Err> {
    const g = await this.guard(actor, o.reason, o.confirm); if (g) return g; if (!(role in ROLE_META) || role === 'founder') return { error: 'invalid_role' }; if (target === actor) return { error: 'self' };
    if (await this.isFounder(target)) return { error: 'target_founder' }; const u = await this.store.byId(target); if (!u) return { error: 'not_found' }; if (u.guest) return { error: 'guest' }; if (u.banned) return { error: 'banned' };
    if (o.until !== undefined && !(o.until > this.now())) return { error: 'invalid_until' };
    return this.lock(async () => { const b = await this.rec(target); const rec: RoleRec = { uid: target, role, since: b && b.role === role ? b.since : this.now(), by: actor, byName: await this.who(actor), duty: o.duty ? String(o.duty).slice(0, 60) : b?.duty, until: o.until, deny: b?.deny };
      await this.store.kvPut(`role:u:${target}`, rec); await this.hist({ uid: target, action: b ? 'change' : 'assign', by: actor, byName: rec.byName, reason: o.reason.trim().slice(0, 300), before: snap(b), after: snap(rec) }); this.onChange?.(target); if (!o.silent) await this.notify?.(target, `role:${target}:${this.now()}`, role, ROLE_META[role].tr); return { ok: true as const }; });
  }
  async remove(actor: number, target: number, o: { reason: string; confirm: boolean }): Promise<{ ok: true } | Err> {
    const g = await this.guard(actor, o.reason, o.confirm); if (g) return g; if (await this.isFounder(target)) return { error: 'target_founder' };
    return this.lock(async () => { const b = await this.rec(target); if (!b) return { error: 'no_role' }; await this.store.kvDel(`role:u:${target}`); await this.hist({ uid: target, action: 'remove', by: actor, byName: await this.who(actor), reason: o.reason.trim().slice(0, 300), before: snap(b), after: null }); this.onChange?.(target); await this.notify?.(target, `role:${target}:${this.now()}`, 'none', 'Görevin sona erdi'); return { ok: true as const }; });
  }
  async suspend(actor: number, target: number, on: boolean, o: { reason: string; confirm: boolean }): Promise<{ ok: true } | Err> {
    const g = await this.guard(actor, o.reason, o.confirm); if (g) return g; if (await this.isFounder(target)) return { error: 'target_founder' };
    return this.lock(async () => { const b = await this.rec(target); if (!b) return { error: 'no_role' }; const a = { ...b, suspended: on }; await this.store.kvPut(`role:u:${target}`, a); await this.hist({ uid: target, action: on ? 'suspend' : 'resume', by: actor, byName: await this.who(actor), reason: o.reason.trim().slice(0, 300), before: snap(b), after: snap(a) }); this.onChange?.(target); await this.notify?.(target, `role:${target}:${this.now()}`, on ? 'suspended' : b.role, on ? 'Görevin geçici askıya alındı' : 'Görevin yeniden etkinleştirildi'); return { ok: true as const }; });
  }
  /** Kişiye özel kısıt (deny listesi) ve görev tanımı. Kurucuya özel izinler kısıt listesinde anlamsızdır. */
  async editMember(actor: number, target: number, o: { reason: string; confirm: boolean; deny?: GPerm[]; duty?: string }): Promise<{ ok: true } | Err> {
    const g = await this.guard(actor, o.reason, o.confirm); if (g) return g; if (o.deny && !o.deny.every((p) => (GPERMS as readonly string[]).includes(p))) return { error: 'invalid_perm' };
    return this.lock(async () => { const b = await this.rec(target); if (!b) return { error: 'no_role' }; const a = { ...b, deny: o.deny ?? b.deny, duty: o.duty !== undefined ? String(o.duty).slice(0, 60) : b.duty }; await this.store.kvPut(`role:u:${target}`, a); await this.hist({ uid: target, action: 'edit', by: actor, byName: await this.who(actor), reason: o.reason.trim().slice(0, 300), before: snap(b), after: snap(a) }); this.onChange?.(target); return { ok: true as const }; });
  }
  async setTemplates(actor: number, role: Exclude<GameRole, 'founder'>, perms: GPerm[], o: { reason: string; confirm: boolean }): Promise<{ ok: true } | Err> {
    const g = await this.guard(actor, o.reason, o.confirm); if (g) return g; if (!(role in DEFAULT_TPL)) return { error: 'invalid_role' }; if (!perms.every((p) => (GPERMS as readonly string[]).includes(p))) return { error: 'invalid_perm' }; if (perms.some((p) => FOUNDER_ONLY.includes(p))) return { error: 'founder_only_perm' };
    return this.lock(async () => { const t = ((await this.store.kvGet('role:tpl')) as Record<string, GPerm[]> | undefined) || {}; const before = (await this.tpl())[role]; t[role] = [...new Set(perms)]; await this.store.kvPut('role:tpl', t); await this.audit?.({ method: 'GAME', path: 'role.template', admin: String(actor), actorUid: actor, target: role, reason: o.reason, before: { perms: before }, after: { perms: t[role] }, status: 200 }).catch(() => undefined); for (const m of await this.members()) this.onChange?.(m.id); return { ok: true as const }; });
  }
}
