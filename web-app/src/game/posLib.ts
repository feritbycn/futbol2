/** V3.9: Dinamik pozisyon kütüphanesi — PARAMETRİK senaryo kataloğu (video/elle kopya yok), sürümlü, deterministik seçici ve tekrar önleme.
 *  Kütüphane yalnız GÖRSEL temsili hareket planı üretir; gol/asist/kart/skor/sakatlık/VAR üretmez, olasılıklarını değiştirmez (olay hep motordan gelir).
 *  Koordinatlar normalize (0–1), plan HER ZAMAN hücum yönü x→1 için üretilir; çağıran yöne göre çevirir. Plan ölçülmüş konum değil, TEMSİLİ plandır. */
export const ANIM_VERSION = 'a1';
export type PType = 'goal' | 'attack' | 'offside' | 'save' | 'miss' | 'post' | 'corner' | 'freekick' | 'penalty' | 'tackle' | 'foul' | 'yellow' | 'red' | 'var' | 'injury' | 'sub';
export const MIN_VARIANTS: Record<PType, number> = { goal: 150, attack: 150, offside: 150, save: 100, miss: 100, post: 60, corner: 80, freekick: 80, penalty: 60, tackle: 100, foul: 80, yellow: 50, red: 40, var: 60, injury: 40, sub: 40 };
export type Pt = { x: number; y: number; k: 'g' | 'a' | 'c' }; // g=yerden pas, a=havadan, c=top taşıma/şut
export interface Variant { vid: string; fam: string; ty: PType; w: number; start: [number, number]; pat: string; fin: string; sig: string; links: number; dir: 'L' | 'C' | 'R' }
export interface Plan { vid: string; fam: string; ty: PType; pts: Pt[]; links: number; keeper?: 'L' | 'R' | 'C' | 'S'; restart?: string; sig: string; v: string }
interface FamSpec { id: string; w: number; S: [number, number][]; P: string[]; F: string[] }

// Başlangıç bölgeleri (hücum x→1): [x,y]
const Z: Record<string, [number, number]> = { cL: [.42, .5], cR: [.46, .46], hL: [.5, .72], hR: [.5, .28], wL: [.68, .9], wR: [.7, .1], dL: [.82, .86], dR: [.84, .14], b: [.9, .5], d: [.28, .5], lowL: [.3, .76], lowR: [.32, .24], arc: [.8, .5], mid: [.55, .5], box: [.88, .4], box2: [.88, .6], deep: [.2, .5], gkL: [.08, .5] };
const zk = Object.keys(Z);
const zz = (...n: string[]) => n.map((q) => Z[q]);
// Bitiş bölgeleri (kale önü/içi): ad → [x,y]
const FIN: Record<string, [number, number]> = { nearP: [1, .46], farP: [1, .54], centre: [1, .5], nearHi: [1, .47], farHi: [1, .53], low: [1, .5], chip: [1, .5], vol: [1, .48], hdr: [1, .5], tap: [1, .5], out: [1.02, .3], outH: [1.02, .7], over: [1.03, .5], side: [1, .44], pk: [1, .5] };
const F2 = (a: string, b: string) => [a, b];

