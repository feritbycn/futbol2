// V4.3.116: MERKEZİ EKONOMİ DENGE AYARLARI (tek yer). Tüm katsayılar buradadır; yönetim paneli `setBalance` ile geçerli (sayısal, sınırlı) değerleri geçersiz kılabilir.
// Para birimi yalnız "Altın". Bu değerler yalnızca YENİ kazanç/ücret hesaplarını etkiler; imzalanmış sözleşmeler ve mevcut bakiyeler değişmez.
export interface Balance {
  /** Lig 1. sıra ödülü (lig seviyesi 1..4+) ve sıralama eğrisi: ödül = taban + (1.sıra − taban) × ((n−sıra)/(n−1))^eğri. */
  prize: { first: number[]; floorFrac: number; curve: number };
  /** Bir sezonluk sözleşme maliyeti (GEN → Altın, 2 sezonluk sözleşme bazında yıllık) ve süreye göre toplam ödenen "maaş haftası". */
  contract: { annualByOvr: [number, number][]; feeWeeks: Record<number, number>; devStep: number };
  /** Bilet ve sponsor gelirinin lig seviyesine göre çarpanı (şişmeyi önler / sponsor gelirini sürdürülebilir seviyeye getirir). */
  ticketMult: number[]; sponsorMult: number[];
  /** V4.3.128: yıldız çekim çarpanı — kadronun en iyi 14 oyuncusunun GEN ortalamasına göre bilet/sponsor/yayın gelirini ölçekler (sözleşme maliyeti GEN ile arttığı için gelir de büyür). [GEN, çarpan] artan. */
  appeal: [number, number][];
  /** V4.3.128: büyük stadyumda azalan bilet getirisi: seyirci > ref ise bilet geliri × (ref/seyirci)^üs. Küçük stadyumlar (≤ref) etkilenmez; gelir yine seyirciyle artar. */
  crowd: { ref: number; exp: number };
}
export const DEFAULT_BALANCE: Balance = {
  prize: { first: [750_000, 330_000, 150_000, 70_000], floorFrac: 0.12, curve: 1.15 },
  contract: {
    annualByOvr: [[35, 300], [45, 900], [50, 1_400], [55, 2_300], [60, 4_000], [65, 7_000], [70, 12_000], [75, 21_000], [80, 28_000], [85, 34_000], [90, 40_000], [95, 46_000], [99, 56_000]],
    feeWeeks: { 1: 26, 2: 46, 3: 63, 4: 78 }, devStep: 0.03,
  },
  ticketMult: [0.4, 0.55, 0.7, 0.85], sponsorMult: [4, 3, 2.2, 1.6],
  appeal: [[70, 1], [75, 1.08], [80, 1.3], [85, 1.7], [90, 2.4], [95, 3.3], [99, 4.2]],
  crowd: { ref: 15_000, exp: 0.75 },
};
export const BALANCE: Balance = structuredClone(DEFAULT_BALANCE);
const num = (v: any, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** Saf doğrulayıcı: geçersiz alanlar varsayılana döner (sunucu ve istemci aynı kuralı kullanır). */
export function sanitizeBalance(o: Partial<Balance> | null | undefined): Balance {
  const n = structuredClone(DEFAULT_BALANCE);
  if (o?.prize) { const f = o.prize.first; if (Array.isArray(f) && f.length >= 4 && f.every((x) => num(x, 0, 20_000_000))) n.prize.first = f.slice(0, 4); if (num(o.prize.floorFrac, 0, 1)) n.prize.floorFrac = o.prize.floorFrac; if (num(o.prize.curve, 0.3, 4)) n.prize.curve = o.prize.curve; }
  if (o?.contract) { const a = o.contract.annualByOvr; if (Array.isArray(a) && a.length >= 5 && a.every((r, i) => Array.isArray(r) && num(r[0], 1, 99) && num(r[1], 0, 50_000_000) && (i === 0 || r[0] > a[i - 1][0] && r[1] >= a[i - 1][1]))) n.contract.annualByOvr = a.map((r) => [r[0], r[1]] as [number, number]);
    const w = o.contract.feeWeeks; if (w && [1, 2, 3, 4].every((k) => num((w as any)[k], 1, 400))) n.contract.feeWeeks = { 1: w[1], 2: w[2], 3: w[3], 4: w[4] }; if (num(o.contract.devStep, 0, 0.2)) n.contract.devStep = o.contract.devStep; }
  if (Array.isArray(o?.ticketMult) && o!.ticketMult!.length >= 4 && o!.ticketMult!.every((x) => num(x, 0.05, 5))) n.ticketMult = o!.ticketMult!.slice(0, 4);
  if (Array.isArray(o?.sponsorMult) && o!.sponsorMult!.length >= 4 && o!.sponsorMult!.every((x) => num(x, 0.05, 20))) n.sponsorMult = o!.sponsorMult!.slice(0, 4);
  { const a = o?.appeal; if (Array.isArray(a) && a.length >= 3 && a.every((r, i) => Array.isArray(r) && num(r[0], 1, 99) && num(r[1], 0.5, 8) && (i === 0 || (r[0] > a[i - 1][0] && r[1] >= a[i - 1][1])))) n.appeal = a.map((r) => [r[0], r[1]] as [number, number]); }
  if (o?.crowd && num(o.crowd.ref, 1000, 1_000_000) && num(o.crowd.exp, 0, 1)) n.crowd = { ref: o.crowd.ref, exp: o.crowd.exp };
  return n;
}
export function setBalance(o: Partial<Balance> | null | undefined): Balance { Object.assign(BALANCE, sanitizeBalance(o)); return BALANCE; }
/** Önceki (V4.3.115 ve öncesi) ekonomi: karşılaştırma simülasyonları için. */
export const LEGACY_BALANCE: Balance = { ...DEFAULT_BALANCE, prize: { first: [], floorFrac: 0, curve: 1 }, ticketMult: [1, 1, 1, 1], sponsorMult: [1, 1, 1, 1] };
const tierIdx = (tier: number) => Math.max(0, Math.min(3, Math.floor(tier) - 1));
export const ticketMultOf = (tier: number) => BALANCE.ticketMult[tierIdx(tier)];
export const sponsorMultOf = (tier: number) => BALANCE.sponsorMult[tierIdx(tier)];
/** Lig sırası ödülü: lig seviyesine ve sıraya göre; şampiyon belirgin fazla alır, son sıra bile oynanabilir taban alır. */
export function leaguePrizeBy(tier: number, rank: number, teams: number): number {
  // V4.3.128: şampiyon belirgin fazla alır (1.: %100, 2.: %62, 3.: %45); 3.'den sonra tabana (floorFrac) doğru eğriyle iner; son sıra bile oynanabilir taban alır.
  const first = BALANCE.prize.first[tierIdx(tier)], n = Math.max(4, teams), r = Math.min(n, Math.max(1, rank)); const TOP = tier === 1 ? [1, 0.71, 0.57] : tier === 4 ? [1, 0.62, 0.31] : [1, 0.65, 0.48]; const fl = BALANCE.prize.floorFrac;
  const frac = r <= 3 ? TOP[r - 1] : fl + (TOP[2] - fl) * Math.pow((n - r) / (n - 3), BALANCE.prize.curve);
  return Math.round((first * frac) / 100) * 100;
}
/** GEN'e göre sezonluk (2 sezonluk sözleşme bazlı yıllık) sözleşme maliyeti — logaritmik doğrusal aradeğer. */
export function annualCostByOvr(ovr: number): number {
  const a = BALANCE.contract.annualByOvr; const o = Math.max(a[0][0], Math.min(a[a.length - 1][0], ovr));
  for (let i = 0; i < a.length - 1; i++) { const [x0, y0] = a[i], [x1, y1] = a[i + 1]; if (o >= x0 && o <= x1) return Math.exp(Math.log(Math.max(1, y0)) + (Math.log(Math.max(1, y1)) - Math.log(Math.max(1, y0))) * ((o - x0) / (x1 - x0))); }
  return a[a.length - 1][1];
}
/** Süreye göre toplam imza bedeli (haftalık maaş × süre katsayısı) — ekranda onay öncesi gösterilen tutar. */
export const contractFee = (weekly: number, seasons: number) => Math.round(weekly * (BALANCE.contract.feeWeeks[Math.max(1, Math.min(4, Math.round(seasons)))] ?? BALANCE.contract.feeWeeks[2]));

/** Yıldız çekim çarpanı (≥1): kadro GEN ortalamasına göre doğrusal aradeğer; 70 ve altı 1.00. Yalnız YENİ gelir hesaplarını etkiler. */
export function appealOf(avgTopOvr: number): number {
  const a = BALANCE.appeal; if (!a.length || !(avgTopOvr > a[0][0])) return 1; if (avgTopOvr >= a[a.length - 1][0]) return a[a.length - 1][1];
  for (let i = 0; i < a.length - 1; i++) { const [x0, y0] = a[i], [x1, y1] = a[i + 1]; if (avgTopOvr >= x0 && avgTopOvr <= x1) return y0 + (y1 - y0) * ((avgTopOvr - x0) / (x1 - x0)); }
  return 1;
}
/** Büyük stadyum bilet getirisi çarpanı (0..1]: seyirci ≤ ref → 1; üstünde (ref/seyirci)^üs. Gelir seyirciyle artar ama sınırsız büyümez. */
export const crowdFactor = (att: number) => (att <= BALANCE.crowd.ref ? 1 : Math.pow(BALANCE.crowd.ref / att, BALANCE.crowd.exp));
