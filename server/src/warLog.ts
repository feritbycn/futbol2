// Aşama 96: savaş kayıt dizini. Savaş belgeleri kalıcıdır; her taramada TÜM savaşları okumamak için aktif savaş dizini ve klan başına küçük özet listesi tutulur.
// Özetler yalnız tamamlanan gerçek savaşlardan yazılır (bir savaş bir klana bir kez). İlk kullanımda eski kayıtlardan bir defa kurulur; eski savaşlar silinmez.
import * as S from '@fi/shared';
import type { Store } from './store';
import type { War } from './war';

/** Klan gözünden tamamlanmış savaş özeti. i: savaş, e: bitiş, wk: hafta, s: format, r: sonuç, gf/ga: gol, p: klan puanı, g: kasa altını */
export interface WarSum { i: string; e: number; wk: number; s: number; r: 'W' | 'D' | 'L'; gf: number; ga: number; p: number; g: number }
/** Haftalık/toplam puan belgesi: savaş kimlikleri aynı belgede tutulur → aynı savaşın puanı yeniden denense bile bir kez eklenir. */
export interface PtsDoc { pts: number; played?: number; mw?: number; mt?: number; ids?: string[] }
/** mw/mt: yapay zekâ üyelerinin savaş maçı galibiyeti/maç sayısı; gerçek üyelerin sportif puanıyla aynı katsayılar (galibiyet 3, resmî maç 2). */
export const warScore = (d: PtsDoc | null | undefined, mult: number) => (d ? (d.pts || 0) * mult + (d.mw || 0) * 3 + (d.mt || 0) * 2 : 0);
export const simNo = (sid: string) => Number(String(sid).replace(/\D/g, ''));
const RECENT = 300;

export class WarLog {
  private boot?: Promise<void>;
  constructor(private store: Store) {}
  private init() { return (this.boot ||= this.build().catch((e) => { this.boot = undefined; throw e; })); }
  private async build() {
    if (await this.store.kvGet('waridx:v1')) return;
    const all = (await this.store.kvList('war:')).map((x) => x.value as War).filter((w) => w && w.id).sort((a, b) => a.createdAt - b.createdAt);
    const sums = new Map<number, WarSum[]>(); const active: string[] = []; const recent: { i: string; e: number }[] = [];
    for (const w of all) {
      if (w.status !== 'done' || !w.result) { active.push(w.id); continue; }
      recent.push({ i: w.id, e: WarLog.endOf(w) });
      for (const side of ['a', 'b'] as const) { const id = w[side]; const legacySim = w.sim && id > 0; const s = WarLog.sumOf(w, side, w.paid?.[side] ?? { p: legacySim ? 0 : side === 'a' ? w.result.tablePointsA : w.result.tablePointsB, g: 0 }); sums.set(id, [...(sums.get(id) || []), s]); }
    }
    for (const [id, l] of sums) await this.store.kvPut(`warsum:${id}`, l.sort((a, b) => a.e - b.e));
    await this.store.kvPut('waridx:active', active); await this.store.kvPut('waridx:recent', recent.slice(-RECENT)); await this.store.kvPut('waridx:v1', { at: Date.now(), wars: all.length });
  }
  /** Erken biten savaşta kayıtlı bitiş anı, eski kayıtlarda planlanan bitiş. */
  static endOf(w: War) { return w.doneAt ?? w.endAt ?? w.startAt; }
  static sumOf(w: War, side: 'a' | 'b', paid: { p: number; g: number }): WarSum {
    const r = w.result!; const e = WarLog.endOf(w); let gf = 0, ga = 0; for (const m of w.matches) { gf += side === 'a' ? m.ga : m.gb; ga += side === 'a' ? m.gb : m.ga; }
    return { i: w.id, e, wk: S.weekKey(e), s: w.size, r: r.winner === 'draw' ? 'D' : r.winner === side ? 'W' : 'L', gf, ga, p: paid.p, g: paid.g };
  }
  async get(id: string) { return (await this.store.kvGet(`war:${id}`)) as War | undefined; }
  /** Yazma: yeni savaş önce dizine girer (çökmede kayıp olmaz); sonucu tamamen işlenen savaş dizinden çıkar. */
  async put(w: War) {
    await this.init(); const live = w.status !== 'done' || !w.settled;
    if (live) await this.store.kvUpdate<string[]>('waridx:active', (c) => (c?.includes(w.id) ? undefined : [...(c || []), w.id]));
    await this.store.kvPut(`war:${w.id}`, w);
    if (!live) {
      if (w.src !== 'seed') await this.store.kvUpdate<{ i: string; e: number }[]>('waridx:recent', (c) => (c?.some((x) => x.i === w.id) ? undefined : [...(c || []), { i: w.id, e: WarLog.endOf(w) }].slice(-RECENT)));
      await this.store.kvUpdate<string[]>('waridx:active', (c) => (c?.includes(w.id) ? c.filter((x) => x !== w.id) : undefined));
    }
  }
  async load(ids: string[]) { return (await Promise.all(ids.map((i) => this.get(i)))).filter((w): w is War => !!w && !!w.id); }
  async active(clanId?: number) { await this.init(); const l = await this.load(((await this.store.kvGet('waridx:active')) as string[] | undefined) || []); return (clanId === undefined ? l : l.filter((w) => w.a === clanId || w.b === clanId)).sort((a, b) => a.createdAt - b.createdAt); }
  async recent(n = RECENT) { await this.init(); return this.load((((await this.store.kvGet('waridx:recent')) as { i: string }[] | undefined) || []).slice(-n).map((x) => x.i)); }
  async sums(clanId: number): Promise<WarSum[]> { await this.init(); return ((await this.store.kvGet(`warsum:${clanId}`)) as WarSum[] | undefined) || []; }
  async addSum(clanId: number, s: WarSum) { await this.init(); await this.store.kvUpdate<WarSum[]>(`warsum:${clanId}`, (c) => (c?.some((x) => x.i === s.i) ? undefined : [...(c || []), s])); }
  /** Puan ekleme: savaş kimliği belgede varsa hiçbir şey değişmez (çift puan olmaz). */
  async addPts(key: string, warId: string, d: { pts: number; mw: number; mt: number }) {
    await this.store.kvUpdate<PtsDoc>(key, (c) => { const x: PtsDoc = c || { pts: 0 }; if (x.ids?.includes(warId)) return undefined; return { pts: (x.pts || 0) + d.pts, played: (x.played || 0) + 1, mw: (x.mw || 0) + d.mw, mt: (x.mt || 0) + d.mt, ids: [...(x.ids || []), warId].slice(-300) }; });
  }
}
