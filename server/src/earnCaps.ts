// V4.3.131 Aşama 1: Sunucu taraflı kazanç doğrulama. İstemci bakiye artışı kabul edilmez; yalnız kategori bazlı, SUNUCU saatine göre
// günlük/eşitleme başına sınırlı ve olay kategorisi tanınan kazançlar "doğrulanmış kredi" olur. Fazlası KARANTİNAYA alınır (silinmez, harcanamaz),
// yönetici panelinde gerekçesiyle şüpheli kaydı oluşur. Telefon saati değiştirmek sınırı etkilemez (gün = sunucu günü).
import type { Store } from './store';
export interface Cap { sync: number; day: number }
/** Altın (money) kategori sınırları. Merkezi ekonomi (şampiyon 99 GEN + 100k stadyum ≈ sezon başı 76M, maç başı ≲3M) ile kalibre; yönetici `earn:caps` ile değiştirebilir. */
export const DEFAULT_CAPS: Record<string, Cap> = {
  match: { sync: 600_000, day: 1_500_000 }, league: { sync: 12_000_000, day: 20_000_000 }, prizes: { sync: 12_000_000, day: 20_000_000 }, cups: { sync: 8_000_000, day: 12_000_000 },
  tickets: { sync: 3_500_000, day: 7_000_000 }, combine: { sync: 6_000_000, day: 8_000_000 }, sponsor: { sync: 2_000_000, day: 3_000_000 }, tv: { sync: 2_000_000, day: 3_000_000 }, broadcast: { sync: 2_000_000, day: 3_000_000 },
  merch: { sync: 800_000, day: 1_500_000 }, jerseys: { sync: 800_000, day: 1_500_000 }, food: { sync: 500_000, day: 1_000_000 }, parking: { sync: 500_000, day: 1_000_000 }, vip: { sync: 800_000, day: 1_500_000 }, museum: { sync: 300_000, day: 600_000 },
  sales: { sync: 25_000_000, day: 40_000_000 }, transfer: { sync: 25_000_000, day: 40_000_000 }, transfers: { sync: 25_000_000, day: 40_000_000 }, loanIn: { sync: 3_000_000, day: 5_000_000 },
  stadiumStaff: { sync: 2_000_000, day: 4_000_000 }, staff: { sync: 300_000, day: 600_000 }, other: { sync: 50_000, day: 100_000 }, biz: { sync: 1_000_000, day: 2_000_000 },
  events: { sync: 500_000, day: 1_000_000 }, task: { sync: 300_000, day: 600_000 }, feedback: { sync: 100_000, day: 200_000 }, ad: { sync: 20_000, day: 60_000 },
};
export interface EarnVerdict { accepted: number; rejected: { cat: string; claimed: number; accepted: number; why: string }[] }
const dayOf = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10);
export async function capsOf(store: Store): Promise<Record<string, Cap>> { const o = ((await store.kvGet('earn:caps')) as Record<string, Cap> | undefined) || {}; return { ...DEFAULT_CAPS, ...o }; }
/** Kategorilere göre kabul edilen toplamı hesaplar ve günlük sayacı günceller. Bilinmeyen kategori (örn. 'other', 'admin', uydurma) 0 kabul edilir. */
export async function verifyEarn(store: Store, uid: number, earn: Record<string, number> | undefined, now: number): Promise<EarnVerdict> {
  const caps = await capsOf(store); const d = dayOf(now); const out: EarnVerdict = { accepted: 0, rejected: [] };
  const items = Object.entries(earn || {}).filter(([, v]) => Number.isFinite(v) && v > 0); if (!items.length) return out;
  await store.kvUpdate<{ day: string; used: Record<string, number> }>(`earn:day:${uid}`, (c0) => {
    const c = c0 && c0.day === d ? { day: d, used: { ...c0.used } } : { day: d, used: {} as Record<string, number> };
    for (const [k, v] of items) {
      const claimed = Math.round(v), cap = caps[k.toLowerCase()];
      if (!cap) { out.rejected.push({ cat: k, claimed, accepted: 0, why: 'kategori sunucuda doğrulanabilir bir gelir kaynağı değil' }); continue; }
      const room = Math.max(0, Math.min(cap.sync, cap.day - (c.used[k] || 0))), acc = Math.min(claimed, room);
      c.used[k] = (c.used[k] || 0) + acc; out.accepted += acc;
      if (acc < claimed) out.rejected.push({ cat: k, claimed, accepted: acc, why: `sınır aşıldı (eşitleme ≤ ${cap.sync}, gün ≤ ${cap.day}, bugün kullanılan ${(c.used[k] || 0) - acc})` });
    }
    return c;
  });
  return out;
}
