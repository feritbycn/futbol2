/** Oturum içi kazanç günlüğü: kategori → toplam (yalnız pozitif akışlar). Profil eşitlemesinde sunucuya özet olarak gider ("para nereden geldi"). */
const E: Record<string, number> = {};
export const noteEarn = (cat: string, amt: number) => { if (!(amt > 0) || !Number.isFinite(amt)) return; const k = String(cat || 'other').replace(/[^a-z0-9_.-]/gi, '').slice(0, 30) || 'other'; E[k] = (E[k] || 0) + Math.round(amt); };
export const takeEarn = (): Record<string, number> => { const o = { ...E }; for (const k of Object.keys(E)) delete E[k]; return o; };

/** V4.3.237 — Deftere yazılmayan bakiye artışlarının kaynağı (görev, hediye, yönetim…). Aynı mutate içinde bildirilir; gainWatch artışı bununla eşleştirir. Para EKLEMEZ.
 *  src 'shown' = ekran kendi kutlamasını zaten gösteriyor, ayrıca efekt oynamaz. */
export interface Hint { src: string; g: number; d: number }
let H: Hint[] = [];
export const hintGain = (src: string, g: number, d = 0) => { if (g > 0 || d > 0) H.push({ src, g: Math.max(0, Math.round(g) || 0), d: Math.max(0, Math.round(d) || 0) }); };
export const takeHints = (): Hint[] => { const r = H; H = []; return r; };
