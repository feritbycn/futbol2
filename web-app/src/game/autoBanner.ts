import type { Rec } from './replay';

/** Uygulama kapalıyken/arka planda BİTMİŞ otomatik maçın kısa "Maç sonu" şeridi.
 *  V4.3.217: eskiden bitmiş maç burada 60 sn "CANLI" gibi yeniden oynatılıyordu; skor ve "Maça Devam Et" bir maç sürüyor sanılıyor, tıklanınca Maç Özeti açılıyordu.
 *  Artık canlı durumun TEK kaynağı maç servisidir (matchservice); bu şerit yalnız sonuç gösterir ve sonucu kendi maç anahtarıyla açar. */
export interface Banner { id: number; key: string; season: number; round: number; home: string; away: string; homeId: string; awayId: string; sc: [number, number] }
let cur: Banner | null = null, ver = 0, seq = 0, timer: ReturnType<typeof setTimeout> | undefined; const subs = new Set<() => void>();
const bump = () => { ver++; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const get = () => cur; export const version = () => ver;
export const hide = () => { clearTimeout(timer); if (cur) { cur = null; bump(); } };
export const HOLD_MS = 30_000;
export function showFinal(r: Pick<Rec, 'key' | 'season' | 'round' | 'home' | 'away' | 'score'>, holdMs = HOLD_MS) {
  clearTimeout(timer); const id = ++seq; cur = { id, key: r.key, season: r.season, round: r.round, home: r.home.short, away: r.away.short, homeId: r.home.id, awayId: r.away.id, sc: [r.score[0], r.score[1]] }; bump();
  timer = setTimeout(() => { if (cur?.id === id) hide(); }, holdMs);
}
