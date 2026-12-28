// Şartname 21–25, 29–32, 56: klan kuralları (saf fonksiyonlar, sunucu ve istemci aynı kodu kullanır).
export const TZ_OFFSET_MS = 3 * 3600_000; // Europe/Istanbul sabit UTC+3 (DST yok); DB UTC saklar
/** V4.3.202: günlük klan savaşı sınırı; 0 = sınırsız. */
/** V4.3.237: klan savaşından doğan stadyum gelirinin üst sınırları (garanti ödeme DEĞİL; hesaplanan gelir düşükse o ödenir). Yapay zekâ günlük sınırı genel günlük sınıra dahildir; gün Türkiye saatiyle döner. */
export const WAR_STADIUM_CAP = { real: 2_000, ai: 250, daily: 10_000, aiDaily: 1_500 } as const;
/** Haftalık sıralamada klan kasasına giden altın (1., 2., 3.). */
export const WEEKLY_CLAN_GOLD = [250_000, 125_000, 60_000] as const;
export const warDayCap = (perDay: number) => (perDay > 0 ? perDay : Number.MAX_SAFE_INTEGER);
export const istDay = (ts: number) => Math.floor((ts + TZ_OFFSET_MS) / 86_400_000);
export const istDayStr = (ts: number) => new Date(ts + TZ_OFFSET_MS).toISOString().slice(0, 10);
export const monthKey = (ts: number) => new Date(ts + TZ_OFFSET_MS).toISOString().slice(0, 7);
export const weekKey = (ts: number) => Math.floor((istDay(ts) + 3) / 7); // Pazartesi başlangıçlı hafta

export interface ClanCfg {
  ad: { enabled: boolean; perView: number; perAccountPerDay: number; monthlyCap: number; reservationMs: number };
  tasks: { login: { reward: number; frac: number }; wins: { goal: number; reward: number }; practice: { frac: number; reward: number }; donation: { goal: number; reward: number }; official: { members: number; reward: number }; weeklyWins: { goal: number; reward: number }; dailyCap: number; weeklyCap: number; clanWinReward: number; personalLogin: number };
  war: { winReward: number; perDay: number; lockMs: number; maxActive: number; pct1: number; pct2: number; lvl1: number; lvl2: number; win1Ms: number; win2Ms: number; maxRatio: number; simEnabled: boolean; simShare: number; rankMult: number; simRewards: boolean; simAfterMs: number; durationMs: number; autoStartMs: number; remindMs: number; autoMinWait: number };
  /** Bağış sınırları (Altın): gerçek ve yapay zekâ üyeler için aynı. */
  donate: { min: number; max: number; daily: number; weekly: number };
  fees: Record<string, number>;
  memberCaps: number[]; centerLevels: number[]; startCap: number;
  center: { baseCost: number; maxLevel: number }; xp: { win: number; draw: number; loss: number; champion: number; podium: number; top10: number }; levelSyncDaily: number; createFee: number; practiceMs: number;
}
/** Üretim varsayılanı: ortak kasaya reklam katkısı KAPALI (AdMob ödül devredilemezliği, bkz. şartname 32). */
export const DEFAULT_CLAN_CFG: ClanCfg = {
  ad: { enabled: false, perView: 150, perAccountPerDay: 1, monthlyCap: 100_000, reservationMs: 15 * 60_000 },
  tasks: { login: { reward: 200, frac: 0.75 }, wins: { goal: 10, reward: 500 }, practice: { frac: 0.75, reward: 300 }, donation: { goal: 20_000, reward: 500 }, official: { members: 10, reward: 750 }, weeklyWins: { goal: 50, reward: 2500 }, dailyCap: 1500, weeklyCap: 8000, clanWinReward: 250, personalLogin: 0 },
  war: { winReward: 250, perDay: 0, lockMs: 0, maxActive: 2, pct1: 5, pct2: 10, lvl1: 1, lvl2: 2, win1Ms: 10_000, win2Ms: 20_000, maxRatio: 1.5, simEnabled: true, simShare: 20, rankMult: 20, simRewards: true, simAfterMs: 20_000, durationMs: 3_600_000, autoStartMs: 900_000, remindMs: 1_800_000, autoMinWait: 5 },
  donate: { min: 100, max: 1_000, daily: 3_000, weekly: 21_000 },
  fees: { friendly: 0, weekly: 0, amateur: 5000, rising: 10000, continents: 15000, europe: 30000, champions: 50000, world: 75000 },
  startCap: 20, centerLevels: [5, 10, 15, 20], memberCaps: [25, 30, 40, 50],
  // 15/64: merkez tesisi (klan XP'den ayrı): seviye başına maliyet = baseCost × mevcut seviye, kasadan atomik; klan XP yalnız resmi sportif olaylardan
  center: { baseCost: 25_000, maxLevel: 20 }, xp: { win: 40, draw: 15, loss: 8, champion: 200, podium: 120, top10: 60 }, levelSyncDaily: 600, createFee: 100_000, practiceMs: 180_000,
};
export const centerUpgradeCost = (level: number, cfg: ClanCfg = DEFAULT_CLAN_CFG) => cfg.center.baseCost * Math.max(1, level);
export function mergeClanCfg(over: any): ClanCfg {
  const walk = (b: any, o: any): any => {
    if (Array.isArray(b)) return Array.isArray(o) && o.length === b.length && o.every((x: any) => typeof x === 'number' && isFinite(x) && x >= 0) ? o : b;
    if (b && typeof b === 'object') { const r: any = {}; for (const k of Object.keys(b)) r[k] = walk(b[k], o && typeof o === 'object' ? o[k] : undefined); return r; }
    if (typeof b === 'number') return typeof o === 'number' && isFinite(o) && o >= 0 ? o : b;
    if (typeof b === 'boolean') return typeof o === 'boolean' ? o : b;
    return b;
  };
  return walk(DEFAULT_CLAN_CFG, over);
}
/** Gün başında dondurulan uygun üye sayısının %75'i yukarı yuvarlanır (20 → 15). Payda gerçek uygun üyedir. */
export const loginThreshold = (eligible: number, frac = 0.75) => (eligible <= 0 ? 0 : Math.max(1, Math.ceil(eligible * frac - 1e-9)));
export const practiceThreshold = loginThreshold;
export function memberCap(centerLevel: number, cfg: ClanCfg = DEFAULT_CLAN_CFG): number { let cap = cfg.startCap; cfg.centerLevels.forEach((lv, i) => { if (centerLevel >= lv) cap = cfg.memberCaps[i]; }); return cap; }
/** Aylık reklam katkı limiti: kalan miktarı aşan ödeme yapılmaz. */
export const adRemaining = (monthTotal: number, reserved: number, cfg: ClanCfg = DEFAULT_CLAN_CFG) => Math.max(0, cfg.ad.monthlyCap - monthTotal - reserved);
export const adPayout = (remaining: number, cfg: ClanCfg = DEFAULT_CLAN_CFG) => Math.min(cfg.ad.perView, Math.max(0, remaining));

