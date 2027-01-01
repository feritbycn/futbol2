// 40/64 global sıralamalar: YALNIZ sunucu olaylarından beslenen gerçek çevrimiçi klan/menajer tabloları. Bot, yerel (doğrulanmamış) kayıt ve istemci beyanı sıralamaya girmez.
// Sportif çerçeve (altın/gümüş/bronz) yalnız SPORTİF tablodan gelir; ekonomi/stadyum/taraftar liderliği sportif çerçeve vermez. Eşitlik: skor → ikincil ölçüt → kimlik (küçük önce).
import { normPid } from './publicId';
import * as S from '@fi/shared';
import type { Store } from './store';
import type { ClanService, Clan } from './clan';
import { crestOf } from './social';
import { warScore, simNo, type PtsDoc } from './warLog';
import { ClanContrib, sportPts, supportPts, periodKey } from './clanContrib';

export type Scope = 'clan' | 'user';
export type Period = 'wk' | 'mo' | 'se' | 'all';
export const CLAN_CATS = ['sport', 'level', 'xp', 'power', 'prestige', 'fans', 'cup', 'stadiumCap', 'stadiumValue', 'stadiumLevel', 'economy', 'streak'] as const;
export const USER_CATS = ['sport', 'manager', 'xp', 'power', 'wins', 'cup', 'predict', 'support'] as const; // 'support' = destekçi puanı: doğrulanmış görev/klan katkısı/gönüllü etkinlik; GERÇEK PARA harcaması ile ilgisi yok, sportif puanla karışmaz
/** Bu kategoriler dönemle değişmez (anlık durum): 'now'. Sportif/tahmin dönemlidir. */
export const PERIODIC: Record<Scope, string[]> = { clan: ['sport'], user: ['sport', 'predict', 'support', 'wins'] };
export const SPORT_FRAMES = ['gold', 'silver', 'bronze'] as const;
export interface RowClan { id: number; name: string; tag: string; crest: string }
export interface Row { sim?: boolean; logo?: string; simId?: string; clubName?: string; rank: number; id: number; name: string; score: number; sub?: number; tag?: string; crest?: string; frame?: 'gold' | 'silver' | 'bronze' | null; lvl?: number; pid?: string; members?: number; clan?: RowClan; club?: { colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; logo?: string; short: string } }
export const PAGE_MAX = 50;
export interface SplashClan { rank: number; id: number; name: string; tag: string; crest: string; score: number; delta: number | null; sim?: boolean; logo?: string }
export interface SplashUser { clanId?: number; rank: number; id: number; name: string; tag: string; avatar: string; score: number; delta: number | null; sim?: boolean; logo?: string }
export const CALC_MS = 180 * 60_000; // hafta dönümü sonrası 3 saatlik "puanlar hesaplanıyor" penceresi (sunucu saatine bağlı; sunucu yeniden başlasa da hafta sınırından türetilir)
export interface SplashData { arena?: any | null; at: number; weekEndsAt?: number; calculating?: boolean; showSim?: boolean; aiLabels?: boolean; clans: SplashClan[]; users: SplashUser[]; me: { clan: { id: number; name: string; tag: string; crest: string; rank: number | null; delta: number | null; score?: number } | null; user: { rank: number | null; name: string; avatar: string; delta: number | null; score?: number } } | null }
type Raw = { sim?: boolean; logo?: string; simId?: string; clubName?: string; id: number; name: string; score: number; sub: number; tag?: string; crest?: string; lvl?: number; members?: number; clan?: RowClan; club?: Row['club'] };
export interface Sources { stadium?: (clanId: number) => Promise<{ level: number; capacity: number; value: number } | null>; power?: (uid: number) => Promise<number>; seats?: (clanId: number) => Promise<number>; simMembers?: (sid: string) => Promise<number> }