function fams(ids: string[], w: number[], poolS: string[], poolP: string[], poolF: string[]): FamSpec[] {
  return ids.map((id, i) => ({ id, w: w[i] ?? 1, S: [Z[poolS[(i * 2) % poolS.length]], Z[poolS[(i * 2 + 5) % poolS.length]]], P: [0, 1, 2].map((j) => poolP[(i + j) % poolP.length]), F: [poolF[i % poolF.length], poolF[(i + 1) % poolF.length]] }));
}
const GOAL: FamSpec[] = [
  { id: 'kisaPaslasma', w: 5, S: zz('cL', 'mid'), P: ['short:3', 'short:4', 'wall:2'], F: F2('nearP', 'farP') },
  { id: 'sagKanatOrta', w: 7, S: zz('wR', 'dR'), P: ['cross:hi', 'cross:low', 'cross:in'], F: F2('hdr', 'vol') },
  { id: 'solKanatOrta', w: 7, S: zz('wL', 'dL'), P: ['cross:hi', 'cross:far', 'cross:low'], F: F2('hdr', 'tap') },
  { id: 'geriPasGeri', w: 4, S: zz('dR', 'dL'), P: ['cutback:1', 'cutback:2', 'cutback:3'], F: F2('farP', 'low') },
  { id: 'araPas', w: 6, S: zz('mid', 'hL'), P: ['through:1', 'through:2', 'through:3'], F: F2('nearP', 'chip') },
  { id: 'kontra', w: 6, S: zz('deep', 'lowL'), P: ['break:2', 'break:3', 'break:4'], F: F2('farP', 'nearP') },
  { id: 'caprazKosu', w: 4, S: zz('hR', 'cR'), P: ['diag:1', 'diag:2', 'diag:3'], F: F2('farP', 'side') },
  { id: 'bireBirDripling', w: 4, S: zz('wL', 'hR'), P: ['carry:3', 'carry:4', 'carry:5'], F: F2('nearHi', 'farP') },
  { id: 'uzaktanSut', w: 4, S: zz('arc', 'mid'), P: ['long:1', 'short:2', 'carry:2'], F: F2('farHi', 'nearHi') },
  { id: 'cezaSahasiBitiris', w: 6, S: zz('box', 'box2'), P: ['short:2', 'wall:1', 'carry:2'], F: F2('low', 'farP') },
  { id: 'kafaVurusu', w: 5, S: zz('wR', 'wL'), P: ['cross:hi', 'cross:in', 'cross:far'], F: F2('hdr', 'nearHi') },
  { id: 'sekenTop', w: 3, S: zz('arc', 'box'), P: ['rebound:1', 'rebound:2', 'rebound:3'], F: F2('tap', 'low') },
  { id: 'onDirek', w: 3, S: zz('wL', 'wR'), P: ['cross:low', 'cross:in', 'cutback:1'], F: F2('nearP', 'vol') },
  { id: 'arkaDirek', w: 3, S: zz('dL', 'dR'), P: ['cross:far', 'cross:hi', 'diag:2'], F: F2('farP', 'hdr') },
  { id: 'topKapmaHizli', w: 5, S: zz('d', 'hL'), P: ['break:2', 'through:2', 'wall:2'], F: F2('side', 'chip') },
];
const nm = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const SPEC: Record<PType, FamSpec[]> = {
  goal: GOAL,
  attack: fams(['kanatHucum', 'merkezOrganizasyon', 'duvarPasi', 'tersKanat', 'hizliKontra', 'baskiTopKazanma', 'cezaOrta', 'savunmaArkasi', 'kaleciKarsi', 'yaySut', 'cizgiMudahale', 'blokSut', 'sonAnKesilenPas'], [6, 6, 4, 4, 5, 4, 5, 4, 3, 4, 3, 4, 3], zk, ['short:3', 'cross:hi', 'through:2', 'wall:2', 'break:3', 'carry:3', 'cutback:2', 'long:1', 'diag:2', 'cross:low'], ['out', 'outH', 'over', 'side', 'nearP', 'low']),
  offside: fams(['sagErkenKosu', 'solErkenKosu', 'merkezAraPas', 'uzunPas', 'savunmaOnCikti', 'kontraErkenHareket', 'caprazKosu', 'arkaDirekPas', 'cezaKisaPas', 'yakinBelirgin', 'kaleciOnde', 'sekenTopKosu', 'tacSonrasiKosu'], [4, 4, 5, 5, 4, 3, 3, 3, 2, 3, 2, 2, 2], zk, ['through:1', 'through:2', 'long:1', 'diag:2', 'break:2', 'cross:hi', 'wall:1', 'short:2'], ['out', 'low', 'side', 'nearP']),
  save: fams(['yakinRefleks', 'yerdenTutus', 'koseyeUzanma', 'yumruklama', 'ayaklaKurtaris', 'karsiKarsiya', 'ucaUcaKurtaris', 'sekenTopKurtaris', 'kafaSutKurtaris'], [5, 5, 5, 3, 3, 4, 3, 3, 3], zk, ['carry:2', 'short:2', 'cross:hi', 'long:1', 'through:1', 'cutback:1'], ['nearP', 'farP', 'low', 'nearHi', 'farHi', 'centre']),
  miss: fams(['azFarkla', 'ustAut', 'baskiAltinda', 'kafaDisari', 'uzaktanDisari', 'bosKapiKacan', 'caprazKacan', 'kornerSonrasi', 'ortaSonrasi'], [4, 4, 4, 3, 4, 2, 3, 3, 3], zk, ['carry:2', 'cross:hi', 'short:2', 'long:1', 'through:1', 'rebound:1'], ['out', 'outH', 'over', 'side']),
  post: fams(['solDirek', 'sagDirek', 'ustDirek', 'direkSekipDisari', 'direkSekipOyun'], [1, 1, 1, 1, 1], zk, ['carry:2', 'cross:hi', 'short:2', 'long:1', 'through:1'], ['nearHi', 'farHi', 'nearP', 'farP']),
  corner: fams(['onDirek', 'arkaDirek', 'kisaKorner', 'cezaYayi', 'ikinciTop', 'savunmaUzaklastirma', 'kaleciCikis'], [4, 4, 3, 3, 2, 2, 2], ['wL', 'wR'], ['cross:hi', 'cross:in', 'cross:far', 'short:2', 'cutback:1'], ['hdr', 'nearP', 'out', 'vol']),
  freekick: fams(['direktSut', 'barajUstu', 'barajYani', 'kisaPasKullan', 'ortaGetir', 'endirekt', 'arkaKosuTop'], [4, 3, 3, 3, 3, 2, 2], zk, ['long:1', 'cross:hi', 'short:2', 'wall:1', 'through:1'], ['farHi', 'nearHi', 'over', 'hdr']),
  penalty: fams(['sagKose', 'solKose', 'orta', 'kaleciKurtardi', 'disariAtildi'], [3, 3, 2, 2, 1], ['b', 'arc', 'box', 'box2'], ['carry:1', 'carry:2', 'carry:3', 'carry:4', 'carry:5'], ['nearP', 'farP', 'centre', 'out', 'over']),
  tackle: fams(['arayaGirme', 'pasYoluKapama', 'kontrolluKazanma', 'blok', 'uzaklastirma', 'geriDonus', 'kayarakMudahale', 'omuzMucadelesi', 'cizgiKurtarisi'], [4, 4, 4, 3, 3, 3, 3, 3, 2], zk, ['short:2', 'carry:2', 'wall:1', 'through:1', 'cross:low', 'break:2'], ['low', 'out', 'side', 'centre']),
  foul: fams(['gecMudahale', 'taktikFaul', 'elleOynama', 'itirazFauli', 'ikiliMucadele', 'arkadanMudahale', 'ortaSahaFauli'], [4, 3, 2, 1, 3, 2, 3], zk, ['carry:2', 'short:2', 'through:1', 'wall:1', 'long:1'], ['low', 'out', 'side', 'centre']),
  yellow: fams(['gecMudahale', 'taktikFaul', 'itiraz', 'elleOynama', 'zamanKaybi'], [3, 3, 2, 2, 1], zk, ['carry:1', 'short:2', 'wall:1', 'through:1'], ['low', 'out', 'side']),
  red: fams(['dogrudanKirmizi', 'ikinciSari', 'sonUmutFauli', 'siddetliHareket'], [2, 2, 1, 1], zk, ['carry:1', 'short:2', 'through:1'], ['low', 'out']),
  var: fams(['golOfsayt', 'hucumFauli', 'olasiPenalti', 'dogrudanKirmizi', 'yanlisKimlik'], [3, 2, 2, 2, 1], zk, ['wall:1', 'short:2', 'through:1', 'cross:hi'], ['low', 'out', 'centre']),
  injury: fams(['kramp', 'adaleZorlanmasi', 'darbe', 'tedbir'], [3, 3, 3, 2], zk, ['carry:1', 'short:2', 'wall:1'], ['low', 'out']),
  sub: fams(['taktik', 'yorgunluk', 'sakatlik', 'kullanici'], [3, 3, 2, 2], zk, ['carry:1', 'short:2', 'wall:1'], ['low', 'out']),
};
const zoneName = (xy: [number, number]) => { for (const k of zk) if (Z[k][0] === xy[0] && Z[k][1] === xy[1]) return k; return `${xy[0]},${xy[1]}`; };
const linksOf = (pat: string) => { const [n, k] = pat.split(':'); const kk = Number(k) || 1; return n === 'short' ? kk : n === 'wall' ? 2 : n === 'through' ? 2 + (kk > 2 ? 1 : 0) : n === 'cross' ? 1 : n === 'cutback' ? 2 : n === 'break' ? kk : n === 'carry' ? 1 : n === 'long' ? 1 : n === 'diag' ? 2 : n === 'rebound' ? 2 : 1; };
export const CATALOG: Variant[] = (() => { const out: Variant[] = []; for (const ty of Object.keys(SPEC) as PType[]) for (const f of SPEC[ty]) for (const s of f.S) for (const pat of f.P) for (const fin of f.F) {
  const sig = `${ty}|${f.id}|${zoneName(s)}|${pat}|${fin}`; const dir = s[1] < .4 ? 'L' : s[1] > .6 ? 'R' : 'C';
  if (out.some((q) => q.sig === sig)) continue; out.push({ vid: `${ty}.${f.id}.${zoneName(s)}.${pat.replace(':', '')}.${fin}`, fam: `${ty}.${f.id}`, ty, w: f.w, start: s, pat, fin, sig, links: linksOf(pat), dir }); } return out; })();
