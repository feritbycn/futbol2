// V4.3.154 — Geçiş reklamı maç sayacı (saf mantık; store/ağ yok). Sayaç oyuncu kaydında (Save.adx) durur → uygulama kapanınca sıfırlanmaz, bulut kaydıyla taşınır.
// Kurallar: seviye < başlangıç seviyesi iken sayılmaz (sayaç 0'da bekler, başlangıç seviyesine ulaşınca sıfırdan başlar); reklam kaldırma aktifken sayılmaz (süre bitince yeni sayaç).
export interface AdxCfg { enabled: boolean; startLevel: number; every: number; unitId: string }
export const ADX_DEFAULT: AdxCfg = { enabled: true, startLevel: 6, every: 7, unitId: '' };
export interface AdxState { n: number; free?: 0 | 1 }
const K_CFG = 'fi.adx.cfg', K_ENT = 'fi.adx.ent';
const ls = (): Storage | undefined => { try { return typeof localStorage !== 'undefined' ? localStorage : undefined; } catch { return undefined; } };
export function readCfg(): AdxCfg { try { const j = JSON.parse(ls()?.getItem(K_CFG) || 'null'); if (j && Number.isInteger(j.startLevel) && Number.isInteger(j.every) && j.every >= 1) return { enabled: j.enabled !== false, startLevel: j.startLevel, every: j.every, unitId: String(j.unitId || '') }; } catch { /* */ } return { ...ADX_DEFAULT }; }
export function writeCfg(c: AdxCfg) { try { ls()?.setItem(K_CFG, JSON.stringify(c)); } catch { /* */ } }
/** Son sunucu doğrulamasındaki hak; süre, SUNUCU saati farkı (off) ile değerlendirilir. Yalnız sayaç içindir; reklamı göstermeden önce hak sunucudan yeniden sorulur. */
export function readEnt(): { perm: boolean; until: number; off: number } | null { try { const j = JSON.parse(ls()?.getItem(K_ENT) || 'null'); if (j && typeof j.until === 'number') return { perm: !!j.perm, until: j.until, off: Number(j.off) || 0 }; } catch { /* */ } return null; }
export function writeEnt(e: { perm: boolean; until: number; off: number } | null) { try { if (e) ls()?.setItem(K_ENT, JSON.stringify(e)); else ls()?.removeItem(K_ENT); } catch { /* */ } }
export const cachedFree = (now = Date.now()): boolean => { const e = readEnt(); return !!e && (e.perm || e.until > now + e.off); };
/** Tamamlanan her oyuncu maçında (finishMyMatch) bir kez çağrılır. */
export function adxCount(s: { managerLevel?: number; adx?: AdxState }) {
  const c = readCfg(); const a: AdxState = (s.adx ||= { n: 0 });
  if (cachedFree()) { a.n = 0; a.free = 1; return; }
  if (a.free) { a.free = 0; a.n = 0; } // paket bitti → yeni sayaç
  if ((s.managerLevel || 1) < c.startLevel) { a.n = 0; return; }
  a.n = Math.min(1000, (a.n || 0) + 1);
}
export const adxDue = (s: { managerLevel?: number; adx?: AdxState }): boolean => { const c = readCfg(); return c.enabled && (s.managerLevel || 1) >= c.startLevel && ((s.adx?.n) || 0) >= c.every; };
