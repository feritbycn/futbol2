import type { Save } from './state';
import { MY_ID, botSetup, mySetup, setupPower, clubDef, unlockedFormations, autoPick } from './state';

/**
 * 52/64 Maç öncesi rakip analizi.
 * - Yalnızca GERÇEK kayıtlardan: rakibin oynanmış lig maçları (son 10), kamuya açık diziliş ve kadro gücü hatları, bizimle geçmiş maçların istatistiği.
 * - Rakibin gizli taktiği (mentalite, pres, pas tarzı) ASLA gösterilmez/kullanılmaz.
 * - Öneri kural bazlıdır, gerekçesini sayılarla verir ve sonucu garanti etmez. Yeterli veri yoksa boş durum döner.
 */
export const MIN_MATCHES = 3, MAX_MATCHES = 10;
export type R3 = 'W' | 'D' | 'L';
export interface Res { round: number; home: boolean; gf: number; ga: number; r: R3; vs: string }
export interface Insight { key: string; tr: string; en: string }
export interface Lines { attack: number; midfield: number; defense: number; keeper: number }
export interface Facts { n: number; form: R3[]; ppm: number; gfpm: number; gapm: number; cleanSheets: number; scoredIn: number; leagueGf: number | null; atk: 'strong' | 'avg' | 'weak' | null; def: 'strong' | 'avg' | 'weak' | null }
export interface H2H { n: number; shotsFor: number; shotsAgainst: number; onTargetFor: number; onTargetAgainst: number; poss: number; corners: [number, number] }
export interface Advice { formation: string | null; mentality: 'defensive' | 'balanced' | 'attacking'; press: 'low' | 'normal' | 'high'; reasons: Insight[] }
export interface Analysis { empty: boolean; reason?: 'noMatches' | 'fewMatches'; oppId: string; oppName: string; results: Res[]; facts: Facts | null; formation: string | null; power: { opp: Lines; mine: Lines } | null; h2h: H2H | null; strengths: Insight[]; weaknesses: Insight[]; advice: Advice | null }
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
const lines = (t: ReturnType<typeof setupPower>): Lines => ({ attack: Math.round(t.attack), midfield: Math.round(t.midfield), defense: Math.round(t.defense), keeper: Math.round(t.keeper) });
const LN: Record<keyof Lines, [string, string]> = { attack: ['hücum hattı', 'attack line'], midfield: ['orta saha', 'midfield'], defense: ['savunma hattı', 'defence line'], keeper: ['kaleci', 'goalkeeper'] };

