import { normPid } from './publicId';
import { screen as screenMsg } from './chatSafety';
// 38/64 arkadaşlar ve mesajlar: istek/kabul/red/engel, yalnız iki alıcılı DM, klan duyurusu (yalnız GÜNCEL üyeler), davet, şikayet + moderasyon, son aktif (gizlilik), ezeli rakip/dostluk/rövanş, haftalık rapor.
// Sunucu otoriterdir: yetkisiz alıcıya mesaj gitmez, klan üyeliği bitince klan duyurularına erişim kapanır. Hiçbir ödül/ekonomi etkisi yoktur.
import * as S from '@fi/shared';
import type { Store } from './store';
import { DEFAULT_CATS, LEGACY_CATS, STATE_TR, isFinal, groupOf, ticketOf, idOfTicket, aiPrecheck, USER_MSG, DECISIONS, SERIOUS, type RepCat, type CState, type Decision } from './complaints';
import type { ClanService } from './clan';

export type Err = { error: string };
export interface Friend { id: number; since: number }
export interface Privacy { lastSeen: 'all' | 'friends' | 'nobody'; showOnline: boolean; dm: 'friends' | 'nobody' }
export interface SocUser { friends: Friend[]; reqIn: { from: number; at: number }[]; reqOut: { to: number; at: number }[]; rivals: number[]; privacy: Privacy; seen: number }
export interface DmMsg { id: number; from: number; body: string; at: number }
export interface Challenge { id: string; from: number; to: number; kind: 'friendly' | 'rematch'; at: number; status: 'open' | 'played' | 'declined' | 'cancelled' | 'expired'; score?: [number, number]; /** V4.3.260: Online Arena canlı dostluk maçı daveti */ live?: boolean; match?: string }
export interface H2H { a: number; b: number; aw: number; bw: number; d: number; log: { id: string; at: number; kind: string; score: [number, number]; home: number }[] }
export const FRIEND_MAX = 50, PENDING_MAX = 20, DM_MAX = 300, DM_KEEP = 200, RIVAL_MAX = 3, TOUCH_MS = 60_000, ONLINE_MS = 120_000, MUTE_MS = 24 * 3600_000;
const wkKey = (t: number) => S.weekKey(t);
const pair = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
export const newSoc = (): SocUser => ({ friends: [], reqIn: [], reqOut: [], rivals: [], privacy: { lastSeen: 'friends', showOnline: true, dm: 'friends' }, seen: 0 });

export const REPORT_CATS = ['cheat', 'suspicious_money', 'transfer', 'abuse', 'bad_name_image', 'other'];
export const REPORT_DAILY = 10; const SHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp']; const SHOT_MAX = 300_000;
/** Ekran görüntüsü: tür beyaz listesi, boyut sınırı, taban-64 + sihirli bayt doğrulaması. */
export function checkShot(s: { type: string; size: number; data: string }) {
  if (!s || !SHOT_TYPES.includes(s.type) || !(s.size > 0 && s.size <= SHOT_MAX) || typeof s.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(s.data) || s.data.length > SHOT_MAX * 1.4) return undefined;
  const h = Buffer.from(s.data.slice(0, 16), 'base64'); const ok = (s.type === 'image/png' && h[0] === 0x89 && h[1] === 0x50) || (s.type === 'image/jpeg' && h[0] === 0xff && h[1] === 0xd8) || (s.type === 'image/webp' && h.slice(0, 4).toString() === 'RIFF'); return ok ? { type: s.type, size: s.size, data: s.data } : undefined;
}
export const CHAT_REPORT_CATS = ['abuse', 'inappropriate', 'spam', 'ads', 'personal_info', 'harass', 'fraud', 'impersonation', 'other'];
export const CHAT_REPORT_TR: Record<string, string> = { abuse: 'Küfür ve hakaret', inappropriate: 'Argo ve uygunsuz ifadeler', spam: 'Spam', ads: 'Reklam ve izinsiz bağlantı paylaşımı', personal_info: 'Telefon numarası veya kişisel bilgi paylaşımı', harass: 'Tehdit ve taciz', fraud: 'Dolandırıcılık', impersonation: 'Yetkili taklidi', other: 'Diğer' };
export interface TeamCr { colors: [string, string]; emblem: any; logo?: string }
/** Takım logosu (tek kaynak): oyuncunun seçtiği logo + renk/amblem. Takım adı kaydı alınamamış hesaplarda bile cihazın gönderdiği logo kaydı kullanılır. */
export async function crestOf(store: Store, id: number): Promise<TeamCr | null> {
  if (!(id > 0)) return null; const c = await store.clubOf(id).catch(() => undefined); const k = (await store.kvGet(`crest:${id}`).catch(() => undefined)) as TeamCr | undefined; const av = (await store.kvGet(`avatar:${id}`).catch(() => undefined)) as string | undefined;
  const logo = k ? k.logo : typeof av === 'string' && av.startsWith('L:') ? av.slice(2) : undefined; const b = k || c; if (!b && !logo) return null; return { colors: b?.colors || ['#294a9a', '#f2c14e'], emblem: b?.emblem || { shape: 0, icon: 0, pattern: 0 }, ...(logo && S.isTeamLogoId(logo) ? { logo } : {}) };
}
export class SocialService {
  private chain: Promise<unknown> = Promise.resolve(); private touched = new Map<number, number>();
  /** Şikâyet sonuçlandığında şikâyet edene bildirim (push + uygulama içi kutu). */
  onResult?: (uid: number, key: string, text: string) => Promise<void> | void;
  pids?: { of(uid: number): Promise<string | undefined>; ensure(uid: number): Promise<string>; byCode(c: string): Promise<number | undefined> }; names?: { name(uid: number, fb?: string): Promise<string> };
  constructor(private store: Store, private clans: ClanService, private now: () => number = Date.now, private emit: (uids: number[], ev: string, p: any) => void = () => undefined, private simulate?: (a: number, b: number, seed: string) => Promise<{ score: [number, number] } | null>) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  private soc = async (uid: number): Promise<SocUser> => { const v = (await this.store.kvGet(`soc:${uid}`)) as SocUser | undefined; return { ...newSoc(), ...(v || {}), privacy: { ...newSoc().privacy, ...(v?.privacy || {}) } }; };
  private put = (uid: number, v: SocUser) => this.store.kvPut(`soc:${uid}`, v);
  private blocks = async (uid: number): Promise<number[]> => ((await this.store.kvGet(`blocks:${uid}`)) as number[]) || []; // klan sohbetiyle aynı engel listesi
  private blockedEither = async (a: number, b: number) => (await this.blocks(a)).includes(b) || (await this.blocks(b)).includes(a);
  private isMuted = async (uid: number) => (((await this.store.kvGet(`soc:mute:${uid}`)) as number | undefined) || 0) > this.now();
  private bump = async (uid: number, k: string, n = 1) => { const key = `soc:wk:${uid}:${wkKey(this.now())}`; await this.store.kvUpdate(key, (c: any) => { const o = c || {}; o[k] = (o[k] || 0) + n; return o; }); };

