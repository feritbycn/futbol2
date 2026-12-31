// Aşama 93: haftalık sıralama ödülleri. Yalnız GERÇEK, aktif oyuncular/klanlar (GlobalRank.collect: yasaklı/misafir/test karantina/simülasyon hariç) ödül alır.
// Ödüller tek seferliktir (kayıt kimliği hafta+sıra+hedef), yönetilebilir ve kullanıcı "Ödülü Al" ile alır; klan kasası ödülü idempotent anahtarla doğrudan kasaya yazılır.
import * as S from '@fi/shared';
import type { Store } from './store';
import type { GlobalRank } from './globalRank';
import type { ClanService } from './clan';

export interface WrCfg { version: number; enabled: boolean; user: { gold: number; diamonds: number; pack: 'premium' | 'gold' | 'silver' }[]; clan: { treasury: number; diamondsPerMember: number }[]; /** Klan üye ödülü şartları: hafta bitiminde en az bu kadar gündür üye olmak ve o hafta en az bu kadar klan savaşına katılmak. simEligible: yapay zekâ klanları ödül sırasına girer. */ minDays: number; minWars: number; simEligible: boolean; /** V4.3.237: klan kasa altını yeni dengeyle kaydedildi; işaret yoksa eski kayıttaki kasa tutarı yeni değerlerle okunur. */ clanGoldV?: 2 }
export const WR_DEFAULTS: WrCfg = { version: 1, enabled: true, minDays: 3, minWars: 1, simEligible: true, user: [{ gold: 250_000, diamonds: 100, pack: 'premium' }, { gold: 150_000, diamonds: 60, pack: 'gold' }, { gold: 75_000, diamonds: 30, pack: 'silver' }], clan: [{ treasury: S.WEEKLY_CLAN_GOLD[0], diamondsPerMember: 30 }, { treasury: S.WEEKLY_CLAN_GOLD[1], diamondsPerMember: 20 }, { treasury: S.WEEKLY_CLAN_GOLD[2], diamondsPerMember: 10 }] };
export interface WrItem { id: string; wk: number; scope: 'user' | 'clan'; rank: number; gold: number; diamonds: number; pack?: string; clan?: string; tag?: string; crest?: string; state: 'granted' | 'claimed'; at: number; claimedAt?: number; /** V4.3.21: moderatör haftalık performans ödülü (aynı alma sistemi). */ kind?: 'mod' | 'arena'; score?: number }
const num = (v: any, hi = 1e9) => Number.isInteger(v) && v >= 0 && v <= hi;