/** Rakibin bu sezon oynanmış lig maçları (en yeni önce, en çok 10). */
export function resultsOf(s: Save, id: string, limit = MAX_MATCHES): Res[] {
  return s.fixtures.filter((f) => f.played && (f.home === id || f.away === id) && f.hg != null && f.ag != null).sort((a, b) => b.round - a.round).slice(0, limit).map((f) => {
    const home = f.home === id, gf = home ? f.hg! : f.ag!, ga = home ? f.ag! : f.hg!;
    return { round: f.round, home, gf, ga, r: gf > ga ? 'W' : gf === ga ? 'D' : 'L', vs: home ? f.away : f.home } as Res;
  });
}
const leagueGoalsPerTeam = (s: Save): number | null => { const rows = Object.values(s.table).filter((r) => r.played > 0); const n = rows.reduce((a, r) => a + r.played, 0); return n ? rows.reduce((a, r) => a + r.gf, 0) / n : null; };
export function factsOf(s: Save, res: Res[]): Facts {
  const n = res.length, gf = res.reduce((a, r) => a + r.gf, 0), ga = res.reduce((a, r) => a + r.ga, 0), pts = res.reduce((a, r) => a + (r.r === 'W' ? 3 : r.r === 'D' ? 1 : 0), 0); const lg = leagueGoalsPerTeam(s);
  const gfpm = n ? gf / n : 0, gapm = n ? ga / n : 0;
  return { n, form: res.slice(0, 5).map((r) => r.r), ppm: n ? pts / n : 0, gfpm: r2(gfpm), gapm: r2(gapm), cleanSheets: res.filter((r) => r.ga === 0).length, scoredIn: res.filter((r) => r.gf > 0).length, leagueGf: lg == null ? null : r2(lg),
    atk: lg ? (gfpm >= lg * 1.2 ? 'strong' : gfpm <= lg * 0.8 ? 'weak' : 'avg') : null, def: lg ? (gapm <= lg * 0.8 ? 'strong' : gapm >= lg * 1.2 ? 'weak' : 'avg') : null };
}
/** Bizimle oynanmış geçmiş maçların (varsa) gerçek şut/pas verileri. */
export function h2hOf(s: Save, oppId: string): H2H | null {
  const hs = s.history.filter((h) => h.opp === oppId && h.st); if (!hs.length) return null; let sf = 0, sa = 0, tf = 0, ta = 0, po = 0, cf = 0, ca = 0;
  for (const h of hs) { const i = h.home ? 0 : 1, j = h.home ? 1 : 0, st = h.st!; sf += st.shots[i]; sa += st.shots[j]; tf += st.onT[i]; ta += st.onT[j]; po += h.home ? st.poss : 100 - st.poss; cf += st.corners[i]; ca += st.corners[j]; }
  return { n: hs.length, shotsFor: r1(sf / hs.length), shotsAgainst: r1(sa / hs.length), onTargetFor: r1(tf / hs.length), onTargetAgainst: r1(ta / hs.length), poss: Math.round(po / hs.length), corners: [r1(cf / hs.length), r1(ca / hs.length)] };
}
const I = (key: string, tr: string, en: string): Insight => ({ key, tr, en });
export function insightsOf(f: Facts, pw: { opp: Lines; mine: Lines } | null, h2h: H2H | null) {
  const strengths: Insight[] = [], weaknesses: Insight[] = [];
  if (f.atk === 'strong') strengths.push(I('atk', `Hücum üretkenliği: son ${f.n} maçta maç başına ${f.gfpm} gol (lig ortalaması ${f.leagueGf})`, `Attacking output: ${f.gfpm} goals per match over the last ${f.n} (league average ${f.leagueGf})`));
  if (f.atk === 'weak') weaknesses.push(I('atkW', `Gol bulmakta zorlanıyor: maç başına ${f.gfpm} gol (lig ortalaması ${f.leagueGf})`, `Struggles to score: ${f.gfpm} goals per match (league average ${f.leagueGf})`));
  if (f.def === 'strong') strengths.push(I('def', `Sağlam savunma: maç başına ${f.gapm} gol yiyor, ${f.cleanSheets}/${f.n} maçta gol yemedi`, `Solid defence: ${f.gapm} conceded per match, clean sheet in ${f.cleanSheets}/${f.n}`));
  if (f.def === 'weak') weaknesses.push(I('defW', `Savunma açığı: maç başına ${f.gapm} gol yiyor (lig ortalaması ${f.leagueGf})`, `Defensive gaps: ${f.gapm} conceded per match (league average ${f.leagueGf})`));
  if (f.ppm >= 2) strengths.push(I('form', `İyi form: son ${f.n} maçta maç başına ${r2(f.ppm)} puan`, `Good form: ${r2(f.ppm)} points per match over the last ${f.n}`));
  if (f.ppm <= 0.8) weaknesses.push(I('formW', `Kötü form: son ${f.n} maçta maç başına ${r2(f.ppm)} puan`, `Poor form: ${r2(f.ppm)} points per match over the last ${f.n}`));
  if (pw) for (const k of ['attack', 'midfield', 'defense', 'keeper'] as const) { const d = pw.opp[k] - pw.mine[k];
    if (d >= 3) strengths.push(I(`pw:${k}`, `${cap(LN[k][0])} bizden ${d} puan güçlü (${pw.opp[k]} / ${pw.mine[k]})`, `${cap(LN[k][1])} is ${d} points stronger than ours (${pw.opp[k]} / ${pw.mine[k]})`));
    else if (d <= -3) weaknesses.push(I(`pw:${k}`, `${cap(LN[k][0])} bizden ${-d} puan zayıf (${pw.opp[k]} / ${pw.mine[k]})`, `${cap(LN[k][1])} is ${-d} points weaker than ours (${pw.opp[k]} / ${pw.mine[k]})`)); }
  if (h2h && h2h.shotsAgainst >= h2h.shotsFor + 3) strengths.push(I('h2h', `Bizimle maçlarda daha çok şut atıyor (${h2h.shotsAgainst} / ${h2h.shotsFor}, ${h2h.n} maç)`, `Out-shoots us in past meetings (${h2h.shotsAgainst} / ${h2h.shotsFor}, ${h2h.n} matches)`));
  return { strengths, weaknesses };
}
const cap = (x: string) => x.charAt(0).toLocaleUpperCase('tr-TR') + x.slice(1);
/** Kural bazlı asistan önerisi; yalnızca bulunan gerçek verilerle. */
export function adviseFrom(f: Facts, pw: { opp: Lines; mine: Lines } | null, oppFormation: string | null, avail: string[]): Advice {
  const reasons: Insight[] = []; let m: Advice['mentality'] = 'balanced', pr: Advice['press'] = 'normal', form: string | null = null;
  const oppAtkOverOurDef = pw ? pw.opp.attack - pw.mine.defense : 0, ourAtkOverOppDef = pw ? pw.mine.attack - pw.opp.defense : 0, midGap = pw ? pw.opp.midfield - pw.mine.midfield : 0;
  if (f.atk === 'strong' && (!pw || oppAtkOverOurDef >= 0)) { m = 'defensive'; pr = 'low'; reasons.push(I('r:def', `Rakip hücumu güçlü (maç başına ${f.gfpm} gol)${pw ? ` ve hücum hattı savunmamızdan ${oppAtkOverOurDef} puan yüksek` : ''}: dengeyi savunmaya kaydır, geride bekle.`, `Opponent attack is strong (${f.gfpm} goals per match)${pw ? ` and its attack line is ${oppAtkOverOurDef} above our defence` : ''}: lean defensive and sit deeper.`)); }
  else if ((f.def === 'weak' || f.ppm <= 0.8) && (!pw || ourAtkOverOppDef >= -2)) { m = 'attacking'; pr = 'high'; reasons.push(I('r:atk', f.def === 'weak' ? `Rakip maç başına ${f.gapm} gol yiyor${pw ? `; hücum hattımız onların savunmasından ${ourAtkOverOppDef} puan ${ourAtkOverOppDef >= 0 ? 'önde' : 'geride'}` : ''}: öne çık, yüksek pres uygula.` : `Rakip formsuz (maç başına ${r2(f.ppm)} puan): erken baskı kur.`, f.def === 'weak' ? `Opponent concedes ${f.gapm} per match${pw ? `; our attack is ${Math.abs(ourAtkOverOppDef)} points ${ourAtkOverOppDef >= 0 ? 'ahead of' : 'behind'} their defence` : ''}: push forward and press high.` : `Opponent is out of form (${r2(f.ppm)} points per match): press early.`)); }
  else reasons.push(I('r:bal', 'Belirgin bir üstünlük/zayıflık sinyali yok: dengeli oyun ve normal pres.', 'No clear strength/weakness signal: balanced play and normal press.'));
  if (pw && midGap >= 3) { const pick = ['4-2-3-1', '4-3-3', '4-5-1'].find((x) => avail.includes(x) && x !== oppFormation); if (pick) { form = pick; reasons.push(I('r:mid', `Rakip orta sahası ${midGap} puan güçlü: ortada sayısal destek için ${pick}.`, `Opponent midfield is ${midGap} points stronger: ${pick} adds central numbers.`)); } }
  return { formation: form, mentality: m, press: pr, reasons };
}
export function analyze(s: Save, oppId: string): Analysis {
  const oppName = clubDef(s, oppId)?.name ?? oppId; const results = resultsOf(s, oppId);
  const base: Analysis = { empty: true, oppId, oppName, results, facts: null, formation: null, power: null, h2h: null, strengths: [], weaknesses: [], advice: null };
  if (!results.length) return { ...base, reason: 'noMatches' };
  const facts = factsOf(s, results); const h2h = h2hOf(s, oppId);
  if (results.length < MIN_MATCHES) return { ...base, reason: 'fewMatches', facts, h2h };
  const opp = oppId === MY_ID ? null : botSetup(s, oppId); const power = opp ? { opp: lines(setupPower(opp)), mine: lines(setupPower(mySetup(s))) } : null; const formation = opp ? opp.formationId : null;
  const { strengths, weaknesses } = insightsOf(facts, power, h2h); const avail = unlockedFormations(s).map((f) => f.id);
  return { ...base, empty: false, facts, formation, power, h2h, strengths, weaknesses, advice: adviseFrom(facts, power, formation, avail) };
}
/** "Taktik hazırla": öneriyi kayda uygular (mentalite, pres, varsa diziliş); sonuç garanti değildir. */
export function applyAdvice(s: Save, a: Advice): { formation: boolean } {
  s.tactics = { ...s.tactics, mentality: a.mentality === 'balanced' ? 'balanced' : a.mentality, press: a.press } as Save['tactics']; let fm = false;
  if (a.formation && a.formation !== s.formationId && unlockedFormations(s).some((f) => f.id === a.formation)) { s.formationId = a.formation; autoPick(s); fm = true; }
  return { formation: fm };
}