export const BY_TYPE: Record<PType, Variant[]> = (() => { const m = {} as Record<PType, Variant[]>; for (const t of Object.keys(SPEC) as PType[]) m[t] = []; for (const v of CATALOG) m[v.ty].push(v); return m; })();
export const BY_ID = new Map(CATALOG.map((v) => [v.vid, v]));
export const countOf = (t: PType) => BY_TYPE[t].length;
/** Ayna (y→1−y) katlanmış yapısal imza: ayna tek başına yeni senaryo sayılmaz — rapor/test için ayrı ölçülür. */
export const foldedSig = (v: Variant) => { const y = Math.min(v.start[1], 1 - v.start[1]); return `${v.ty}|${v.fam}|${v.start[0]}|${y.toFixed(2)}|${v.pat}|${v.fin}`; };

// ---- Deterministik, animasyona özgü RNG (motor RNG'siyle ilişkisiz) ----
export const hs = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rnd = (s: string) => hs(s) / 4294967296;

// ---- Hareket planı ----
const cl = (v: number) => Math.max(0.02, Math.min(0.98, v));
export function plan(v: Variant, seed: string): Plan {
  const [n, kk] = v.pat.split(':'); const k = Number(kk) || 0; const S = v.start; const E = FIN[v.fin] || [1, .5]; const J = (a: string, m = 0.03) => (rnd(`${seed}:${a}`) - 0.5) * 2 * m; const side = S[1] < 0.5 ? -1 : 1;
  const sx = S[0], sy = S[1]; const pts: Pt[] = [{ x: sx, y: sy, k: 'g' }]; const add = (x: number, y: number, kind: Pt['k'] = 'g') => pts.push({ x: cl(x), y: cl(y), k: kind });
  switch (n) {
    case 'short': { for (let i = 1; i <= k; i++) { const f = i / (k + 1); add(sx + (E[0] - 0.12 - sx) * f + J('x' + i), sy + (0.5 - sy) * f * 0.8 + side * (i % 2 ? 0.06 : -0.05) + J('y' + i)); } break; }
    case 'wall': { add(sx + 0.07, sy + (0.5 - sy) * 0.3 + J('a')); add(sx + 0.13, sy + (0.5 - sy) * 0.55 + J('b')); if (k > 1) add(sx + 0.2, 0.5 + J('c')); break; }
    case 'through': { add(sx + 0.05, 0.5 + side * 0.12 + J('m')); add(Math.min(0.95, sx + 0.3), 0.5 - side * 0.12 * (k % 2 ? 1 : -1) + J('r'), 'g'); if (k > 2) add(0.9, 0.5 + J('z')); break; }
    case 'cross': { const t = k === 'far' as any ? 0.58 : 0; void t; const tgt = kk === 'far' ? [0.93, 0.5 - side * 0.1] : kk === 'in' ? [0.92, 0.5 + side * 0.04] : kk === 'low' ? [0.9, 0.46] : [0.92, 0.5]; pts.push({ x: cl(sx + 0.04), y: cl(sy - side * 0.03), k: 'c' }); add(tgt[0] + J('t', .025), tgt[1] + J('u', .03), kk === 'low' ? 'g' : 'a'); break; }
    case 'cutback': { add(0.97, sy + (0.5 - sy) * 0.4 + J('b'), 'c'); for (let i = 0; i < k; i++) add(0.86 - i * 0.04, 0.5 + side * (0.06 - i * 0.05) + J('c' + i), 'g'); break; }
    case 'break': { for (let i = 1; i <= k; i++) { const f = i / (k + 1); add(sx + (0.9 - sx) * f + J('x' + i, 0.02), 0.5 + (i % 2 ? side : -side) * 0.2 * (1 - f) + J('y' + i)); } break; }
    case 'diag': { add(sx + 0.12, sy + (0.5 - sy) * 0.55 + J('d1')); add(sx + 0.24, 0.5 - side * 0.14 + J('d2'), 'c'); if (k > 2) add(0.9, 0.5 + J('d3')); break; }
    case 'carry': { for (let i = 1; i <= Math.max(1, k); i++) { const f = i / (k + 1); add(sx + (E[0] - 0.12 - sx) * f + J('x' + i, .02), sy + (0.5 - sy) * f + (i % 2 ? 1 : -1) * side * 0.05 + J('y' + i), 'c'); } break; }
    case 'long': add(Math.min(0.9, sx + 0.35), 0.5 + J('l', 0.12), 'a'); break;
    case 'rebound': { add(0.9, 0.5 + J('r1', 0.08), 'c'); add(0.88, 0.5 + J('r2', 0.12), 'c'); break; }
  }
  add(E[0], E[1] + J('e', 0.015), v.ty === 'goal' || v.ty === 'penalty' ? 'c' : 'c');
  const keeper: Plan['keeper'] = E[1] < 0.5 ? 'L' : E[1] > 0.5 ? 'R' : rnd(`${seed}:gk`) < 0.5 ? 'C' : 'S';
  return { vid: v.vid, fam: v.fam, ty: v.ty, pts, links: v.links, keeper, restart: v.ty === 'corner' ? 'corner' : v.ty === 'freekick' ? 'freeKick' : v.ty === 'penalty' ? 'penaltySpot' : undefined, sig: v.sig, v: ANIM_VERSION };
}