export class WeeklyRewards {
  notify?: (uid: number, it: WrItem) => void | Promise<void>; audit?: (e: any) => void;
  constructor(private store: Store, private grank: GlobalRank, private clans: ClanService, private now: () => number = Date.now) {}
  async cfg(): Promise<WrCfg> { const c = ((await this.store.kvGet('wkrew:cfg')) as Partial<WrCfg> | undefined) || {}; return { ...WR_DEFAULTS, ...c, user: c.user || WR_DEFAULTS.user, clan: c.clan ? (c.clanGoldV === 2 ? c.clan : c.clan.map((x, i) => ({ ...x, treasury: S.WEEKLY_CLAN_GOLD[i] ?? x.treasury }))) : WR_DEFAULTS.clan, clanGoldV: 2 }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: WrCfg } | { ok: false; err: string }> {
    if (!p || String(p.reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: WrCfg = { ...b };
    if (p.enabled !== undefined) { if (typeof p.enabled !== 'boolean') return { ok: false, err: 'invalid:enabled' }; n.enabled = p.enabled; }
    if (p.user !== undefined) { if (!Array.isArray(p.user) || p.user.length !== 3 || p.user.some((x: any) => !num(x?.gold) || !num(x?.diamonds, 100000) || !['premium', 'gold', 'silver'].includes(x?.pack))) return { ok: false, err: 'invalid:user' }; n.user = p.user.map((x: any) => ({ gold: x.gold, diamonds: x.diamonds, pack: x.pack })); }
    if (p.clan !== undefined) { if (!Array.isArray(p.clan) || p.clan.length !== 3 || p.clan.some((x: any) => !num(x?.treasury, 1e10) || !num(x?.diamondsPerMember, 100000))) return { ok: false, err: 'invalid:clan' }; n.clan = p.clan.map((x: any) => ({ treasury: x.treasury, diamondsPerMember: x.diamondsPerMember })); }
    for (const [k, hi] of [['minDays', 30], ['minWars', 50]] as const) if (p[k] !== undefined) { if (!num(p[k], hi)) return { ok: false, err: `invalid:${k}` }; n[k] = p[k]; } if (p.simEligible !== undefined) { if (typeof p.simEligible !== 'boolean') return { ok: false, err: 'invalid:simEligible' }; n.simEligible = p.simEligible; }
    n.version = b.version + 1; await this.store.kvPut('wkrew:cfg', n); this.audit?.({ method: 'GAME', path: 'wkrew.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  private async grant(uid: number, it: WrItem): Promise<boolean> {
    let added = false; await this.store.kvUpdate<WrItem[]>(`wkrew:u:${uid}`, (cur) => { const l = cur || []; if (l.some((x) => x.id === it.id)) return undefined; added = true; return [...l, it].slice(-200); });
    if (added) { try { await this.notify?.(uid, it); } catch { /* bildirim hatası ödülü bozmaz */ } } return added;
  }
  /** Haftanın bitiş anı (Europe/Istanbul pazartesi 00:00). */
  static weekEnd(wk: number) { return ((wk + 1) * 7 - 3) * 86_400_000 - S.TZ_OFFSET_MS; }
  /** Klan üye ödülü şartı: yalnız gerçek üye; hafta bitmeden ve yeterince önce katılmış, o hafta yeterli savaşa girmiş. */
  async eligible(c: { members: Record<number, { joinedAt: number }> }, uid: number, wk: number, cfg: WrCfg): Promise<boolean> {
    const m = c.members[uid]; if (!(uid > 0) || !m) return false; if ((m.joinedAt || 0) > WeeklyRewards.weekEnd(wk) - cfg.minDays * 86_400_000) return false; if (cfg.minWars <= 0) return true;
    return ((((await this.store.kvGet(`warpart:${uid}:${wk}`)) as { ids?: string[] } | undefined)?.ids) || []).length >= cfg.minWars;
  }
  /** Kullanıcının bu haftaki ödül şartı durumu (arayüzde gösterilir). */
  async progress(uid: number) { const cfg = await this.cfg(); const wk = S.weekKey(this.now()); const c = await this.clans.clanOf(uid); const wars = ((((await this.store.kvGet(`warpart:${uid}:${wk}`)) as { ids?: string[] } | undefined)?.ids) || []).length; return { enabled: cfg.enabled, clan: cfg.clan, minDays: cfg.minDays, minWars: cfg.minWars, wars, daysAtEnd: c?.members[uid] ? Math.max(0, Math.floor((WeeklyRewards.weekEnd(wk) - (c.members[uid].joinedAt || 0)) / 86_400_000)) : null }; }
  /** Geçen haftanın sonuçlarını dağıtır. Tekrar çağrılması güvenlidir (idempotent). */
  async settle(wk = S.weekKey(this.now()) - 1): Promise<{ wk: number; users: number; clans: number; sims?: number; skipped?: string }> {
    const cfg = await this.cfg(); if (!cfg.enabled) return { wk, users: 0, clans: 0, skipped: 'disabled' }; if (await this.store.kvGet(`wkrew:done:${wk}`)) return { wk, users: 0, clans: 0, skipped: 'done' };
    let users = 0, clans = 0, sims = 0; const at = this.now();
    for (const r of await this.grank.weekTop('user', wk, 3)) { const t = cfg.user[r.rank - 1]; if (!t) continue; if (await this.grant(r.id, { id: `u:${wk}:${r.id}`, wk, scope: 'user', rank: r.rank, gold: t.gold, diamonds: t.diamonds, pack: t.pack, state: 'granted', at })) users++; }
    for (const r of await this.grank.weekTop('clan', wk, 3, cfg.simEligible)) {
      const t = cfg.clan[r.rank - 1]; if (!t) continue;
      if (r.sim && r.simId) { const key = `wkrew:${wk}`; await this.store.kvUpdate<any>(`simtreas:${Number(r.simId.replace(/\D/g, ''))}`, (x) => { const o = { bal: 0, podium: 0, keys: [], ...(x || {}) }; if (o.keys.includes(key)) return undefined; return { bal: o.bal + t.treasury, podium: o.podium + 1, keys: [...o.keys, key].slice(-60) }; }); sims++; continue; } // yapay zekâ klanı: yalnız kendi sanal kasası; üyelerine/gerçek oyunculara ödül üretilmez
      const c = await this.clans.run(async () => { const x = await this.clans.getPublic(r.id); if (x && t.treasury > 0) await this.clans.creditPublic(x, t.treasury, `wkrew:${wk}:${x.id}`, `wkrew:${wk}`, `Haftalık klan sıralaması ${r.rank}. ödülü`); return x; }); if (!c) continue; // kilit: aynı anda biten savaş/bağış kasayı ezmez
      for (const uid of await this.grank.activeMembers(c, wk)) if (t.diamondsPerMember > 0 && (await this.eligible(c, uid, wk, cfg)) && (await this.grant(uid, { id: `c:${wk}:${c.id}:${uid}`, wk, scope: 'clan', rank: r.rank, gold: 0, diamonds: t.diamondsPerMember, clan: c.name, tag: c.tag, crest: c.crest, state: 'granted', at }))) clans++;
    }
    await this.store.kvPut(`wkrew:done:${wk}`, { at, users, clans, sims }); return { wk, users, clans, sims };
  }
  /** Moderatör haftalık ödülü: hafta başına tek kayıt (id sabit); ödül yatırılmaz, oyuncu 'Ödülü Al' ile alır. */
  async grantMod(uid: number, wk: number, gold: number, score: number): Promise<boolean> { return this.grant(uid, { id: `modw:${wk}`, wk, scope: 'user', rank: 0, gold, diamonds: 0, state: 'granted', at: this.now(), kind: 'mod', score }); }
  /** V4.3.260: Arena haftalık ilk üç ödülü — aynı kayıt ve aynı 'Ödülü Al' akışı; genel haftalık sıralama hesabına dokunmaz. */
  async grantArena(uid: number, wk: number, rank: number, gold: number, diamonds: number): Promise<boolean> { if (gold <= 0 && diamonds <= 0) return false; return this.grant(uid, { id: `arw:${wk}`, wk, scope: 'user', rank, gold, diamonds, state: 'granted', at: this.now(), kind: 'arena' }); }
  async list(uid: number): Promise<WrItem[]> { return ((await this.store.kvGet(`wkrew:u:${uid}`)) as WrItem[] | undefined) || []; }
  /** Atomik: yalnız 'granted' → 'claimed'; ikinci istek ödülü tekrar vermez. İstemci bakiyeyi yalnız başarılı yanıtta bir kez uygular. */
  async claim(uid: number, id: string): Promise<{ ok: true; item: WrItem } | { error: string }> {
    let found: WrItem | undefined, err = 'unknown'; await this.store.kvUpdate<WrItem[]>(`wkrew:u:${uid}`, (cur) => { const l = cur || []; const it = l.find((x) => x.id === id); if (!it) return undefined; if (it.state === 'claimed') { err = 'already_claimed'; return undefined; } it.state = 'claimed'; it.claimedAt = this.now(); found = { ...it }; return l; });
    return found ? { ok: true, item: found } : { error: err };
  }
  async recent(): Promise<any[]> { return (await this.store.kvList('wkrew:done:')).map((x) => ({ wk: Number(String(x.key).split(':').pop()), ...(x.value as any) })).sort((a, b) => b.wk - a.wk).slice(0, 20); }
}
