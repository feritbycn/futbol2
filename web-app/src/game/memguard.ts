/** Bellek müdahalesi (Game Guardian vb.) tespiti. Bu bir CAYDIRICIDIR: asıl koruma sunucunun doğrulamasıdır.
 *  Her yasal işlemden sonra kritik değerlerin kopyası farklı bir yerde, rastgele anahtarla maskeli saklanır. Bir sonraki işlemden önce
 *  canlı değer ile kopya karşılaştırılır; fark varsa dışarıdan yazılmıştır → değer kopyaya döndürülür ve 'tamper_mem' işareti sunucuya bildirilir. */
const KEY = (() => { try { const a = new Uint32Array(2); crypto.getRandomValues(a); return [a[0] | 1, a[1] | 1] as const; } catch { return [0x9e3779b1, 0x85ebca6b] as const; } })();
type Snap = { m: number; d: number; g: number; l: number; c: number };
let snap: Snap | null = null; let flags: string[] = [];
const mask = (v: number) => (Number.isFinite(v) ? Math.round(v) * 7 + KEY[0] : 0);
const sum = (m: number, d: number, g: number, l: number) => (mask(m) + mask(d) * 3 + mask(g) * 5 + mask(l) * 11 + KEY[1]) % 2147483647;
type V = { money?: number; diamonds?: number; gold?: number; managerLevel?: number };
const read = (s: V) => ({ m: Number(s.money) || 0, d: Number(s.diamonds) || 0, g: Number(s.gold) || 0, l: Number(s.managerLevel) || 0 });
/** Yasal işlem sonrası: kopyayı yeniler. */
export function update(s: V | null | undefined) { if (!s) { snap = null; return; } const r = read(s); snap = { m: r.m * 7 + KEY[0], d: r.d * 7 + KEY[0], g: r.g * 7 + KEY[0], l: r.l * 7 + KEY[0], c: sum(r.m, r.d, r.g, r.l) }; }
/** İşlemden önce: canlı değerler kopyayla uyuşmuyorsa düzeltilen değerleri ve bayrağı döndürür (kayıt yok/ilk işlem: null). */
export function verify(cur: V | null | undefined): { fix: Partial<V>; fields: string[] } | null {
  if (!cur || !snap) return null; const un = (x: number) => (x - KEY[0]) / 7; const m = un(snap.m), d = un(snap.d), g = un(snap.g), l = un(snap.l);
  if (sum(m, d, g, l) !== snap.c) { snap = null; return null; } // kopyanın kendisi bozulmuşsa karar verme
  const r = read(cur); const fields: string[] = []; const fix: Partial<V> = {};
  if (r.m !== m) { fields.push('money'); fix.money = m; } if (r.d !== d) { fields.push('diamonds'); fix.diamonds = d; } if (r.g !== g) { fields.push('gold'); fix.gold = g; } if (r.l !== l) { fields.push('managerLevel'); fix.managerLevel = l; }
  if (!fields.length) return null; if (!flags.includes('tamper_mem')) flags.push('tamper_mem'); return { fix, fields };
}
export const takeFlags = (): string[] => { const f = flags; flags = []; return f; };
export const hasFlag = () => flags.length > 0;