// ---- roller / izinler (21, 47)
export type Role = 'leader' | 'deputy' | 'war' | 'finance' | 'mod' | 'officer' | 'member';
/** V4.3.167: 6 klan rolü (Başkan, Başkan Yardımcısı, Savaş Sorumlusu, Finans Sorumlusu, Klan Moderatörü, Üye). 'officer' eski rol: yetkileri artmaz, Moderatör gibi görünür. Aynı rütbedekiler birbirine işlem yapamaz. */
export const ROLE_RANK: Record<Role, number> = { leader: 4, deputy: 3, war: 2, finance: 2, mod: 2, officer: 2, member: 1 };
/** Rol başına en çok kişi (başkan tek; üye klan kapasitesi kadar). Eski 'officer' Moderatör kontenjanına sayılır. */
export const ROLE_CAP: Partial<Record<Role, number>> = { leader: 1, deputy: 2, war: 2, finance: 2, mod: 3 };
/** Başkanın seçici ile verebileceği roller (başkanlık ayrı, açık devir akışıyla). */
export const ASSIGNABLE: Role[] = ['deputy', 'war', 'finance', 'mod', 'member'];
export const normRole = (r: unknown): Role => (r === 'leader' || r === 'deputy' || r === 'war' || r === 'finance' || r === 'mod' || r === 'officer' ? (r as Role) : 'member');
export const ROLE_NAME_TR: Record<Role, string> = { leader: 'Başkan', deputy: 'Başkan Yardımcısı', war: 'Savaş Sorumlusu', finance: 'Finans Sorumlusu', mod: 'Klan Moderatörü', officer: 'Klan Moderatörü', member: 'Üye' };
export const ROLE_NAME_EN: Record<Role, string> = { leader: 'Leader', deputy: 'Deputy Leader', war: 'War Officer', finance: 'Finance Officer', mod: 'Clan Moderator', officer: 'Clan Moderator', member: 'Member' };
/** Rozet görseli kimliği (dosya adı yetki kaynağı DEĞİLDİR; yetki sunucudaki üyelik kaydından okunur). */
export const ROLE_BADGE: Record<Role, string> = { leader: 'baskan', deputy: 'baskan_yardimcisi', war: 'savas_sorumlusu', finance: 'finans_sorumlusu', mod: 'klan_moderatoru', officer: 'klan_moderatoru', member: 'uye' };
export type Perm = 'invite' | 'approve' | 'kick' | 'spend' | 'tournament' | 'facility' | 'announce' | 'viewFinance' | 'viewFinanceDetail' | 'setRoles' | 'settings' | 'vote' | 'war' | 'moderate' | 'finance';
export const ROLE_PERMS: Record<Role, Perm[]> = {
  leader: ['invite', 'approve', 'kick', 'spend', 'tournament', 'facility', 'announce', 'viewFinance', 'viewFinanceDetail', 'setRoles', 'settings', 'vote', 'war', 'moderate', 'finance'],
  deputy: ['invite', 'approve', 'kick', 'tournament', 'announce', 'viewFinance', 'viewFinanceDetail', 'settings', 'vote', 'war', 'moderate'],
  war: ['tournament', 'viewFinance', 'vote', 'war'],
  finance: ['spend', 'facility', 'finance', 'viewFinance', 'viewFinanceDetail', 'vote'],
  mod: ['invite', 'approve', 'announce', 'moderate', 'viewFinance', 'vote'],
  officer: ['invite', 'approve', 'tournament', 'viewFinance', 'viewFinanceDetail', 'vote'],
  member: ['viewFinance', 'vote'],
};
export const can = (role: Role, p: Perm) => (ROLE_PERMS[role] || ROLE_PERMS.member).includes(p);
/** Liderin rol bazında açıp kapatabileceği kritik olmayan yetkiler. Başkana özel (kilitli): başkanlık devri, klan kapatma, rol verme/alma, rol yetkisi düzenleme, harcama limiti. */
export const GRANTABLE: Perm[] = ['war', 'approve', 'invite', 'kick', 'spend', 'settings', 'announce', 'facility', 'tournament', 'viewFinanceDetail', 'moderate', 'finance'];
export const LOCKED_LEADER: Perm[] = ['setRoles'];
export type PermOverrides = Record<string, Partial<Record<Perm, boolean>>>;
/** Etkin yetki: (rol bazlı ayar + eski üye ayarı) rol varsayılanını geçer. Lider her zaman tüm yetkilere sahiptir; bilinmeyen rol = Üye. */
export function effPerms(role: Role, ov?: Partial<Record<Perm, boolean>>, roleOv?: Partial<Record<Perm, boolean>>): Perm[] {
  const r = normRole(role); if (r === 'leader') return [...ROLE_PERMS.leader];
  const base = new Set<Perm>(ROLE_PERMS[r]); for (const o of [roleOv, ov]) for (const k of GRANTABLE) if (o && typeof o[k] === 'boolean') o[k] ? base.add(k) : base.delete(k); return [...base];
}

