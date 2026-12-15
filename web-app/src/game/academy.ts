// 35/64 akademi + gözlemciler: genç yetenek üretimi/gelişimi (tesis + gençlik antrenörü), özel yetenek, profesyonel geçiş (uygun sözleşme),
// satış; gözlemci ülke/uzmanlık/deneyim/kalite, süreli araştırma → güven aralıklı rapor. Sonuç job id ile tohumlanır: hızlandırma sonucu DEĞİŞTİRMEZ.
import * as S from '@fi/shared';
import { ACAD_DEFAULTS, validateAcad, type AcadCfg } from '@fi/shared';
import * as Goals from './goals';
import { createRng, generatePlayer } from '@fi/shared';
import type { Player } from '@fi/shared';
import type { Save } from './state';
import { MY_ID, leagueOf } from './state';
import * as C from './club';
import * as WM from './worldmkt';
import * as K from './contracts';
import * as Board from './board';
import * as Bank from './bank';

export let MIN_PRO_AGE = 18; export const SIGN_AGE_MAX = 17, MAX_SQUAD = 400; export let BOOST_COST = 2000;
export type Trait = 'sprint' | 'vision' | 'wall' | 'sniper' | 'engine' | 'lateBloom';
export const TRAITS: Trait[] = ['sprint', 'vision', 'wall', 'sniper', 'engine', 'lateBloom'];
export interface Youth extends Player { trait: Trait | null; joined: number; boosted: number; src: 'academy' | 'scout' }
export interface Report { id: string; job: string; country: string; name: string; age: number; pos: string; ovr: number; potTrue: number; est: number; w: number; conf: number; price: number; trait: Trait | null; opened: boolean; signed: boolean; spec: string; p: Player }
export interface AState { youth: Youth[]; reports: Report[]; exp: number; intake: number; log: { season: number; key: string; name: string; v?: number }[] }
export const aOf = (s: Save): AState => { const a = s as any; return (a.acad ||= { youth: [], reports: [], exp: 0, intake: 0, log: [] } as AState); };
const fac = (s: Save) => s.facilities.academy || 0, coach = (s: Save) => s.staff.youth || 0, scoutLvl = (s: Save) => s.staff.scout || 0;
/** Aşama 31: yönetilebilir ayar (sunucudan eşitlenir; çevrimdışı varsayılan). */
export const AC: AcadCfg = { ...ACAD_DEFAULTS, potRanges: ACAD_DEFAULTS.potRanges.map((r) => [...r] as [number, number]) };
export const applyAcadCfg = (c: Partial<AcadCfg>) => { if (!c || validateAcad(c).length) return; Object.assign(AC, c, { potRanges: (c.potRanges || AC.potRanges).map((r) => [...r] as [number, number]) }); MIN_PRO_AGE = AC.proMinAge; BOOST_COST = AC.boostCost; };
export async function syncAcad() { try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('GET', '/api/academy/cfg'); if (r.ok) applyAcadCfg(r.data as any); } catch { /* varsayılan */ } }
export const capacity = (s: Save) => AC.capacityBase + fac(s) * AC.capacityPerLevel;
export const levelOf = (s: Save) => Math.max(1, Math.min(5, fac(s)));
export const potRange = (s: Save): [number, number] => AC.potRanges[levelOf(s) - 1];
const log = (s: Save, key: string, name: string, v?: number) => { const l = aOf(s).log; l.push({ season: s.season, key, name, v }); if (l.length > 60) l.splice(0, l.length - 60); };
export const price = (ovr: number, pot: number, age: number) => Math.round(S.marketValue(ovr, age, pot, 3, 50) * 0.6 / 100) * 100;
const POSGROUP: Record<string, string[]> = { GK: ['GK'], DEF: ['CB', 'LB', 'RB'], MID: ['CM', 'CDM', 'CAM'], ATT: ['ST', 'CF', 'LW', 'RW'] };
export const SPECS = ['any', 'GK', 'DEF', 'MID', 'ATT'] as const;

