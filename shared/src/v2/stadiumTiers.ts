// Kademeli stadyum: 6 görsel seviye + 6. seviyeden sonra sınırsız teknik gelişim. Saf fonksiyonlar (yönetim panelinden ayarlanabilir cfg ile).
// Kapasite artışı seviye hedefi ile seviyeye GİRİŞ kapasitesi arasındaki farktan hesaplanır (başlangıç farklıysa da son geliştirmede hedef tam tutar).
export interface StadTierCfg {
  targets: number[];      // 6 görsel seviyenin referans kapasitesi
  needs: number[];        // seviye i → i+1 için gereken geliştirme (5 değer)
  gold: number[];         // seviye başına geliştirme altını (5 değer)
  postGoldBase: number; postGoldGrowth: number; postGain: number; maxCap: number; // 6. seviye sonrası
  fanSmall: [number, number]; fanLevel: [number, number]; satSmall: [number, number]; satLevel: [number, number]; // taraftar artışı oranı (kesir) ve memnuniyet puanı
  incomePerFan: number[]; upkeep: number[]; // seviye başına maç günü ek gelir (VIP/restoran/mağaza, seyirci başına TL) ve bakım (iç saha maçı başına TL)
  notify: boolean; // yeni seviye bildirimleri
}
export const DEFAULT_STAD_TIER_CFG: StadTierCfg = {
  targets: [5000, 12500, 22000, 35000, 50000, 75000], needs: [10, 20, 40, 60, 100], gold: [25, 40, 60, 90, 140],
  postGoldBase: 200, postGoldGrowth: 1.03, postGain: 250, maxCap: 250_000,
  incomePerFan: [0, 0.5, 1, 1.5, 2.5, 4], upkeep: [0, 800, 2500, 6000, 12000, 25000], fanSmall: [0.0005, 0.0015], fanLevel: [0.005, 0.015], satSmall: [0.2, 1], satLevel: [2, 5], notify: true,
};
export interface StadTierInfo { lvl: number; img: string; tr: string; en: string; featTr: string[]; featEn: string[] }
export const STAD_TIERS: StadTierInfo[] = [
  { lvl: 1, img: 'seviye_01', tr: 'Başlangıç Stadyumu', en: 'Starter Stadium', featTr: ['Temel tribünler', 'Normal saha aydınlatması', 'Basit stadyum mimarisi', 'Standart giriş alanları'], featEn: ['Basic stands', 'Standard floodlights', 'Simple architecture', 'Standard entrances'] },
  { lvl: 2, img: 'seviye_02', tr: 'Modern İlçe Stadyumu', en: 'Modern District Stadium', featTr: ['LED reklam panoları', 'Modern koltuklar', 'Gelişmiş projektörler', 'Elektronik skor tabelası', 'Modern giriş alanları'], featEn: ['LED ad boards', 'Modern seats', 'Improved floodlights', 'Electronic scoreboard', 'Modern entrances'] },
  { lvl: 3, img: 'seviye_03', tr: 'Şehir Stadyumu', en: 'City Stadium', featTr: ['Kısmi tribün çatısı', 'Gelişmiş kamera altyapısı', 'Büyük skor ekranları', 'Modern tribün düzeni', 'Gelişmiş ses sistemi'], featEn: ['Partial stand roof', 'Advanced camera setup', 'Larger scoreboards', 'Modern stand layout', 'Improved sound system'] },
  { lvl: 4, img: 'seviye_04', tr: 'Profesyonel Arena', en: 'Professional Arena', featTr: ['Dört tarafı gelişmiş tribünler', 'Modern dış cephe', 'VIP localar', 'Gelişmiş yayın altyapısı', 'Geniş taraftar giriş alanları'], featEn: ['Four developed stands', 'Modern facade', 'VIP boxes', 'Advanced broadcast setup', 'Larger fan entrances'] },
  { lvl: 5, img: 'seviye_05', tr: 'Premium Arena', en: 'Premium Arena', featTr: ['Premium stadyum mimarisi', 'Büyük LED ekranlar', 'Özel VIP localar', 'Restoranlar ve mağazalar', 'Dış cephe aydınlatması', 'Modern seyirci deneyimi'], featEn: ['Premium architecture', 'Large LED screens', 'Private VIP boxes', 'Restaurants and stores', 'Facade lighting', 'Modern spectator experience'] },
  { lvl: 6, img: 'seviye_06', tr: 'Dünya Standartlarında Elit Stadyum', en: 'World-Class Elite Stadium', featTr: ['Dünya standartlarında mimari', 'Özel çatı tasarımı', 'Dış cephe LED ekranları', 'Profesyonel ışık gösterileri', 'Premium taraftar alanları', 'Uluslararası organizasyon altyapısı'], featEn: ['World-class architecture', 'Custom roof design', 'Facade LED screens', 'Pro light shows', 'Premium fan areas', 'International-event infrastructure'] },
];
const nn = (v: any, d: number, min = 0) => { const x = Number(v); return Number.isFinite(x) && x >= min ? x : d; };
export function mergeStadTierCfg(o: any): StadTierCfg {
  const c: StadTierCfg = JSON.parse(JSON.stringify(DEFAULT_STAD_TIER_CFG)); if (!o || typeof o !== 'object') return c;
  const arr = (a: any, d: number[], n: number, min: number, fl = true) => (Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(Number(v)) && Number(v) >= min) ? a.map((v: any) => (fl ? Math.floor(Number(v)) : Math.round(Number(v) * 100) / 100)) : d);
  c.targets = arr(o.targets, c.targets, 6, 1); if (!c.targets.every((v, i) => i === 0 || v > c.targets[i - 1])) c.targets = DEFAULT_STAD_TIER_CFG.targets; // artan olmak zorunda
  c.needs = arr(o.needs, c.needs, 5, 1); c.gold = arr(o.gold, c.gold, 5, 0);
  c.incomePerFan = arr(o.incomePerFan, c.incomePerFan, 6, 0, false); c.upkeep = arr(o.upkeep, c.upkeep, 6, 0);
  c.postGoldBase = Math.floor(nn(o.postGoldBase, c.postGoldBase, 0)); c.postGoldGrowth = Math.min(1.2, Math.max(1, nn(o.postGoldGrowth, c.postGoldGrowth, 1))); c.postGain = Math.floor(nn(o.postGain, c.postGain, 0)); c.maxCap = Math.floor(nn(o.maxCap, c.maxCap, c.targets[5]));
  const pair = (p: any, d: [number, number]): [number, number] => (Array.isArray(p) && p.length === 2 && Number(p[0]) >= 0 && Number(p[1]) >= Number(p[0]) ? [Number(p[0]), Number(p[1])] : d); c.fanSmall = pair(o.fanSmall, c.fanSmall); c.fanLevel = pair(o.fanLevel, c.fanLevel); c.satSmall = pair(o.satSmall, c.satSmall); c.satLevel = pair(o.satLevel, c.satLevel);
  c.notify = typeof o.notify === 'boolean' ? o.notify : c.notify; return c;
}
/** Kapasiteye göre görsel seviye (1..6): hedefi aşılan en yüksek seviye. Kayıtlı büyük stadyumlar kapasitelerini korur. */
export function levelForCap(cap: number, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG): number { let l = 1; for (let i = 1; i < 6; i++) if (cap >= cfg.targets[i]) l = i + 1; return l; }
export const needOf = (level: number, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG) => (level >= 6 ? Infinity : cfg.needs[level - 1]);
/** Bu seviyedeki (step+1). geliştirmenin kapasite kazancı: hedef-giriş farkı eşit paylaşılır, toplamı tam hedefi verir. 6. seviyeden sonra azalan getiri. */
export function stepGain(level: number, step: number, entry: number, curCap: number, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG): number {
  if (level < 6) { const need = cfg.needs[level - 1], delta = Math.max(0, cfg.targets[level] - entry); return Math.round(((step + 1) * delta) / need) - Math.round((step * delta) / need); }
  const room = Math.max(0, cfg.maxCap - curCap), span = Math.max(1, cfg.maxCap - cfg.targets[5]); return Math.min(room, Math.max(room > 0 ? 10 : 0, Math.round(cfg.postGain * Math.min(1, room / span))));
}
/** Geliştirme başına altın: seviye bazlı; 6. seviye ve sonrası dengeli artan (post sayacı = 6. seviyede yapılan geliştirme sayısı). */
export const goldFor = (level: number, postCount: number, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG) => (level < 6 ? cfg.gold[level - 1] : Math.round(cfg.postGoldBase * Math.pow(cfg.postGoldGrowth, Math.min(postCount, 400))));
const lerp = (r: [number, number], total: number) => r[0] + (r[1] - r[0]) * (((total * 37) % 11) / 10); // deterministik (aynı geliştirme aynı etki)
export const fanPctFor = (total: number, levelUp: boolean, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG) => lerp(levelUp ? cfg.fanLevel : cfg.fanSmall, total);
export const satFor = (total: number, levelUp: boolean, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG) => Math.round(lerp(levelUp ? cfg.satLevel : cfg.satSmall, total) * 10) / 10;
/** Teknik seviye (modernlik değeri): görsel seviye + toplam geliştirme; 100/500+ olabilir. */
export const modernity = (level: number, total: number) => Math.round(level * 10 + total * 0.5);
/** İç saha maçı başına seviye geliştirmesinden ek gelir ve bakım (seyirci, memnuniyet ve seviyeye bağlı). */
export const tierMatchEconomy = (level: number, att: number, sat: number, cfg: StadTierCfg = DEFAULT_STAD_TIER_CFG) => { const i = Math.max(1, Math.min(6, level)) - 1; return { income: Math.round(att * cfg.incomePerFan[i] * (0.5 + Math.min(100, Math.max(0, sat)) / 200)), upkeep: cfg.upkeep[i] }; };
