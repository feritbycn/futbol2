/** V4.3.241 — Tarayıcı deposu (~5 MB) dolmasın diye büyük metinler sıkıştırılır (yaklaşık 5–10 kat küçülür). Hiçbir kayıt SİLİNMEZ; eski düz kayıtlar aynen okunur. */
import LZ from 'lz-string';
const HEAD = 'LZ1:', SEP = '\u0001', CH = 60_000;
export const isPacked = (v: string | null | undefined) => !!v && v.startsWith(HEAD);
const cut = (s: string) => { const o: string[] = []; for (let i = 0; i < s.length; i += CH) o.push(s.slice(i, i + CH)); return o; };
export const pack = (s: string): string => HEAD + cut(s).map((x) => LZ.compressToUTF16(x)).join(SEP);
/** Parça parça ve araya nefes vererek: ekran takılmaz. */
export async function packAsync(s: string): Promise<string> { const o: string[] = []; for (const x of cut(s)) { o.push(LZ.compressToUTF16(x)); await new Promise((r) => setTimeout(r, 0)); } return HEAD + o.join(SEP); }
export function unpack(v: string | null): string | null { if (!v || !isPacked(v)) return v; try { const b = v.slice(HEAD.length); return b ? b.split(SEP).map((x) => { const d = LZ.decompressFromUTF16(x); if (d == null) throw new Error('lz'); return d; }).join('') : ''; } catch { return null; } }
/** Sıkıştırılabilir büyük anahtarlar: dönen yedekler, hesap arşivleri, maç tekrarı arşivi (asıl kayıt hariç). */
const BIG = /^(fi-bak-\d+|fi-signout-archive:|fi-conflict-local:|fi\.replay\.v37\.)/; const MIN = 20_000;
const ls = (): Storage | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
const bigKeys = (s: Storage) => { const o: string[] = []; try { for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && BIG.test(k)) o.push(k); } } catch { /* */ } return o; };
const swap = (s: Storage, k: string, old: string, p: string) => { if (s.getItem(k) !== old || p.length >= old.length || unpack(p) !== old) return 0; try { s.setItem(k, p); return old.length - p.length; } catch { return 0; } }; // geri açılıp doğrulanmadan yazılmaz
/** Depo dolduğunda hemen: açılan alan (karakter). */
export function compactNow(): number { const s = ls(); if (!s) return 0; let n = 0; for (const k of bigKeys(s)) { const v = s.getItem(k); if (v && v.length >= MIN && !isPacked(v)) n += swap(s, k, v, pack(v)); } return n; }
let run: Promise<number> | null = null;
export function compactLater(): Promise<number> { return (run ||= (async () => { const s = ls(); if (!s) return 0; let n = 0; for (const k of bigKeys(s)) { const v = s.getItem(k); if (v && v.length >= MIN && !isPacked(v)) n += swap(s, k, v, await packAsync(v)); } return n; })().finally(() => { run = null; })); }
