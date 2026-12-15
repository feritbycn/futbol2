// V4.0.9 Aşama 70: iki para birimli ekonomi (ALTIN = normal oyun parası, ELMAS = premium). Saf, deterministik dönüşüm kuralları.
// Eski DOLAR → ALTIN 1:1 (alan `money` aynen kalır, yalnız ad/gösterim değişir). Eski PREMİUM ALTIN (`gold`) → ELMAS, ayrı oranla (varsayılan 4:1, bakiye YUKARI yuvarlanır).
// Ürün/fiyat: premium altınla fiyatlı ürün → elmas, aşağı yuvarlanır (oyuncu lehine), ücretli ürün en az 1. Gerçek USD/TL/EUR kayıtları DIŞINDA.
export interface Eco2Cfg { live: boolean; rate: number; version: number; updatedAt: number; by: string; approvedBy?: string; approvedAt?: number; reason?: string; minVersion?: string }
export const ECO2_DEFAULTS: Eco2Cfg = { live: false, rate: 4, version: 1, updatedAt: 0, by: '' };
export const ECO2_MIGRATION_VERSION = 1;
export function validateEco2(c: Partial<Eco2Cfg>): string[] { const e: string[] = []; if (c.rate !== undefined && !(Number.isInteger(c.rate) && c.rate >= 1 && c.rate <= 100)) e.push('rate'); if (c.live !== undefined && typeof c.live !== 'boolean') e.push('live'); return e; }
const safe = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0);
/** Eski premium altın bakiyesi → elmas (toplam üzerinden YUKARI yuvarla: 101 → 26). */
export const diamondsFromGold = (gold: number, rate = ECO2_DEFAULTS.rate) => Math.ceil(safe(gold) / rate);
/** Eski premium altın FİYATI → elmas fiyatı (aşağı yuvarla; ücretli ürün en az 1; 0 = ücretsiz kalır). */
export const priceToDiamond = (gold: number, rate = ECO2_DEFAULTS.rate) => { const g = safe(gold); return g <= 0 ? 0 : Math.max(1, Math.floor(g / rate)); };
export interface Acct { money?: number; gold?: number; diamonds?: number }
export interface Eco2Rec { v: number; at: number; rate: number; before: { money: number; gold: number; diamonds: number }; addedDiamonds: number }
/** Hesap dönüşümü: yeni değerler + arşiv kaydı. Aynı hesaba ikinci uygulama etkisizdir (idempotent). */
export function convertAccount(a: Acct & { eco2?: Eco2Rec }, rate = ECO2_DEFAULTS.rate, now = 0): { money: number; gold: 0; diamonds: number; eco2: Eco2Rec; changed: boolean } {
  if (a.eco2 && a.eco2.v >= ECO2_MIGRATION_VERSION) return { money: safe(a.money), gold: 0, diamonds: safe(a.diamonds), eco2: a.eco2, changed: false };
  const before = { money: safe(a.money), gold: safe(a.gold), diamonds: safe(a.diamonds) }; const add = diamondsFromGold(before.gold, rate);
  const out = { money: before.money, gold: 0 as const, diamonds: before.diamonds + add }; if (![out.money, out.diamonds].every(Number.isSafeInteger)) throw new Error('unsafe_integer');
  return { ...out, eco2: { v: ECO2_MIGRATION_VERSION, at: now, rate, before, addedDiamonds: add }, changed: true };
}
export interface DryRow { id: number | string; before: { money: number; gold: number; diamonds: number }; after: { money: number; diamonds: number }; flags: string[] }
export interface DryReport { rate: number; accounts: number; rows: DryRow[]; totals: { moneyBefore: number; moneyAfter: number; goldBefore: number; diamondsBefore: number; diamondsAfter: number }; anomalies: DryRow[] }
export function dryRun(list: { id: number | string; money?: number; gold?: number; diamonds?: number; migrated?: boolean }[], rate = ECO2_DEFAULTS.rate): DryReport {
  const rows: DryRow[] = []; const t = { moneyBefore: 0, moneyAfter: 0, goldBefore: 0, diamondsBefore: 0, diamondsAfter: 0 };
  for (const a of list) { const flags: string[] = []; const raw = [a.money, a.gold, a.diamonds]; if (raw.some((x) => x !== undefined && (typeof x !== 'number' || !Number.isFinite(x)))) flags.push('non_finite'); if (raw.some((x) => typeof x === 'number' && x < 0)) flags.push('negative'); if (raw.some((x) => typeof x === 'number' && !Number.isSafeInteger(Math.trunc(x)))) flags.push('unsafe'); if (raw.some((x) => typeof x === 'number' && x % 1 !== 0)) flags.push('decimal'); if (a.migrated) flags.push('already_migrated');
    const b = { money: safe(a.money), gold: safe(a.gold), diamonds: safe(a.diamonds) }; const add = a.migrated ? 0 : diamondsFromGold(b.gold, rate); const af = { money: b.money, diamonds: b.diamonds + add }; t.moneyBefore += b.money; t.moneyAfter += af.money; t.goldBefore += b.gold; t.diamondsBefore += b.diamonds; t.diamondsAfter += af.diamonds; rows.push({ id: a.id, before: b, after: af, flags }); }
  return { rate, accounts: rows.length, rows, totals: t, anomalies: rows.filter((r) => r.flags.some((f) => f !== 'already_migrated')) };
}
