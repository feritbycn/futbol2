import * as S from '@fi/shared';
import type { Save } from './state';

/** 45: Tuttuğum Takım — isteğe bağlı; sanal takım/güç/klan/finansla İLİŞKİSİZ. Yalnız stable ID + görünürlük saklanır. */
export interface Fav { teamId: string; visibility: S.FavVisibility; at: number }
export const get = (s: Save): Fav | undefined => (s as any).favTeam;
export const teamOf = (s: Save) => { const f = get(s); return f ? S.REAL_TEAMS.find((t) => t.id === f.teamId) : undefined; };
export function set(s: Save, teamId: string, disabled: string[] = []): { ok: boolean; err?: string } { const t = S.REAL_TEAMS.find((x) => x.id === teamId); if (!t) return { ok: false, err: 'unknown' }; if (disabled.includes(teamId)) return { ok: false, err: 'disabled' }; (s as any).favTeam = { teamId, visibility: get(s)?.visibility || 'friends', at: Date.now() }; return { ok: true }; }
export function clear(s: Save) { delete (s as any).favTeam; }
export function setVisibility(s: Save, v: S.FavVisibility): boolean { const f = get(s); if (!f || !['everyone', 'friends', 'hidden'].includes(v)) return false; f.visibility = v; return true; }
/** Başkasına görünür mü? (profil görünümü) */
export const visibleTo = (f: Fav | undefined, viewer: 'self' | 'friend' | 'other') => !!f && (viewer === 'self' || f.visibility === 'everyone' || (f.visibility === 'friends' && viewer === 'friend'));
