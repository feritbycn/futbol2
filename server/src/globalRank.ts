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
export interface Row { rank: number; id: number; name: string; score: number; sub?: number; tag?: string; crest?: string; frame?: 'gold' | 'silver' | 'bronze' | null }
export const PAGE_MAX = 50;
type Raw = { id: number; name: string; score: number; sub: number; tag?: string; crest?: string };
export interface Sources { stadium?: (clanId: number) => Promise<{ level: number; capacity: number; value: number } | null>; power?: (uid: number) => Promise<number> }

export class GlobalRank {
  private cache = new Map<string, { at: number; rows: Raw[] }>();
  constructor(private store: Store, private clans: ClanService, private contrib: ClanContrib, private src: Sources = {}, private now: () => number = Date.now, private ttlMs = 15_000) {}
  private async userOk(uid: number) { const u = await this.store.byId(uid); return u && !u.banned && !u.guest ? u : null; }
  private async userSport(uid: number, per: Period) { const { sp } = await this.contrib.stats(uid, per); return { pts: sportPts(sp), win: sp.win }; }
  private async collect(scope: Scope, cat: string, per: Period): Promise<Raw[]> {
    const out: Raw[] = [];
    if (scope === 'clan') {
      for (const c of await this.clans.listClans()) { if (!c.members || !Object.keys(c.members).length) continue; const r = await this.clanScore(c, cat, per); if (r && r.score > 0) out.push({ id: c.id, name: c.name, tag: c.tag, crest: c.crest, ...r }); }
    } else {
      for (const u of await this.store.listUsers()) { if (!(await this.userOk(u.id))) continue; const r = await this.userScore(u.id, cat, per); if (r && r.score > 0) { const club = await this.store.clubOf(u.id); out.push({ id: u.id, name: club?.name || u.username, ...r }); } }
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
    const rows: Row[] = all.slice((page - 1) * size, page * size).map((r, i) => { const rank = (page - 1) * size + i + 1; return { rank, id: r.id, name: r.name, score: r.score, sub: r.sub, tag: r.tag, crest: r.crest, frame: sportFrames && rank <= 3 ? SPORT_FRAMES[rank - 1] : null }; });
    return { scope: q.scope, cat: q.cat, period: per === 'all' && !PERIODIC[q.scope].includes(q.cat) ? 'now' : per, total: all.length, page, size, rows, me: { rank: idx >= 0 ? idx + 1 : null, id: myId, score: idx >= 0 ? all[idx].score : 0, name: idx >= 0 ? all[idx].name : undefined }, sportFrames };
  }
  invalidate() { this.cache.clear(); }
}
const weekKey = (t: number) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }; // SkorX'in hafta anahtarıyla aynı
void S; void periodKey;
