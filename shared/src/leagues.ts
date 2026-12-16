import { createRng, Rng } from './rng';
import { Gender } from './types';

export interface LeagueNames { tr: string; en: string }
export interface LeagueDef {
  id: string; country: string; tier: number; gender: Gender; names: LeagueNames; teams: number;
  upSpots: number; downSpots: number; tvIncome: number; sponsorPotential: number; prizeFirst: number; baseOvr: number;
}
export interface ClubDef {
  id: string; name: string; short: string; country: string; leagueId: string; tier: number; gender: Gender;
  colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; baseOvr: number; fans: number; logo?: string;
}

interface CountryDef { cc: string; tr: string; en: string; leagues: LeagueNames[]; clubs: string[]; cities: string[] }
const T = (tr: string, en: string): LeagueNames => ({ tr, en });
export const COUNTRIES: CountryDef[] = [
  { cc: 'TR', tr: 'Türkiye', en: 'Türkiye', leagues: [T('Türkiye Elit Ligi', 'Türkiye Elite League'), T('Türkiye Birinci Ligi', 'Türkiye First League'), T('Türkiye İkinci Ligi', 'Türkiye Second League'), T('Türkiye Üçüncü Ligi', 'Türkiye Third League')],
    clubs: ['Haliç Aslanları FK', 'Kadıköy Yıldızları SK', 'Boğaz Kartalları', 'Trabzon Fırtına FK', 'Bursa Yeşilova', 'Ankara Başkent SK', 'İzmir Körfez FK', 'Antalya Sahilspor', 'Konya Ova SK', 'Adana Toroslar FK'],
    cities: ['Samsun', 'Kayseri', 'Eskişehir', 'Gaziantep', 'Mersin', 'Denizli', 'Malatya', 'Sivas', 'Rize', 'Edirne', 'Van', 'Erzurum', 'Manisa', 'Çanakkale', 'Muğla', 'Hatay', 'Kocaeli', 'Sakarya'] },
  { cc: 'GB', tr: 'İngiltere', en: 'England', leagues: [T('İngiltere Kraliyet Ligi', 'England Royal League'), T('İngiltere Şampiyonluk Ligi', 'England Championship League')],
    clubs: ['Manchester Crown FC', 'Liverpool Harbour', 'London Royal Athletic', 'North London Falcons', 'Newcastle Iron FC', 'Brighton Coastal'], cities: ['Leeds', 'Bristol', 'Sheffield', 'Norwich', 'Derby', 'Leicester', 'Cardiff', 'York', 'Bath', 'Oxford', 'Exeter', 'Hull', 'Coventry', 'Preston'] },
  { cc: 'ES', tr: 'İspanya', en: 'Spain', leagues: [T('İspanya Elit Ligi', 'Spain Elite League'), T('İspanya İkinci Ligi', 'Spain Second League')],
    clubs: ['Madrid Capital FC', 'Barcelona Marítimo', 'Valencia Levante Azul', 'Sevilla Aurora', 'Bilbao Norte FC', 'Málaga Costa FK'], cities: ['Zaragoza', 'Granada', 'Vigo', 'Alicante', 'Córdoba', 'Murcia', 'Gijón', 'Oviedo', 'Burgos', 'Almería', 'Cádiz', 'Toledo', 'Palma', 'León'] },
  { cc: 'DE', tr: 'Almanya', en: 'Germany', leagues: [T('Almanya Federal Ligi', 'Germany Federal League'), T('Almanya İkinci Federal Ligi', 'Germany Second Federal League')],
    clubs: ['München Adler', 'Dortmund Westfalen FC', 'Berlin Hauptstadt', 'Leipzig Sturm', 'Hamburg Hafen FC'], cities: ['Köln', 'Stuttgart', 'Bremen', 'Hannover', 'Nürnberg', 'Düsseldorf', 'Freiburg', 'Mainz', 'Kiel', 'Rostock', 'Dresden', 'Bochum', 'Augsburg', 'Bielefeld'] },
  { cc: 'IT', tr: 'İtalya', en: 'Italy', leagues: [T('İtalya Profesyonel Ligi', 'Italy Professional League'), T('İtalya İkinci Ligi', 'Italy Second League')],
    clubs: ['Milano Imperiale', 'Torino Aurora', 'Roma Capitol FC', 'Napoli Vesuvio', 'Firenze Viola Athletic'], cities: ['Genova', 'Bologna', 'Verona', 'Bari', 'Palermo', 'Parma', 'Udine', 'Cagliari', 'Lecce', 'Pisa', 'Siena', 'Brescia', 'Venezia', 'Trieste'] },
  { cc: 'FR', tr: 'Fransa', en: 'France', leagues: [T('Fransa Ulusal Ligi', 'France National League'), T('Fransa İkinci Ligi', 'France Second League')],
    clubs: ['Paris Lumière FC', 'Marseille Méditerranée', 'Lyon Royal FC', 'Monaco Riviera Athletic'], cities: ['Lille', 'Nantes', 'Rennes', 'Nice', 'Toulouse', 'Bordeaux', 'Reims', 'Metz', 'Brest', 'Lorient', 'Auxerre', 'Amiens', 'Dijon', 'Caen'] },
  { cc: 'PT', tr: 'Portekiz', en: 'Portugal', leagues: [T('Portekiz Atlantik Ligi', 'Portugal Atlantic League'), T('Portekiz İkinci Ligi', 'Portugal Second League')], clubs: [], cities: ['Lisboa', 'Porto', 'Braga', 'Coimbra', 'Faro', 'Setúbal', 'Aveiro', 'Guimarães', 'Funchal', 'Évora', 'Viseu', 'Leiria', 'Tomar', 'Beja'] },
  { cc: 'NL', tr: 'Hollanda', en: 'Netherlands', leagues: [T('Hollanda Kraliyet Ligi', 'Netherlands Royal League'), T('Hollanda İkinci Ligi', 'Netherlands Second League')], clubs: [], cities: ['Amsterdam', 'Rotterdam', 'Utrecht', 'Eindhoven', 'Groningen', 'Tilburg', 'Breda', 'Zwolle', 'Arnhem', 'Leiden', 'Almere', 'Nijmegen', 'Delft', 'Haarlem'] },
  { cc: 'BE', tr: 'Belçika', en: 'Belgium', leagues: [T('Belçika Profesyonel Ligi', 'Belgium Professional League'), T('Belçika İkinci Ligi', 'Belgium Second League')], clubs: [], cities: ['Brugge', 'Gent', 'Antwerp', 'Liège', 'Leuven', 'Mechelen', 'Charleroi', 'Namur', 'Kortrijk', 'Genk', 'Mons', 'Ostend', 'Hasselt', 'Aalst'] },
  { cc: 'BR', tr: 'Brezilya', en: 'Brazil', leagues: [T('Brezilya Ulusal Ligi', 'Brazil National League'), T('Brezilya İkinci Ligi', 'Brazil Second League')], clubs: [], cities: ['Rio', 'São Paulo', 'Salvador', 'Recife', 'Curitiba', 'Fortaleza', 'Belém', 'Manaus', 'Goiânia', 'Natal', 'Santos', 'Campinas', 'Vitória', 'Brasília'] },
  { cc: 'AR', tr: 'Arjantin', en: 'Argentina', leagues: [T('Arjantin Elit Ligi', 'Argentina Elite League'), T('Arjantin İkinci Ligi', 'Argentina Second League')], clubs: [], cities: ['Buenos Aires', 'Córdoba', 'Rosario', 'Mendoza', 'La Plata', 'Salta', 'Tucumán', 'Santa Fe', 'Mar del Plata', 'Neuquén', 'Posadas', 'Ushuaia', 'Bahía', 'Jujuy'] },
  { cc: 'SA', tr: 'Suudi Arabistan', en: 'Saudi Arabia', leagues: [T('Suudi Arabistan Yıldızlar Ligi', 'Saudi Stars League'), T('Suudi Arabistan İkinci Ligi', 'Saudi Second League')], clubs: [], cities: ['Riyad', 'Cidde', 'Dammam', 'Mekke', 'Medine', 'Tabuk', 'Abha', 'Hail', 'Taif', 'Buraydah', 'Najran', 'Jizan', 'Khobar', 'Yanbu'] },
  { cc: 'US', tr: 'Amerika', en: 'United States', leagues: [T('Amerika Profesyonel Ligi', 'American Professional League'), T('Amerika İkinci Ligi', 'American Second League')], clubs: [], cities: ['Seattle', 'Austin', 'Denver', 'Portland', 'Atlanta', 'Boston', 'Chicago', 'Miami', 'Dallas', 'Phoenix', 'Nashville', 'Columbus', 'Orlando', 'Charlotte'] },
  { cc: 'JP', tr: 'Japonya', en: 'Japan', leagues: [T('Japonya Elit Ligi', 'Japan Elite League'), T('Japonya İkinci Ligi', 'Japan Second League')], clubs: [], cities: ['Tokyo', 'Osaka', 'Nagoya', 'Kobe', 'Sapporo', 'Fukuoka', 'Kyoto', 'Sendai', 'Hiroshima', 'Niigata', 'Kawasaki', 'Shizuoka', 'Nara', 'Chiba'] },
  { cc: 'KR', tr: 'Güney Kore', en: 'South Korea', leagues: [T('Güney Kore Profesyonel Ligi', 'South Korea Professional League'), T('Güney Kore İkinci Ligi', 'South Korea Second League')], clubs: [], cities: ['Seul', 'Busan', 'Incheon', 'Daegu', 'Daejeon', 'Gwangju', 'Ulsan', 'Suwon', 'Jeju', 'Pohang', 'Jeonju', 'Changwon', 'Cheongju', 'Gangneung'] },
  { cc: 'MX', tr: 'Meksika', en: 'Mexico', leagues: [T('Meksika Ulusal Ligi', 'Mexico National League'), T('Meksika İkinci Ligi', 'Mexico Second League')], clubs: [], cities: ['Monterrey', 'Guadalajara', 'Puebla', 'Toluca', 'León', 'Tijuana', 'Mérida', 'Querétaro', 'Pachuca', 'Veracruz', 'Oaxaca', 'Chihuahua', 'Cancún', 'Morelia'] },
  { cc: 'PL', tr: 'Polonya', en: 'Poland', leagues: [T('Polonya Ulusal Ligi', 'Poland National League'), T('Polonya İkinci Ligi', 'Poland Second League')], clubs: [], cities: ['Kraków', 'Gdańsk', 'Wrocław', 'Poznań', 'Łódź', 'Lublin', 'Szczecin', 'Katowice', 'Białystok', 'Kielce', 'Rzeszów', 'Toruń', 'Opole', 'Gdynia'] },
  { cc: 'SE', tr: 'İsveç', en: 'Sweden', leagues: [T('İsveç Kuzey Ligi', 'Sweden Nordic League'), T('İsveç İkinci Ligi', 'Sweden Second League')], clubs: [], cities: ['Göteborg', 'Malmö', 'Uppsala', 'Örebro', 'Linköping', 'Helsingborg', 'Umeå', 'Norrköping', 'Västerås', 'Jönköping', 'Gävle', 'Luleå', 'Kalmar', 'Borås'] },
  { cc: 'NG', tr: 'Nijerya', en: 'Nigeria', leagues: [T('Nijerya Ulusal Ligi', 'Nigeria National League'), T('Nijerya İkinci Ligi', 'Nigeria Second League')], clubs: [], cities: ['Lagos', 'Abuja', 'Kano', 'Ibadan', 'Enugu', 'Kaduna', 'Owerri', 'Jos', 'Benin', 'Calabar', 'Ilorin', 'Warri', 'Akure', 'Sokoto'] },
  { cc: 'MA', tr: 'Fas', en: 'Morocco', leagues: [T('Fas Atlas Ligi', 'Morocco Atlas League'), T('Fas İkinci Ligi', 'Morocco Second League')], clubs: [], cities: ['Kazablanka', 'Rabat', 'Marakeş', 'Fes', 'Tanca', 'Agadir', 'Meknes', 'Oujda', 'Tetouan', 'Kenitra', 'Safi', 'Nador', 'Laayoune', 'Essaouira'] },
];
export const SUFFIX = ['Crown', 'Royal', 'Harbour', 'Iron', 'Aurora', 'Falcons', 'Lions', 'Wolves', 'Stars', 'Capital', 'Athletic', 'United', 'Rovers', 'Pioneers', 'Titans', 'Meteors', 'Phoenix', 'Vanguard', 'Summit', 'Comets'];
const SUFFIX_TR = ['Spor', 'Gücü', 'Yıldızı', 'Kartalları', 'Aslanları', 'Birlik', 'Atletik', 'Fırtına', 'Doğuş', 'Anadolu'];
const PALETTE = ['#0b3d91', '#c8102e', '#f2b705', '#0a7d4b', '#6a1b9a', '#111827', '#e85d04', '#0891b2', '#be185d', '#475569', '#7c2d12', '#1d4ed8'];
const WPALETTE = ['#be185d', '#7e22ce', '#e11d74', '#9d174d', '#c026d3', '#f43f5e', '#a21caf', '#db2777'];