// ---- puanlama (24)
export const matchPoints = (my: number, opp: number) => (my > opp ? 3 : my === opp ? 1 : 0);
export function clanMatchResult(a: number[], b: number[]) { const sa = a.reduce((x, y) => x + y, 0), sb = b.reduce((x, y) => x + y, 0); return { a: sa, b: sb, winner: sa > sb ? 'a' : sb > sa ? 'b' : 'draw' as 'a' | 'b' | 'draw', tablePointsA: matchPoints(sa, sb), tablePointsB: matchPoints(sb, sa) }; }
// ---- klan prestij/motivasyon (30)
export type ClanEv = 'win' | 'draw' | 'loss' | 'winStrong' | 'win5' | 'loss5' | 'promotion' | 'relegation' | 'champions' | 'europe' | 'continents' | 'world';
export const CLAN_EV: Record<ClanEv, [number, number]> = { win: [1, 3], draw: [0, 1], loss: [-1, -3], winStrong: [3, 0], win5: [4, 0], loss5: [0, -4], promotion: [8, 0], relegation: [-5, 0], champions: [15, 0], europe: [10, 0], continents: [7, 0], world: [20, 0] };
export const MAX_EV_PER_APPLY = 20; // aşırı toplam etkiyi sınırla
export function applyClanEvents(st: { prestige: number; motivation: number; seen: string[] }, key: string, evs: ClanEv[]) {
  if (st.seen.includes(key)) return false; let p = 0, m = 0; for (const e of evs) { p += CLAN_EV[e][0]; m += CLAN_EV[e][1]; }
  const cl = (v: number) => Math.max(-MAX_EV_PER_APPLY, Math.min(MAX_EV_PER_APPLY, v));
  st.prestige = Math.max(0, Math.min(100, st.prestige + cl(p))); st.motivation = Math.max(0, Math.min(100, st.motivation + cl(m))); st.seen.push(key); if (st.seen.length > 500) st.seen.shift(); return true;
}
/** Motivasyon günlük olarak normal seviyeye (50) yaklaşır. */
export const motivationDrift = (m: number, normal = 50, rate = 0.1) => Math.round((m + (normal - m) * rate) * 100) / 100;
// ---- şampiyonluk efektleri (29)
export type EffectKind = 'gold' | 'silver' | 'bronze' | 'purple' | 'blue' | 'none';
export const effectForRank = (rank: number): EffectKind => (rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : rank <= 5 && rank >= 4 ? 'purple' : rank >= 6 && rank <= 10 ? 'blue' : 'none');
export const EFFECT_PRIORITY: EffectKind[] = ['gold', 'silver', 'bronze', 'purple', 'blue'];
export const ANIMATED: Record<EffectKind, boolean> = { gold: true, silver: true, bronze: true, purple: false, blue: false, none: false };
export interface Effect { kind: EffectKind; tournament: string; rank: number; from: number }
/** Birden fazla aktif ödülde en prestijli; düşük donanımda animasyonsuz. Üye ayrılırsa klan görünümü gider. */
export function activeEffect(list: Effect[], opts: { inClan: boolean; lowDevice?: boolean; now?: number }): { kind: EffectKind; animated: boolean } {
  if (!opts.inClan) return { kind: 'none', animated: false };
  const best = [...list].filter((e) => !(opts.now && e.tournament.startsWith('weekly-') && opts.now - e.from > 8 * 86_400_000)).sort((a, b) => EFFECT_PRIORITY.indexOf(a.kind) - EFFECT_PRIORITY.indexOf(b.kind))[0];
  if (!best) return { kind: 'none', animated: false }; return { kind: best.kind, animated: ANIMATED[best.kind] && !opts.lowDevice };
}
/** Efekt, aynı turnuva türünün sonraki sonucu gelene kadar sürer. */
export const supersedeEffects = (list: Effect[], t: string, next?: Effect) => [...list.filter((e) => e.tournament !== t), ...(next && next.kind !== 'none' ? [next] : [])];