/** Klan savaşı rakibi (sunucu analizi gerçek savaş kayıtlarından): aynı kural mantığı, mevcut analiz yanıtı üzerinden. */
export interface ClanAn { form: string[]; winRate: number; avgStrength: number; attack: number; defense: number; recent?: { won: boolean }[] }
export function analyzeClan(an: ClanAn, myStrength: number | null): { empty: boolean; strengths: Insight[]; weaknesses: Insight[]; advice: Advice | null } {
  const n = an.form.length; if (n < MIN_MATCHES) return { empty: true, strengths: [], weaknesses: [], advice: null };
  const w = an.form.filter((x) => x === 'W').length, l = an.form.filter((x) => x === 'L').length; const strengths: Insight[] = [], weaknesses: Insight[] = []; let m: Advice['mentality'] = 'balanced', pr: Advice['press'] = 'normal'; const reasons: Insight[] = [];
  const diff = myStrength == null ? null : Math.round(an.avgStrength - myStrength);
  if (diff != null && diff >= 3) strengths.push(I('c:str', `Ortalama oyuncu gücü bizden ${diff} puan yüksek (${an.avgStrength} / ${myStrength})`, `Average player strength is ${diff} points higher than ours (${an.avgStrength} / ${myStrength})`));
  if (diff != null && diff <= -3) weaknesses.push(I('c:strW', `Ortalama oyuncu gücü bizden ${-diff} puan düşük (${an.avgStrength} / ${myStrength})`, `Average player strength is ${-diff} points lower than ours (${an.avgStrength} / ${myStrength})`));
  if (w >= Math.ceil(n * 0.6)) strengths.push(I('c:form', `Son ${n} savaşta ${w} galibiyet`, `${w} wins in the last ${n} wars`)); if (l >= Math.ceil(n * 0.6)) weaknesses.push(I('c:formW', `Son ${n} savaşta ${l} yenilgi`, `${l} losses in the last ${n} wars`));
  if (an.attack - an.defense >= 0.5) strengths.push(I('c:atk', `Savaş başına ${an.attack} gol atıyor, ${an.defense} yiyor`, `Scores ${an.attack}, concedes ${an.defense} per war match`)); if (an.defense - an.attack >= 0.5) weaknesses.push(I('c:def', `Savaş başına ${an.defense} gol yiyor, ${an.attack} atıyor`, `Concedes ${an.defense}, scores ${an.attack} per war match`));
  if (diff != null && diff >= 3 || an.attack - an.defense >= 0.5) { m = 'defensive'; pr = 'low'; reasons.push(I('c:rd', 'Rakip güçlü görünüyor: derin savun, kontra ara.', 'Opponent looks stronger: defend deep and look for the counter.')); }
  else if (diff != null && diff <= -3 || an.defense - an.attack >= 0.5) { m = 'attacking'; pr = 'high'; reasons.push(I('c:ra', 'Rakip zayıf görünüyor: öne çık, yüksek pres.', 'Opponent looks weaker: take the initiative and press high.')); }
  else reasons.push(I('c:rb', 'Belirgin fark yok: dengeli oyun.', 'No clear gap: balanced play.'));
  return { empty: false, strengths, weaknesses, advice: { formation: null, mentality: m, press: pr, reasons } };
}