// ---- Seçici ----
export interface Hist { vids: string[]; fams: string[] }
export interface PickCtx { matchId: string; eventId: string | number; engineVersion?: string; side?: 0 | 1; outcome?: string; minute?: number; formation?: string; ok?: (v: Variant) => boolean }
export const newHist = (): Hist => ({ vids: [], fams: [] });
export const HIST_VARIANTS = 10, HIST_FAMS = 3;
/** Kararlı seçim: matchId+eventId+engineVersion+animationVersion tohumuyla; aynı maç/olay → aynı varyant. Son 10 varyant ve son 3 aile mümkünse tekrar edilmez; aday kalmazsa en eski kullanılan. */
export function pick(ty: PType, c: PickCtx, h: Hist = newHist()): Variant {
  const seed = `${c.matchId}|${c.eventId}|${c.engineVersion || ''}|${ANIM_VERSION}`; let pool = BY_TYPE[ty]; if (c.ok) { const f = pool.filter(c.ok); if (f.length) pool = f; }
  const lastFams = h.fams.slice(-HIST_FAMS), lastV = h.vids.slice(-HIST_VARIANTS);
  let cand = pool.filter((v) => !lastV.includes(v.vid) && !lastFams.includes(v.fam)); if (!cand.length) cand = pool.filter((v) => !lastV.includes(v.vid));
  if (!cand.length) { const age = (v: Variant) => { const i = h.vids.lastIndexOf(v.vid); return i < 0 ? -1 : i; }; const m = Math.min(...pool.map(age)); cand = pool.filter((v) => age(v) === m); }
  // yapısal tekrar: aynı pas ağı+bitiriş imzası son 10'da geçtiyse düşük ağırlık
  const used = new Set(lastV.map((x) => { const v = BY_ID.get(x); return v ? `${v.pat}|${v.fin}` : ''; }));
  const wts = cand.map((v) => v.w * (used.has(`${v.pat}|${v.fin}`) ? 0.25 : 1)); const tot = wts.reduce((a, b) => a + b, 0); let r = rnd(seed) * tot;
  for (let i = 0; i < cand.length; i++) { r -= wts[i]; if (r <= 0) return cand[i]; } return cand[cand.length - 1];
}
export const remember = (h: Hist, v: Variant) => { h.vids.push(v.vid); h.fams.push(v.fam); if (h.vids.length > 40) { h.vids.shift(); h.fams.shift(); } };
/** Motor olay türü → kütüphane türü (eşleşme yoksa null: kütüphane kullanılmaz, kayıtlı olay olduğu gibi gösterilir). */
export const typeOfEvent = (ty: string): PType | null => { switch (ty) {
  case 'goal': return 'goal'; case 'save': return 'save'; case 'miss': return 'miss'; case 'post': return 'post'; case 'corner': return 'corner'; case 'freeKick': return 'freekick'; case 'offside': return 'offside';
  case 'penaltyAwarded': case 'penaltyScored': case 'penaltyMissed': case 'penaltySaved': return 'penalty'; case 'foul': case 'handball': return 'foul'; case 'yellow': case 'secondYellow': return 'yellow'; case 'red': return 'red';
  case 'varReview': case 'varDecision': case 'goalDisallowed': case 'penaltyCancelled': return 'var'; case 'injury': return 'injury'; case 'sub': return 'sub'; case 'block': case 'advantage': return 'tackle';
  case 'bigChance': case 'counter': case 'attack': case 'shot': return 'attack'; default: return null; } };

