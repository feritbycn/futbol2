import { noteSpend } from './earnLog';
import { newSave, world, type Save } from './state';
import { shortOf, DEFAULT_ECONOMY } from '@fi/shared';
import { LIVE } from './live';

/** 9/64 Takımlarım: bir menajer (hesap) → en fazla iki takım (erkek + kadın). Hesap alanları ortaktır; takım alanları ayrıdır. */
export const MANAGER_KEYS = new Set(['v', 'lang', 'username', 'clanCrest', 'clan', 'avatar', 'avatarChanges', 'guest', 'email', 'createdAt', 'pendingClub', 'managerLevel', 'xp', 'diamonds', 'claimed', 'adsToday', 'adsDay', 'exemptionCards', 'settings', 'tutorialDone', 'guide', 'cards', 'gold', 'packs', 'trash', 'fbLog', 'teams', 'disc']);
export const TEAM_FEE_DIAMONDS = 50;
export const NEW_TEAM = { money: 150_000, players: 22, fans: 500, rep: 10, sat: 70, morale: 75 } as const;
export interface TeamRef { id: string; gender: 'M' | 'F'; name: string; short: string; country: string; season: number }
export interface Teams { active: string; list: TeamRef[]; stash: Record<string, Record<string, any>>; feePaid: boolean; seq: number }

const ref = (s: Save, id: string): TeamRef => ({ id, gender: s.club.gender as any, name: s.club.name, short: s.club.short, country: s.club.country, season: s.season });
const takeTeam = (s: any) => { const d: Record<string, any> = {}; for (const k of Object.keys(s)) if (!MANAGER_KEYS.has(k)) { d[k] = s[k]; } return d; };
const clearTeam = (s: any) => { for (const k of Object.keys(s)) if (!MANAGER_KEYS.has(k)) delete s[k]; };
/** Takım verisi (aktif: canlı kayıttan, pasif: saklıdan). */
export const teamData = (s: Save, id: string): Record<string, any> | null => { const t = ensureTeams(s); if (!t) return null; return id === t.active ? takeTeam(s) : (t.stash[id] ?? null); };
export function ensureTeams(s: Save): Teams | null {
  const x = s as any; if (x.pendingClub) return null;
  if (!x.teams) x.teams = { active: 'T1', list: [ref(s, 'T1')], stash: {}, feePaid: false, seq: 1 } as Teams;
  const t = x.teams as Teams; const i = t.list.findIndex((r) => r.id === t.active); if (i >= 0) t.list[i] = ref(s, t.active); return t;
}
export const teamsOf = (s: Save): TeamRef[] => ensureTeams(s)?.list || [];
export const activeTeamId = (s: Save) => ensureTeams(s)?.active || '';
export type TeamErr = 'pending' | 'live_match' | 'unknown_team' | 'already_active' | 'limit' | 'gender_taken' | 'need_diamonds' | 'invalid';
export function canCreate(s: Save, gender: 'M' | 'F'): { ok: true; fee: number } | { ok: false; err: TeamErr } {
  const t = ensureTeams(s); if (!t) return { ok: false, err: 'pending' }; if (LIVE.id) return { ok: false, err: 'live_match' };
  const tr = Object.values(((s as any).trash || {}) as Record<string, { ref: TeamRef }>).map((x) => x.ref); // 62/64: arşivdeki takım yuvayı tutar (kalıcı silinene kadar)
  if (t.list.length + tr.length >= 2) return { ok: false, err: 'limit' }; if (t.list.some((r) => r.gender === gender) || tr.some((r) => r.gender === gender)) return { ok: false, err: 'gender_taken' };
  const fee = t.feePaid ? 0 : TEAM_FEE_DIAMONDS; if (s.diamonds < fee) return { ok: false, err: 'need_diamonds' }; return { ok: true, fee };
}
/** Takım değiştir: mevcut takımın tüm verisi saklanır, hedef takım yüklenir; hesap alanları (elmas, XP, klan, ayarlar) ortak kalır. */
export function switchTeam(s: Save, id: string): { ok: true } | { ok: false; err: TeamErr } {
  const t = ensureTeams(s); if (!t) return { ok: false, err: 'pending' }; if (LIVE.id) return { ok: false, err: 'live_match' };
  if (id === t.active) return { ok: false, err: 'already_active' }; if (!t.stash[id] || !t.list.some((r) => r.id === id)) return { ok: false, err: 'unknown_team' };
  const x = s as any; const cur = takeTeam(x); const next = t.stash[id]; delete t.stash[id]; clearTeam(x); Object.assign(x, next); t.stash[t.active] = cur; t.active = id; x.teams = t;
  const r = t.list.findIndex((q) => q.id === id); if (r >= 0) t.list[r] = ref(s, id); return { ok: true };
}
export interface NewTeamOpts { name: string; short?: string; country: string; gender: 'M' | 'F'; colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; logo?: string; stadiumName?: string; slogan?: string }
/** İkinci takım: 50 elmas (hesap başına bir kez), 150.000 TL, 22 oyuncu, 500 taraftar, prestij 10, memnuniyet 70, moral 75. Silme yoktur; ücret tekrar alınmaz/iade edilmez (suistimal önleme). */
export function createTeam(s: Save, o: NewTeamOpts): { ok: true; id: string } | { ok: false; err: TeamErr } {
  const c = canCreate(s, o.gender); if (!c.ok) return c; const nm = o.name.trim(); if (nm.length < 3 || nm.length > 20) return { ok: false, err: 'invalid' };
  const lg = world().leagues.filter((l) => l.country === o.country && l.gender === o.gender).sort((a, b) => b.tier - a.tier)[0]; if (!lg) return { ok: false, err: 'invalid' };
  const t = ensureTeams(s)!; const x = s as any;
  const ns: any = newSave({ lang: s.lang, username: s.username, guest: s.guest, email: s.email, club: { name: nm, short: (o.short || shortOf(nm)).toUpperCase().slice(0, 4), country: o.country, leagueId: lg.id, gender: o.gender, colors: o.colors, emblem: o.emblem, stadiumName: o.stadiumName || `${nm} Arena`, slogan: o.slogan || '' } as any });
  ns.club.logo = o.logo || undefined; ns.logoChanges = 0; ns.rt = true; ns.money = NEW_TEAM.money; ns.fans = NEW_TEAM.fans; ns.morale = NEW_TEAM.morale; ns.seasonStarted = false;
  if (ns.eco) { ns.eco.money = NEW_TEAM.money; ns.eco.fans = NEW_TEAM.fans; ns.eco.hist = [NEW_TEAM.fans]; ns.eco.sat = NEW_TEAM.sat; ns.eco.rep = NEW_TEAM.rep; ns.eco.repParts = { ...ns.eco.repParts, success: NEW_TEAM.rep, fans: NEW_TEAM.rep, intl: NEW_TEAM.rep }; if (ns.eco.seasonStart) { ns.eco.seasonStart.money = NEW_TEAM.money; ns.eco.seasonStart.fans = NEW_TEAM.fans; ns.eco.seasonStart.rep = NEW_TEAM.rep; } }
  s.diamonds -= c.fee; noteSpend('d_team', c.fee); if (c.fee) t.feePaid = true; t.seq += 1; const id = `T${t.seq}`;
  t.stash[t.active] = takeTeam(x); clearTeam(x); const nt = takeTeam(ns); Object.assign(x, nt); t.active = id; t.list.push(ref(s, id)); x.teams = t; return { ok: true, id };
}
export const startBudget = DEFAULT_ECONOMY.startBudget;
