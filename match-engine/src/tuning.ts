/** Maç motoru denge sabitleri — testlerle ayarlanır, yönetim panelinden sunucu tarafında değiştirilebilir. */
export const TUNING = {
  homeAdvantage: 0.016,
  sens: 0.36,
  baseTurn: 0.215,
  turnExp: 2.0,
  advance: { short: 0.075, mixed: 0.095, long: 0.125, direct: 0.15 },
  finalThird: 0.72,
  chanceBase: 0.041,
  chanceExp: 1.5,
  offsideBase: 0.012,
  foulBase: 0.027,
  yellowPerFoul: 0.15,
  cardAggr: 1.75, // agresif müdahale: kart riski belirgin yüksek
  cardCareful: 0.7, // dikkatli müdahale: kart riski düşük
  injuryScale: 0.75, // genel sakatlık sıklığı ayarı (V4.3.65)
  redPerFoul: 0.002,
  injuryBase: 1.8e-5, // eski model (kullanılmıyor; geriye uyum)
  injuryTicks: 800, // tam maçtaki ortalama tik: sakatlık riski (yorgunluk tablosu) buna bölünerek oynanan süreye dağıtılır
  fatigueBase: 0.05,
  goalScale: 0.86,
  penaltyShare: 0.05,
};