export interface RankCfg { disabled: { user: string[]; clan: string[] }; defaultCat: { user: string; clan: string }; pageSize: number; refreshSec: number; updatedAt?: number; by?: string }
export class GlobalRank {
  private cache = new Map<string, { at: number; rows: Raw[] }>();
  private inflight = new Map<string, Promise<Raw[]>>();
  private aiCache = new Map<string, { at: number; sig: string; p: Promise<any[]> }>();
  /** Yapay zekâ satırları her istekte yeniden hesaplanmasın: kısa süreli önbellek + eşzamanlı istek tekilleştirme. */
  private async aiRowsCached(scope: Scope, ttl: number): Promise<any[]> {
    const sig = JSON.stringify(await this.ai!.cfg().catch(() => null)); const e = this.aiCache.get(scope); if (e && e.sig === sig && this.now() - e.at < ttl) return e.p;
    const p = this.ai!.rows(scope).catch(() => [] as any[]); this.aiCache.set(scope, { at: this.now(), sig, p }); return p;
  }
  ai?: import('./aiRivals').AiRivals;
  pids?: { ensure(uid: number): Promise<string>; byCode(c: string): Promise<number | undefined> };
  constructor(private store: Store, private clans: ClanService, private contrib: ClanContrib, private src: Sources = {}, private now: () => number = Date.now, private ttlMs = 15_000) {}
  // --- Yönetilebilir sıralama ayarları (kategori aç/kapa, varsayılan kategori, liste sayısı, yenileme aralığı). Puan formülü sunucu sabitleridir (sportPts) ve burada DEĞİŞTİRİLEMEZ.
  friendIds?: (uid: number) => Promise<number[]>; audit?: (e: any) => void;
  async cfg(): Promise<RankCfg> { const c = ((await this.store.kvGet('rank:cfg')) as Partial<RankCfg> | undefined) || {}; return { disabled: { user: c.disabled?.user || [], clan: c.disabled?.clan || [] }, defaultCat: { user: c.defaultCat?.user || 'sport', clan: c.defaultCat?.clan || 'sport' }, pageSize: c.pageSize || 20, refreshSec: c.refreshSec || 15, updatedAt: c.updatedAt, by: c.by }; }
  async setCfg(p: { disabled?: { user?: string[]; clan?: string[] }; defaultCat?: { user?: string; clan?: string }; pageSize?: number; refreshSec?: number; reason?: string }, actor: string): Promise<{ ok: true; cfg: RankCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: RankCfg = { ...b, disabled: { ...b.disabled }, defaultCat: { ...b.defaultCat } };
    for (const sc of ['user', 'clan'] as const) { const all: readonly string[] = sc === 'clan' ? CLAN_CATS : USER_CATS; const d = p.disabled?.[sc]; if (d) { if (!Array.isArray(d) || d.some((x) => !all.includes(x))) return { ok: false, err: 'bad_category' }; n.disabled[sc] = [...new Set(d)]; } const dc = p.defaultCat?.[sc]; if (dc) { if (!all.includes(dc)) return { ok: false, err: 'bad_category' }; n.defaultCat[sc] = dc; } if (!all.some((c) => !n.disabled[sc].includes(c))) return { ok: false, err: 'all_disabled' }; if (n.disabled[sc].includes(n.defaultCat[sc])) n.defaultCat[sc] = all.find((c) => !n.disabled[sc].includes(c))!; }
    if (p.pageSize != null) { if (!Number.isInteger(p.pageSize) || p.pageSize < 5 || p.pageSize > PAGE_MAX) return { ok: false, err: 'bad_page_size' }; n.pageSize = p.pageSize; } if (p.refreshSec != null) { if (!Number.isInteger(p.refreshSec) || p.refreshSec < 5 || p.refreshSec > 3600) return { ok: false, err: 'bad_refresh' }; n.refreshSec = p.refreshSec; }
    n.updatedAt = this.now(); n.by = actor; await this.store.kvPut('rank:cfg', n); this.cache.clear(); this.aiCache.clear(); this.audit?.({ method: 'GAME', path: 'rank.cfg', admin: actor, before: { disabled: b.disabled, defaultCat: b.defaultCat, pageSize: b.pageSize, refreshSec: b.refreshSec }, after: { disabled: n.disabled, defaultCat: n.defaultCat, pageSize: n.pageSize, refreshSec: n.refreshSec }, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  isolate?: (uid: number) => Promise<boolean>; // test kariyeri sıralamadan ayrı tutulur
  private async userOk(uid: number) { const u = await this.store.byId(uid); if (!u || u.banned || u.guest) return null; if (this.isolate && (await this.isolate(uid))) return null; return u; }
  private async userSport(uid: number, per: Period, key?: string) { const { sp } = await this.contrib.stats(uid, per, key); return { pts: sportPts(sp), win: sp.win }; }
  private async collect(scope: Scope, cat: string, per: Period, key?: string): Promise<Raw[]> {
    const out: Raw[] = [];
    if (scope === 'clan') {
      for (const c of await this.clans.listClans()) { if (!c.members || !Object.keys(c.members).length) continue; if (cat === 'sport' && (per === 'wk' || per === 'all') && !(await this.clanEligible(c))) continue; const r = await this.clanScore(c, cat, per, key); if (r && r.score > 0) out.push({ id: c.id, name: c.name, tag: c.tag, crest: c.crest, lvl: c.centerLevel, members: Object.keys(c.members).length, ...r }); }
    } else {
      for (const u of await this.store.listUsers()) { if (!(await this.userOk(u.id))) continue; const r = await this.userScore(u.id, cat, per, key); if (r && r.score > 0) { const club = await this.store.clubOf(u.id); const cl = await this.clans.clanOf(u.id); const lvl = ((await this.store.kvGet(`level:${u.id}`)) as number | undefined) ?? u.managerLevel ?? 1; out.push({ id: u.id, name: this.clans.names ? await this.clans.names.name(u.id, u.username) : club?.name || u.username, lvl, clan: cl ? { id: cl.id, name: cl.name, tag: cl.tag, crest: cl.crest } : undefined, club: await crestOf(this.store, u.id).then((x) => (x ? { ...x, short: club?.short || '' } : undefined)), ...r }); } }
    }
    return out.sort((a, b) => b.score - a.score || b.sub - a.sub || a.id - b.id);
  }
  /** Sıralama koşulu: en az 5 geçerli üye (yapay zekâ üyeler dâhil) ve en az 1 tamamlanmış geçerli klan savaşı. */
  async clanEligible(c: Clan): Promise<boolean> {
    const n = Object.keys(c.members || {}).length + ((await this.src.seats?.(c.id)) || 0); if (n < 5) return false;
    const a = (await this.store.kvGet(`warall:${c.id}`)) as PtsDoc | undefined; if ((a?.played || 0) > 0) return true;
    const m = await this.clans.origin(c.id); if (m?.sid) { const o = (await this.store.kvGet(`simwar:${simNo(m.sid)}`)) as PtsDoc | undefined; if ((o?.played || 0) > 0) return true; }
    return false;
  }
  private async clanScore(c: Clan, cat: string, per: Period, key?: string): Promise<{ score: number; sub: number } | null> {
    switch (cat) {
      case 'sport': { let pts = 0, win = 0; if (per !== 'wk' && per !== 'all') for (const m of Object.values(c.members)) { const s = await this.userSport(m.userId, per, key); pts += s.pts; win += s.win; } /* haftalık/tüm zamanlar: yalnız klanın kendi tamamlanmış savaş puanı */ /* klan savaşı puanları (3/1/0) haftalık/tüm zamanlar klan sıralamasına yansır */ const mult = (await this.clans.cfg()).war.rankMult ?? 20; const wk = key ? (/^\d+$/.test(key) ? Number(key) : S.weekKey(Date.parse(key) + 12 * 3600_000)) : S.weekKey(this.now());
        if (per === 'wk' || per === 'all') { const d = (await this.store.kvGet(per === 'wk' ? `warwk:${c.id}:${wk}` : `warall:${c.id}`)) as PtsDoc | undefined; pts += warScore(d, mult); win += d?.mw || 0;
          /* yapay zekâ klanından dönüşen klan: aynı hafta dönüşümden önce kazanılan puan korunur */ const m = await this.clans.origin(c.id); if (m?.sid) { const o = (await this.store.kvGet(per === 'wk' ? `simwarw:${simNo(m.sid)}:${wk}` : `simwar:${simNo(m.sid)}`)) as PtsDoc | undefined; pts += warScore(o, mult); win += o?.mw || 0; } }
        return { score: pts, sub: win }; }
      case 'power': { if (!this.src.power) return null; const v: number[] = []; for (const m of Object.values(c.members)) v.push(await this.src.power(m.userId)); v.sort((a, b) => b - a); const top = v.slice(0, 11); return { score: top.length ? Math.round(top.reduce((a, b) => a + b, 0) / top.length) : 0, sub: v.length }; }
      case 'level': return { score: c.centerLevel || 0, sub: c.xp || 0 };
      case 'xp': return { score: Math.round(c.xp || 0), sub: c.centerLevel || 0 };
      case 'prestige': return { score: Math.round(c.prestige || 0), sub: c.xp || 0 };
      case 'fans': return { score: Math.round(c.fans || 0), sub: c.prestige || 0 };
      case 'cup': return { score: ((await this.store.kvGet(`trophies:${c.id}`)) as number | undefined) || 0, sub: c.prestige || 0 };
      case 'stadiumCap': case 'stadiumValue': case 'stadiumLevel': { const d = this.src.stadium ? await this.src.stadium(c.id) : null; if (!d) return null; return cat === 'stadiumCap' ? { score: d.capacity, sub: d.level } : cat === 'stadiumValue' ? { score: Math.round(d.value), sub: d.capacity } : { score: d.level, sub: d.capacity }; }
      case 'economy': return { score: Math.round(c.balance || 0), sub: c.prestige || 0 };
      case 'streak': return { score: c.stats?.streak || 0, sub: c.stats?.wins || 0 };
    } return null;
  }
  private async userScore(uid: number, cat: string, per: Period, key?: string): Promise<{ score: number; sub: number } | null> {
    switch (cat) {
      case 'sport': { const s = await this.userSport(uid, per, key); return { score: s.pts, sub: s.win }; }
      case 'manager': { const lv = ((await this.store.kvGet(`level:${uid}`)) as number | undefined) ?? 1; const xp = ((await this.store.kvGet(`mxp:${uid}`)) as any)?.accepted || 0; return { score: lv > 1 || xp > 0 ? lv : 0, sub: xp }; } // yalnız sunucunun kabul ettiği XP
      case 'xp': { const xp = ((await this.store.kvGet(`mxp:${uid}`)) as any)?.accepted || 0; return { score: Math.round(xp), sub: 0 }; } // yalnız sunucunun kabul ettiği XP
      case 'wins': { const s = await this.userSport(uid, per); return { score: s.win, sub: s.pts }; }
      case 'support': { const { su } = await this.contrib.stats(uid, per); return { score: supportPts(su), sub: su.checkin + su.practice }; }
      case 'power': { if (!this.src.power) return null; return { score: await this.src.power(uid), sub: 0 }; }
      case 'cup': { const h = ((await this.store.kvGet(`prizehist:${uid}`)) as { rank: number }[] | undefined) || []; return { score: h.filter((x) => x.rank === 1).length, sub: h.length }; }
      case 'predict': { const u = (await this.store.kvGet(`skx:${uid}`)) as any; if (!u) return null; const t = this.now(); if (per === 'all') return { score: u.tp || 0, sub: u.correct || 0 }; const key = ({ wk: weekKey(t), mo: new Date(t).toISOString().slice(0, 7), se: String(new Date(t).getUTCMonth() >= 6 ? new Date(t).getUTCFullYear() : new Date(t).getUTCFullYear() - 1) } as any)[per]; const c = u.per?.[({ wk: 'week', mo: 'month', se: 'season' } as any)[per]]; return { score: c && c.key === key ? c.tp : 0, sub: u.correct || 0 }; }
    } return null;
  }
  /** Belirli bir haftanın GERÇEK ilk n sırası (simülasyon, yasaklı, misafir ve test karantinası hariç). */
  async weekTop(scope: Scope, wk: number, n: number, withAi = false): Promise<{ rank: number; id: number; score: number; sim?: boolean; simId?: string; name?: string }[]> { return (await this.weekRows(scope, wk, withAi)).slice(0, n).map((r, i) => ({ rank: i + 1, id: r.id, score: r.score, ...(r.sim ? { sim: true, simId: r.simId, name: r.name } : {}) })); }
  /** Geçmiş haftanın kesin sıralaması. Klanlarda yapay zekâ klanları da (savaş puanlarıyla) yer alabilir; sıralama ekranıyla aynı düzen. */
  private async weekRows(scope: Scope, wk: number, withAi: boolean): Promise<Raw[]> { const real = await this.collect(scope, 'sport', 'wk', String(wk)); if (!withAi || scope !== 'clan' || !this.ai) return real; return this.merge(real, (await this.ai.clanRowsAt(wk).catch(() => [])).filter((r) => r.score > 0)); }
  private merge(real: Raw[], ai: { id: number; name: string; score: number; sub: number; tag?: string; lvl: number; logo: string; simId: string; club?: string }[]): Raw[] { return [...real, ...ai.map((a) => ({ id: a.id, name: a.name, score: a.score, sub: a.sub, tag: a.tag, lvl: a.lvl, logo: a.logo, simId: a.simId, clubName: a.club, sim: true } as Raw))].sort((a, b) => b.score - a.score || (a.sim ? 1 : 0) - (b.sim ? 1 : 0) || b.sub - a.sub || a.id - b.id); }
  /** TEK KAYNAK: bu haftanın görünen ilk üçü (sıralama ekranı, giriş ekranı ve isim/TAG efektleri aynı tabloyu kullanır). */
  async podium(): Promise<{ users: { rank: number; id: number }[]; clans: { rank: number; id: number }[] }> { const f = async (scope: Scope) => { const b = await this.board(0, { scope, cat: 'sport', period: 'wk', size: 3 }); return 'error' in b ? [] : b.rows.filter((r) => r.score > 0).map((r) => ({ rank: r.rank, id: r.id })); }; return { users: await f('user'), clans: await f('clan') }; }
  /** Bu haftanın klan puanı ve genel sırası (klan listesi/klan profili). */
  async clanWeek(): Promise<Map<number, { rank: number; score: number }>> { const out = new Map<number, { rank: number; score: number }>(); for (let p = 1; p <= 40; p++) { const b = await this.board(0, { scope: 'clan', cat: 'sport', period: 'wk', size: PAGE_MAX, page: p }); if ('error' in b) break; for (const r of b.rows) /* V4.3.242: yapay zekâ klanları da (negatif kimlik) */ out.set(r.id, { rank: r.rank, score: r.score }); if (p * PAGE_MAX >= b.total) break; } return out; }
  /** O hafta sportif puanı olan klan üyeleri ("uygun aktif üye"). */
  async activeMembers(c: Clan, wk: number): Promise<number[]> { const out: number[] = []; for (const m of Object.values(c.members)) { if (!(await this.userOk(m.userId))) continue; if ((await this.userSport(m.userId, 'wk', String(wk))).pts > 0) out.push(m.userId); } return out; }
  /** Sayfalı tablo + benim sıram. İstemci puan gönderemez: bu sınıfta yazma yolu yoktur. */
  /** Gerçek (simülasyon HARİÇ) hafta etkinliği: o haftada sportif puanı > 0 olan gerçek oyuncu/klan sayısı. */
  async realCount(scope: Scope, wk: number): Promise<number> { return (await this.collect(scope, 'sport', 'wk', String(wk))).length; }
  async board(uid: number, q: { scope: Scope; cat: string; period?: Period; page?: number; size?: number; search?: string; filter?: 'global' | 'country' | 'friends'; ai?: boolean }): Promise<{ scope: Scope; cat: string; period: string; total: number; page: number; size: number; rows: Row[]; realTotal?: number; aiCount?: number; aiLabels?: boolean; me: { generalRank?: number | null; rank: number | null; id: number | null; score: number; name?: string; gap?: number | null; lvl?: number; club?: any; crest?: string; clan?: any }; sportFrames: boolean; calculating?: boolean } | { error: string }> {
    const cats: readonly string[] = q.scope === 'clan' ? CLAN_CATS : USER_CATS; if (!cats.includes(q.cat)) return { error: 'invalid_category' }; const rc = await this.cfg(); if (rc.disabled[q.scope].includes(q.cat)) return { error: 'category_disabled' };
    const per: Period = PERIODIC[q.scope].includes(q.cat) ? (q.period && ['wk', 'mo', 'se', 'all'].includes(q.period) ? q.period : 'wk') : 'all'; const size = Math.max(1, Math.min(PAGE_MAX, Math.floor(q.size || rc.pageSize || 20))), page = Math.max(1, Math.floor(q.page || 1));
    { const cw = this.calculating(); if (per === 'wk' && q.cat === 'sport' && cw.on) return { scope: q.scope, cat: q.cat, period: per, total: 0, page: 1, size, rows: [], me: { rank: null, id: null, score: 0 }, sportFrames: false, calculating: true }; } /* V4.3.165: hafta dönümünde puanlar hesaplanırken liste boş */
    const ck = `${q.scope}:${q.cat}:${per}`; let ent = this.cache.get(ck); const ttl = rc.updatedAt ? rc.refreshSec * 1000 : this.ttlMs; if (!ent || this.now() - ent.at >= ttl) { let pr = this.inflight.get(ck); if (!pr) { pr = this.collect(q.scope, q.cat, per).finally(() => this.inflight.delete(ck)); this.inflight.set(ck, pr); } const at0 = this.now(); const rows0 = await pr; ent = { at: at0, rows: rows0 }; this.cache.set(ck, ent); }
    const all = ent.rows; const myId = q.scope === 'clan' ? (await this.clans.clanIdOf(uid)) ?? null : uid; const idx = myId == null ? -1 : all.findIndex((r) => r.id === myId); const sportFrames = q.cat === 'sport';
    // Arama gerçek sırayı bozmaz: eşleşenlerin sırası tüm listedeki GERÇEK sırasıdır.
    const term = String(q.search || '').trim().toLocaleLowerCase('tr-TR').slice(0, 40); const pq = normPid(term); const pu = pq && this.pids ? await this.pids.byCode(pq) : undefined;
    // Filtreler (Arkadaşlar / Ülke) gerçek global sırayı KORUR; yalnız görünen kümeyi daraltır. Yalnız kullanıcı sıralamasında; veri yoksa süzgeç boş küme döner (sahte sonuç yok).
    let allow: Set<number> | null = null; if (q.scope === 'user' && q.filter === 'friends') allow = new Set([...(this.friendIds ? await this.friendIds(uid) : []), uid]); else if (q.scope === 'user' && q.filter === 'country') { const my = (await this.store.clubOf(uid))?.country; allow = new Set(); if (my) for (const r of all) if ((await this.store.clubOf(r.id))?.country === my) allow.add(r.id); }
    // Aşama 63: simülasyon rakipler YALNIZ haftalık sportif genel görünümde ve süzgeçsiz listelenir. Gerçek sıra/ödül sırası (`all`, `idx`) yalnız gerçek oyunculardan hesaplanır.
    const aiRows = this.ai && q.ai !== false && per === 'wk' && q.cat === 'sport' && !allow ? (await this.aiRowsCached(q.scope, ttl)).filter((r) => q.scope === 'user' || r.score > 0) : [];
    const gen: Raw[] = aiRows.length ? this.merge(all, aiRows) : all; const gIdx = myId == null ? -1 : gen.findIndex((r) => r.id === myId);
    const base = allow ? all.map((r, i) => ({ r, rank: i + 1 })).filter(({ r }) => allow!.has(r.id)) : gen.map((r, i) => ({ r, rank: i + 1 }));
    const view = term ? base.filter(({ r }) => r.id === pu || r.name.toLocaleLowerCase('tr-TR').includes(term) || (r.tag || '').toLocaleLowerCase('tr-TR') === term || (r.clan?.name || '').toLocaleLowerCase('tr-TR').includes(term)) : base;
    const rows: Row[] = []; for (const { r, rank } of view.slice((page - 1) * size, page * size)) rows.push({ rank, id: r.id, name: r.name, score: r.score, sub: r.sub, tag: r.tag, crest: r.crest, lvl: r.lvl, /* V4.3.39: üye sayısı sıralamada gösterilmiyor; satır başına ağır sim klan sorgusu (simMembers) kaldırıldı */ members: q.scope === 'clan' ? undefined : r.members, clan: r.clan, club: r.club, pid: q.scope === 'user' && !r.sim ? await this.pids?.ensure(r.id) : undefined, sim: r.sim ? true : undefined, logo: r.logo, simId: r.simId, clubName: r.clubName, frame: sportFrames && rank <= 3 ? SPORT_FRAMES[rank - 1] : null });
    const mine = idx >= 0 ? all[idx] : undefined;
    return { scope: q.scope, cat: q.cat, period: per === 'all' && !PERIODIC[q.scope].includes(q.cat) ? 'now' : per, total: view.length, page, size, rows, realTotal: all.length, aiCount: aiRows.length, aiLabels: aiRows.length > 0 ? !!(await this.ai!.cfg().catch(() => null))?.aiLabels : false, me: { generalRank: gIdx >= 0 ? gIdx + 1 : null, rank: q.scope === 'clan' && aiRows.length ? (gIdx >= 0 ? gIdx + 1 : null) : idx >= 0 ? idx + 1 : null, id: myId, score: mine ? mine.score : 0, name: mine?.name, gap: q.scope === 'clan' && aiRows.length ? (gIdx > 0 ? gen[gIdx - 1].score - gen[gIdx].score : null) : idx > 0 ? all[idx - 1].score - all[idx].score : null, lvl: mine?.lvl, club: mine?.club, crest: mine?.crest, clan: mine?.clan }, sportFrames };
  }

  /** Açılış ekranı (V3.11): herkese açık, girişsiz. İlk 5 klan + ilk 5 menajer (sportif, tüm zamanlar), önceki sıra anlık görüntüsü (günlük) ve — oturum varsa — kendi sıram.
   *  Puan hesaplaması DEĞİŞMEZ: board() sonuçları kullanılır. Önceki veri yoksa `delta` null döner (istemci gösterim yapmaz). */
  /** GEÇİCİ ÖNİZLEME: açılış panelinde sıralaması boş kalan (puanı olmayan) mevcut klan/menajerleri 0 puanla listeye ekler; tasarımı görmek içindir.
   *  Kapatmak için sunucu ortamında SPLASH_PREVIEW=0. Banlı hesap listelenmez; sıralama puanı/ödülü etkilemez, kaydedilmez. */
  previewFill = process.env.SPLASH_PREVIEW !== '0';
  /** V4.3.261: Online Arena haftalık sıralaması (arena servisinin tek listesi; bu servisin puanlarına karışmaz). */ arena?: (uid: number | null) => Promise<any | null>;
  async splash(uid: number | null): Promise<SplashData> {
    const t = this.now(); const SNAP = 24 * 3600_000; const acfg = this.ai ? await this.ai.cfg().catch(() => null) : null;
    const showSim = !!(this.ai && acfg && acfg.aiActive !== false && acfg.showOnSplash !== false); const N = Math.max(1, Math.min(10, Number(acfg?.splashCount) || 10));
    // Giriş ekranı = oyundaki haftalık sıralama (AYNI board çağrısı; ayrı puan sistemi yok). Simülasyon satırları yalnız yönetim ayarı açıksa ve etiketli gelir. Sıfır puanlılar ve tekrarlar elenir.
    const take = (b: any) => { const seen = new Set<string>(); const rows: Row[] = []; for (const r of b.rows as Row[]) { if (!(r.score > 0)) continue; if (r.sim && !showSim) continue; const k = r.sim ? `s:${r.simId || r.id}` : `r:${r.id}`; if (seen.has(k)) continue; seen.add(k); rows.push({ ...r, rank: rows.length + 1 }); if (rows.length >= N) break; } return { ...b, rows }; };
    const board = async (scope: Scope) => take(await this.board(0, { scope, cat: 'sport', period: 'wk', size: PAGE_MAX, ai: showSim }));
    const cb: any = await board('clan'); const ub: any = await board('user');
    const keyOf = (r: Row) => (r.sim ? `s${r.simId || r.id}` : String(r.id));
    const cur = { at: t, clan: Object.fromEntries((cb.rows as Row[]).map((r) => [keyOf(r), r.rank])), user: Object.fromEntries((ub.rows as Row[]).map((r) => [keyOf(r), r.rank])) };
    const calcOn = this.calculating().on;
    let snap = ((await this.store.kvGet('rank:splashsnap2')) as { cur: typeof cur; prev?: typeof cur } | undefined) || { cur };
    if (!calcOn && t - snap.cur.at >= SNAP) { snap = { prev: snap.cur, cur }; await this.store.kvPut('rank:splashsnap2', snap); } else if (!calcOn && !(await this.store.kvGet('rank:splashsnap2'))) await this.store.kvPut('rank:splashsnap2', snap);
    const delta = (kind: 'clan' | 'user', id: number, rank: number, k?: string): number | null => { const pr = (snap.prev as any)?.[kind]?.[k ?? String(id)]; return pr == null ? null : pr - rank; }; // + = yükseldi
    const clans: SplashClan[] = (cb.rows as Row[]).map((r) => ({ rank: r.rank, id: r.id, name: r.name, tag: r.tag || '', crest: r.crest || '', score: r.score, delta: delta('clan', r.id, r.rank, keyOf(r)), ...(r.sim ? { sim: true, logo: r.logo || '' } : {}) }));
    /* V4.3.234: açılışta da sıralama ekranıyla aynı ad (kulüp adı); "Misafir1234" gibi iç hesap adı gösterilmez */ const shown = async (id: number, fb: string) => (this.clans.names ? await this.clans.names.name(id, fb) : fb);
    const users: SplashUser[] = [];
    for (const r of (ub.rows as Row[])) { if (r.sim) { users.push({ rank: r.rank, id: r.id, name: r.clubName || r.name, tag: '', avatar: '', score: r.score, delta: delta('user', r.id, r.rank, keyOf(r)), sim: true, logo: r.logo || '' }); continue; } const u = await this.store.byId(r.id); const cl = await this.clans.clanOf(r.id); const av = ((await this.store.kvGet(`avatar:${r.id}`)) as string | undefined) || ''; users.push({ rank: r.rank, id: r.id, name: await shown(r.id, u?.username || r.name), tag: cl?.tag || '', clanId: cl?.id, avatar: av, score: r.score, delta: delta('user', r.id, r.rank), }); }
    let me: SplashData['me'] = null;
    if (uid != null) { const cl = await this.clans.clanOf(uid); const cr = cl ? (cb.rows as Row[]).find((r) => r.id === cl.id) : undefined; const ur = (ub.rows as Row[]).find((r) => r.id === uid); const u = await this.store.byId(uid);
      /* V4.3.194: ilk 10'da olmasam da gerçek sıram ve puanım görünsün (aynı haftalık board; ayrı puan sistemi yok) */
      const mine = async (scope: Scope) => { try { const m: any = await this.board(uid, { scope, cat: 'sport', period: 'wk', size: 5, ai: showSim }); const me = m?.me; if (!me || calcOn || !(me.score > 0)) return { rank: null as number | null, score: 0 }; const rk = showSim ? (me.generalRank ?? me.rank) : me.rank; return { rank: typeof rk === 'number' && rk > 0 ? rk : null, score: me.score as number }; } catch { return { rank: null as number | null, score: 0 }; } };
      const mc = cl && !cr ? await mine('clan') : null; const mu = !ur ? await mine('user') : null;
      me = { clan: cl ? { id: cl.id, name: cl.name, tag: cl.tag, crest: cl.crest || '', rank: cr ? cr.rank : mc?.rank ?? null, delta: cr ? delta('clan', cl.id, cr.rank) : null, ...(cr ? { score: cr.score } : mc && mc.rank ? { score: mc.score } : {}) } : null, user: { rank: ur ? ur.rank : mu?.rank ?? null, name: await shown(uid, u?.username || ''), avatar: ((await this.store.kvGet(`avatar:${uid}`)) as string | undefined) || '', delta: ur ? delta('user', uid, ur.rank) : null, ...(ur ? { score: ur.score } : mu && mu.rank ? { score: mu.score } : {}) } }; }
    return { at: t, ...(calcOn ? { calculating: true } : { weekEndsAt: this.weekInfo().endsAt }), showSim, aiLabels: !!acfg?.aiLabels, clans, users, me, arena: this.arena ? await this.arena(uid).catch(() => null) : null };
  }
  // ───────── V4.0.7 Aşama 8: sade haftalık sıralama (yalnız doğrulanmış sunucu olaylarından gelen haftalık sportif puan) ─────────
  /** Haftanın sınırı: Europe/Istanbul pazartesi 00:00 (depolama UTC ms). Sınır S.weekKey ile aynı kaynaktan bulunur; ayrı saat kuralı yoktur. */
  weekInfo() { const t = this.now(); const k = S.weekKey(t); let lo = t, hi = t + 8 * 86_400_000; while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); S.weekKey(m) > k ? (hi = m) : (lo = m); } return { key: k, endsAt: hi, serverNow: t }; }
  /** V4.3.165: Hafta dönümünden sonra savaş/maç puanlarının oturması için (varsayılan 90 dk) yeni hafta listesi boş ve "puanlar hesaplanıyor" gösterilir; arşiv de bu süre dolunca kesinleşir. */
  calculating(): { on: boolean; until: number; startedAt: number } { const w = this.weekInfo(); const startedAt = w.endsAt - 7 * 86_400_000; const until = startedAt + CALC_MS; return { on: w.serverNow < until, until, startedAt }; }
  /** Geçen hafta sekmesi: arşivlenmiş kesin sonuçlar (yeni haftadan etkilenmez) + çağıranın kendi klanı/kendisi. */
  async lastWeekView(uid: number, scope: Scope): Promise<any> {
    const cw = this.calculating(); const key = Number(S.weekKey(this.now())) - (cw.on ? 2 : 1); const a = await this.shownWeek(); const pend = cw.on ? { pending: true } : {};
    if (!a || a.week !== key) return { week: key, calculating: false, rows: [], me: null, closedAt: null, ...pend };
    const list: any[] = scope === 'clan' ? a.clans : a.users; let myId: number | null = null; if (scope === 'clan') { const cl = await this.clans.clanOf(uid); myId = cl ? cl.id : null; } else myId = uid;
    const mine = myId != null ? list.find((r) => r.id === myId) : undefined; return { week: a.week, closedAt: a.closedAt, calculating: false, rows: list, me: mine ? { rank: mine.rank, score: mine.score, id: mine.id, name: mine.name } : { rank: null, score: 0, id: myId }, endsAt: cw.startedAt, ...pend };
  }
  /** Geçen haftayı kesin sıralamayla arşivler (ilk 100; tek kez, tekrar çağrı etkisiz). Yalnız haftalık puan arşivlenir; bakiye/EXP/seviye vb. dokunulmaz. */
  async closeWeek(): Promise<{ week: number; users: number; clans: number } | null> {
    /* V4.3.168: arşiv hafta dönümünde hemen kesinleşir (yeni puanlar olay zamanına göre yeni haftaya yazılır); geçen hafta sonuçlarına hesaplama döneminde de erişilebilir. */
    const prev = S.weekKey(this.now()) - 1; const key = `rank:wkarch:${prev}`; if (await this.store.kvGet(key)) return null;
    const mk = async (scope: Scope) => (await this.weekRows(scope, prev, true)).slice(0, 100).map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, tag: r.tag || '', crest: r.crest || (r.sim && r.logo ? `ai:${r.logo}` : ''), score: r.score, ...(r.sim ? { sim: true } : {}) }));
    const doc = { week: prev, closedAt: this.now(), users: await mk('user'), clans: await mk('clan') };
    if (!(await this.store.kvPutIfAbsent(key, doc))) return null; await this.store.kvPut('rank:wkarch:last', prev); this.audit?.({ method: 'GAME', path: 'rank.week.close', admin: 'system', after: { week: prev, users: doc.users.length, clans: doc.clans.length } });
    return { week: prev, users: doc.users.length, clans: doc.clans.length };
  }
  async lastWeek(): Promise<{ week: number; closedAt: number; users: any[]; clans: any[] } | null> { await this.closeWeek(); const k = await this.store.kvGet('rank:wkarch:last') as number | undefined; return k ? ((await this.store.kvGet(`rank:wkarch:${k}`)) as any) || null : null; }
  /** V4.3.231: oyuncuya "geçen hafta" olarak gösterilen arşiv. "Puanlar hesaplanıyor" sürerken yeni biten haftanın sonucu gösterilmez; bir önceki haftanın kesin sonucu kalır. Arşivleme anı ve ödüller değişmez. */
  async shownWeek(): Promise<{ week: number; closedAt: number; users: any[]; clans: any[] } | null> { const a = await this.lastWeek(); if (!this.calculating().on) return a; return ((await this.store.kvGet(`rank:wkarch:${Number(S.weekKey(this.now())) - 2}`)) as any) || null; }
  /** Geçmiş haftalar (admin): hafta no, kapanış zamanı, ilk 3. */
  async weekHistory(n = 12) { await this.closeWeek(); const last = ((await this.store.kvGet('rank:wkarch:last')) as number | undefined) || 0; const out: any[] = []; for (let w = last; w > 0 && out.length < n && w > last - 60; w--) { const d: any = await this.store.kvGet(`rank:wkarch:${w}`); if (d) out.push({ week: d.week, closedAt: d.closedAt, users: d.users.slice(0, 3), clans: d.clans.slice(0, 3) }); } return out; }
  invalidate() { this.cache.clear(); this.aiCache.clear(); }
}
const weekKey = (t: number) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }; // SkorX'in hafta anahtarıyla aynı
void S; void periodKey;