// ---- Anlatım şablonları: her ana olay için ≥15 (5 açılış × 3 kapanış), TR + EN; yer tutucular {p} oyuncu, {t} takım, {d} yön ----
const OPEN_TR: Record<string, string[]> = {
  goal: ['{p} topla buluştu', '{t} hücumda hızlandı', 'Pas trafiği {d} tarafta yoğunlaştı', '{p} boşluğu yakaladı', 'Savunmanın arkasına sarkan {p}'], save: ['{p} şutunu çekti', '{t} tehlikeli bir şut buldu', 'Ceza sahasında top {p}’ye kaldı', 'Hızlı bir vuruş geldi', '{p} kaleyi yokladı'],
  miss: ['{p} vurdu', '{t} fırsat yakaladı', 'Top {p}’nin önüne düştü', 'Ceza sahası çevresinde şans doğdu', '{p} acele etti'], post: ['{p} vurdu', '{t} çok yaklaştı', 'Sert bir şut geldi', 'Top kaleye gidiyordu', '{p} şansını denedi'],
  corner: ['{t} korner kazandı', 'Top çizgiden çıktı', 'Savunma topu uzaklaştırırken köşeye gitti', '{t} baskıyı artırdı', 'Köşe vuruşu için hazırlık'], freekick: ['{t} serbest vuruş kazandı', 'Hakem düdüğü çaldı', 'Top yerleştirildi', '{p} topun başında', 'Baraj kuruluyor'],
  penalty: ['Hakem noktayı gösterdi', 'Ceza sahasında karar verildi', '{p} topun başına geçti', '{t} penaltı kazandı', 'Stat nefesini tuttu'], tackle: ['{p} araya girdi', 'Savunma müdahale etti', '{t} topu geri aldı', '{p} pas yolunu kesti', 'Top ayağından alındı'],
  foul: ['{p} geç kaldı', 'Hakem faul işaret etti', 'İkili mücadelede ihlal', '{t} oyuncusu yerde kaldı', 'Kontak sonrası düdük çaldı'], yellow: ['Hakem cebine uzandı', '{p} kartı gördü', 'Sert müdahale cezasız kalmadı', 'Sarı kart havada', 'Hakem uyarıyı yaptı'],
  red: ['Hakem kırmızıyı çıkardı', '{p} oyundan atıldı', '{t} eksik kaldı', 'Karar kesin: kırmızı kart', 'Sahadan çıkış kapıda'], var: ['VAR devrede', 'Hakem ekrana gitti', 'Görüntüler inceleniyor', 'Karar bekleniyor', 'Video asistan incelemeye aldı'],
  injury: ['{p} yerde kaldı', 'Sağlık ekibi sahaya girdi', '{p} acı içinde', 'Oyun durdu', '{t} oyuncusu için tıbbi destek'], sub: ['{t} değişiklik yapıyor', 'Yedek kulübesinde hareketlilik', 'Oyuncu değişikliği', 'Teknik heyet kararını verdi', 'Kenarda hazırlık tamam'],
  attack: ['{t} ileri çıktı', '{p} atağı sürdürdü', 'Tehlikeli bir geliştirme', '{t} {d} tarafı zorluyor', 'Top rakip sahada'], offside: ['{p} koşuya çıktı', 'Yan hakem bayrağı kaldırdı', '{t} atağı ofsaytla kesildi', 'Pas geldi ama pozisyon dışı', 'Hakem oyunu durdurdu'] };