function mkYouth(s: Save, rng: ReturnType<typeof createRng>, id: string, o: { age: number; ovr: number; pot: number; pos?: string; nat?: string; src: 'academy' | 'scout'; trait?: Trait | null }): Youth {
  const p: any = generatePlayer(rng.fork('g'), { gender: s.club.gender, ovr: o.ovr, age: o.age, position: o.pos as any, nationality: o.nat as any, index: 400 }); p.id = id; p.potential = Math.max(o.ovr, Math.min(99, o.pot)); p.contract = { seasonsLeft: 3, salary: 0 };
  p.marketValue = S.marketValue(p.ovr, p.age, p.potential, 3, 50); return Object.assign(p, { trait: o.trait ?? null, joined: s.season, boosted: -1, src: o.src });
}
const pickTrait = (rng: ReturnType<typeof createRng>, chance: number): Trait | null => (rng.next() < chance ? rng.pick(TRAITS) : null);
/** Sezon girişi: akademi (tesis + gençlik antrenörü) yeni gençler üretir; sezon başına bir kez. */
export function intake(s: Save) {
  const a = aOf(s); if (!AC.enabled || a.intake >= s.season) return 0; a.intake = s.season; const n = Math.max(0, Math.min(AC.intakeBase + Math.floor(fac(s) / 2), capacity(s) - a.youth.length)); const [plo, phi] = potRange(s); const rng = createRng(`acad:${s.season}:${MY_ID}`);
  for (let i = 0; i < n; i++) { const r = rng.fork(`i${i}`); const ovr = Math.round(38 + r.next() * 8 + fac(s) * 0.8 + coach(s) * 1.2); const pot = Math.round(plo + (phi - plo) * Math.min(1, r.next() * 0.85 + coach(s) * 0.03)); /* Aşama 31: seviye aralığı (yüksek potansiyel garanti değil) */ const y = mkYouth(s, r, `AY${s.season}-${i}`, { age: AC.ageMin + r.int(0, Math.max(0, AC.ageMax - AC.ageMin)), ovr: Math.min(ovr, pot - 4),pot, src: 'academy', trait: pickTrait(r, 0.12 + coach(s) * 0.03) }); a.youth.push(y); log(s, 'acad.intake', y.name, y.potential); }
  return n;
}
/** Sezon sonu gelişim: yaş +1, ovr potansiyele doğru (tesis+antrenör); geç açılan yetenek 18+ ek hız. */
export function develop(s: Save) {
  const a = aOf(s); for (const y of a.youth) { y.age += 1; const rate = 0.22 + fac(s) * 0.02 + coach(s) * 0.03 + (y.trait === 'lateBloom' && y.age >= 17 ? 0.12 : 0) + (y.boosted === s.season ? 0.04 : 0); const r = createRng(`dev:${y.id}:${s.season}`); const g = Math.max(1, Math.round((y.potential - y.ovr) * rate + r.next() * 2)); y.ovr = Math.min(y.potential, y.ovr + g); y.marketValue = S.marketValue(y.ovr, y.age, y.potential, 3, 50); }
}
/** "Geliştir": sezonda bir kez ücretli ek çalışma → o sezon sonu gelişim hızı artar (anlık ovr değişmez, ayrı sonuç yok). */
export function boost(s: Save, id: string): { ok: boolean; err?: string } {
  const y = aOf(s).youth.find((x) => x.id === id); if (!y) return { ok: false, err: 'not_found' }; if (y.boosted === s.season) return { ok: false, err: 'already' }; if (s.money < BOOST_COST) return { ok: false, err: 'common.insufficient' };
  C.book(s, { cat: 'upgrades', amt: -BOOST_COST, key: `acadboost:${y.id}:${s.season}`, note: y.id }); y.boosted = s.season; return { ok: true };
}
export const ready = (y: { age: number }) => y.age >= MIN_PRO_AGE;
/** Profesyonel geçiş: 18+ ; uygun (indirimli) sözleşme; kadro sınırı; dünya kaydına işlenir; tek sefer. */
export function promote(s: Save, id: string): { ok: boolean; err?: string } {
  const a = aOf(s), y = a.youth.find((x) => x.id === id); if (!y) return { ok: false, err: 'not_found' }; if (!ready(y)) return { ok: false, err: 'too_young' }; if (s.players.length >= MAX_SQUAD) return { ok: false, err: 'squad_full' };
  const { trait, joined, boosted, src, ...pl } = y as any; const p = pl as Player; const sal = Math.max(300, Math.round(K.demand(s, { ...p, contract: { seasonsLeft: 1, salary: 0 } } as Player, 3) * 0.6)); p.contract = { seasonsLeft: 3, salary: sal }; p.marketValue = S.marketValue(p.ovr, p.age, p.potential, 3, 50);
  (p as any).trait = trait; (p as any)._src = 'academy'; a.youth = a.youth.filter((x) => x.id !== id); s.players.push(p); WM.adopt(s, p, MY_ID); log(s, 'acad.promoted', p.name, p.ovr); C.applySatPublic(s, 'academy'); C.ensureEco(s); Board.onYouth(s); Goals.bump(s, 'academy'); return { ok: true };
}
export const saleValue = (y: Youth) => Math.round(S.marketValue(y.ovr, y.age, y.potential, 3, 50) * AC.saleFactor / 100) * 100;
export function sell(s: Save, id: string): { ok: boolean; err?: string; fee?: number } {
  const a = aOf(s), y = a.youth.find((x) => x.id === id); if (!y) return { ok: false, err: 'not_found' }; if (y.age < 16) return { ok: false, err: 'too_young' }; const fee = saleValue(y); a.youth = a.youth.filter((x) => x.id !== id);
  C.book(s, { cat: 'sales', amt: fee, key: `acadsell:${id}`, note: y.name }); C.onSellPlayer(s, y, fee); log(s, 'acad.sold', y.name, fee); return { ok: true, fee };
}
export function release(s: Save, id: string) { const a = aOf(s), y = a.youth.find((x) => x.id === id); if (!y) return false; a.youth = a.youth.filter((x) => x.id !== id); log(s, 'acad.released', y.name); return true; }

