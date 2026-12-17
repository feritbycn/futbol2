import type { Save } from './state';

/** V4.3.44: ilandaki oyuncu kilidi (istemci tarafı). Saf modül: state.ts bunu içe aktarır, döngüsel bağımlılık olmaması için başka oyun modülü yüklemez. */
export const listedMap = (s: Save): Record<string, number> => ((s as any).gmListed ||= {}) as Record<string, number>;
export const markListed = (s: Save, assetId: string, expiresAt: number) => { listedMap(s)[assetId] = expiresAt; };
export const isListed = (s: Save, assetId: string, now = Date.now()): boolean => { const m = (s as any).gmListed as Record<string, number> | undefined; const e = m?.[assetId]; return !!e && e > now; };