const CLOSE_TR: Record<string, string[]> = {
  goal: ['ve fileler havalandı', 'top ağlarla buluştu', 'sonuç skorboarda yazıldı'], save: ['kaleci uzanıp çıkardı', 'kale önünde güvenli eller', 'tehlike atlatıldı'], miss: ['ama top hedefi bulamadı', 'şut dışarı gitti', 'kale çerçevesi tutmadı'], post: ['top direkten döndü', 'direk kaleyi kurtardı', 'kale yerinde kaldı'],
  corner: ['köşe vuruşu bekliyor', 'ceza sahası kalabalık', 'top köşe bayrağında'], freekick: ['vuruş hazır', 'oyun yeniden başlıyor', 'baraj yerini aldı'], penalty: ['karar hakemin', 'oyuncu hazırlandı', 'vuruş an meselesi'], tackle: ['top el değiştirdi', 'tehlike önlendi', 'oyun yeniden akıyor'],
  foul: ['oyun durdu', 'vuruş yeniden başlatacak', 'hakem konuşuyor'], yellow: ['uyarı yapıldı', 'oyuncu not edildi', 'oyun sürüyor'], red: ['takım eksik devam edecek', 'saha dışına yürüdü', 'oyun yeniden başlıyor'], var: ['karar bekleniyor', 'inceleme sürüyor', 'hakem kararı açıklayacak'],
  injury: ['durum izleniyor', 'oyun duraklatıldı', 'sağlık ekibi ilgileniyor'], sub: ['yeni oyuncu giriyor', 'taktik değişiyor', 'kenarda tabela kalktı'], attack: ['tehlike sürüyor', 'baskı devam ediyor', 'rakip savunma geri çekildi'], offside: ['bayrak havada', 'atak durdu', 'serbest vuruş rakibin'] };