export const TEAMS_PER_LEAGUE = 20;

function leagueBaseOvr(tier: number): number { return [76, 66, 58, 52, 48][Math.min(tier, 4)]; }

export interface World { leagues: LeagueDef[]; clubs: ClubDef[] }
export function buildWorld(seed = 'world-v1'): World {
  const leagues: LeagueDef[] = [], clubs: ClubDef[] = [];
  for (const gender of ['M', 'F'] as Gender[]) {
    for (const c of COUNTRIES) {
      c.leagues.forEach((names, tier) => {
        const id = `${gender}-${c.cc}-${tier + 1}`;
        const nm: LeagueNames = gender === 'F' ? { tr: names.tr.replace(/Ligi$/, 'Kadınlar Ligi').replace('Lig Kadınlar', 'Kadınlar'), en: `${names.en} (Women)` } : names;
        leagues.push({ id, country: c.cc, tier: tier + 1, gender, names: nm, teams: TEAMS_PER_LEAGUE, upSpots: tier === 0 ? 0 : 3, downSpots: tier === c.leagues.length - 1 ? 0 : 3,
          tvIncome: Math.round(2500 * Math.pow(0.55, tier)), sponsorPotential: Math.round(100 * Math.pow(0.6, tier)), prizeFirst: Math.round(60000 * Math.pow(0.5, tier)), baseOvr: leagueBaseOvr(tier) - (gender === 'F' ? 0 : 0) });
        const rng = createRng(`${seed}:${id}`);
        const used = new Set<string>();
        const names12: string[] = [];
        if (gender === 'M' && tier === 0) for (const n of c.clubs) { names12.push(n); used.add(n); }
        if (gender === 'F' && tier === 0) for (const n of c.clubs) { const w = womenName(n); names12.push(w); used.add(w); }
        let guard = 0;
        while (names12.length < TEAMS_PER_LEAGUE && guard++ < 500) {
          const city = rng.pick(c.cities.concat(c.clubs.map((x) => x.split(' ')[0])));
          const suf = c.cc === 'TR' ? rng.pick(SUFFIX_TR) : rng.pick(SUFFIX);
          const n = gender === 'F' ? `${city} ${suf} ${c.cc === 'TR' ? 'Kadın' : 'W'}`.replace(' W', ' Women') : `${city} ${suf}`;
          if (!used.has(n)) { used.add(n); names12.push(n); }
        }
        names12.forEach((name, i) => {
          const cr = rng.fork(name);
          const pal = gender === 'F' ? WPALETTE : PALETTE;
          const c1 = cr.pick(pal); let c2 = cr.pick(gender === 'F' ? ['#ffffff', '#fde68a', '#fbcfe8', '#111827'] : ['#ffffff', '#f8fafc', '#fde68a', '#111827']);
          if (c1 === c2) c2 = '#ffffff';
          const strength = leagueBaseOvr(tier) + (TEAMS_PER_LEAGUE - i) * 0.55 - 3 + cr.normal(0, 1.2);
          clubs.push({ id: `${id}-${i + 1}`, name, short: shortOf(name), country: c.cc, leagueId: id, tier: tier + 1, gender, colors: [c1, c2],
            emblem: { shape: cr.int(0, 5), icon: cr.int(0, 11), pattern: cr.int(0, 4) }, baseOvr: Math.round(strength * 10) / 10, fans: Math.round(Math.pow(3, 4 - tier) * 400 * cr.float(0.6, 1.5)) });
        });
      });
    }
  }
  return { leagues, clubs };
}
const womenName = (n: string) => (n.includes('FK') || n.includes('SK') ? n : `${n}`) + ' W';
export function shortOf(name: string): string {
  const parts = name.replace(/\b(FC|FK|SK|W|Women|Kadın)\b/g, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) { const raw = name.replace(/[^\p{L}\p{N}]/gu, ''); return (raw.slice(0, 3) || 'FK').toUpperCase(); } // yalnız "FK/Kadın" gibi sözcüklerden oluşan ad
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return (parts[0][0] + parts[1].slice(0, 2)).toUpperCase();
}
export const countryName = (cc: string, lang: string) => { const c = COUNTRIES.find((x) => x.cc === cc); return c ? (lang === 'tr' ? c.tr : c.en) : cc; };
/** V4.0.8 Aşama 47.4: sponsorlu GÖRÜNEN ad (orijinal lig kimliği/adı değişmez). Sponsorluk bitince override temizlenir ve eski ad geri gelir. */
let LEAGUE_OVR: { tpl: string; sponsor: string; league?: string } | null = null;
export const setLeagueOverride = (o: { tpl: string; sponsor: string; league?: string } | null) => { LEAGUE_OVR = o; };
export const leagueName = (l: { id?: string; names: LeagueNames }, lang: string) => { const base = lang === 'tr' ? l.names.tr : l.names.en; if (!LEAGUE_OVR || (LEAGUE_OVR.league && LEAGUE_OVR.league !== l.id && LEAGUE_OVR.league !== base)) return base; return LEAGUE_OVR.tpl.replace(/\{sponsor\}/g, LEAGUE_OVR.sponsor).replace(/\{league\}/g, base).replace(/\s+/g, ' ').trim(); };

/** Botların kadrosunu kulüp tohumundan deterministik üretmek için bakınız generateBotSquad (web-app/server). */
export function botSquadSeed(club: ClubDef, season: number) { return `${club.id}:s${season}`; }
export type { Rng };
