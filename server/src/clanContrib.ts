// 39/64 klan üye katkıları: SPORTİF (galibiyet/gol/asist/savunma/turnuva) ve DESTEK (bağış/görev/faaliyet) tabloları AYRIDIR. Reklam sayısı veya para sportif puanı belirlemez;
// kişisel reklam verisi varsayılan özeldir. Dönem (hafta/ay) kapanışında unvan/rozet/haber üretilir; sayaçlar dönem anahtarıyla kendiliğinden sıfırlanır.
import * as S from '@fi/shared';
import type { Store } from './store';
import type { ClanService } from './clan';

export type Err = { error: string };
export interface Sport { key: string; win: number; goal: number; assist: number; defense: number; tour: number; best: number; bestMatch: string }
export interface Support { key: string; donateN: number; donateAmt: number; checkin: number; practice: number }
export interface Award { kind: 'hero' | 'striker' | 'playmaker' | 'wall' | 'star'; period: string; clan: number; at: number; value?: number }
export interface CDoc { sp: { wk: Sport; mo: Sport; se: Sport; all: Sport }; su: { wk: Support; mo: Support; se: Support; all: Support }; ads: { wk: number; wkKey: string; all: number }; shareAds: boolean; awards: Award[] }
export const PTS = { win: 3, goal: 1, assist: 1, defense: 1, tour: 2 };
export const SUP = { checkin: 1, practice: 2, donate: 1, per10k: 1 };
export const sportPts = (a: Sport) => a.win * PTS.win + a.goal * PTS.goal + a.assist * PTS.assist + a.defense * PTS.defense + a.tour * PTS.tour;
export const supportPts = (a: Support) => a.checkin * SUP.checkin + a.practice * SUP.practice + a.donateN * SUP.donate + Math.floor(a.donateAmt / 10_000) * SUP.per10k;
/** Tek maç performansı (Haftanın yıldızı): gerçek maç istatistiği; para/reklam içermez. */
export const matchRating = (m: { won: boolean; goals: number; assists: number; defense: number }) => (m.won ? 3 : 0) + m.goals * 2 + m.assists * 1.5 + m.defense * 0.5;
const monthKey = (t: number) => new Date(t + S.TZ_OFFSET_MS).toISOString().slice(0, 7);
const seasonKey = (t: number) => { const d = new Date(t + S.TZ_OFFSET_MS); return String(d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1); };
export const periodKey = (kind: 'wk' | 'mo' | 'se', t: number) => (kind === 'wk' ? String(S.weekKey(t)) : kind === 'mo' ? monthKey(t) : seasonKey(t));
const e0 = (key: string): Sport => ({ key, win: 0, goal: 0, assist: 0, defense: 0, tour: 0, best: 0, bestMatch: '' });
const s0 = (key: string): Support => ({ key, donateN: 0, donateAmt: 0, checkin: 0, practice: 0 });
const newDoc = (t: number): CDoc => ({ sp: { wk: e0(periodKey('wk', t)), mo: e0(periodKey('mo', t)), se: e0(periodKey('se', t)), all: e0('all') }, su: { wk: s0(periodKey('wk', t)), mo: s0(periodKey('mo', t)), se: s0(periodKey('se', t)), all: s0('all') }, ads: { wk: 0, wkKey: periodKey('wk', t), all: 0 }, shareAds: false, awards: [] });
const TITLE: Record<string, [string, string]> = { hero: ['Kahraman', 'Hero'], striker: ['Golcü', 'Striker'], playmaker: ['Oyun kurucu', 'Playmaker'], wall: ['Duvar', 'Wall'], star: ['Haftanın yıldızı', 'Star of the week'] };