  /** Gerçek oturum etkinliği: auth ara katmanı çağırır (dakikada en fazla bir yazım). */
  /** V4.3.262: ön plandaki ekran bilgisi (yönetim canlı takibi) */ onPing?: (uid: number, body: any) => void;
  async touch(uid: number) { const t = this.now(); if (t - (this.touched.get(uid) || 0) < TOUCH_MS) return; this.touched.set(uid, t); const u = await this.soc(uid); u.seen = t; await this.put(uid, u); }
  async setPrivacy(uid: number, p: Partial<Privacy>) { return this.lock(async () => { const u = await this.soc(uid); if (p.lastSeen && ['all', 'friends', 'nobody'].includes(p.lastSeen)) u.privacy.lastSeen = p.lastSeen; if (typeof p.showOnline === 'boolean') u.privacy.showOnline = p.showOnline; if (p.dm && ['friends', 'nobody'].includes(p.dm)) u.privacy.dm = p.dm; await this.put(uid, u); return { ok: true as const, privacy: u.privacy }; }); }
  /** Görüntüleyenin göreceği durum: online | {minutes} | hidden. Gizlilik ve arkadaşlığa göre. */
  private presenceOf(viewer: number, target: number, tu: SocUser, friends: boolean): { state: 'online' | 'recent' | 'hidden' | 'offline'; minutes?: number } {
    if (viewer !== target) { const p = tu.privacy.lastSeen; if (p === 'nobody' || (p === 'friends' && !friends)) return { state: 'hidden' }; }
    if (!tu.seen) return { state: 'offline' }; const d = this.now() - tu.seen; if (d < ONLINE_MS && (viewer === target || tu.privacy.showOnline)) return { state: 'online' }; return { state: 'recent', minutes: Math.max(1, Math.round(d / 60_000)) };
  }
  /** Arkadaş kimlikleri (sıralama "Arkadaşlar" filtresi için). */
  async friendIds(uid: number): Promise<number[]> { return (await this.soc(uid)).friends.map((f) => f.id); }
  /** Sohbet/DM satırlarında gösterilen takım logosu (renk+amblem); yoksa null. */
  /** Menajer seviyesi (sunucu profil kaydından); yoksa gösterilmez. */
  async lvlOf(id: number): Promise<number | undefined> { const p = (await this.store.kvGet(`prof:${id}`)) as any; const n = Number(p?.level ?? p?.managerLevel); return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined; }
  async crOf(id: number): Promise<TeamCr | null> { return crestOf(this.store, id); }
  /** Arkadaş/DM satırlarında klan TAG'i (güncel üyelik). */
  async clanTag(id: number): Promise<{ id: number; tag: string } | null> { const c = await this.clans.clanOf(id).catch(() => undefined); return c ? { id: c.id, tag: c.tag } : null; }
  async list(uid: number) {
    const me = await this.soc(uid); const bl = await this.blocks(uid); const out: any[] = [];
    for (const f of me.friends) { const u = await this.store.byId(f.id); if (!u || u.banned) continue; const tu = await this.soc(f.id); out.push({ id: f.id, name: this.names ? await this.names.name(f.id, u.username) : u.username, pid: await this.pids?.of(f.id), lvl: await this.lvlOf(f.id), cr: await this.crOf(f.id), clan: await this.clanTag(f.id), since: f.since, rival: me.rivals.includes(f.id), presence: this.presenceOf(uid, f.id, tu, true), unread: await this.unread(uid, f.id) }); }
    const nm = async (id: number) => { const u = await this.store.byId(id); return u ? (this.names ? await this.names.name(id, u.username) : u.username) : '?'; };
    return { friends: out, requests: await Promise.all(me.reqIn.map(async (r) => ({ from: r.from, name: await nm(r.from), at: r.at }))), sent: await Promise.all(me.reqOut.map(async (r) => ({ to: r.to, name: await nm(r.to), at: r.at }))), blocked: bl, privacy: me.privacy };
  }
  /** Arkadaş isteği: kullanıcı adı ile. Karşı taraf zaten istek göndermişse otomatik kabul. */
  /** V4.0.6: güvenli oyuncu arama (ad parçası veya sayısal ID); yalnız herkese açık alanlar; engelli/yasaklı/misafir/kendisi hariç; sayfalı. */
  async find(viewer: number, q: string, page = 0): Promise<{ items: { id: number; name: string; rel: 'none' | 'friend' | 'sent' | 'incoming' }[]; more: boolean } | Err> {
    const t = String(q || '').trim().slice(0, 30); const pq = /^FI-?\d{8}$/i.test(t) ? t : ''; const idn = /^\d{1,9}$/.test(t) ? Number(t) : 0; if (t.length < 2 && !idn) return { error: 'query_short' }; const lo = t.toLocaleLowerCase('tr-TR');
    const all = (await this.store.listUsers()).filter((u) => u.id !== viewer && !u.banned); const dn = new Map<number, string>(); for (const u of all) dn.set(u.id, this.names ? await this.names.name(u.id, u.username) : u.username);
    const pidU = pq && this.pids ? await this.pids.byCode(pq) : undefined; const low = (x: string) => x.toLocaleLowerCase('tr-TR');
    const hit = all.filter((u) => u.id === pidU || u.id === idn || low(dn.get(u.id) || '').includes(lo) || low(u.username).includes(lo)); const ex = idn ? await this.store.byId(idn) : undefined; if (ex && ex.id !== viewer && !ex.banned && !ex.guest && !hit.some((h) => h.id === ex.id)) { hit.unshift(ex); dn.set(ex.id, this.names ? await this.names.name(ex.id, ex.username) : ex.username); }
    const nm = (u: { id: number; username: string }) => low(dn.get(u.id) || u.username);
    hit.sort((a, b) => Number(b.id === pidU) - Number(a.id === pidU) || Number(b.id === idn) - Number(a.id === idn) || Number(nm(b) === lo) - Number(nm(a) === lo) || Number(nm(b).startsWith(lo)) - Number(nm(a).startsWith(lo)) || nm(a).localeCompare(nm(b), 'tr'));
    const me = await this.soc(viewer); const pg = Math.max(0, Math.min(50, Math.floor(page))); const out: { id: number; name: string; pid?: string; lvl?: number; club?: { colors: [string, string]; emblem: any; short: string }; rel: 'none' | 'friend' | 'sent' | 'incoming' }[] = [];
    for (const u of hit.slice(pg * 10, pg * 10 + 25)) { if (out.length >= 10) break; if (await this.blockedEither(viewer, u.id)) continue; const cb = await crestOf(this.store, u.id); out.push({ id: u.id, name: dn.get(u.id) || u.username, pid: await this.pids?.of(u.id), lvl: await this.lvlOf(u.id), club: cb ? { ...cb, short: "" } : undefined, rel: me.friends.some((f) => f.id === u.id) ? 'friend' : me.reqOut.some((r) => r.to === u.id) ? 'sent' : me.reqIn.some((r) => r.from === u.id) ? 'incoming' : 'none' }); }
    return { items: out, more: hit.length > pg * 10 + 10 };
  }
  async request(uid: number, name: string, id?: number): Promise<{ ok: true; status: 'sent' | 'friends' } | Err> {
    return this.lock(async () => {
      const pq = normPid(name); const t = id ? await this.store.byId(id) : pq && this.pids ? await this.store.byId((await this.pids.byCode(pq)) || 0) : await this.store.byName(String(name || '').trim()); if (!t || t.banned) return { error: 'not_found' }; if (t.id === uid) return { error: 'self' }; if (await this.blockedEither(uid, t.id)) return { error: 'blocked' };
      const me = await this.soc(uid), them = await this.soc(t.id); if (me.friends.some((f) => f.id === t.id)) return { error: 'already_friends' }; if (me.reqOut.some((r) => r.to === t.id)) return { error: 'pending' };
      if (me.reqIn.some((r) => r.from === t.id)) { this.makeFriends(me, them, uid, t.id); await this.put(uid, me); await this.put(t.id, them); return { ok: true as const, status: 'friends' as const }; }
      if (me.reqOut.length >= PENDING_MAX) return { error: 'too_many_requests' }; if (me.friends.length >= FRIEND_MAX || them.friends.length >= FRIEND_MAX) return { error: 'friend_limit' };
      me.reqOut.push({ to: t.id, at: this.now() }); them.reqIn.push({ from: uid, at: this.now() }); await this.put(uid, me); await this.put(t.id, them); this.emit([t.id], 'friend:request', { from: uid }); return { ok: true as const, status: 'sent' as const };
    });
  }
  private makeFriends(me: SocUser, them: SocUser, a: number, b: number) { const t = this.now(); me.reqIn = me.reqIn.filter((r) => r.from !== b); me.reqOut = me.reqOut.filter((r) => r.to !== b); them.reqIn = them.reqIn.filter((r) => r.from !== a); them.reqOut = them.reqOut.filter((r) => r.to !== a); if (!me.friends.some((f) => f.id === b)) me.friends.push({ id: b, since: t }); if (!them.friends.some((f) => f.id === a)) them.friends.push({ id: a, since: t }); }
  async respond(uid: number, from: number, accept: boolean): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const me = await this.soc(uid), them = await this.soc(from); if (!me.reqIn.some((r) => r.from === from)) return { error: 'no_request' }; if (await this.blockedEither(uid, from)) { me.reqIn = me.reqIn.filter((r) => r.from !== from); them.reqOut = them.reqOut.filter((r) => r.to !== uid); await this.put(uid, me); await this.put(from, them); return { error: 'blocked' }; }
      if (accept) { if (me.friends.length >= FRIEND_MAX || them.friends.length >= FRIEND_MAX) return { error: 'friend_limit' }; this.makeFriends(me, them, uid, from); } else { me.reqIn = me.reqIn.filter((r) => r.from !== from); them.reqOut = them.reqOut.filter((r) => r.to !== uid); }
      await this.put(uid, me); await this.put(from, them); if (accept) this.emit([from], 'friend:accepted', { by: uid }); return { ok: true as const }; });
  }
  async cancel(uid: number, to: number): Promise<{ ok: true } | Err> { return this.lock(async () => { const me = await this.soc(uid), them = await this.soc(to); me.reqOut = me.reqOut.filter((r) => r.to !== to); them.reqIn = them.reqIn.filter((r) => r.from !== uid); await this.put(uid, me); await this.put(to, them); return { ok: true as const }; }); }
  async unfriend(uid: number, other: number): Promise<{ ok: true } | Err> { return this.lock(async () => { const me = await this.soc(uid), them = await this.soc(other); me.friends = me.friends.filter((f) => f.id !== other); them.friends = them.friends.filter((f) => f.id !== uid); me.rivals = me.rivals.filter((x) => x !== other); them.rivals = them.rivals.filter((x) => x !== uid); await this.put(uid, me); await this.put(other, them); await this.store.kvPut(`gm:brk:${uid < other ? `${uid}|${other}` : `${other}|${uid}`}`, { at: this.now() }); /* Aşama 37: bağ bitti → pazarda karşılıklı engel süresi başlar */ return { ok: true as const }; }); }
  /** Engelle: arkadaşlık/istekler kalkar, iki yönde DM ve istek kapanır; klan sohbeti engel listesini de kullanır. */
  async block(uid: number, target: number): Promise<{ ok: true } | Err> {
    if (target === uid) return { error: 'self' }; await this.clans.block(uid, target); await this.unfriend(uid, target);
    return this.lock(async () => { const me = await this.soc(uid), them = await this.soc(target); me.reqIn = me.reqIn.filter((r) => r.from !== target); me.reqOut = me.reqOut.filter((r) => r.to !== target); them.reqIn = them.reqIn.filter((r) => r.from !== uid); them.reqOut = them.reqOut.filter((r) => r.to !== uid); await this.put(uid, me); await this.put(target, them); return { ok: true as const }; });
  }
  async unblock(uid: number, target: number) { const l = (await this.blocks(uid)).filter((x) => x !== target); await this.store.kvPut(`blocks:${uid}`, l); return { ok: true as const }; }

  // ---- DM: yalnız iki alıcı ----
  private async canDm(a: number, b: number): Promise<Err | null> {
    if (a === b) return { error: 'self' }; if (await this.isMuted(a)) return { error: 'muted' }; if (await this.blockedEither(a, b)) return { error: 'blocked' };
    const me = await this.soc(a), them = await this.soc(b); if (!me.friends.some((f) => f.id === b) || !them.friends.some((f) => f.id === a)) return { error: 'not_friends' }; if (them.privacy.dm === 'nobody') return { error: 'dm_closed' }; return null;
  }
  async send(uid: number, to: number, body: string): Promise<{ ok: true; id: number } | Err> {
    const sc = screenMsg(body); if (!sc.ok) return { error: sc.error === 'too_long' ? 'too_long' : sc.error }; const b = sc.text.slice(0, DM_MAX); if (!b) return { error: 'empty' };
    return this.lock(async () => { const e = await this.canDm(uid, to); if (e) return e; const key = `dm:${pair(uid, to)}`; let id = 0; let rate = false;
      await this.store.kvUpdate(key, (c: { seq: number; msgs: DmMsg[] } | undefined) => { const cur = c || { seq: 0, msgs: [] }; const last = [...cur.msgs].reverse().find((m) => m.from === uid); if (last && this.now() - last.at < 800) { rate = true; return cur; } id = ++cur.seq; cur.msgs.push({ id, from: uid, body: b, at: this.now() }); if (cur.msgs.length > DM_KEEP) cur.msgs.splice(0, cur.msgs.length - DM_KEEP); return cur; });
      if (rate) return { error: 'rate_limit' }; await this.bump(uid, 'dmSent'); await this.bump(to, 'dmRecv'); this.emit([uid, to], 'dm', { from: uid, to, id, body: b, at: this.now() }); return { ok: true as const, id }; });
  }
  /** Konuşma yalnız iki katılımcıya aittir (anahtar uid+other'dan türer: başkasının konuşması okunamaz). Okundu işaretlenir. Arkadaşlık bitse de eski mesajlar kalır ama yeni mesaj gitmez. */
  async thread(uid: number, other: number, after = 0): Promise<{ msgs: DmMsg[]; canSend: boolean; reason?: string } | Err> {
    if (!(await this.store.byId(other))) return { error: 'not_found' }; const c = ((await this.store.kvGet(`dm:${pair(uid, other)}`)) as { seq: number; msgs: DmMsg[] } | undefined) || { seq: 0, msgs: [] };
    const bl = await this.blocks(uid); const msgs = c.msgs.filter((m) => m.id > after && !(bl.includes(m.from))); if (c.seq) await this.store.kvPut(`dmread:${uid}:${other}`, c.seq); const e = await this.canDm(uid, other); return { msgs, canSend: !e, reason: e?.error };
  }
  private async unread(uid: number, other: number) { const c = (await this.store.kvGet(`dm:${pair(uid, other)}`)) as { seq: number; msgs: DmMsg[] } | undefined; if (!c) return 0; const r = ((await this.store.kvGet(`dmread:${uid}:${other}`)) as number | undefined) || 0; return c.msgs.filter((m) => m.id > r && m.from === other).length; }
  async inbox(uid: number) { const me = await this.soc(uid); const out: any[] = []; for (const f of me.friends) { const c = (await this.store.kvGet(`dm:${pair(uid, f.id)}`)) as { msgs: DmMsg[] } | undefined; if (!c?.msgs.length) continue; const last = c.msgs[c.msgs.length - 1]; const un = (await this.store.byId(f.id))?.username || ''; out.push({ with: f.id, cr: await this.crOf(f.id), clan: await this.clanTag(f.id), name: this.names ? await this.names.name(f.id, un) : un, last: { body: last.body, at: last.at, mine: last.from === uid }, unread: await this.unread(uid, f.id) }); } return out.sort((a, b) => b.last.at - a.last.at); }

  // ---- Klan duyurusu / davet (yalnız GÜNCEL üyeler) ----
  async announce(uid: number, p: { title: string; body: string; audience?: 'all' | 'officers' }): Promise<{ ok: true; id: number } | Err> {
    return this.lock(async () => { const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'announce')) return { error: 'forbidden' }; const title = String(p.title || '').trim().slice(0, 60), body = String(p.body || '').trim().slice(0, 400); if (!title || !body) return { error: 'empty' };
      let id = 0; await this.store.kvUpdate(`clanann:${c.id}`, (cur: any[] | undefined) => { const l = cur || []; id = (l[l.length - 1]?.id || 0) + 1; l.push({ id, title, body, by: uid, byName: c.members[uid].name, at: this.now(), audience: p.audience === 'officers' ? 'officers' : 'all' }); if (l.length > 50) l.shift(); return l; });
      for (const m of Object.keys(c.members)) if (Number(m) !== uid) this.emit([Number(m)], 'clan:announce', { clan: c.id, id }); return { ok: true as const, id }; });
  }
  /** Erişim anlık üyeliğe bağlıdır: klandan çıkan/atılan kişi liste alamaz; yalnız-yetkili duyuruyu sıradan üye görmez. */
  async announcements(uid: number): Promise<any[] | Err> { const c = await this.clans.clanOf(uid); if (!c || !c.members[uid]) return { error: 'no_clan' }; const officer = this.clans.can(c, uid, 'invite'); const l = ((await this.store.kvGet(`clanann:${c.id}`)) as any[]) || []; return l.filter((a) => a.audience === 'all' || officer).slice(-30).reverse(); }
  async inviteFriend(uid: number, friend: number): Promise<{ ok: true } | Err> { const me = await this.soc(uid); if (!me.friends.some((f) => f.id === friend)) return { error: 'not_friends' }; const r = await this.clans.invite(uid, friend); if ('error' in r) return r; this.emit([friend], 'clan:invite', { from: uid }); return { ok: true as const }; }

  // ---- Şikayet + moderasyon ----
  async report(uid: number, p: { target: number; kind: 'user' | 'dm' | 'announce' | 'clan'; reason: string; category?: string; reqId?: string; npc?: boolean; ctx?: { matchId?: string; txId?: string; clanId?: string }; shot?: { type: string; size: number; data: string }; snap?: any }): Promise<{ ok: true; id: number; ticket: string; dup?: boolean } | Err> {
    const fail = async (e: string, detail?: string): Promise<Err> => { try { await this.store.kvUpdate('soc:reperr', (c: any[] | undefined) => [...(c || []), { at: this.now(), uid, code: e, detail: String(detail || '').slice(0, 200), kind: p.kind, target: p.target }].slice(-200)); } catch { /* */ } return { error: e } as any; };
    const cats = await this.cats(); const cat = p.category || 'other'; if (!cats.some((c) => c.id === cat && c.active) && !LEGACY_CATS.includes(cat)) return fail('bad_category');
    const rq = p.reqId ? String(p.reqId).slice(0, 60) : ''; if (rq) { const prev = (await this.store.kvGet(`soc:req:${uid}:${rq}`)) as number | undefined; if (prev) return { ok: true as const, id: prev, ticket: ticketOf(prev), dup: true }; } // bağlantı hatasında yeniden denemede çift kayıt yok
    const shot = p.shot ? checkShot(p.shot) : undefined; if (p.shot && !shot) return fail('bad_attachment');
    const rawReason = String(p.reason || '').trim(); if (p.category && (cats.find((c) => c.id === cat)?.needsText) && rawReason.replace(/^[^:]*:\s*/, '').trim().length < 5) return fail('text_required');
    const day = Math.floor(this.now() / 86_400_000); const rlk = `soc:rl:${uid}:${day}`; if ((((await this.store.kvGet(rlk)) as number | undefined) || 0) >= REPORT_DAILY) return fail('rate_limited');
    return this.lock(async () => { if (p.kind === 'clan') { const c = await this.clans.getPublic(p.target); if (!c) return fail('not_found', 'clan'); if ((c as any).members?.[uid]) return fail('self'); } else { if (p.target === uid) return fail('self'); if (!p.npc && !(await this.store.byId(p.target))) return fail('not_found', 'user'); } const reason = rawReason.slice(0, 300); if (!reason) return fail('empty');
      const evidence = p.kind === 'dm' ? (((await this.store.kvGet(`dm:${pair(uid, p.target)}`)) as { msgs: DmMsg[] } | undefined)?.msgs || []).filter((m) => m.from === p.target).slice(-5) : undefined; // yalnız raporlayanın kendi konuşmasından
      let id = 0; const now = this.now(); await this.store.kvUpdate('soc:reports', (cur: any[] | undefined) => { const l = cur || []; if (!p.snap && l.some((r) => r.by === uid && r.target === p.target && !isFinal(r.state || (r.status === 'resolved' ? 'closed' : 'received')) && r.kind === p.kind)) { id = -1; return l; } id = (l[l.length - 1]?.id || 0) + 1;
        l.push({ id, ticket: ticketOf(id), by: uid, target: p.target, kind: p.kind, reason, category: cat, ctx: p.ctx && { matchId: String(p.ctx.matchId || '').slice(0, 64) || undefined, txId: String(p.ctx.txId || '').slice(0, 64) || undefined, clanId: String(p.ctx.clanId || '').slice(0, 64) || undefined }, shot: shot ? `shot:${id}` : undefined, evidence: p.snap ? [{ id: p.snap.msg.id, uid: p.snap.msg.uid, body: p.snap.msg.body, text: p.snap.msg.body, at: p.snap.msg.ts }] : evidence, snap: p.snap, at: now, updatedAt: now, status: 'open', state: 'received', riskCase: ['cheat', 'suspicious_money', 'transfer', 'collusion', 'rmt'].includes(cat) ? `RC:${p.kind === 'clan' ? 'clan' : 'u'}:${p.target}:report` : undefined }); return l.slice(-2000); });
      if (id < 0) { await this.store.kvUpdate(rlk, (c: number | undefined) => (c || 0) + 1); return fail('duplicate'); }  /* tekrarlayan deneme de günlük sınıra sayılır (kötüye kullanım) */  await this.store.kvUpdate(rlk, (c: number | undefined) => (c || 0) + 1); if (rq) await this.store.kvPut(`soc:req:${uid}:${rq}`, id);
      if (shot) await this.store.kvPut(`soc:shot:${id}`, shot); if (p.npc) await this.queueNpc(id); else await this.precheck(id).catch(() => undefined); // ön inceleme başarısız olsa bile kayıt kaybolmaz: yetkili incelemesine düşer
      return { ok: true as const, id, ticket: ticketOf(id) }; });
  }
  /** Aşama 89: sohbet mesajını raporla. Mesajın orijinali rapor anında SUNUCU deposundan alınır (istemci metni kanıt sayılmaz); anlık görüntü ve çevresindeki sınırlı bağlam rapora değiştirilemez olarak kopyalanır.
   *  Aynı kullanıcı aynı mesajı yalnız bir kez raporlayabilir. Sistem/simülasyon mesajı ve kendi mesajı raporlanamaz. Ceza otomatik uygulanmaz: rapor mevcut inceleme/kurucu onay hattına düşer. */
  async reportChat(uid: number, p: { channel: string; msgId: number; other?: number; category: string; note?: string; reqId?: string }, lookup: { global: () => Promise<any[]>; clan: (uid: number) => Promise<{ clanId: number; list: any[] } | null> }): Promise<{ ok: true; id: number; ticket: string } | Err> {
    const ch = p.channel; if (!['global', 'clan', 'dm'].includes(ch) || !Number.isInteger(p.msgId)) return { error: 'bad_input' } as any; if (!CHAT_REPORT_CATS.includes(p.category)) return { error: 'bad_category' } as any;
    let msgs: any[] = []; let clanId: number | undefined;
    if (ch === 'global') msgs = (await lookup.global()).map((m) => ({ id: m.id, uid: m.uid, name: m.name, body: m.body, ts: m.ts, sys: m.sys, sim: m.sim }));
    else if (ch === 'clan') { const c = await lookup.clan(uid); if (!c) return { error: 'forbidden' } as any; clanId = c.clanId; msgs = c.list.map((m, i) => ({ id: m.id ?? i, uid: m.uid, name: m.name, body: m.body, ts: m.ts, sys: m.sys || m.system, mid: m.mid, sim: m.sim })); }
    else { const other = Number(p.other); if (!Number.isInteger(other) || other <= 0) return { error: 'bad_input' } as any; const c = (await this.store.kvGet(`dm:${pair(uid, other)}`)) as { msgs: DmMsg[] } | undefined; msgs = (c?.msgs || []).map((m: any) => ({ id: m.id, uid: m.from, name: '', body: m.body, ts: m.at })); }
    msgs.sort((a, b) => a.ts - b.ts); let i = msgs.findIndex((m) => m.id === p.msgId); if (i < 0 && ch === 'global') { const ar = (await this.store.kvGet(`chatarc:g${p.msgId}`)) as any; if (ar) { msgs.push({ id: p.msgId, uid: ar.uid, name: ar.name, body: ar.body, ts: ar.ts }); msgs.sort((a, b) => a.ts - b.ts); i = msgs.findIndex((m) => m.id === p.msgId); } } if (i < 0) return { error: 'not_found' } as any; const m = msgs[i];
    const npc = !!m.sim || (m.uid < 0 && !m.sys); if (m.sys || (!npc && !(m.uid > 0)) || (npc && ch === 'dm')) return { error: 'not_reportable' } as any; if (m.uid === uid) return { error: 'self' } as any; if (ch === 'dm' && m.uid !== Number(p.other)) return { error: 'self' } as any;
    const first = await this.store.kvPutIfAbsent(`chatrep:${uid}:${ch}:${ch === 'dm' ? p.other : clanId || 0}:${p.msgId}`, this.now()); if (!first) return { error: 'duplicate' } as any;
    const ctx = msgs.slice(Math.max(0, i - 5), i + 6).filter((x) => x.id !== m.id).map((x) => ({ id: x.id, uid: x.uid, name: x.name, body: String(x.body).slice(0, 300), ts: x.ts, sys: !!x.sys }));
    const name = ch === 'dm' ? (await this.store.byId(m.uid))?.username || '' : m.name; const snap = { npc, channel: ch, clanId, peer: ch === 'dm' ? Number(p.other) : undefined, msg: { id: m.id, uid: m.uid, name, body: String(m.body), ts: m.ts, mid: m.mid }, context: ctx, reportedAt: this.now(), source: 'server' };
    const note = String(p.note || '').trim().slice(0, 300); const catTr = CHAT_REPORT_TR[p.category] || p.category; const r = await this.report(uid, { target: m.uid, kind: ch === 'dm' ? 'dm' : 'user', reason: note ? `${catTr}: ${note}` : catTr, category: p.category, reqId: p.reqId, npc, ctx: { matchId: `chat:${ch}:${p.msgId}`, clanId: clanId ? String(clanId) : undefined }, snap });
    if ('error' in r) await this.store.kvDel(`chatrep:${uid}:${ch}:${ch === 'dm' ? p.other : clanId || 0}:${p.msgId}`); return r;
  }
  /** Kural tabanlı ön inceleme: başarısızsa kayıt korunur ve yetkili incelemesine yönlenir. */
  /** Otomatik oyun karakteri (NPC) raporları: gerçek hesap kaydı aranmaz, ihlal yoksa 10-20 dk (ayarlanabilir) sonra sonuç bildirilir. */
  async npcCfg(): Promise<{ enabled: boolean; minMin: number; maxMin: number }> { const c = ((await this.store.kvGet('rep:npc')) as any) || {}; const min = Math.max(0, Math.min(1440, Number(c.minMin ?? 10))), max = Math.max(min, Math.min(1440, Number(c.maxMin ?? 20))); return { enabled: c.enabled !== false, minMin: min, maxMin: max }; }
  async setNpcCfg(b: any, actor: string): Promise<{ ok: true; cfg: { enabled: boolean; minMin: number; maxMin: number } } | Err> {
    const min = Math.floor(Number(b?.minMin)), max = Math.floor(Number(b?.maxMin)); if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min || max > 1440) return { error: 'bad_input' } as any;
    await this.store.kvPut('rep:npc', { enabled: b?.enabled !== false, minMin: min, maxMin: max }); try { await this.clans.audit(actor, 'complaint.npc_cfg', { enabled: b?.enabled !== false, min, max }); } catch { /* */ } return { ok: true as const, cfg: await this.npcCfg() };
  }
  private async queueNpc(id: number): Promise<void> {
    const c = await this.npcCfg(); const span = c.maxMin - c.minMin; const due = this.now() + Math.round((c.minMin + Math.random() * span) * 60_000);
    await this.store.kvUpdate('soc:reports', (cur: any[] | undefined) => { const l = cur || []; const r = l.find((x) => x.id === id); if (!r) return l; r.npc = true; r.auto = c.enabled; r.state = c.enabled ? 'received' : 'awaiting_staff'; r.pending = c.enabled ? 'İnceleme bekliyor' : undefined; if (c.enabled) r.dueAt = due; r.updatedAt = this.now(); return l; });
  }
  /** Süresi dolan NPC raporlarını mevcut moderasyon kurallarıyla (süzgeç) karara bağlar. Net ihlal: mesaj gizlenir; belirsiz: yönetici incelemesi; ihlal yok: sonuç bildirimi. İdempotent. */
  async settleNpc(): Promise<number> {
    let n = 0; const done: any[] = [];
    await this.lock(async () => {
      const l = (((await this.store.kvGet('soc:reports')) as any[]) || []); const now = this.now(); let ch = false; const cfg = await this.npcCfg();
      for (const r of l) {
        if (!r.npc || !r.auto || r.state !== 'received' || !r.dueAt || r.dueAt > now) continue; if (!cfg.enabled) { r.state = 'awaiting_staff'; r.auto = false; r.pending = undefined; ch = true; continue; }
        const body = String(r.evidence?.[0]?.body ?? r.snap?.msg?.body ?? ''); const sc = /(?:\+?\d[\s().-]?){10,}/.test(body) ? { ok: false as const } : screenMsg(body); const distinct = new Set(l.filter((x) => x.npc && x.ctx?.matchId === r.ctx?.matchId).map((x) => x.by)).size;
        const needsHuman = r.category === 'other' && String(r.reason || '').replace(/^[^:]*:\s*/, '').trim().length >= 5 || distinct >= 3;
        if (!sc.ok) { r.state = 'violation'; r.decision = 'npc_hide'; r.penalty = 'Mesaj sohbetten kaldırıldı; içerik kaydı yönetici incelemesine açık'; r.userMsg = USER_MSG.violation; await this.hideNpcMsg(r).catch(() => undefined); }
        else if (needsHuman) { r.state = 'awaiting_staff'; r.auto = false; r.pending = undefined; r.updatedAt = now; ch = true; continue; }
        else { r.state = 'no_violation'; r.decision = 'npc_none'; r.penalty = 'Yok'; r.userMsg = 'Rapor incelemen tamamlandı. Mesajda herhangi bir kural ihlali tespit edilmedi.'; }
        r.status = 'resolved'; r.action = 'dismiss'; r.closedAt = now; r.resolvedAt = now; r.updatedAt = now; r.note = r.userMsg; r.seen = false; r.by_admin = 'Sistem Moderatörü (otomatik)'; r.pending = undefined; (r.history ||= []).push({ at: now, by: 'auto', decision: r.decision, state: r.state }); ch = true; n++; done.push(r);
      }
      if (ch) await this.store.kvPut('soc:reports', l);
    });
    for (const r of done) await this.notifyResult(r); return n;
  }
  private async hideNpcMsg(r: any): Promise<void> {
    const mid = Number(r.evidence?.[0]?.id ?? r.snap?.msg?.id); if (!Number.isFinite(mid)) return;
    if (r.snap?.channel === 'clan' && r.snap?.clanId) { await this.store.kvUpdate(`clanchat:${r.snap.clanId}`, (cur: any[] | undefined) => { const l = cur || []; const m = l.find((x) => (x.id ?? -1) === mid); if (m) m.hidden = true; return l; }); return; }
    for (const e of await this.store.kvList('gchat:m:')) if (e.value?.id === mid) { await this.store.kvPut(e.key, { ...e.value, hidden: true }); break; }
  }
  async precheck(id: number): Promise<void> {
    await this.store.kvUpdate('soc:reports', async (cur: any[] | undefined) => { const l = cur || []; const r = l.find((x) => x.id === id); if (!r || r.ai) return l; r.state = 'ai_review';
      try { const warns = Number((await this.store.kvGet(`soc:warn:${r.kind === 'clan' ? 'clan:' : ''}${r.target}`)) || 0); const reps = new Set(l.filter((x) => x.target === r.target && x.kind === r.kind).map((x) => x.by)).size; r.ai = aiPrecheck({ category: r.category, kind: r.kind, reason: r.reason, evidence: r.evidence, priorWarns: warns, distinctReporters: reps }, this.now()); r.state = 'awaiting_staff'; } catch (e) { r.ai = { engine: 'rules-v1', error: true, humanRequired: true }; r.state = 'awaiting_staff'; }
      r.updatedAt = this.now(); return l; });
  }
  async cats(): Promise<RepCat[]> { const c = (await this.store.kvGet('rep:cats')) as RepCat[] | undefined; return c && c.length ? c : DEFAULT_CATS; }
  async setCats(list: any, actor: string): Promise<{ ok: true } | Err> { if (!Array.isArray(list) || list.length < 1 || list.length > 40) return { error: 'bad_input' } as any; const out: RepCat[] = []; for (const c of list) { if (!c || !/^[a-z_]{2,24}$/.test(String(c.id)) || !String(c.tr || '').trim()) return { error: 'bad_input' } as any; out.push({ id: String(c.id), tr: String(c.tr).slice(0, 60), en: String(c.en || c.tr).slice(0, 60), active: !!c.active, needsText: !!c.needsText, kinds: Array.isArray(c.kinds) ? c.kinds.slice(0, 4) : undefined }); } if (!out.some((c) => c.id === 'other')) return { error: 'other_required' } as any; await this.store.kvPut('rep:cats', out); await this.clans.audit(actor, 'complaints.cats', { n: out.length }); return { ok: true as const }; }
  private nameOf = async (r: any): Promise<string> => { try { if (r.npc) return `${r.evidence?.[0]?.name || r.snap?.msg?.name || 'Otomatik karakter'} (otomatik karakter)`; if (r.kind === 'clan') { const c: any = await this.clans.getPublic(r.target); return c?.name || `Klan #${r.target}`; } const u: any = await this.store.byId(r.target); return u?.username || `Oyuncu #${r.target}`; } catch { return '—'; } };
  /** Raporlayanın kendi şikayetleri: yalnız KENDİ metni, durum ve kullanıcıya gösterilen sonuç. Gizli not, yapay zekâ çıktısı, hedefin gizli bilgileri ve inceleyen yetkili YOK. */
  async myReports(uid: number) { await this.settleNpc().catch(() => 0); const cats = await this.cats(); const out = []; for (const r of (((await this.store.kvGet('soc:reports')) as any[]) || []).filter((x) => x.by === uid).slice(-200).reverse()) { const st: CState = r.state || (r.status === 'resolved' ? (r.action === 'dismiss' ? 'no_violation' : 'violation') : 'awaiting_staff'); out.push({ id: r.id, ticket: r.ticket || ticketOf(r.id), kind: r.kind, category: r.category, categoryTr: cats.find((c) => c.id === r.category)?.tr || r.category, against: await this.nameOf(r), reason: r.reason, status: r.status, state: st, stateTr: r.npc && r.pending && st === 'received' ? r.pending : STATE_TR[st], group: groupOf(st), at: r.at, updatedAt: r.updatedAt || r.resolvedAt || r.at, closedAt: r.closedAt || r.resolvedAt, userMsg: isFinal(st) ? (r.userMsg || (st === 'violation' ? USER_MSG.violation : st === 'insufficient' ? USER_MSG.insufficient : USER_MSG.no_violation)) : undefined, note: r.status === 'resolved' ? r.note : undefined, seen: !!r.seen }); } return out; }
  async markSeen(uid: number, id: number): Promise<{ ok: true }> { await this.store.kvUpdate('soc:reports', (cur: any[] | undefined) => { const l = cur || []; const r = l.find((x) => x.id === id && x.by === uid); if (r) r.seen = true; return l; }); return { ok: true as const }; }
  async errors() { return ((await this.store.kvGet('soc:reperr')) as any[]) || []; }
  /** Yönetim listesi: sekmeler + filtreler. */
  async adminList(f: { tab?: string; id?: string; uid?: number; clan?: string; cat?: string; risk?: string; state?: string; admin?: string; from?: number; to?: number }) {
    const all = ((await this.store.kvGet('soc:reports')) as any[]) || []; const out: any[] = []; const wantId = f.id ? idOfTicket(f.id) || Number(f.id) || -1 : 0; const cn = f.clan ? f.clan.toLowerCase() : '';
    for (const r of all.slice().reverse()) { const st: CState = r.state || (r.status === 'resolved' ? 'closed' : 'awaiting_staff'); if (r.archived && f.tab !== 'archive') continue; if (f.tab === 'archive' && !r.archived) continue;
      if (f.tab === 'new' && st !== 'received' && st !== 'awaiting_staff') continue; if (f.tab === 'ai' && st !== 'ai_review') continue; if (f.tab === 'founder' && st !== 'awaiting_founder' && st !== 'reviewing') continue; if (f.tab === 'high' && !(r.ai?.risk === 'high' && !isFinal(st))) continue; if (f.tab === 'done' && !isFinal(st)) continue;
      if (wantId && r.id !== wantId) continue; if (f.uid && r.target !== f.uid && r.by !== f.uid) continue; if (f.cat && r.category !== f.cat) continue; if (f.risk && r.ai?.risk !== f.risk) continue; if (f.state && st !== f.state) continue; if (f.admin && r.by_admin !== f.admin) continue; if (f.from && r.at < f.from) continue; if (f.to && r.at > f.to) continue;
      const name = await this.nameOf(r); if (cn && !(r.kind === 'clan' && name.toLowerCase().includes(cn))) continue; const byName = (await this.store.byId(r.by).catch(() => undefined))?.username || `#${r.by}`; const priorWarns = Number((await this.store.kvGet(`soc:warn:${r.kind === 'clan' ? 'clan:' : ''}${r.target}`)) || 0); out.push({ ...r, state: st, stateTr: r.npc && r.pending && st === 'received' ? r.pending : STATE_TR[st], npc: !!r.npc, reviewMode: r.npc ? (r.auto ? 'Otomatik' : 'Manuel') : (r.by_admin ? 'Manuel' : 'Yapay zekâ ön inceleme + yetkili'), penalty: r.penalty || '', dueAt: r.dueAt || 0, ticket: r.ticket || ticketOf(r.id), targetName: name, byName, priorWarns }); if (out.length >= 200) break; }
    return out;
  }
  /** Yetkili kararı. Ciddi yaptırımlar yalnız ÖNERİDİR (kurucu onayı); 'warn' mevcut uyarı sayacına işler. Gizli not ile kullanıcı açıklaması ayrıdır. */
  async decide(id: number, d: { decision: Decision; userMsg?: string; hidden?: string }, actor: string, opts: { founder?: boolean } = {}): Promise<{ ok: true; state: CState } | Err> {
    if (!DECISIONS.includes(d.decision)) return { error: 'bad_decision' } as any; const hidden = String(d.hidden || '').slice(0, 500); if (hidden.trim().length < 3) return { error: 'note_required' } as any;
    return this.lock(async () => { const l = (((await this.store.kvGet('soc:reports')) as any[]) || []); const r = l.find((x) => x.id === id); if (!r) return { error: 'not_found' } as any; const st: CState = r.state || 'awaiting_staff'; if (isFinal(st)) return { error: 'already_resolved' } as any; let ns: CState; let msg = String(d.userMsg || '').trim().slice(0, 400);
      if (SERIOUS.includes(d.decision)) { ns = 'awaiting_founder'; r.proposal = { decision: d.decision, by: actor, at: this.now() }; msg = ''; }
      else { ns = d.decision === 'no_violation' ? 'no_violation' : d.decision === 'insufficient' ? 'insufficient' : 'violation'; if (d.decision === 'warn') { if (r.kind === 'clan') await this.store.kvUpdate(`soc:warn:clan:${r.target}`, (c: number | undefined) => (c || 0) + 1); else await this.store.kvUpdate(`soc:warn:${r.target}`, (c: number | undefined) => (c || 0) + 1); } if (!msg) msg = ns === 'violation' ? USER_MSG.violation : ns === 'insufficient' ? USER_MSG.insufficient : USER_MSG.no_violation; }
      if (d.decision === 'send_founder' || d.decision.endsWith('_suggest')) { if (opts.founder) { /* kurucu kendi önerisini nihai verirse ayrı final çağrısı gerekir */ } }
      r.state = ns; r.decision = d.decision; r.hidden = hidden; r.by_admin = actor; r.updatedAt = this.now(); if (isFinal(ns)) { r.userMsg = msg; r.closedAt = this.now(); r.status = 'resolved'; r.action = ns === 'no_violation' || ns === 'insufficient' ? 'dismiss' : d.decision === 'warn' ? 'warn' : 'dismiss'; r.resolvedAt = r.closedAt; r.note = msg; r.seen = false; }
      (r.history ||= []).push({ at: this.now(), by: actor, decision: d.decision, state: ns }); await this.store.kvPut('soc:reports', l); await this.clans.audit(actor, 'complaint.decide', { id, ticket: r.ticket, decision: d.decision, state: ns }); if (isFinal(ns)) await this.notifyResult(r); return { ok: true as const, state: ns }; });
  }
  /** Kurucu: bekleyen öneriyi sonuçlandırır (yaptırımın kendisi mevcut kurucu onaylı vaka sistemiyle uygulanır; burada yalnız şikayet sonucu kaydedilir). */
  async finalize(id: number, outcome: 'violation' | 'no_violation' | 'insufficient', userMsg: string, actor: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const l = (((await this.store.kvGet('soc:reports')) as any[]) || []); const r = l.find((x) => x.id === id); if (!r) return { error: 'not_found' } as any; if (isFinal(r.state || '')) return { error: 'already_resolved' } as any; if (r.state !== 'awaiting_founder') return { error: 'not_pending_founder' } as any; if (!['violation', 'no_violation', 'insufficient'].includes(outcome)) return { error: 'bad_decision' } as any;
      r.state = outcome; r.status = 'resolved'; r.userMsg = String(userMsg || '').trim().slice(0, 400) || USER_MSG[outcome]; r.note = r.userMsg; r.closedAt = this.now(); r.resolvedAt = r.closedAt; r.updatedAt = r.closedAt; r.founder = actor; r.seen = false; r.action = r.action || 'dismiss'; (r.history ||= []).push({ at: this.now(), by: actor, decision: 'finalize', state: outcome }); await this.store.kvPut('soc:reports', l); await this.clans.audit(actor, 'complaint.finalize', { id, ticket: r.ticket, outcome }); await this.notifyResult(r); return { ok: true as const }; });
  }
  private async notifyResult(r: any) { try { await this.onResult?.(r.by, `rep:${r.id}:${r.state}`, `${r.ticket || ticketOf(r.id)}: ${STATE_TR[r.state as CState] || 'Sonuçlandı'}`); } catch { /* bildirim hatası kararı bozmaz */ } }
  async reopen(id: number, actor: string, why: string): Promise<{ ok: true } | Err> {
    if (String(why || '').trim().length < 3) return { error: 'note_required' } as any; return this.lock(async () => { const l = (((await this.store.kvGet('soc:reports')) as any[]) || []); const r = l.find((x) => x.id === id); if (!r) return { error: 'not_found' } as any; if (!isFinal(r.state || (r.status === 'resolved' ? 'closed' : ''))) return { error: 'not_resolved' } as any; r.state = 'reviewing'; r.status = 'open'; r.updatedAt = this.now(); r.userMsg = undefined; (r.history ||= []).push({ at: this.now(), by: actor, decision: 'reopen', state: 'reviewing', why: String(why).slice(0, 200) }); await this.store.kvPut('soc:reports', l); await this.clans.audit(actor, 'complaint.reopen', { id, why: String(why).slice(0, 200) }); return { ok: true as const }; });
  }
  async archive(id: number, actor: string): Promise<{ ok: true } | Err> { return this.lock(async () => { const l = (((await this.store.kvGet('soc:reports')) as any[]) || []); const r = l.find((x) => x.id === id); if (!r) return { error: 'not_found' } as any; if (!isFinal(r.state || (r.status === 'resolved' ? 'closed' : ''))) return { error: 'not_resolved' } as any; r.archived = true; await this.store.kvPut('soc:reports', l); await this.clans.audit(actor, 'complaint.archive', { id }); return { ok: true as const }; }); }
  async shot(id: number) { return (await this.store.kvGet(`soc:shot:${id}`)) as { type: string; data: string } | undefined; }
  async reports(status?: string) { const l = ((await this.store.kvGet('soc:reports')) as any[]) || []; return status ? l.filter((r) => r.status === status) : l; }
  /** Moderatör kararı: dismiss | warn | mute (24 sa DM/sohbet) | ban. Rapor tek kez sonuçlanır. */
  /** V4.0.6: true iken uyarı/susturma/ban doğrudan uygulanmaz → kurucu onaylı vaka gerekir (yalnız 'dismiss' serbest). */
  enforceCases = false;
  /** V4.3.11: süreli yaptırım (cases ile aynı uygulayıcılar) ve yönetim bildirim akışı. */
  appliers?: { mute(uid: number, until: number | null): Promise<void>; ban(uid: number, until: number | null, info: { reason: string; by: string; caseNo: string; category: string }): Promise<void>; kick?(uid: number): void };
  onEvent?: (e: { type: 'report' | 'ban' | 'mute'; text: string; meta?: any }) => void;
  roleOf?: (uid: number) => Promise<string | null>;
  /** Yönetim paneli: şikâyet ayrıntısı — raporlayan, hedef (oyuncu/klan; klan üyeleri ve yapay zekâ işareti), sohbet raporunda mesajın saati ve içeriği. */
  async reportDetail(id: number) {
    const l = ((await this.store.kvGet('soc:reports')) as any[]) || []; const r = l.find((x) => x.id === id); if (!r) return { error: 'not_found' } as any; const by: any = await this.store.byId(r.by).catch(() => undefined); const out: any = { report: { id: r.id, ticket: r.ticket, kind: r.kind, category: r.category, reason: r.reason, at: r.at, status: r.status, state: r.state, action: r.action, note: r.note, durMin: r.durMin ?? null, until: r.until ?? null, resolvedAt: r.resolvedAt, ai: r.ai }, reporter: { id: r.by, name: by?.username || `#${r.by}`, role: this.roleOf ? await this.roleOf(r.by) : null } };
    if (r.kind === 'clan') { const sim = r.target < 0; const c: any = sim ? null : await this.clans.getPublic(r.target); const conv = !sim ? await this.clans.origin(r.target) : null;
      out.clan = { id: r.target, name: c?.name || (sim ? `Yapay zekâ klanı #${-r.target}` : `Klan #${r.target}`), tag: c?.tag, ai: sim, convertedFromAi: !!conv, level: c?.centerLevel, desc: c?.desc, joinMode: c?.joinMode, balance: c?.balance, createdAt: c?.createdAt, leaderId: c?.leaderId, memberCount: c ? Object.keys(c.members).length : 0,
        members: c ? await Promise.all(Object.values(c.members).map(async (m: any) => { const u: any = await this.store.byId(m.userId).catch(() => undefined); return { userId: m.userId, name: u?.username || m.name, role: m.role, joinedAt: m.joinedAt, lastActive: m.lastActive || 0, banned: !!u?.banned }; })) : [] }; }
    else { const u: any = await this.store.byId(r.target).catch(() => undefined); const mu = Number((await this.store.kvGet(`soc:mute:${r.target}`)) || 0); out.target = { id: r.target, name: u?.username || `#${r.target}`, banned: !!u?.banned, warns: Number((await this.store.kvGet(`soc:warn:${r.target}`)) || 0), mutedUntil: mu > this.now() ? mu : null, otherReports: l.filter((x) => x.target === r.target && x.kind === r.kind && x.id !== r.id).length, role: this.roleOf ? await this.roleOf(r.target) : null }; }
    if (r.snap?.msg) out.chat = { channel: r.snap.channel, at: r.snap.msg.ts, reportedAt: r.snap.reportedAt, author: r.snap.msg.name, authorId: r.snap.msg.uid, body: r.snap.msg.body, context: (r.snap.context || []).map((x: any) => ({ at: x.ts, name: x.name, body: x.body })) }; else if (r.evidence?.length) out.chat = { channel: r.kind, at: r.evidence[r.evidence.length - 1].at, body: r.evidence[r.evidence.length - 1].body, author: '', context: r.evidence.map((x: any) => ({ at: x.at, name: '', body: x.body || x.text })) };
    return out;
  }
  /** Yetkililerin (rol sahibi hesapların) açtığı şikâyetler ve karar istatistikleri. */
  async staffStats(staff: { id: number; name: string; role: string }[]) {
    const l = ((await this.store.kvGet('soc:reports')) as any[]) || []; return staff.map((s) => { const mine = l.filter((r) => r.by === s.id); const viol = mine.filter((r) => (r.state || '') === 'violation').length; const nov = mine.filter((r) => ['no_violation', 'insufficient'].includes(r.state || '')).length; const open = mine.filter((r) => r.status === 'open').length; const decided = viol + nov;
      return { ...s, total: mine.length, violation: viol, dismissed: nov, open, pct: decided ? Math.round((viol / decided) * 100) : null }; });
  }
  reportsBy(uids: number[] | 'staff', staffIds: Set<number>) { return this.store.kvGet('soc:reports').then((x) => ((x as any[]) || []).filter((r) => (uids === 'staff' ? staffIds.has(r.by) : false))); }
  async resolve(id: number, action: 'dismiss' | 'warn' | 'mute' | 'ban', actor: string, note?: string, opts: { minutes?: number | null } = {}): Promise<{ ok: true } | Err> {
    if (this.enforceCases && action !== 'dismiss') return { error: 'case_required' };
    return this.lock(async () => { const l = (((await this.store.kvGet('soc:reports')) as any[]) || []); const r = l.find((x) => x.id === id); if (!r) return { error: 'not_found' }; if (r.status !== 'open') return { error: 'already_resolved' };
      if (r.kind === 'clan') { if (action === 'mute' || action === 'ban') return { error: 'invalid_action_for_clan' }; if (action === 'warn') await this.store.kvUpdate(`soc:warn:clan:${r.target}`, (c: number | undefined) => (c || 0) + 1); }
      const mins = opts.minutes == null ? null : Math.floor(Number(opts.minutes)); if (mins !== null && (!Number.isFinite(mins) || mins < 1 || mins > 525_600)) return { error: 'invalid_duration' };
      if (r.kind !== 'clan' && action === 'mute') { const until = this.now() + (mins ?? MUTE_MS / 60_000) * 60_000; if (this.appliers) await this.appliers.mute(r.target, until); else await this.store.kvPut(`soc:mute:${r.target}`, until); r.durMin = mins ?? MUTE_MS / 60_000; r.until = until; this.onEvent?.({ type: 'mute', text: `Susturuldu: #${r.target} (${r.durMin} dk) · şikâyet ${r.ticket || r.id}`, meta: { id: r.id, target: r.target } }); }
      else if (r.kind !== 'clan' && action === 'ban') { const until = mins === null ? null : this.now() + mins * 60_000; if (this.appliers) { await this.appliers.ban(r.target, until, { reason: String(r.reason || '').slice(0, 120) || 'şikâyet', by: actor, caseNo: r.ticket || `R${r.id}`, category: r.category || 'other' }); this.appliers.kick?.(r.target); } else await this.store.ban(r.target, true); r.durMin = mins; r.until = until; this.onEvent?.({ type: 'ban', text: `Yasaklandı: #${r.target} (${mins === null ? 'kalıcı' : mins + ' dk'}) · şikâyet ${r.ticket || r.id}`, meta: { id: r.id, target: r.target } }); } else if (r.kind !== 'clan' && action === 'warn') await this.store.kvUpdate(`soc:warn:${r.target}`, (c: number | undefined) => (c || 0) + 1);
      r.status = 'resolved'; r.action = action; r.note = String(note || '').slice(0, 300); r.by_admin = actor; r.resolvedAt = this.now(); r.state = action === 'dismiss' ? 'no_violation' : 'violation'; r.closedAt = r.resolvedAt; r.updatedAt = r.resolvedAt; r.seen = false; r.userMsg = r.state === 'violation' ? USER_MSG.violation : USER_MSG.no_violation; await this.store.kvPut('soc:reports', l); await this.clans.audit(actor, 'social.report', { id, action, target: r.target }); return { ok: true as const }; });
  }

  // ---- Ezeli rakip / dostluk maçı / rövanş ----
  async setRival(uid: number, friend: number, on: boolean): Promise<{ ok: true } | Err> { return this.lock(async () => { const me = await this.soc(uid); if (!me.friends.some((f) => f.id === friend)) return { error: 'not_friends' }; me.rivals = me.rivals.filter((x) => x !== friend); if (on) { if (me.rivals.length >= RIVAL_MAX) return { error: 'rival_limit' }; me.rivals.push(friend); } await this.put(uid, me); return { ok: true as const }; }); }
  async h2h(a: number, b: number): Promise<H2H> { return ((await this.store.kvGet(`h2h:${pair(a, b)}`)) as H2H | undefined) || { a: Math.min(a, b), b: Math.max(a, b), aw: 0, bw: 0, d: 0, log: [] }; }
  /** Aşama 29: davet 30 dk geçerli; günlük gönderim ve aynı kişiye günlük sınır (spam). Süresi dolan davet kabul edilemez, yeni davet açılabilir. */
  static CHAL_TTL_MS = 30 * 60_000; static CHAL_DAILY = 10; static CHAL_PER_PEER = 3;
  private chalLive(c: Challenge | undefined): Challenge | null { return c && c.status === 'open' && this.now() - c.at < SocialService.CHAL_TTL_MS ? c : null; }
  async challenge(uid: number, to: number, kind: 'friendly' | 'rematch', live = false): Promise<{ ok: true; id: string } | Err> {
    return this.lock(async () => { const e = live ? await this.canPlay(uid, to) : await this.canDm(uid, to); if (e) return e; if (kind === 'rematch' && !(await this.h2h(uid, to)).log.length) return { error: 'no_previous_match' }; const open = ((await this.store.kvGet(`chal:${pair(uid, to)}`)) as Challenge | undefined); if (this.chalLive(open)) return { error: 'pending' }; if (open && open.status === 'open') { open.status = 'expired'; await this.store.kvPut(`chal:${pair(uid, to)}`, open); }
      const dk = Math.floor(this.now() / 86400_000); const ck = `chal:cnt:${uid}:${dk}`, pk = `chal:cnt:${uid}:${to}:${dk}`; const n = ((await this.store.kvGet(ck)) as number | undefined) || 0, np = ((await this.store.kvGet(pk)) as number | undefined) || 0; if (n >= SocialService.CHAL_DAILY) return { error: 'chal_daily' }; if (np >= SocialService.CHAL_PER_PEER) return { error: 'chal_peer' }; await this.store.kvPut(ck, n + 1); await this.store.kvPut(pk, np + 1);
      const c: Challenge = { id: `ch${this.now().toString(36)}-${uid}`, from: uid, to, kind, at: this.now(), status: 'open', ...(live ? { live: true } : {}) }; if (live) for (const [x, y] of [[uid, to], [to, uid]]) await this.store.kvUpdate<number[]>(`chalx:${x}`, (l) => [y, ...(l || []).filter((v) => v !== y)].slice(0, 40)); await this.store.kvPut(`chal:${pair(uid, to)}`, c); this.emit([to], 'friend:challenge', { id: c.id, from: uid, kind, ...(live ? { live: true } : {}) }); return { ok: true as const, id: c.id }; });
  }
  async challengeOf(uid: number, other: number) { const c = (await this.store.kvGet(`chal:${pair(uid, other)}`)) as Challenge | undefined; const l = this.chalLive(c); return l ? { ...l, expiresAt: l.at + SocialService.CHAL_TTL_MS } : null; }
  /** V4.3.260: canlı dostluk maçında arkadaşlar VE aynı klanın üyeleri birbirini davet edebilir; engelleme kuralı değişmez. */
  private async canPlay(a: number, b: number): Promise<Err | null> { const e = await this.canDm(a, b); if (!e || e.error === 'dm_closed') return e?.error === 'dm_closed' ? null : e; if (e.error !== 'not_friends') return e; const c = await this.clans.clanOf(a); if (!c || !(b > 0) || !c.members[b]) return e; const [x, y] = [await this.blocks(a), await this.blocks(b)]; return x.includes(b) || y.includes(a) ? { error: 'blocked' } : null; }
  /** Canlı maçı başlatır (Online Arena). */ startLive?: (from: number, to: number, id: string) => Promise<{ match: string } | Err>;
  /** Bekleyen canlı dostluk davetleri (gelen/giden). */
  async invites(uid: number): Promise<{ id: string; other: number; mine: boolean; kind: string; expiresAt: number }[]> { const o: any[] = []; for (const x of ((await this.store.kvGet(`chalx:${uid}`)) as number[] | undefined) || []) { const c = await this.challengeOf(uid, x); if (c?.live) o.push({ id: c.id, other: x, mine: c.from === uid, kind: c.kind, expiresAt: c.expiresAt }); } return o; }
  /** Maç sonucunu baş-başa kaydına işler (anında oynanan ve canlı dostluk maçları için ortak). */
  private async record(c: Challenge, score: [number, number]): Promise<number | null> {
    const h = await this.h2h(c.from, c.to); const winner = score[0] > score[1] ? c.from : score[1] > score[0] ? c.to : null; if (h.log.some((x) => x.id === c.id)) return winner; if (winner === h.a) h.aw++; else if (winner === h.b) h.bw++; else h.d++; h.log.unshift({ id: c.id, at: this.now(), kind: c.kind, score, home: c.from }); h.log = h.log.slice(0, 20); await this.store.kvPut(`h2h:${pair(c.from, c.to)}`, h);
    for (const [u, f] of [[c.from, winner === c.from ? 'w' : winner === null ? 'd' : 'l'], [c.to, winner === c.to ? 'w' : winner === null ? 'd' : 'l']] as [number, string][]) await this.bump(u, `fr_${f}`); this.emit([c.from, c.to], 'friend:result', { id: c.id, score }); return winner;
  }
  liveResult(from: number, to: number, id: string, score: [number, number]) { return this.lock(async () => { const k = `chal:${pair(from, to)}`; const c = (await this.store.kvGet(k)) as Challenge | undefined; const x: Challenge = c?.id === id ? c : { id, from, to, kind: 'friendly', at: this.now(), status: 'played' }; await this.record(x, score); if (c?.id === id) await this.store.kvPut(k, { ...c, score }); }); }
  /** Kabul: karşı taraf kabul edince GERÇEK motor maçı sunucuda koşulur; sonuç baş-başa kaydına yazılır. Ödül/ekonomi/lig etkisi yok. */
  async accept(uid: number, other: number): Promise<{ ok: true; score?: [number, number]; winner?: number | null; match?: string } | Err> {
    return this.lock(async () => { const c = (await this.store.kvGet(`chal:${pair(uid, other)}`)) as Challenge | undefined; if (!c || c.status !== 'open' || c.to !== uid) return { error: 'no_challenge' }; if (!this.chalLive(c)) { c.status = 'expired'; await this.store.kvPut(`chal:${pair(uid, other)}`, c); return { error: 'chal_expired' }; } const e = c.live ? await this.canPlay(uid, other) : await this.canDm(uid, other); if (e) return e;
      if (c.live) { if (!this.startLive) return { error: 'unavailable' }; const m = await this.startLive(c.from, c.to, c.id); if ('error' in m) return m; c.status = 'played'; c.match = m.match; await this.store.kvPut(`chal:${pair(uid, other)}`, c); return { ok: true as const, match: m.match }; }
      if (!this.simulate) return { error: 'unavailable' };
      const sim = await this.simulate(c.from, c.to, c.id); if (!sim) return { error: 'no_club' }; c.status = 'played'; c.score = sim.score; await this.store.kvPut(`chal:${pair(uid, other)}`, c);
      const winner = await this.record(c, sim.score);
      return { ok: true as const, score: sim.score, winner }; });
  }
  /** Gönderen kendi bekleyen davetini iptal eder (alıcı reddetmek için decline kullanır). */
  async cancelChallenge(uid: number, other: number): Promise<{ ok: true } | Err> { return this.lock(async () => { const c = (await this.store.kvGet(`chal:${pair(uid, other)}`)) as Challenge | undefined; if (!c || c.status !== 'open' || c.from !== uid) return { error: 'no_challenge' }; c.status = 'cancelled'; await this.store.kvPut(`chal:${pair(uid, other)}`, c); return { ok: true as const }; }); }
  async decline(uid: number, other: number): Promise<{ ok: true } | Err> { return this.lock(async () => { const c = (await this.store.kvGet(`chal:${pair(uid, other)}`)) as Challenge | undefined; if (!c || c.status !== 'open') return { error: 'no_challenge' }; c.status = c.to === uid ? 'declined' : 'cancelled'; await this.store.kvPut(`chal:${pair(uid, other)}`, c); return { ok: true as const }; }); }

  /** Haftalık rapor: gerçek kayıtlardan (yeni arkadaş, mesaj sayıları, dostluk maçı sonuçları, bekleyen istek/duyuru). */
  async weekly(uid: number) {
    const me = await this.soc(uid), wk = wkKey(this.now()); const c = ((await this.store.kvGet(`soc:wk:${uid}:${wk}`)) as Record<string, number> | undefined) || {}; const since = this.now() - 7 * 86400_000;
    const cl = await this.clans.clanOf(uid); const ann = cl ? (((await this.store.kvGet(`clanann:${cl.id}`)) as any[]) || []).filter((a) => a.at >= since).length : 0;
    return { week: wk, newFriends: me.friends.filter((f) => f.since >= since).length, friends: me.friends.length, dmSent: c.dmSent || 0, dmRecv: c.dmRecv || 0, friendly: { w: c.fr_w || 0, d: c.fr_d || 0, l: c.fr_l || 0 }, pendingRequests: me.reqIn.length, clanAnnouncements: ann };
  }
}
