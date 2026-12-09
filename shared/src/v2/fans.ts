// Şartname 14–15: taraftar büyümesi. Taban olay oranları şartnameden; prestij çarpanı 1–2,25 TEK yerde uygulanır.
import { clampPrestige } from './prestige';

export type FanEvent = 'win' | 'draw' | 'loss' | 'beatStrong' | 'loseToWeak' | 'win5' | 'loss5' | 'leagueCup' | 'europe' | 'champions' | 'world';
export const FAN_EVENT_RATE: Record<FanEvent, number> = { win: 0.005, draw: 0, loss: -0.002, beatStrong: 0.015, loseToWeak: -0.007, win5: 0.03, loss5: -0.02, leagueCup: 0.08, europe: 0.12, champions: 0.2, world: 0.3 };
/** Kaynak dağılımı (yalnız RAPOR içindir; çarpan olarak İKİNCİ kez uygulanmaz). */
export const FAN_SOURCE_WEIGHTS = { sporting: 0.4, prestige: 0.25, satisfaction: 0.15, affiliated: 0.1, stadium: 0.05, promotion: 0.05 } as const;
export const MAX_FANS = Number.MAX_SAFE_INTEGER; // tasarımsal sabit üst sınır yok; yalnız güvenli tamsayı sınırı
export const prestigeMult = (p: number) => 1 + 1.25 * (clampPrestige(p) / 100); // 1 … 2,25

export interface FanCtx { fans: number; prestige: number; satisfaction?: number; loyalty?: number; oppStrength?: number; ownStrength?: number; expectation?: number }
/** Tam sayı değişim döner. Kazanç: azalan getiri + küçük kulüp tabanı; kayıp: sadakat azaltır; sonuç asla negatif sayıya düşmez. */
export function fanDelta(ev: FanEvent, c: FanCtx): number {
  const fans = Math.max(0, Math.floor(c.fans)); const base = FAN_EVENT_RATE[ev];
  if (base === 0) return 0;
  if (base > 0) {
    const dim = 1 / Math.sqrt(1 + fans / 250_000); // büyük kulüpte azalan getiri
    const sat = 0.8 + 0.4 * Math.max(0, Math.min(1, (c.satisfaction ?? 70) / 100));
    const rival = c.oppStrength != null && c.ownStrength != null ? Math.max(0.7, Math.min(1.3, 1 + (c.oppStrength - c.ownStrength) / 100)) : 1;
    const raw = fans * base * prestigeMult(c.prestige) * dim * sat * rival;
    const min = ev === 'win' || ev === 'beatStrong' ? 3 : ev === 'win5' ? 10 : 25; // küçük kulübe minimum gelişim
    return Math.min(MAX_FANS - fans, Math.max(min, Math.floor(raw)));
  }
  const loyal = 1 - 0.5 * Math.max(0, Math.min(1, (c.loyalty ?? 50) / 100)); // sadık taraftar daha az ayrılır
  const exp = 1 + 0.4 * Math.max(0, Math.min(1, (c.expectation ?? clampPrestige(c.prestige)) / 100)); // beklenti arttıkça tepki
  const loss = Math.floor(fans * -base * loyal * exp);
  return -Math.min(fans, loss);
}
export const applyFans = (fans: number, d: number) => Math.max(0, Math.min(MAX_FANS, Math.floor(fans) + d));
/** Aynı olay anahtarı iki kez sayılmaz. */
export function applyFanEvent(state: { fans: number; seen: string[] }, key: string, ev: FanEvent, c: Omit<FanCtx, 'fans'>) {
  if (state.seen.includes(key)) return 0; const d = fanDelta(ev, { ...c, fans: state.fans }); state.fans = applyFans(state.fans, d); state.seen.push(key); if (state.seen.length > 500) state.seen.shift(); return d;
}