const OPEN_EN: Record<string, string[]> = {}, CLOSE_EN: Record<string, string[]> = {};
for (const k of Object.keys(OPEN_TR)) { OPEN_EN[k] = ['{t} build the move', '{p} gets involved', 'Play develops on the {d}', '{p} finds space', 'The move continues']; CLOSE_EN[k] = ['and it is recorded', 'the play goes on', 'the moment passes']; }
export const NARR_TYPES = Object.keys(OPEN_TR);
export const narrCount = (ty: string) => (OPEN_TR[ty]?.length || 0) * (CLOSE_TR[ty]?.length || 0);
export function narrate(ty: string, c: { seed: string; p?: string; t?: string; d?: string; tr?: boolean }): string { const tr = c.tr !== false; const O = (tr ? OPEN_TR : OPEN_EN)[ty], C = (tr ? CLOSE_TR : CLOSE_EN)[ty]; if (!O) return ''; const o = O[Math.floor(rnd(c.seed + 'o') * O.length)], cc = C[Math.floor(rnd(c.seed + 'c') * C.length)];
  return `${o}, ${cc}.`.replace(/\{p\}/g, c.p || (tr ? 'oyuncu' : 'player')).replace(/\{t\}/g, c.t || (tr ? 'takım' : 'team')).replace(/\{d\}/g, c.d || (tr ? 'sağ' : 'right')); }
