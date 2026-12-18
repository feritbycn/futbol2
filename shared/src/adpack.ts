// V4.3.121 — Reklamlı Futbolcu Paketi: yapılandırma, doğrulama ve sunucu çekilişi (saf, test edilebilir).
// 1 doğrulanmış ödüllü reklam = 1 paket = 1 futbolcu. Bant seçimi SUNUCUDA; bant içinde GEN eşit dağılımla seçilir. Hiçbir olasılık kullanıcı davranışına bağlı değildir.
export interface AdBand { min: number; max: number; weight: number }
export interface AdPackCfg { v: number; enabled: boolean; daily: number; bands: AdBand[]; updatedAt?: number; by?: string }
export const ADPACK_GEN_MIN = 40, ADPACK_GEN_MAX = 99, ADPACK_DAILY_MAX = 20, ADPACK_BAND_MAX = 8;
export const ADPACK_DEFAULT: AdPackCfg = { v: 1, enabled: true, daily: 3, bands: [{ min: 50, max: 59, weight: 80 }, { min: 60, max: 65, weight: 18 }, { min: 66, max: 70, weight: 2 }] };
/** Kesin doğrulama: tam sayılar, sınırlar, çakışmayan aralıklar, negatif olmayan ağırlıklar ve TAM %100. Geçersiz yapılandırma kaydedilemez/etkinleştirilemez. */
export function validateAdPack(c: any): { ok: true; cfg: AdPackCfg } | { ok: false; err: string } {
  if (!c || typeof c !== 'object') return { ok: false, err: 'invalid' };
  const int = (x: any) => typeof x === 'number' && Number.isInteger(x);
  if (typeof c.enabled !== 'boolean') return { ok: false, err: 'enabled_invalid' };
  if (!int(c.daily) || c.daily < 0 || c.daily > ADPACK_DAILY_MAX) return { ok: false, err: 'daily_invalid' };
  if (!Array.isArray(c.bands) || c.bands.length < 1 || c.bands.length > ADPACK_BAND_MAX) return { ok: false, err: 'bands_invalid' };
  const bands: AdBand[] = []; let sum = 0;
  for (const b of c.bands) {
    if (!b || !int(b.min) || !int(b.max) || !int(b.weight)) return { ok: false, err: 'band_not_integer' };
    if (b.min < ADPACK_GEN_MIN || b.max > ADPACK_GEN_MAX || b.min > b.max) return { ok: false, err: 'band_range' };
    if (b.weight < 0 || b.weight > 100) return { ok: false, err: 'weight_range' };
    bands.push({ min: b.min, max: b.max, weight: b.weight }); sum += b.weight;
  }
  const s = [...bands].sort((a, b) => a.min - b.min); for (let i = 1; i < s.length; i++) if (s[i].min <= s[i - 1].max) return { ok: false, err: 'band_overlap' };
  if (sum !== 100) return { ok: false, err: 'weights_not_100' };
  return { ok: true, cfg: { v: Math.max(1, c.v | 0), enabled: c.enabled, daily: c.daily, bands, updatedAt: c.updatedAt, by: c.by } };
}
/** u1,u2 ∈ [0,1): u1 bandı (ağırlıkla), u2 bant içi GEN'i (eşit) seçer. Uygun GEN yoksa yeniden çekilmez — yapılandırma doğrulaması buna izin vermez. */
export function drawAdPack(cfg: AdPackCfg, u1: number, u2: number): { band: number; gen: number } {
  let acc = 0, pick = cfg.bands.length - 1; const t = u1 * 100; for (let i = 0; i < cfg.bands.length; i++) { acc += cfg.bands[i].weight; if (t < acc) { pick = i; break; } }
  while (cfg.bands[pick].weight === 0 && pick > 0) pick--; const b = cfg.bands[pick]; return { band: pick, gen: b.min + Math.min(b.max - b.min, Math.floor(u2 * (b.max - b.min + 1))) };
}
/** Kullanıcıya gösterilen açıklama satırları (güncel yapılandırmadan). */
export const adPackOdds = (cfg: AdPackCfg) => cfg.bands.filter((b) => b.weight > 0).map((b) => ({ label: b.min === b.max ? `${b.min}` : `${b.min}–${b.max}`, pct: b.weight }));
