// 40/64 global sıralamalar: YALNIZ sunucu olaylarından beslenen gerçek çevrimiçi klan/menajer tabloları. Bot, yerel (doğrulanmamış) kayıt ve istemci beyanı sıralamaya girmez.
// Sportif çerçeve (altın/gümüş/bronz) yalnız SPORTİF tablodan gelir; ekonomi/stadyum/taraftar liderliği sportif çerçeve vermez. Eşitlik: skor → ikincil ölçüt → kimlik (küçük önce).
import * as S from '@fi/shared';
import type { Store } from './store';
import type { ClanService, Clan } from './clan';
import { ClanContrib, sportPts, supportPts, periodKey } from './clanContrib';

export type Scope = 'clan' | 'user';
export type Period = 'wk' | 'mo' | 'se' | 'all';
export const CLAN_CATS = ['sport', 'power', 'prestige', 'fans', 'cup', 'stadiumCap', 'stadiumValue', 'stadiumLevel', 'economy', 'streak'] as const;
export const USER_CATS = ['sport', 'manager', 'power', 'cup', 'predict', 'support'] as const; // 'support' = destekçi puanı: doğrulanmış görev/klan katkısı/gönüllü etkinlik; GERÇEK PARA harcaması ile ilgisi yok, sportif puanla karışmaz
/** Bu kategoriler dönemle değişmez (anlık durum): 'now'. Sportif/tahmin dönemlidir. */
export const PERIODIC: Record<Scope, string[]> = { clan: ['sport'], user: ['sport', 'predict', 'support'] };
export const SPORT_FRAMES = ['gold', 'silver', 'bronze'] as const;
export interface RowClan { id: number; name: string; tag: string; crest: string }
export interface Row { rank: number; id: number; name: string; score: number; sub?: number; tag?: string; crest?: string; frame?: 'gold' | 'silver' | 'bronze' | null; lvl?: number; members?: number; clan?: RowClan; club?: { colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; short: string } }
export const PAGE_MAX = 50;
export interface SplashClan { rank: number; id: number; name: string; tag: string; crest: string; score: number; delta: number | null }
export interface SplashUser { rank: number; id: number; name: string; tag: string; avatar: string; score: number; delta: number | null }
export interface SplashData { at: number; clans: SplashClan[]; users: SplashUser[]; me: { clan: { id: number; name: string; tag: string; crest: string; rank: number | null; delta: number | null } | null; user: { rank: number | null; name: string; avatar: string; delta: number | null } } | null }
type Raw = { id: number; name: string; score: number; sub: number; tag?: string; crest?: string; lvl?: number; members?: number; clan?: RowClan; club?: Row['club'] };
export interface Sources { stadium?: (clanId: number) => Promise<{ level: number; capacity: number; value: number } | null>; power?: (uid: number) => Promise<number> }

