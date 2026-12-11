// İstemci sezon ayarları: sunucu (yönetim paneli) değerleri; sunucu yoksa güvenli varsayılanlar. Geçersiz değerler yok sayılır.
export const SC = { celebMs: 5000, newSeasonMs: 3000, warnDays: [10, 5, 1] as [number, number, number], extraMinShare: 0.4, improvedMin: 2, steadyMinRating: 6.5, bulkSeasons: 2 };
const rng = (v: any, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
export function applySeasonCfg(o: any) {
  if (!o) return; const set = <K extends 'celebMs' | 'newSeasonMs' | 'extraMinShare' | 'improvedMin' | 'steadyMinRating' | 'bulkSeasons'>(k: K, lo: number, hi: number) => { const v = rng(o[k], lo, hi); if (v !== undefined) SC[k] = v as any; };
  set('celebMs', 4000, 6000); set('newSeasonMs', 2000, 4000); set('extraMinShare', 0.1, 0.9); set('improvedMin', 1, 10); set('steadyMinRating', 5, 8); set('bulkSeasons', 1, 3);
  const w = o.warnDays; if (Array.isArray(w) && w.length === 3 && w.every((x: any) => Number.isInteger(x)) && w[0] > w[1] && w[1] > w[2] && w[2] >= 0) SC.warnDays = [w[0], w[1], w[2]];
}
export async function syncSeasonCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/season/config'); if (r.ok && (r.data as any)?.cfg) applySeasonCfg((r.data as any).cfg); } catch { /* yerel: varsayılanlar */ } }