// ---- Gözlemci ----
/** Rapor güveni: gözlemci seviyesi + deneyim + tesis + (uzmanlık eşleşmesi) + (yurtiçi). 40–95. */
export function confidence(s: Save, country: string, spec: string) { return Math.max(40, Math.min(95, Math.round(40 + scoutLvl(s) * 8 + Math.min(10, aOf(s).exp * 2) + (s.facilities.scout || 0) * 1.5 + (country === leagueOf(s.leagueId).country ? 6 : 0) + (spec !== 'any' ? 4 : 0)))); }
export const scoutInfo = (s: Save) => ({ stars: scoutLvl(s), exp: aOf(s).exp, facility: s.facilities.scout || 0, hired: scoutLvl(s) > 0 });
/** Araştırma tamamlanınca (jobs.complete): 3 aday + güven aralıklı rapor. Tohum = job id → hızlandırıcı sonucu değiştirmez. */
export function onScoutDone(s: Save, j: { id: string; meta: any }) {
  const a = aOf(s); if (a.reports.some((r) => r.job === j.id)) return; const { country, spec } = j.meta; const rng = createRng(`ysc:${j.id}`); const conf = confidence(s, country, spec); const lvl = j.meta.scoutLvl ?? scoutLvl(s); const n = 3;
  for (let i = 0; i < n; i++) {
    const r = rng.fork(`r${i}`); const pos = spec === 'any' ? undefined : r.pick(POSGROUP[spec]); const ovr = Math.round(40 + r.next() * 10 + lvl * 1.5); const pot = Math.round(ovr + 12 + r.next() * 26 + lvl * 1.5 + (j.meta.fac || 0));
    const y = mkYouth(s, r, `SY${j.id}-${i}`, { age: 15 + r.int(0, 2), ovr, pot, pos, nat: country, src: 'scout', trait: pickTrait(r, 0.15) }); const w = Math.round((100 - conf) / 6); const est = Math.round(y.potential + (r.next() * 2 - 1) * w);
    a.reports.push({ id: y.id, job: j.id, country, name: y.name, age: y.age, pos: y.position, ovr: y.ovr, potTrue: y.potential, est, w, conf, price: price(y.ovr, y.potential, y.age), trait: y.trait, opened: false, signed: false, spec, p: y });
  }
  a.exp += 1; if (a.reports.length > 30) a.reports.splice(0, a.reports.length - 30);
}
/** Raporu aç: güvenilirlik gösterilir; mevcut sayılar rapor üretilirken sabitlendi (tekrar açmak/hızlandırmak değiştirmez). */
export function openReport(s: Save, id: string) { const r = aOf(s).reports.find((x) => x.id === id); if (!r) return null; r.opened = true; return { ...r, lo: r.est - r.w, hi: r.est + r.w } as Report & { lo: number; hi: number }; }
/** Adayı akademiye al (bedel = yeni adayın değeri); kapasite + tek sefer. */
export function signProspect(s: Save, id: string): { ok: boolean; err?: string } {
  const a = aOf(s), r = a.reports.find((x) => x.id === id); if (!r) return { ok: false, err: 'not_found' }; if (r.signed) return { ok: false, err: 'signed' }; if (!r.opened) return { ok: false, err: 'not_opened' }; if (r.age > SIGN_AGE_MAX) return { ok: false, err: 'too_old' }; if (a.youth.length >= capacity(s)) return { ok: false, err: 'academy_full' }; if (s.money < r.price) return { ok: false, err: 'common.insufficient' };
  { const g = Bank.transferGate(s, r.price); if (!g.ok) return g; }
  C.book(s, { cat: 'transfers', amt: -r.price, key: `acadsign:${r.id}`, note: r.name }); r.signed = true; const y = { ...(r.p as Youth), joined: s.season, boosted: -1 }; a.youth.push(y); log(s, 'acad.signed', r.name, r.price); return { ok: true };
}