export class GlobalRank {
  private cache = new Map<string, { at: number; rows: Raw[] }>();
  constructor(private store: Store, private clans: ClanService, private contrib: ClanContrib, private src: Sources = {}, private now: () => number = Date.now, private ttlMs = 15_000) {}
  private async userOk(uid: number) { const u = await this.store.byId(uid); return u && !u.banned && !u.guest ? u : null; }
  private async userSport(uid: number, per: Period) { const { sp } = await this.contrib.stats(uid, per); return { pts: sportPts(sp), win: sp.win }; }
  private async collect(scope: Scope, cat: string, per: Period): Promise<Raw[]> {
    const out: Raw[] = [];
    if (scope === 'clan') {
      for (const c of await this.clans.listClans()) { if (!c.members || !Object.keys(c.members).length) continue; const r = await this.clanScore(c, cat, per); if (r && r.score > 0) out.push({ id: c.id, name: c.name, tag: c.tag, crest: c.crest, lvl: c.centerLevel, members: Object.keys(c.members).length, ...r }); }
    } else {
      for (const u of await this.store.listUsers()) { if (!(await this.userOk(u.id))) continue; const r = await this.userScore(u.id, cat, per); if (r && r.score > 0) { const club = await this.store.clubOf(u.id); const cl = await this.clans.clanOf(u.id); const lvl = ((await this.store.kvGet(`level:${u.id}`)) as number | undefined) ?? u.managerLevel ?? 1; out.push({ id: u.id, name: club?.name || u.username, lvl, clan: cl ? { id: cl.id, name: cl.name, tag: cl.tag, crest: cl.crest } : undefined, club: club ? { colors: club.colors, emblem: club.emblem, short: club.short } : undefined, ...r }); } }
    }
    return out.sort((a, b) => b.score - a.score || b.sub - a.sub || a.id - b.id);
  }
  private async clanScore(c: Clan, cat: string, per: Period): Promise<{ score: number; sub: number } | null> {
    switch (cat) {
      case 'sport': { let pts = 0, win = 0; for (const m of Object.values(c.members)) { const s = await this.userSport(m.userId, per); pts += s.pts; win += s.win; } return { score: pts, sub: win }; }
      case 'power': { if (!this.src.power) return null; const v: number[] = []; for (const m of Object.values(c.members)) v.push(await this.src.power(m.userId)); v.sort((a, b) => b - a); const top = v.slice(0, 11); return { score: top.length ? Math.round(top.reduce((a, b) => a + b, 0) / top.length) : 0, sub: v.length }; }
      case 'prestige': return { score: Math.round(c.prestige || 0), sub: c.xp || 0 };
      case 'fans': return { score: Math.round(c.fans || 0), sub: c.prestige || 0 };
      case 'cup': return { score: ((await this.store.kvGet(`trophies:${c.id}`)) as number | undefined) || 0, sub: c.prestige || 0 };
      case 'stadiumCap': case 'stadiumValue': case 'stadiumLevel': { const d = this.src.stadium ? await this.src.stadium(c.id) : null; if (!d) return null; return cat === 'stadiumCap' ? { score: d.capacity, sub: d.level } : cat === 'stadiumValue' ? { score: Math.round(d.value), sub: d.capacity } : { score: d.level, sub: d.capacity }; }
      case 'economy': return { score: Math.round(c.balance || 0), sub: c.prestige || 0 };
      case 'streak': return { score: c.stats?.streak || 0, sub: c.stats?.wins || 0 };
    } return null;
  }
  private async userScore(uid: number, cat: string, per: Period): Promise<{ score: number; sub: number } | null> {
    switch (cat) {
      case 'sport': { const s = await this.userSport(uid, per); return { score: s.pts, sub: s.win }; }
      case 'manager': { const lv = ((await this.store.kvGet(`level:${uid}`)) as number | undefined) ?? 1; const xp = ((await this.store.kvGet(`mxp:${uid}`)) as any)?.accepted || 0; return { score: lv > 1 || xp > 0 ? lv : 0, sub: xp }; } // yalnız sunucunun kabul ettiği XP
      case 'support': { const { su } = await this.contrib.stats(uid, per); return { score: supportPts(su), sub: su.checkin + su.practice }; }
      case 'power': { if (!this.src.power) return null; return { score: await this.src.power(uid), sub: 0 }; }
      case 'cup': { const h = ((await this.store.kvGet(`prizehist:${uid}`)) as { rank: number }[] | undefined) || []; return { score: h.filter((x) => x.rank === 1).length, sub: h.length }; }
      case 'predict': { const u = (await this.store.kvGet(`skx:${uid}`)) as any; if (!u) return null; const t = this.now(); if (per === 'all') return { score: u.tp || 0, sub: u.correct || 0 }; const key = ({ wk: weekKey(t), mo: new Date(t).toISOString().slice(0, 7), se: String(new Date(t).getUTCMonth() >= 6 ? new Date(t).getUTCFullYear() : new Date(t).getUTCFullYear() - 1) } as any)[per]; const c = u.per?.[({ wk: 'week', mo: 'month', se: 'season' } as any)[per]]; return { score: c && c.key === key ? c.tp : 0, sub: u.correct || 0 }; }
    } return null;
  }
  /** Sayfalı tablo + benim sıram. İstemci puan gönderemez: bu sınıfta yazma yolu yoktur. */
  async board(uid: number, q: { scope: Scope; cat: string; period?: Period; page?: number; size?: number }): Promise<{ scope: Scope; cat: string; period: string; total: number; page: number; size: number; rows: Row[]; me: { rank: number | null; id: number | null; score: number; name?: string }; sportFrames: boolean } | { error: string }> {
    const cats: readonly string[] = q.scope === 'clan' ? CLAN_CATS : USER_CATS; if (!cats.includes(q.cat)) return { error: 'invalid_category' };
    const per: Period = PERIODIC[q.scope].includes(q.cat) ? (q.period && ['wk', 'mo', 'se', 'all'].includes(q.period) ? q.period : 'wk') : 'all'; const size = Math.max(1, Math.min(PAGE_MAX, Math.floor(q.size || 20))), page = Math.max(1, Math.floor(q.page || 1));
    const ck = `${q.scope}:${q.cat}:${per}`; let ent = this.cache.get(ck); if (!ent || this.now() - ent.at >= this.ttlMs) { ent = { at: this.now(), rows: await this.collect(q.scope, q.cat, per) }; this.cache.set(ck, ent); }
    const all = ent.rows; const myId = q.scope === 'clan' ? (await this.clans.clanIdOf(uid)) ?? null : uid; const idx = myId == null ? -1 : all.findIndex((r) => r.id === myId); const sportFrames = q.cat === 'sport';
    const rows: Row[] = all.slice((page - 1) * size, page * size).map((r, i) => { const rank = (page - 1) * size + i + 1; return { rank, id: r.id, name: r.name, score: r.score, sub: r.sub, tag: r.tag, crest: r.crest, lvl: r.lvl, members: r.members, clan: r.clan, club: r.club, frame: sportFrames && rank <= 3 ? SPORT_FRAMES[rank - 1] : null }; });
    return { scope: q.scope, cat: q.cat, period: per === 'all' && !PERIODIC[q.scope].includes(q.cat) ? 'now' : per, total: all.length, page, size, rows, me: { rank: idx >= 0 ? idx + 1 : null, id: myId, score: idx >= 0 ? all[idx].score : 0, name: idx >= 0 ? all[idx].name : undefined }, sportFrames };
  }

