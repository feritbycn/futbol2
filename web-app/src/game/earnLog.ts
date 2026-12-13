/** Oturum içi kazanç günlüğü: kategori → toplam (yalnız pozitif akışlar). Profil eşitlemesinde sunucuya özet olarak gider ("para nereden geldi"). */
const E: Record<string, number> = {};
export const noteEarn = (cat: string, amt: number) => { if (!(amt > 0) || !Number.isFinite(amt)) return; const k = String(cat || 'other').replace(/[^a-z0-9_.-]/gi, '').slice(0, 30) || 'other'; E[k] = (E[k] || 0) + Math.round(amt); };
export const takeEarn = (): Record<string, number> => { const o = { ...E }; for (const k of Object.keys(E)) delete E[k]; return o; };
