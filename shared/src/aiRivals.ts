// V4.0.9 Aşama 63: simülasyon (AI) rakipler — saf kurallar. GERÇEK hesap değildir; ödül/ekonomi/istatistik/rapor sistemlerine GİRMEZ.
import { hashString } from './rng';
export interface AiCfg {
  aiActive: boolean; aiLabels: boolean; showIndividual: boolean; showClan: boolean; showOnSplash: boolean; splashCount: number; individualCount: number; clanCount: number; rotation: boolean; rotatePct: number; autoReduce: boolean;
  indTiers: [number, number][]; clanTiers: [number, number][]; minLevel: number; maxLevel: number; scoreRanges: Record<AiProfile, [number, number]>;
  pools: { first: string[]; last: string[]; tags: string[]; clubPre: string[]; clubSuf: string[]; clanA: string[]; clanB: string[] }; disabledLogos: string[]; autoGen: boolean; version: number; updatedAt: number; by: string;
}
export type AiProfile = 'slow' | 'balanced' | 'competitive' | 'weekend' | 'irregular';
export const AI_PROFILES: AiProfile[] = ['slow', 'balanced', 'competitive', 'weekend', 'irregular'];
export const AI_LOGOS = Array.from({ length: 20 }, (_, i) => `arma_${String(i + 1).padStart(2, '0')}`);
const FIRST = 'Emre Mert Kaan Burak Can Cem Eren Efe Yusuf Ahmet Mehmet Ali Hakan Onur Serkan Tolga Volkan Barış Berk Deniz Kerem Murat Oğuz Selim Tarık Umut Yiğit Arda Batu Doruk Kuzey Alp Ege Furkan Gökhan Halil İlker Kemal Levent Metin Necati Orhan Polat Rıza Sinan Taner Utku Vedat Zafer Leon Marco Luca Matteo Diego Carlos Mateo Hugo Pablo Rafael Tiago Andre Bruno Felix Jonas Lukas Nico Oskar Stefan Viktor Dmitri Ivan Pavel Sergei Anton Milan Luka Niko Marek Tomas Jan Piotr Karim Omar Youssef Samir Tariq Hassan Ravi Arjun Hiro Kenji Daniel Oliver Henry Jack Liam Noah Ethan Lucas Adam Elias Leo Theo Max Finn Ayşe Elif Zeynep Defne Ece Selin Melis Buse Naz Derya Gizem Sude Aylin Ceren İpek Merve Nehir Yağmur Asya Ela Mina Sofia Emma Julia Clara Ines Marta Anna Eva Lena Nora Mia Zoe Ivy Rose Maya Yara Lina Amira Leyla'.split(' ');
const LAST = 'Yılmaz Kaya Demir Çelik Şahin Yıldız Aydın Özdemir Arslan Doğan Kılıç Aslan Çetin Kara Koç Kurt Özkan Şimşek Polat Erdoğan Güneş Aksoy Avcı Türk Bulut Korkmaz Tekin Acar Çakır Ateş Bayrak Duman Ekinci Gül Işık Kaplan Mutlu Oral Sezer Tunç Uysal Varol Yavuz Zorlu Silva Santos Costa Ferreira Rossi Bianchi Romano Conti Martin Bernard Dubois Moreau Müller Schmidt Weber Wagner Becker Hoffmann Novak Horvat Kowalski Nowak Petrov Ivanov Popov Smirnov Jensen Nielsen Larsen Berg Lindqvist Andersson Johansson Svensson Hansen Olsen Murphy Walsh Kelly Brown Taylor Wilson Clark Walker Hughes Morgan Reed Cooper Ward Hayes Price Lopez Garcia Romero Navarro Torres Ramos Vega Ortiz Castillo Haddad Khalil Nasser Farouk Sharma Patel Nakamura Tanaka Sato Kim Park'.split(' ');
const TAGS = 'Kartal Aslan Kurt Bozkurt Şahin Yıldırım Fırtına Kuzey Güney Doğu Batı Anadolu Boğaz Marmara Ege Karadeniz Akdeniz Efsane Kaptan Menajer Teknik Futbolist Golcü Hocam Stadyum Tribün Derbi Şampiyon Gol Pas Taktik Strateji Lider Reis Usta Çırak Gladyatör Spartan Viking Phoenix Titan Falcon Wolf Tiger Dragon Storm Shadow Rocket Comet Orbit Nova Zenith Apex Vector'.split(' ');
const CPRE = 'Boğaz Anadolu Marmara Kuzey Ege Akdeniz Karadeniz Trakya Toros Kızılırmak Yeşilvadi Altınşehir Gümüşkent Mavi Kızıl Efsane Yıldız Şafak Rüzgar Dağ Liman Bozkır Kervan Çınar Sedir Zeytin Lale Deniz Güneş Ay Pusula Fener Kule Kale Köprü Tepe Vadi Ova Nehir Göl Ada Kıyı Arena Meydan Anıt Kristal Titan Phoenix Union Royal Atlas Nord Sud Ost West Alba Verde Rossa Azul Blanc Noir'.split(' ');
const CSUF = 'United City Spor FK SK Athletic Yıldızları Kartalları Aslanları Kurtları Gençlik İdman Birlik Futbol Rangers Wanderers Rovers Town Club 1923 1948 1967 1984 2001'.split(' ');
const CLANA = 'Kuzey Güney Doğu Batı Anadolu Boğaz Marmara Ege Kızıl Mavi Altın Gümüş Demir Çelik Efsane Gölge Fırtına Yıldırım Kartal Kurt Aslan Bozkurt Ejder Anka Titan Spartan Gladyatör Fatih Akıncı Yeniçeri Kaptan Şampiyon Zafer Onur Vatan Sancak Hilal Yıldız Phoenix Viking Samuray Legion Alfa Omega'.split(' ');
const CLANB = 'Kurtları Aslanları Kartalları Yıldızları Muhafızları Akıncıları Savaşçıları Ordusu Birliği Takımı Ekibi Gücü Lejyonu Kulübü Topluluğu Elitleri Efsaneleri Fedaileri Nöbetçileri Kaplanları Şahinleri'.split(' ');
export const AI_DEFAULTS: AiCfg = {
  aiActive: true, aiLabels: false, showIndividual: true, showClan: true, showOnSplash: true, splashCount: 10, individualCount: 100, clanCount: 20, rotation: true, rotatePct: 60, autoReduce: true,
  indTiers: [[20, 100], [50, 75], [100, 40], [200, 15]], clanTiers: [[5, 20], [10, 15], [20, 10], [30, 5]], minLevel: 3, maxLevel: 40,
  scoreRanges: { slow: [200, 1200], balanced: [800, 2500], competitive: [2000, 4500], weekend: [600, 3000], irregular: [300, 3500] },
  pools: { first: FIRST, last: LAST, tags: TAGS, clubPre: CPRE, clubSuf: CSUF, clanA: CLANA, clanB: CLANB }, disabledLogos: [], autoGen: true, version: 1, updatedAt: 0, by: '',
};
export function validateAi(c: Partial<AiCfg>): string[] {
  const e: string[] = []; const n = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  if (c.individualCount !== undefined && !n(c.individualCount, 0, 300)) e.push('individualCount'); if (c.clanCount !== undefined && !n(c.clanCount, 0, 60)) e.push('clanCount'); if (c.splashCount !== undefined && !n(c.splashCount, 1, 10)) e.push('splashCount'); if (c.rotatePct !== undefined && !n(c.rotatePct, 0, 100)) e.push('rotatePct');
  if (c.minLevel !== undefined && !n(c.minLevel, 1, 100)) e.push('minLevel'); if (c.maxLevel !== undefined && !n(c.maxLevel, 1, 100)) e.push('maxLevel'); if (c.minLevel !== undefined && c.maxLevel !== undefined && c.minLevel > c.maxLevel) e.push('level_range');
  for (const k of ['indTiers', 'clanTiers'] as const) if (c[k] !== undefined) { const t = c[k]!; if (!Array.isArray(t) || t.length > 8 || t.some((x) => !Array.isArray(x) || !n(x[0], 0, 1_000_000) || !n(x[1], 0, 300)) || t.some((x, i) => i > 0 && x[0] <= t[i - 1][0])) e.push(k); }
  if (c.scoreRanges !== undefined) { for (const p of AI_PROFILES) { const r = c.scoreRanges[p]; if (!r || !Number.isFinite(r[0]) || !Number.isFinite(r[1]) || r[0] < 0 || r[1] < r[0] || r[1] > 1_000_000) e.push('scoreRanges.' + p); } }
  for (const k of ['aiActive', 'aiLabels', 'showIndividual', 'showClan', 'showOnSplash', 'rotation', 'autoReduce', 'autoGen'] as const) if (c[k] !== undefined && typeof c[k] !== 'boolean') e.push(k);
  if (c.pools !== undefined) for (const k of ['first', 'last', 'tags', 'clubPre', 'clubSuf', 'clanA', 'clanB'] as const) { const a = c.pools[k]; if (!Array.isArray(a) || a.length < 5 || a.length > 600 || a.some((x) => typeof x !== 'string' || !x.trim() || x.length > 24)) e.push('pools.' + k); }
  return e;
}
/** Gerçek etkin kullanıcı sayısına göre AI üst sınırı (yalnız haftalık yenilemede uygulanır). */
export function effectiveCount(base: number, tiers: [number, number][], realActive: number, autoReduce: boolean): number {
  if (!autoReduce) return base; let lim = 0; for (const [upTo, max] of tiers) { if (realActive <= upTo) { lim = max; return Math.min(base, lim); } } return 0;
}
/** Haftalık simülasyon puanı: BELİRLİ (tohum+hafta+hafta içi ilerleme) → uygulama her açıldığında aynı; düşük başlar, artar, aralık tavanı aşılmaz, geriye gitmez. frac: 0..1 (haftanın geçen oranı), dow: 0=Pzt..6=Paz. */
export function aiScore(seed: string, profile: AiProfile, range: [number, number], frac: number): number {
  const [lo, hi] = range; const h = hashString(`aisc:${seed}`); const target = lo + ((h % 10_000) / 10_000) * (hi - lo); const f = Math.max(0, Math.min(1, frac)); let g: number;
  if (profile === 'slow') g = Math.pow(f, 1.4); else if (profile === 'balanced') g = f; else if (profile === 'competitive') g = Math.pow(f, 0.7);
  else { const w = profile === 'weekend' ? [0.07, 0.07, 0.07, 0.07, 0.07, 0.30, 0.35] : Array.from({ length: 7 }, (_, d) => 0.3 + ((hashString(`air:${seed}:${d}`) % 100) / 100) * 1.4); const tot = w.reduce((a, b) => a + b, 0); const x = f * 7, day = Math.min(6, Math.floor(x)); let acc = 0; for (let d = 0; d < day; d++) acc += w[d]; acc += w[day] * (x - day); g = acc / tot; }
  return Math.max(0, Math.round(Math.min(hi, target * Math.min(1, Math.max(0, g)))));
}
