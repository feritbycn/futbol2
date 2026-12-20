import type { Save } from './state';
/** Menajer profili (8/64): takımsız hesap tam bir hesap sayılır; takım zorunlu değildir. */
export const FREE_SCREENS = new Set(['splash', 'lang', 'auth', 'club', 'home', 'team', 'profile', 'settings', 'clan', 'clanCalendar', 'myTeams', 'officialSquad', 'assistant', 'prizes', 'social', 'ranking', 'online', 'saveSafety', 'achievements', 'center', 'more', 'news', 'store', 'notifications', 'career', 'account']);
export const needsTeam = (s: { pendingClub?: boolean } | null | undefined, screen: string) => !!s?.pendingClub && !FREE_SCREENS.has(screen);
export const hasTeam = (s: Save) => !(s as any).pendingClub;
export const teamCount = (s: Save) => (hasTeam(s) ? 1 : 0);
const TITLES: [number, string, string][] = [[1, 'Çaylak Menajer', 'Rookie Manager'], [5, 'Genç Menajer', 'Young Manager'], [10, 'Deneyimli Menajer', 'Experienced Manager'], [20, 'Usta Menajer', 'Master Manager'], [35, 'Efsane Menajer', 'Legendary Manager'], [50, 'İmparator', 'Emperor']];
export const managerTitle = (level: number, lang: string) => { const t = [...TITLES].reverse().find((x) => level >= x[0]) || TITLES[0]; return lang === 'tr' ? t[1] : t[2]; };
/** Rozetler: yalnızca gerçekten alınmış başarımlar. */
export const badgesOf = (s: Save) => s.claimed.filter((c) => c.startsWith('A')).map((c) => c.slice(1));
