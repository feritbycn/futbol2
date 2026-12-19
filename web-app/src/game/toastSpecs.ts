// V4.3.127: Gerçek oyun verisinden yapılandırılmış toast içerikleri (saf, test edilebilir). Sahte ad/sonuç üretmez.
import type { TCat } from './toastMgr';
export interface TSpec { cat: TCat; title: string; msg: string; value?: string; key?: string; sticky?: boolean }
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
/** Tedavi sonucu: yalnız ONAYLANMIŞ işlem sonrasında gerçek önce/sonra (kalan sakatlık MAÇ) ile çağrılır. */
export function medicalSpec(name: string, before: unknown, after: unknown, tr = true): TSpec {
  const b = num(before), a = num(after); const T = (x: string, y: string) => (tr ? x : y); const unit = T('maç', 'match');
  if (b === null || a === null) return { cat: 'success', title: T('TEDAVİ UYGULANDI', 'TREATMENT APPLIED'), msg: T('Tedavi işlemi tamamlandı.', 'Treatment completed.') };
  if (a <= 0 && b > 0) return { cat: 'medical', title: T('FUTBOLCU İYİLEŞTİ', 'PLAYER RECOVERED'), msg: name ? T(`${name} artık oynayabilir.`, `${name} can play again.`) : T('Futbolcu artık oynayabilir.', 'The player can play again.'), value: `${b} → 0 ${unit}`, key: `med:${name}:${b}:0` };
  if (a < b) return { cat: 'medical', title: T('TEDAVİ UYGULANDI', 'TREATMENT APPLIED'), msg: T('İyileşme süresi azaltıldı.', 'Recovery time reduced.'), value: `${b} → ${a} ${unit}`, key: `med:${name}:${b}:${a}` };
  return { cat: 'warning', title: T('SÜRE DEĞİŞMEDİ', 'NO CHANGE'), msg: T('Kalan sakatlık süresi kısalmadı.', 'Remaining injury did not shorten.'), value: `${b} ${unit}` };
}
const WHAT: Record<string, [string, string]> = { health: ['Tedavi uygulanmadı', 'Treatment not applied'], fitness: ['Kondisyon ödülü verilmedi', 'Fitness reward not granted'], morale: ['Moral ödülü verilmedi', 'Morale reward not granted'], penalty: ['Ceza ödülü verilmedi', 'Penalty reward not granted'] };
/** Reklam tamamlanmadı. "Hakkın korundu" YALNIZ hak gerçekten tüketilmediyse (no_fill/iptal: ads.ts release() çağırır) yazılır. */
export function adIncompleteSpec(cat: string, err: string | undefined, tr = true): TSpec {
  const T = (x: string, y: string) => (tr ? x : y); const w = WHAT[cat] || ['Ödül verilmedi', 'Reward not granted']; const kept = err === 'no_fill';
  return { cat: 'warning', title: T('REKLAM TAMAMLANMADI', 'AD NOT COMPLETED'), msg: `${T(w[0], w[1])}${kept ? T(', hakkın korundu.', ', your quota was kept.') : '.'}`, key: `ad:${cat}:${err || ''}` };
}
export function tacticSpec(minute: string, matchId: string, sig: string, tr = true): TSpec & { matchId: string; dur: number } {
  return { cat: 'tactic', title: tr ? 'TAKTİK DEĞİŞİKLİĞİ' : 'TACTICAL CHANGE', msg: tr ? 'Rakip taktiğini değiştirdi' : 'Opponent changed tactics', value: `${minute}'`, key: `tac:${matchId}:${sig}`, matchId, dur: 3000 };
}