export class ClanContrib {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private clans: ClanService, private now: () => number = Date.now) {}
  /** Klan olaylarını (galibiyet/bağış/giriş/antrenman/reklam/turnuva) bu hizmete bağlar. */
  attach() { this.clans.hooks = { win: (u, m) => this.win(u, m), donate: (u, a, k) => this.donate(u, a, k), checkin: (u, d) => this.checkin(u, d), practice: (u, d) => this.practice(u, d), ad: (u, k) => this.ad(u, k), tour: (u, m) => this.tournament(u, m) }; }
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  /** Dönem değiştiyse eski dönem arşive taşınır ve sayaç sıfırlanır (kapanış sonuçlarını bozmaz). */
  private async doc(uid: number, mutate = false): Promise<CDoc> {
    const t = this.now(); const d = ((await this.store.kvGet(`contrib:${uid}`)) as CDoc | undefined) || newDoc(t); let ch = false;
    d.sp.se ||= e0(periodKey('se', t)); d.su.se ||= s0(periodKey('se', t));
    for (const k of ['wk', 'mo', 'se'] as const) { const key = periodKey(k, t); if (d.sp[k].key !== key) { await this.archive(uid, k, d.sp[k], d.su[k]); d.sp[k] = e0(key); d.su[k] = s0(key); ch = true; } }
    const wk = periodKey('wk', t); if (d.ads.wkKey !== wk) { d.ads.wkKey = wk; d.ads.wk = 0; ch = true; }
    if (ch && mutate) await this.store.kvPut(`contrib:${uid}`, d); return d;
  }
  private async archive(uid: number, kind: 'wk' | 'mo' | 'se', sp: Sport, su: Support) { await this.store.kvUpdate(`contrib:hist:${uid}`, (c: any[] | undefined) => { const l = (c || []).filter((x) => !(x.kind === kind && x.key === sp.key)); l.push({ kind, key: sp.key, sp, su }); return l.slice(-24); }); }
  private put = (uid: number, d: CDoc) => this.store.kvPut(`contrib:${uid}`, d);
  async stats(uid: number, kind: 'wk' | 'mo' | 'se' | 'all', key?: string): Promise<{ sp: Sport; su: Support }> {
    const d = await this.doc(uid); if (kind === 'all' || !key || d.sp[kind].key === key) return { sp: kind === 'all' ? d.sp.all : d.sp[kind], su: kind === 'all' ? d.su.all : d.su[kind] };
    const h = (((await this.store.kvGet(`contrib:hist:${uid}`)) as any[]) || []).find((x) => x.kind === kind && x.key === key); return h ? { sp: h.sp, su: h.su } : { sp: e0(key), su: s0(key) };
  }

  // ---- Olaylar (sunucu kaynaklı; istemci puan bildiremez) ----
  private async onceEvt(key: string) { return this.store.kvPutIfAbsent(`evt:contrib:${key}`, { at: this.now() }); }
  /** Klan üyesinin geçerli galibiyeti (ClanService.recordWinU çağırır; matchId zaten bir kez sayılır). */
  async win(uid: number, matchId: string) { return this.lock(async () => { if (!(await this.onceEvt(`win:${uid}:${matchId}`))) return; const d = await this.doc(uid); for (const k of ['wk', 'mo', 'se', 'all'] as const) d.sp[k].win++; await this.put(uid, d); }); }
  /** Gerçek maç istatistiği (iki gerçek oyuncu arası canlı maç): gol, asist, savunma (müdahale+kurtarış/4). Tek kez. */
  async match(uid: number, matchId: string, m: { won: boolean; goals: number; assists: number; tackles: number; saves: number }) {
    return this.lock(async () => { if (!(await this.onceEvt(`match:${uid}:${matchId}`))) return; const d = await this.doc(uid); const defense = Math.min(3, Math.floor((m.tackles + m.saves) / 4)); const r = matchRating({ won: m.won, goals: m.goals, assists: m.assists, defense });
      for (const k of ['wk', 'mo', 'se', 'all'] as const) { const x = d.sp[k]; x.goal += m.goals; x.assist += m.assists; x.defense += defense; if (r > x.best) { x.best = r; x.bestMatch = matchId; } } await this.put(uid, d); });
  }
  /** Klan savaşı/turnuva maçı katılımı (temsilci): her maç +1 turnuva. */
  async tournament(uid: number, matchId: string) { return this.lock(async () => { if (!(await this.onceEvt(`tour:${uid}:${matchId}`))) return; const d = await this.doc(uid); for (const k of ['wk', 'mo', 'se', 'all'] as const) d.sp[k].tour++; await this.put(uid, d); }); }
  async donate(uid: number, amount: number, key: string) { return this.lock(async () => { if (!(await this.onceEvt(`don:${uid}:${key}`))) return; const d = await this.doc(uid); for (const k of ['wk', 'mo', 'se', 'all'] as const) { d.su[k].donateN++; d.su[k].donateAmt += amount; } await this.put(uid, d); }); }
  async checkin(uid: number, dayKey: string) { return this.lock(async () => { if (!(await this.onceEvt(`ci:${uid}:${dayKey}`))) return; const d = await this.doc(uid); for (const k of ['wk', 'mo', 'se', 'all'] as const) d.su[k].checkin++; await this.put(uid, d); }); }
  async practice(uid: number, dayKey: string) { return this.lock(async () => { if (!(await this.onceEvt(`pr:${uid}:${dayKey}`))) return; const d = await this.doc(uid); for (const k of ['wk', 'mo', 'se', 'all'] as const) d.su[k].practice++; await this.put(uid, d); }); }
  /** Kişisel reklam sayacı: yalnız kendisi görür (paylaşım açıksa başkaları da); puanlara HİÇ girmez. */
  async ad(uid: number, key: string) { return this.lock(async () => { if (!(await this.onceEvt(`ad:${uid}:${key}`))) return; const d = await this.doc(uid); d.ads.wk++; d.ads.all++; await this.put(uid, d); }); }
  async setShareAds(uid: number, on: boolean) { return this.lock(async () => { const d = await this.doc(uid); d.shareAds = !!on; await this.put(uid, d); return { ok: true as const, shareAds: d.shareAds }; }); }

  // ---- Tablolar ----
  /** Yalnız GÜNCEL klan üyeleri görebilir; tablolar sportif ve destek ayrıdır. */
  async board(uid: number, kind: 'wk' | 'mo' | 'se' | 'all' = 'wk', key?: string): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c || !c.members[uid]) return { error: 'no_clan' }; const rows: any[] = [];
    for (const m of Object.values(c.members)) { const { sp, su } = await this.stats(m.userId, kind, key); const d = await this.doc(m.userId); const cur = this.currentTitle(d, c.id);
      rows.push({ userId: m.userId, name: m.name, role: m.role, win: sp.win, goal: sp.goal, assist: sp.assist, defense: sp.defense, tour: sp.tour, pts: sportPts(sp), best: sp.best, title: cur, support: { n: su.donateN, amount: su.donateAmt, checkin: su.checkin, practice: su.practice, pts: supportPts(su) }, ...(d.shareAds || m.userId === uid ? { ads: d.ads.wk } : {}) }); }
    const sport = [...rows].sort((a, b) => b.pts - a.pts || b.win - a.win || b.goal - a.goal || a.userId - b.userId).map((r, i) => ({ rank: i + 1, ...r }));
    const support = [...rows].sort((a, b) => b.support.pts - a.support.pts || b.support.amount - a.support.amount || a.userId - b.userId).map((r, i) => ({ rank: i + 1, userId: r.userId, name: r.name, ...r.support }));
    const star = [...rows].filter((r) => r.best > 0).sort((a, b) => b.best - a.best || a.userId - b.userId)[0] || null; const me = rows.find((r) => r.userId === uid)!;
    return { period: kind, key: key || (kind === 'all' ? 'all' : periodKey(kind, this.now())), clan: c.id, sport, support, star: star && { userId: star.userId, name: star.name, rating: star.best }, me: { ...me, sportRank: sport.find((r) => r.userId === uid)!.rank, supportRank: support.find((r) => r.userId === uid)!.rank, shareAds: (await this.doc(uid)).shareAds }, formula: PTS };
  }
  private currentTitle(d: CDoc, clanId: number) { const t = this.now(); const w = periodKey('wk', t), prev = String(Number(w) - 1); const a = d.awards.filter((x) => x.clan === clanId && (x.period === `wk:${prev}` || x.period === `wk:${w}`) && x.kind !== 'star').sort((x, y) => y.at - x.at)[0]; return a ? a.kind : null; }
  async awards(uid: number) { const d = await this.doc(uid); return { awards: d.awards.map((a) => ({ ...a, title: TITLE[a.kind] })) }; }

  /** Dönem kapanışı: ilk sıralar için unvan/rozet + haber; aynı klan/dönem için tek kez. Sıfırlama: sayaçlar dönem anahtarıyla yeni döneme geçer. */
  async closePeriod(kind: 'wk' | 'mo', key: string): Promise<{ clans: number; awards: number }> {
    let nc = 0, na = 0;
    for (const c of await this.clans.listClans()) {
      if (!(await this.store.kvPutIfAbsent(`contrib:closed:${c.id}:${kind}:${key}`, { at: this.now() }))) continue;
      const rows: { uid: number; name: string; sp: Sport }[] = []; for (const m of Object.values(c.members)) { const { sp } = await this.stats(m.userId, kind, key); if (sportPts(sp) > 0 || sp.best > 0) rows.push({ uid: m.userId, name: m.name, sp }); } if (!rows.length) continue; nc++;
      const top = (f: (r: { sp: Sport }) => number, min = 1) => [...rows].sort((a, b) => f(b) - f(a) || b.sp.win - a.sp.win || a.uid - b.uid).filter((r) => f(r) >= min)[0];
      const picks: [Award['kind'], typeof rows[0] | undefined, number][] = [['hero', top((r) => sportPts(r.sp)), 0], ['striker', top((r) => r.sp.goal), 0], ['playmaker', top((r) => r.sp.assist), 0], ['wall', top((r) => r.sp.defense), 0], ['star', top((r) => r.sp.best), 0]];
      for (const [k, r] of picks) { if (!r) continue; const v = k === 'hero' ? sportPts(r.sp) : k === 'striker' ? r.sp.goal : k === 'playmaker' ? r.sp.assist : k === 'wall' ? r.sp.defense : r.sp.best; const d = await this.doc(r.uid); d.awards.push({ kind: k, period: `${kind}:${key}`, clan: c.id, at: this.now(), value: v }); d.awards = d.awards.slice(-40); await this.put(r.uid, d); na++; }
      const hero = picks[0][1], star = picks[4][1]; await this.clans.news(c.id, 'contrib_close', { period: kind, key, hero: hero?.name, star: star?.name });
    }
    return { clans: nc, awards: na };
  }
}
