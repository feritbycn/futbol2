/** 45: Yerel onaylı "Tuttuğum Takım" kataloğu. YALNIZ düz metin ad; arma/forma/logo YOK (bütün takımlar aynı nötr ikon). Sunucu stable ID. Ticari kullanım hakkı yayın öncesi kontrol edilmelidir. */
export interface RealTeam { id: string; name: string; country: string; league: string }
const T = (country: string, league: string, names: string[]): RealTeam[] => names.map((n) => ({ id: `RT-${country}-${n.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14)}`, name: n, country, league }));
export const REAL_TEAMS: RealTeam[] = [
  ...T('TR', 'Süper Lig', ['Galatasaray', 'Fenerbahçe', 'Beşiktaş', 'Trabzonspor', 'Başakşehir', 'Samsunspor', 'Konyaspor', 'Antalyaspor', 'Sivasspor', 'Kasımpaşa']),
  ...T('ES', 'La Liga', ['Real Madrid', 'FC Barcelona', 'Atlético Madrid', 'Sevilla', 'Valencia']), ...T('EN', 'Premier League', ['Manchester City', 'Liverpool', 'Arsenal', 'Chelsea', 'Manchester United', 'Tottenham']),
  ...T('DE', 'Bundesliga', ['Bayern München', 'Borussia Dortmund', 'Bayer Leverkusen']), ...T('IT', 'Serie A', ['Juventus', 'Inter', 'Milan', 'Napoli', 'Roma']), ...T('FR', 'Ligue 1', ['Paris Saint-Germain', 'Marseille', 'Lyon']),
];
export const FAV_DISCLAIMER = 'Futbol İmparatorluğu bağımsız bir futbol menajerliği oyunudur. Gerçek kulüplerle resmî bağlantısı veya sponsorluk ilişkisi yoktur. Kulüp isimleri yalnızca taraftar tercihi ve izin verilen karşılaşma bilgileri için kullanılır.';
export type FavVisibility = 'everyone' | 'friends' | 'hidden';
export const searchTeams = (q: string, disabled: string[] = [], list: RealTeam[] = REAL_TEAMS) => { const n = q.trim().toLocaleLowerCase('tr'); return list.filter((t) => !disabled.includes(t.id) && (!n || `${t.name} ${t.country} ${t.league}`.toLocaleLowerCase('tr').includes(n))); };
