import { eligibility, refValue, priceBand, type AssetSource, type Eligibility, type Player } from '@fi/shared';
import type { Save } from './state';
/** 17: kartta Global Pazara Uygun / Kariyere Bağlı / İncelemede göstergesi. Kaynağı olmayan eski kayıt otomatik uygun SAYILMAZ. */
export const sourceOf = (p: Player): AssetSource | 'unknown' => ((p as any)._src as AssetSource) || 'unknown';
export const eligOf = (p: Player): Eligibility => { if ((p as any)._loanId || (p as any)._loanLeft != null) return 'career_bound'; if (((p as any).stars || 0) > 0 && (p as any)._paidDev) return 'career_bound'; return eligibility(sourceOf(p)); };
export const snapOf = (p: Player) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars, ...((p as any).upg?.total ? { upg: { total: (p as any).upg.total, pts: (p as any).upg.pts || {} } } : {}) });
export const refOf = (p: Player) => refValue(snapOf(p) as any);
export const bandOf = (p: Player) => priceBand(refOf(p));
export const canList = (s: Save, p: Player, inMatch = false): { ok: boolean; err?: 'career_bound' | 'review' | 'in_match' | 'loaned' | 'in_xi' } => { if ((p as any)._loanId) return { ok: false, err: 'loaned' }; if ((s.lineupIds || []).slice(0, 11).includes(p.id)) return { ok: false, err: 'in_xi' }; /* V4.3.77: ilk 11'deki oyuncu ilana konmaz; önce kadrodan çıkarılmalı */ if (inMatch) return { ok: false, err: 'in_match' }; const e = eligOf(p); return e === 'eligible' ? { ok: true } : { ok: false, err: e === 'review' ? 'review' : 'career_bound' }; };

/** V4.3.85: oyuncunun alış fiyatı (Altın): Global Pazar alımı (gmCost) ya da yerel transfer alımı (purchases). Akademi/paket/başlangıç oyuncusunda yok. */
export const buyCostOf = (s: Save, id: string): number | undefined => { const g = (s as any).gmCost?.[id]?.price; if (Number.isFinite(g) && g > 0) return g; const c = (s.purchases as any)?.[id]?.cost; return Number.isFinite(c) && c > 0 ? c : undefined; };