// ---- klan ligleri ve savaşlar (şartname 8)
export const CLAN_TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion', 'legend'] as const;
export const WAR_SIZES = [5, 10, 20] as const;
export type WarSize = (typeof WAR_SIZES)[number];
export interface LeagueSlot { tier: number; div: number } // div: 2 (III) → 0 (I); her kademede 3 alt kademe
export const slotIndex = (l: LeagueSlot) => l.tier * 3 + (2 - l.div);
export const slotFromIndex = (i: number): LeagueSlot => { const c = Math.max(0, Math.min(CLAN_TIERS.length * 3 - 1, i)); return { tier: Math.floor(c / 3), div: 2 - (c % 3) }; };
/** Haftalık sonuç: ilk %25 yükselir, son %25 düşer (en az 4 klan gerekir), kalan kalır. Bölünme başına sıralama tablosu. */
export function weeklyMovement(rank: number, total: number): 'up' | 'down' | 'stay' {
  if (total < 4) return 'stay'; const q = Math.max(1, Math.floor(total / 4)); return rank <= q ? 'up' : rank > total - q ? 'down' : 'stay';
}
/** Eşleşme: benzer sportif güç ve komşu lig; en yakın güçteki rakip. */
export function pairClans<T extends { id: number; strength: number; slot: number }>(q: T[], maxSlotGap = 2): [T, T][] {
  const left = [...q].sort((a, b) => a.strength - b.strength || a.id - b.id); const pairs: [T, T][] = [];
  while (left.length > 1) {
    const a = left.shift()!; let bi = -1, best = Infinity;
    left.forEach((b, i) => { const gap = Math.abs(a.slot - b.slot); if (gap > maxSlotGap) return; const d = Math.abs(a.strength - b.strength) + gap * 2; if (d < best) { best = d; bi = i; } });
    if (bi >= 0) pairs.push([a, left.splice(bi, 1)[0]]);
  }
  return pairs;
}
