// Futbolcu paketleri (şartname 09–13): sabit, önceden açıklanan olasılıklar. Gizli oran/harcamaya bağlı ayar/garanti YOK. Fiyatlar oyun ALTINI (gerçek para değil).
export type PackType = 'bronze' | 'silver' | 'gold' | 'premium' | 'gk' | 'def' | 'mid' | 'fwd' | 'wing' | 'youth' | 'veteran';
export type Rarity = 'bronze' | 'silver' | 'gold' | 'rare' | 'elite' | 'legendary';
export const PACK_PROB_VERSION = 1;
/** [min, max, yüzde]: aralıktan sonra GEN, aralık içinde eşit seçilir (tek değerli aralık: min=max). */
export interface PackDef { id: PackType; cost: number; ovr: [number, number]; table: [number, number, number][]; positions?: string[]; age?: [number, number] }
const T = (...r: [number, number, number][]) => r;
export const PACKS: Record<PackType, PackDef> = {
  bronze: { id: 'bronze', cost: 10, ovr: [50, 60], table: T([50, 54, 55], [55, 57, 30], [58, 59, 12], [60, 60, 3]) },
  silver: { id: 'silver', cost: 25, ovr: [60, 70], table: T([60, 64, 55], [65, 67, 30], [68, 69, 12], [70, 70, 3]) },
  gold: { id: 'gold', cost: 60, ovr: [65, 80], table: T([65, 71, 55], [72, 75, 30], [76, 79, 12], [80, 80, 3]) },
  premium: { id: 'premium', cost: 150, ovr: [70, 90], table: T([70, 79, 65], [80, 84, 25], [85, 89, 7], [90, 90, 3]) },
  gk: { id: 'gk', cost: 30, ovr: [60, 75], table: T([60, 64, 55], [65, 69, 30], [70, 74, 12], [75, 75, 3]), positions: ['GK'] },
  def: { id: 'def', cost: 30, ovr: [60, 75], table: T([60, 64, 55], [65, 69, 30], [70, 74, 12], [75, 75, 3]), positions: ['CB', 'LB', 'RB'] },
  mid: { id: 'mid', cost: 30, ovr: [60, 75], table: T([60, 64, 55], [65, 69, 30], [70, 74, 12], [75, 75, 3]), positions: ['CDM', 'CM', 'CAM'] },
  fwd: { id: 'fwd', cost: 30, ovr: [60, 75], table: T([60, 64, 55], [65, 69, 30], [70, 74, 12], [75, 75, 3]), positions: ['ST'] },
  wing: { id: 'wing', cost: 30, ovr: [60, 75], table: T([60, 64, 55], [65, 69, 30], [70, 74, 12], [75, 75, 3]), positions: ['LW', 'RW'] },
  youth: { id: 'youth', cost: 25, ovr: [55, 70], table: T([55, 59, 55], [60, 64, 30], [65, 69, 12], [70, 70, 3]), age: [17, 21] },
  veteran: { id: 'veteran', cost: 35, ovr: [65, 78], table: T([65, 69, 55], [70, 73, 30], [74, 77, 12], [78, 78, 3]), age: [29, 34] },
};
export const PACK_TYPES = Object.keys(PACKS) as PackType[];
/** Kart depolama sınırı: paket/transfer/kiralama/akademi bu sınıra kadar "kadro dolu" demez. */
export const CARD_STORE_MAX = 400;
export const rarityOf = (ovr: number): Rarity => (ovr >= 90 ? 'legendary' : ovr >= 85 ? 'elite' : ovr >= 80 ? 'rare' : ovr >= 70 ? 'gold' : ovr >= 60 ? 'silver' : 'bronze');
/** Her paketin yüzdeleri toplamı %100 olmalıdır (doğrulanır). */
export const probSum = (d: PackDef) => d.table.reduce((a, r) => a + r[2], 0);
/** Verilen [0,1) iki sayıdan GEN seçer: u1 aralığı, u2 aralık içi eşit dağılımı. */
export function rollOvr(d: PackDef, u1: number, u2: number): number {
  let acc = 0; const x = u1 * 100; for (const [a, b, p] of d.table) { acc += p; if (x < acc) return a + Math.min(b - a, Math.floor(u2 * (b - a + 1))); }
  const last = d.table[d.table.length - 1]; return last[1];
}
/** Altın ile satılan paketlerin fiyatı (oyun ve sunucu denetimi aynı tabloyu kullanır). */
export const PACK_MONEY: Record<PackType, number> = { bronze: 10_000, silver: 25_000, gold: 75_000, premium: 150_000, gk: 30_000, def: 30_000, mid: 30_000, fwd: 30_000, wing: 30_000, youth: 25_000, veteran: 35_000 };
