// V4.3.97 — Şampiyonluk kutlama videosu: cinsiyete göre seçim, tek seferlik oynatma kaydı, oynatıcı kuyruğu.
// Gerçek şampiyonluk (lig/kupa) ile yönetim testi AYNI oynatıcıyı kullanır; test hiçbir ödül/kayıt/hak üretmez.
import type { Save } from './state';
export type CVGender = 'M' | 'F';
export interface CVReq { gender: CVGender; club: string; mode: 'real' | 'test'; key?: string; onEnd?: (why: 'ended' | 'skipped' | 'error') => void }
/** Videonun KENDİ koordinat sistemi (0–1): "ŞAMPİYON" yazısı videonun içinde gömülüdür; kulüp adı bunun hemen altına, gerçek görüntü dikdörtgenine göre yerleştirilir.
 *  at = yazının göründüğü saniye; cx/cy = kulüp adı merkezi; h = harf yüksekliği (video yüksekliğine oranı); maxW = en fazla genişlik (video genişliğine oranı). */
/** V4.3.102 — Kulüp adı videodaki "ŞAMPİYON" yazısıyla AYNI harf boyunda (büyük harf yüksekliği ≈ .104 / .111 × video yüksekliği; Inter büyük harf ≈ .727 em → h = yazı boyu/video yüksekliği),
 *  yazının hemen altında. Erkek karede altta yer dar olduğundan yazı ekran dışına taşmayacak kadar (~%89) küçülür; uzun adlar maxW'ye sığacak şekilde ayrıca küçülür. */
/* V4.3.235: ad, videodaki "ŞAMPİYON" satırından küçük ve ondan dardır (h, maxW: video yüksekliği/genişliği oranı); uzun ad küçülür, kesilmez */
export const CV_CFG: Record<CVGender, { file: string; at: number; cx: number; cy: number; h: number; maxW: number }> = {
  M: { file: 'erkek.mp4', at: 8.65, cx: 0.495, cy: 0.9475, h: 0.085, maxW: 0.43 },
  F: { file: 'kadin.mp4', at: 9.75, cx: 0.508, cy: 0.9295, h: 0.095, maxW: 0.42 },
};
/** Kulüp adı, "ŞAMPİYON" yazısı göründükten bu kadar saniye sonra efektle gelir. */
export const NAME_DELAY = 0.75;
export const cvSrc = (g: CVGender) => `./videos/${CV_CFG[g].file}`;
/** Kayıtlı takım cinsiyeti (kulüp oluştururken seçilen). Eski kayıtlarda alan yoksa lig kimliğinden (M-/F-) okunur; ikisi de yoksa null → video OYNATILMAZ (yanlış video asla). */
export function genderOf(s: Save | null | undefined): CVGender | null {
  const g = (s as any)?.club?.gender; if (g === 'M' || g === 'F') return g; const l = String((s as any)?.leagueId || (s as any)?.club?.leagueId || ''); if (l.startsWith('F-')) return 'F'; if (l.startsWith('M-')) return 'M'; return null;
}
export const played = (s: Save | null | undefined, key: string) => !!(s as any)?.champVids?.[key];
export const markPlayed = (x: any, key: string) => { (x.champVids ||= {})[key] = 1; };
let cur: CVReq | null = null; const subs = new Set<() => void>(); let ver = 0;
const bump = () => { ver++; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const version = () => ver; export const current = () => cur;
export function play(req: CVReq): boolean { if (cur) return false; cur = req; bump(); return true; }
export function finish(why: 'ended' | 'skipped' | 'error') { const c = cur; if (!c) return; cur = null; bump(); try { c.onEnd?.(why); } catch { /* */ } }
/** Gerçek şampiyonluk: kayıtlı mı? değilse OYNATMA ANINDA kaydet (uygulama yeniden başlasa da tekrar oynamaz), sonra oynat. Test modu hiçbir kayıt yazmaz. */
export function playReal(s: Save, key: string, mark: (fn: (x: any) => void) => void, onEnd?: () => void): boolean {
  const g = genderOf(s); if (!g || played(s, key)) return false; if (!play({ gender: g, club: String((s as any).club?.name || ''), mode: 'real', key, onEnd: () => onEnd?.() })) return false; mark((x) => markPlayed(x, key)); return true;
}
/** Yönetim testi (kapatma anahtarı: aşağıdaki sabit false yapılırsa tüm test bölümü kalkar; sunucu da ayrıca denetler). */
export const CHAMP_TEST_ENABLED = true;
