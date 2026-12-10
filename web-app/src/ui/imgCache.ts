// Futbolcu kartı görselleri: çözümlenmiş bitmap'ler bellekte tutulur (sınırlı), yeniden çizimde titreme/yeniden çözme olmaz.
const C = new Map<string, HTMLImageElement>(); const MAX = 240;
export function preload(src: string) {
  if (typeof Image === 'undefined' || C.has(src)) return; const im = new Image(); im.decoding = 'async'; im.src = src; C.set(src, im);
  if (C.size > MAX) { const k = C.keys().next().value; if (k) C.delete(k); }
}
export const cacheSize = () => C.size;