  /** Açılış ekranı (V3.11): herkese açık, girişsiz. İlk 5 klan + ilk 5 menajer (sportif, tüm zamanlar), önceki sıra anlık görüntüsü (günlük) ve — oturum varsa — kendi sıram.
   *  Puan hesaplaması DEĞİŞMEZ: board() sonuçları kullanılır. Önceki veri yoksa `delta` null döner (istemci gösterim yapmaz). */
  /** GEÇİCİ ÖNİZLEME: açılış panelinde sıralaması boş kalan (puanı olmayan) mevcut klan/menajerleri 0 puanla listeye ekler; tasarımı görmek içindir.
   *  Kapatmak için sunucu ortamında SPLASH_PREVIEW=0. Banlı hesap listelenmez; sıralama puanı/ödülü etkilemez, kaydedilmez. */
  previewFill = process.env.SPLASH_PREVIEW !== '0';
  async splash(uid: number | null): Promise<SplashData> {
    const t = this.now(); const SNAP = 24 * 3600_000;
    const cb: any = await this.board(0, { scope: 'clan', cat: 'sport', period: 'all', size: PAGE_MAX }); const ub: any = await this.board(0, { scope: 'user', cat: 'sport', period: 'all', size: PAGE_MAX });
    const cur = { at: t, clan: Object.fromEntries((cb.rows as Row[]).map((r) => [r.id, r.rank])), user: Object.fromEntries((ub.rows as Row[]).map((r) => [r.id, r.rank])) };
    let snap = ((await this.store.kvGet('rank:splashsnap')) as { cur: typeof cur; prev?: typeof cur } | undefined) || { cur };
    if (t - snap.cur.at >= SNAP) { snap = { prev: snap.cur, cur }; await this.store.kvPut('rank:splashsnap', snap); } else if (!(await this.store.kvGet('rank:splashsnap'))) await this.store.kvPut('rank:splashsnap', snap);
    const delta = (kind: 'clan' | 'user', id: number, rank: number): number | null => { const pr = snap.prev?.[kind]?.[id]; return pr == null ? null : pr - rank; }; // + = yükseldi
    const clans: SplashClan[] = (cb.rows as Row[]).slice(0, 5).map((r) => ({ rank: r.rank, id: r.id, name: r.name, tag: r.tag || '', crest: r.crest || '', score: r.score, delta: delta('clan', r.id, r.rank) }));
    const users: SplashUser[] = [];
    for (const r of (ub.rows as Row[]).slice(0, 5)) { const u = await this.store.byId(r.id); const cl = await this.clans.clanOf(r.id); const av = ((await this.store.kvGet(`avatar:${r.id}`)) as string | undefined) || ''; users.push({ rank: r.rank, id: r.id, name: u?.username || r.name, tag: cl?.tag || '', avatar: av, score: r.score, delta: delta('user', r.id, r.rank) }); }
    if (this.previewFill) {
      const have = new Set(clans.map((c) => c.id)); const extra = (await this.clans.listClans()).filter((c) => !have.has(c.id) && Object.keys(c.members).length).sort((a, b) => b.prestige - a.prestige || a.id - b.id);
      for (const c of extra) { if (clans.length >= 5) break; clans.push({ rank: clans.length + 1, id: c.id, name: c.name, tag: c.tag || '', crest: c.crest || '', score: 0, delta: null }); }
      const haveU = new Set(users.map((x) => x.id)); const all = (await this.store.listUsers()).filter((u) => !u.banned && !haveU.has(u.id));
      const lv = new Map<number, number>(); for (const u of all) lv.set(u.id, Number(await this.store.kvGet(`level:${u.id}`)) || u.managerLevel || 1);
      all.sort((a, b) => (lv.get(b.id)! - lv.get(a.id)!) || a.id - b.id);
      for (const u of all) { if (users.length >= 5) break; const cl = await this.clans.clanOf(u.id); users.push({ rank: users.length + 1, id: u.id, name: u.username, tag: cl?.tag || '', avatar: ((await this.store.kvGet(`avatar:${u.id}`)) as string | undefined) || '', score: 0, delta: null }); }
    }
    let me: SplashData['me'] = null;
    if (uid != null) { const cl = await this.clans.clanOf(uid); const cr = cl ? (cb.rows as Row[]).find((r) => r.id === cl.id) : undefined; const ur = (ub.rows as Row[]).find((r) => r.id === uid); const u = await this.store.byId(uid);
      me = { clan: cl ? { id: cl.id, name: cl.name, tag: cl.tag, crest: cl.crest || '', rank: cr ? cr.rank : null, delta: cr ? delta('clan', cl.id, cr.rank) : null } : null, user: { rank: ur ? ur.rank : null, name: u?.username || '', avatar: ((await this.store.kvGet(`avatar:${uid}`)) as string | undefined) || '', delta: ur ? delta('user', uid, ur.rank) : null } }; }
    return { at: t, clans, users, me };
  }
  invalidate() { this.cache.clear(); }
}
const weekKey = (t: number) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }; // SkorX'in hafta anahtarıyla aynı
void S; void periodKey;
