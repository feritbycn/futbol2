// V4.3.147: karşılaştırma penceresi için yerel ve bulut kaydından görüntü verisi (yalnız okur; hiçbir kaydı değiştirmez).
import type { Save } from './state';
import * as SG from './saveguard';
import type { Summary } from './oauthClient';
import type { CmpData } from '../ui/AccountCompare';

export const localData = (s: Save): CmpData => ({
  name: s.club?.name || s.username, pending: !!s.pendingClub, level: s.managerLevel, money: s.money, diamonds: s.diamonds, season: s.season, clan: s.clan?.name,
  at: SG.localMeta()?.ts, look: s.club ? { colors: s.club.colors, emblem: s.club.emblem, logo: s.club.logo } : undefined,
});
export const cloudData = (o: Summary | null | undefined, at?: number): CmpData => ({
  name: o?.club || o?.username || '—', pending: o?.pendingClub, level: o?.level, money: o?.money, diamonds: o?.diamonds, season: o?.season, clan: o?.clan, at: at ?? o?.lastBackup,
  look: o ? { colors: o.colors, emblem: o.emblem, logo: o.logo } : undefined,
});
/** Ağ/sunucu hatası için açık Türkçe metin; hiçbir kayıt değişmediği belirtilir. */
export const cmpErr = (code: string | undefined, map: Record<string, string>) => code === 'offline' || code === undefined ? 'İnternet bağlantısı kesildi ya da sunucuya ulaşılamadı. Hiçbir kayıt değişmedi; tekrar deneyebilirsin.' : (map[code] || `İşlem tamamlanamadı (${code}). Hiçbir kayıt silinmedi veya üzerine yazılmadı.`);
