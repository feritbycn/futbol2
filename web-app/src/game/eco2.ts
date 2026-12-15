// V4.0.9 Aşama 70: istemci tarafı tek seferlik, idempotent ekonomi geçişi. YALNIZ sunucu bayrağı (kurucu onayı) açıksa çalışır.
import { convertAccount, ECO2_MIGRATION_VERSION, type Eco2Rec } from '@fi/shared';
import type { Save } from './state';
import { setEcoRate } from './packs';
export interface Eco2Result { done: boolean; rec?: Eco2Rec; after?: { money: number; diamonds: number } }
export const migrated = (s: Save) => ((s as any).eco2?.v ?? 0) >= ECO2_MIGRATION_VERSION;
/** Kayıt üzerinde uygula: eski `gold` (premium) → elmas, `money` aynen ALTIN; arşiv `save.eco2` içinde kalır (before değerleri). İkinci çağrı değişiklik yapmaz. */
export function applyEco2(s: Save, rate: number, now = Date.now()): Eco2Result {
  if (migrated(s)) return { done: false };
  const a: any = s; const r = convertAccount({ money: a.money, gold: a.gold, diamonds: a.diamonds, eco2: a.eco2 }, rate, now); if (!r.changed) return { done: false };
  a.money = r.money; a.diamonds = r.diamonds; a.gold = 0; a.eco2 = r.eco2; a.eco2Shown = false; setEcoRate(rate); return { done: true, rec: r.eco2, after: { money: r.money, diamonds: r.diamonds } };
}
