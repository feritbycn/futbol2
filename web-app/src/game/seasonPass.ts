import { hintGain } from './earnLog';
import type { Save } from './state';
import * as P from './packs';
import * as C from './club';

/** 44: Sezon Bileti — 30 GERÇEK gün, 50 seviye, ücretsiz + premium yol. Kariyer takvimiyle karışmaz (gerçek zaman). Resmi klan üstünlüğü YOK. */
export const PASS_DAYS = 30; export const PASS_LEVELS = 50; export const XP_PER_LEVEL = 100; export const PREMIUM_GOLD = 120; export const DAILY_XP_CAP = 150; export const DAY_MS = 86_400_000;
export type RewardKind = 'money' | 'gold' | 'pack_bronze' | 'pack_silver' | 'dev_card' | 'badge' | 'cosmetic';
export interface Reward { kind: RewardKind; amount?: number; id?: string; label: string }
export interface PassState { id: string; start: number; end: number; xp: number; premium: boolean; claimed: Record<string, number>; dayXp: Record<string, number>; seen: Record<string, 1> }
export const SOURCES: Record<string, number> = { match_win: 30, match_draw: 15, match_loss: 8, training: 10, task: 20, transfer: 12, fan: 10, achievement: 25, ad: 5 };
/** Ödül tablosu sabit ve önceden görünür; tekrarlı ödül yok. */
export function rewardAt(level: number, premium: boolean): Reward {
  if (!premium) {
    if (level % 10 === 0) return { kind: 'pack_silver', id: 'silver', label: 'Gümüş paket' }; if (level % 5 === 0) return { kind: 'dev_card', amount: 1, label: 'Gelişim kartı' };
    if (level % 7 === 0) return { kind: 'badge', id: `badge${level}`, label: `Rozet ${level}` }; if (level % 4 === 0) return { kind: 'gold', amount: 2, label: '2 altın' }; if (level % 3 === 0) return { kind: 'pack_bronze', id: 'bronze', label: 'Bronz paket' };
    return { kind: 'money', amount: 5000 * level, label: `${(5000 * level).toLocaleString('tr-TR')} Altın (kişisel kariyer)` };
  }
  if (level % 10 === 0) return { kind: 'pack_silver', id: 'silver', label: 'Gümüş paket (premium)' }; if (level % 5 === 0) return { kind: 'cosmetic', id: `kit${level}`, label: 'Özel forma/stadyum/profil kozmetiği' };
  if (level % 2 === 0) return { kind: 'gold', amount: 3, label: '3 altın' }; return { kind: 'money', amount: 8000 * level, label: `${(8000 * level).toLocaleString('tr-TR')} Altın (kişisel kariyer)` };
}
export const levelOf = (xp: number) => Math.min(PASS_LEVELS, Math.floor(xp / XP_PER_LEVEL));
const dayKey = (now: number) => new Date(now + 3 * 3600_000).toISOString().slice(0, 10); // Türkiye günü
export function passOf(s: Save, now = Date.now()): PassState {
  const a = s as any; const idx = Math.floor((a.passStartAt ?? (a.passStartAt = now - (now % DAY_MS))) / 1); let p = a.pass as PassState | undefined;
  if (!p || now >= p.end) { if (p && now >= p.end) { a.passHistory = [...(a.passHistory || []), { id: p.id, level: levelOf(p.xp), premium: p.premium }]; } const start = p ? p.end : idx; const n = ((a.passHistory || []).length || 0) + 1; p = { id: `SP${n}`, start, end: start + PASS_DAYS * DAY_MS, xp: 0, premium: false, claimed: {}, dayXp: {}, seen: {} }; a.pass = p; if (now >= p.end) { p.start = now - (now % DAY_MS); p.end = p.start + PASS_DAYS * DAY_MS; } }
  return p;
}
/** Tekil olay → XP; aynı olay (key) iki kez sayılmaz; günlük sınır. */
export function addXp(s: Save, src: string, key: string, now = Date.now()): { ok: boolean; gained: number; err?: string } {
  const base = SOURCES[src]; if (!base) return { ok: false, gained: 0, err: 'bad_source' }; const p = passOf(s, now); if (p.seen[key]) return { ok: false, gained: 0, err: 'dup' };
  const dk = dayKey(now); const used = p.dayXp[dk] || 0; const g = Math.max(0, Math.min(base, DAILY_XP_CAP - used)); p.seen[key] = 1; if (g <= 0) return { ok: false, gained: 0, err: 'daily_cap' };
  p.dayXp[dk] = used + g; p.xp = Math.min(PASS_LEVELS * XP_PER_LEVEL, p.xp + g); return { ok: true, gained: g };
}
export function buyPremium(s: Save, now = Date.now()): { ok: boolean; err?: string } {
  const p = passOf(s, now); if (p.premium) return { ok: false, err: 'owned' }; if (!P.spend(s, PREMIUM_GOLD, 'd_pass')) return { ok: false, err: 'no_gold' }; p.premium = true; return { ok: true };
}
/** Talep: idempotent; premium sonradan alan, eriştiği seviyelerin premium ödüllerini de alabilir; süre bitince talep edilmemiş ödül politikası: bitişten sonra 7 gün (grace) içinde ayrıca talep edilebilir. */
export const GRACE_MS = 7 * DAY_MS;
export function claim(s: Save, level: number, track: 'free' | 'premium', now = Date.now()): { ok: boolean; err?: string; reward?: Reward } {
  const a = s as any; const p = (a.pass as PassState | undefined) ?? passOf(s, now); if (level < 1 || level > PASS_LEVELS) return { ok: false, err: 'bad_level' };
  if (levelOf(p.xp) < level) return { ok: false, err: 'locked' }; if (track === 'premium' && !p.premium) return { ok: false, err: 'premium_required' }; if (now >= p.end + GRACE_MS) return { ok: false, err: 'expired' };
  const k = `${track}:${level}`; if (p.claimed[k]) return { ok: false, err: 'claimed' }; const r = rewardAt(level, track === 'premium'); p.claimed[k] = now;
  if (r.kind === 'money') { if (!s.leagueId || !s.club || !C.book(s, { cat: 'other', amt: r.amount || 0, key: `pass:${p.id}:${track}:${level}`, note: 'pass' })) { s.money += r.amount || 0; hintGain('task', r.amount || 0); } } else if (r.kind === 'gold') { const d0 = s.diamonds ?? 0; P.addGold(s, r.amount || 0); hintGain('task', 0, s.diamonds - d0); } else if (r.kind === 'pack_bronze') P.grantPack(s, 'bronze', 'season_pass'); else if (r.kind === 'pack_silver') P.grantPack(s, 'silver', 'season_pass');
  else if (r.kind === 'dev_card') a.devCards = (a.devCards || 0) + 1; else { a.passCosmetics = [...(a.passCosmetics || []), r.id]; }
  return { ok: true, reward: r };
}
