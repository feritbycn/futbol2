// Zamanlı süreçler ve hızlandırma (kişisel kariyer). Klanın resmi stadyum/tesis geliştirmeleri bu sisteme DOKUNMAZ.
import * as S from '@fi/shared';
import type { Save } from './state';
import * as G from './state';
import * as C from './club';
import * as Academy from './academy';
import { createRng, generatePlayer } from '@fi/shared';
import { liveMatchId } from './live';
import { disc, cfgOf, todayUse, discNews, txSeen, txMark, type R } from './discipline';

export const jobsOf = (s: Save): S.TimedJob[] => ((s as any).jobs ||= []);
const uid = (s: Save, k: string) => `${k}${s.season}-${s.round}-${(jobsOf(s).length + Date.now() % 1000)}`;
export const active = (s: Save, kind?: S.TimedJobKind) => jobsOf(s).filter((j) => !j.done && (!kind || j.kind === kind));
type JCat = 'training' | 'stadium' | 'scout';

export function startTraining(s: Save, playerId: string, tid: S.TrainingId): R {
  const p = s.players.find((x) => x.id === playerId); if (!p) return { ok: false, err: 'none' }; if (active(s, 'training').some((j) => j.meta.playerId === playerId)) return { ok: false, err: 'job_exists' };
  const t = S.getTraining(tid); if (s.money < t.cost) return { ok: false, err: 'common.insufficient' }; C.book(s, { cat: 'training', amt: -t.cost, note: 'program' });
  jobsOf(s).push({ id: uid(s, 'tr'), kind: 'training', label: `${p.name} · ${tid}`, total: S.JOB_HOURS.training, left: S.JOB_HOURS.training, ads: 0, prods: 0, done: false, round: s.round, meta: { playerId, tid } }); return { ok: true };
}
/** Toplu antrenman: tek süreli iş; ücret baştan düşer, bitince her uygun oyuncuya serbest (ücretsiz) uygulanır; Odak Paketi bütün programı etkiler. */
export function startSquadTraining(s: Save, tid: S.TrainingId): R {
  if (active(s, 'training').some((j) => j.meta.mass)) return { ok: false, err: 'job_exists' }; const ids = G.squadTrainTargets(s, tid).map((p) => p.id); if (!ids.length) return { ok: false, err: 'none' };
  const cost = G.squadTrainCost(s, tid); if (s.money < cost) return { ok: false, err: 'common.insufficient' }; C.book(s, { cat: 'training', amt: -cost, note: 'program-squad' });
  jobsOf(s).push({ id: uid(s, 'tm'), kind: 'training', label: `squad · ${tid}`, total: S.JOB_HOURS.training, left: S.JOB_HOURS.training, ads: 0, prods: 0, done: false, round: s.round, meta: { mass: true, tid, ids } }); return { ok: true, info: { n: ids.length, paid: cost } };
}
export function startStadium(s: Save): R {
  if (active(s, 'stadium').length) return { ok: false, err: 'job_exists' }; if (s.stadiumStage >= S.STAGE_MAX) return { ok: false, err: 'max' };
  const c = Math.round(S.stadiumUpgradeCost(s.stadiumStage) * S.PLANNED_DISCOUNT); if (s.money < c) return { ok: false, err: 'common.insufficient' }; C.book(s, { cat: 'upgrades', amt: -c, note: 'stadium-planned' }); if ((s as any).stad) (s as any).stad.invested += c;
  const h = S.stadiumHours(s.stadiumStage); jobsOf(s).push({ id: uid(s, 'st'), kind: 'stadium', label: `stadium ${s.stadiumStage + 1}`, total: h, left: h, ads: 0, prods: 0, done: false, round: s.round, meta: { stage: s.stadiumStage + 1 } }); return { ok: true };
}
export const ANALYSIS_COST = 1500;
export function startAnalysis(s: Save, playerId: string): R {
  if (active(s, 'analysis').length) return { ok: false, err: 'job_exists' }; const pl: any = s.market.find((x: any) => x.id === playerId); if (!pl) return { ok: false, err: 'none' }; if (s.money < ANALYSIS_COST) return { ok: false, err: 'common.insufficient' };
  C.book(s, { cat: 'other', amt: -ANALYSIS_COST, note: 'analysis' }); jobsOf(s).push({ id: uid(s, 'an'), kind: 'analysis', label: pl.name, total: S.JOB_HOURS.analysis, left: S.JOB_HOURS.analysis, ads: 0, prods: 0, done: false, round: s.round, meta: { playerId } }); return { ok: true };
}
export const SCOUT_COST = 3000;
/** 35/64 genç yetenek araştırması: ülke + uzmanlık; gözlemci en az 1 yıldız. Sonuç job id ile tohumlanır. */
export function startYouthScout(s: Save, country: string, spec: string): R {
  if (!(s.staff.scout || 0)) return { ok: false, err: 'no_scout' }; if (active(s, 'scout').length) return { ok: false, err: 'job_exists' }; if (s.money < SCOUT_COST) return { ok: false, err: 'common.insufficient' }; C.book(s, { cat: 'other', amt: -SCOUT_COST, note: 'scout' });
  jobsOf(s).push({ id: uid(s, 'sy'), kind: 'scout', label: `youth ${country} ${spec}`, total: S.JOB_HOURS.scout, left: S.JOB_HOURS.scout, ads: 0, prods: 0, done: false, round: s.round, meta: { mode: 'youth', country, spec, scoutLvl: s.staff.scout || 0, fac: s.facilities.scout || 0 } }); return { ok: true };
}
export function startScout(s: Save, pos: string): R {
  if (active(s, 'scout').length) return { ok: false, err: 'job_exists' }; if (s.money < SCOUT_COST) return { ok: false, err: 'common.insufficient' }; C.book(s, { cat: 'other', amt: -SCOUT_COST, note: 'scout' });
  jobsOf(s).push({ id: uid(s, 'sc'), kind: 'scout', label: `scout ${pos}`, total: S.JOB_HOURS.scout, left: S.JOB_HOURS.scout, ads: 0, prods: 0, done: false, round: s.round, meta: { pos, scoutLvl: s.staff.scout || 0, fac: s.facilities.scout || 0 } }); return { ok: true };
}
/** Tamamlanma: ödül/fayda YALNIZCA bir kez (done bayrağı + completeJob içinde tekrar uygulanmaz). */
function complete(s: Save, j: S.TimedJob) {
  if (j.kind === 'training') { const qMul = 1.5 * (j.meta.focus ? 1 + cfgOf(s).effects.trainFocus / 100 : 1); if (j.meta.mass) { for (const id of j.meta.ids as string[]) { const p = s.players.find((x) => x.id === id); if (p && !p.injury) G.trainPlayer(s, id, j.meta.tid, { free: true, qMul }); } } else G.trainPlayer(s, j.meta.playerId, j.meta.tid, { free: true, qMul }); }
  else if (j.kind === 'stadium') { s.stadiumStage = Math.max(s.stadiumStage, j.meta.stage); C.onStadiumUp(s); if (j.early) discNews(s, 'news.job.stadiumEarly', {}, 'pos'); else discNews(s, 'news.job.stadium', {}, 'pos'); }
  else if (j.kind === 'stadsys') { const d = (s as any).stad; if (d) { d.sys[j.meta.sys] = Math.max(d.sys[j.meta.sys] || 0, j.meta.level); } discNews(s, 'news.job.stadium', {}, 'pos'); }
  else if (j.meta?.mode === 'youth') { Academy.onScoutDone(s, j); discNews(s, 'news.job.scout', { n: 3 }, 'pos'); }
  else { // gözlemci: kalite gözlemcinin seviyesine ve tesise bağlı; reklam/elmas kaliteyi artırmaz
    const rng = createRng(`scout:${j.id}`); const base = 52 + j.meta.scoutLvl * 3 + j.meta.fac * 1.5; const nCand = 3 + (j.meta.extra || 0); for (let i = 0; i < nCand; i++) { const pl: any = generatePlayer(rng.fork(`p${i}`), { gender: s.club.gender, ovr: Math.min(88, Math.round(base + rng.next() * 8)), index: 300 + i }); pl.id = `SC${j.id}-${i}`; pl.position = j.meta.pos; s.market.push(pl); }
    discNews(s, 'news.job.scout', { n: nCand }, 'pos'); }
  if (j.kind === 'analysis') { // rapor kalitesi analistin seviyesine bağlıdır; reklam/elmas doğruluğu artırmaz
    const pl: any = s.market.find((x: any) => x.id === j.meta.playerId) || s.players.find((x) => x.id === j.meta.playerId); const rng = createRng(`ana:${j.id}`); const lvl = s.staff.analyst || 0; const err = Math.round((4 - Math.min(4, lvl)) * (rng.next() * 2 - 1)); const reps = ((s as any).reports ||= {}) as Record<string, any>;
    if (pl) { reps[pl.id] = { name: pl.name, ovr: pl.ovr, pot: Math.max(pl.ovr, pl.potential + err), err: 4 - Math.min(4, lvl), round: s.round }; discNews(s, 'news.job.analysis', { name: pl.name }, 'pos'); } }
}
/** Resmi maç haftası tamamlanınca çağrılır. */
export function advanceJobs(s: Save, hours = S.HOURS_PER_ROUND) { const fin = S.tickJobs(jobsOf(s), hours); for (const j of fin) { j.early = j.ads + j.prods > 0; complete(s, j); } const all = jobsOf(s); if (all.length > 30) all.splice(0, all.length - 30); }

const catOf = (k: S.TimedJobKind): JCat => (k === 'analysis' ? 'scout' : k === 'stadsys' ? 'stadium' : k); // transfer analizi gözlemci kategorisinin limitini paylaşır
export function speedAd(s: Save, jobId: string, now = Date.now(), tx?: string): R {
  if (txSeen(s, tx)) return { ok: true, info: { replay: true } }; if (liveMatchId()) return { ok: false, err: 'in_match' }; const j = jobsOf(s).find((x) => x.id === jobId); if (!j) return { ok: false, err: 'none' }; const ck = S.canSpeedAd(j); if (!ck.ok) return { ok: false, err: ck.reason };
  const cfg = cfgOf(s); const u: any = todayUse(s, now); const d = disc(s); if (!cfg.adsEnabled) return { ok: false, err: 'ads_disabled' };
  const cat = catOf(j.kind); let day = d.use; if (day.day !== u.day) { d.use = { day: u.day, total: 0, cat: 0, players: [] }; day = d.use; } const dd: any = day; dd.cats ||= {};
  if (day.total >= cfg.totalAdsPerDay) return { ok: false, err: 'total_limit' }; if ((dd.cats[cat] || 0) >= cfg.limits[cat]) return { ok: false, err: 'category_limit' };
  const pct = j.kind === 'training' ? cfg.reward.speedTraining : (j.kind === 'stadium' || j.kind === 'stadsys') ? cfg.reward.speedStadium : cfg.reward.speedScout; const before = j.left; const cut = S.applySpeed(j, S.adSpeed(j.left, pct)); j.ads++; day.total++; dd.cats[cat] = (dd.cats[cat] || 0) + 1; txMark(s, tx);
  d.hist.unshift({ id: `T${String((d.seq = (d.seq || 0) + 1)).padStart(5, '0')}`, ver: 'local', t: Date.now(), ty: 'ad', msg: `speed:${j.kind}`, p: { before, after: j.left } } as any); if (j.left <= 0) completeNow(s, j); return { ok: true, info: { before, after: j.left, cut } };
}
export function speedProduct(s: Save, jobId: string, product: S.ProductId, tx?: string): R {
  if (txSeen(s, tx)) return { ok: true, info: { replay: true } }; if (liveMatchId()) return { ok: false, err: 'in_match' }; const j = jobsOf(s).find((x) => x.id === jobId); if (!j || j.done) return { ok: false, err: 'none' }; const def = S.DISC_PRODUCTS[product]; if (!def || def.cat !== 'speed') return { ok: false, err: 'wrong_kind' };
  const d = disc(s); if ((d.inv[product] || 0) <= 0) return { ok: false, err: 'none_owned' }; const before = j.left; const cut = S.applySpeed(j, cfgOf(s).effects[product]); if (cut <= 0) return { ok: false, err: 'nothing' }; d.inv[product]--; j.prods++; txMark(s, tx);
  d.hist.unshift({ id: `T${String((d.seq = (d.seq || 0) + 1)).padStart(5, '0')}`, ver: 'local', t: Date.now(), ty: 'product', msg: product, p: { before, after: j.left } } as any); if (j.left <= 0) completeNow(s, j); return { ok: true, info: { before, after: j.left, cut } };
}
function completeNow(s: Save, j: S.TimedJob) { if (j.done) return; j.done = true; j.early = true; complete(s, j); }

/** Antrenman Odak Paketi (antrenman süreci, süreç başına 1) ve Gözlemci Paketi (araştırma süreci, +1 aday raporu; kalite aynı). */
export function applyJobProduct(s: Save, jobId: string, product: S.ProductId, tx?: string): R {
  if (txSeen(s, tx)) return { ok: true, info: { replay: true } }; if (liveMatchId()) return { ok: false, err: 'in_match' }; const j = jobsOf(s).find((x) => x.id === jobId); if (!j || j.done) return { ok: false, err: 'none' }; const d = disc(s); if ((d.inv[product] || 0) <= 0) return { ok: false, err: 'none_owned' };
  if (product === 'trainFocus') { if (j.kind !== 'training') return { ok: false, err: 'wrong_kind' }; if (j.meta.focus) return { ok: false, err: 'already_used' }; j.meta.focus = true; }
  else if (product === 'scoutPack') { if (j.kind !== 'scout' && j.kind !== 'analysis') return { ok: false, err: 'wrong_kind' }; if (j.meta.pack) return { ok: false, err: 'already_used' }; const e = cfgOf(s).effects.scoutPack, hrs = e >= 2 ? e : 12, before = j.left; const cut = S.applySpeed(j, hrs); if (cut <= 0) return { ok: false, err: 'nothing' }; j.meta.pack = 1; j.prods++; d.inv[product]--; txMark(s, tx); d.hist.unshift({ id: `T${String((d.seq = (d.seq || 0) + 1)).padStart(5, '0')}`, ver: 'local', t: Date.now(), ty: 'product', msg: product, name: j.label, p: { before, after: j.left } } as any); if (j.left <= 0) completeNow(s, j); return { ok: true, info: { before, after: j.left, cut } }; }
  else return { ok: false, err: 'wrong_kind' };
  d.inv[product]--; txMark(s, tx); d.hist.unshift({ id: `T${String((d.seq = (d.seq || 0) + 1)).padStart(5, '0')}`, ver: 'local', t: Date.now(), ty: 'product', msg: product, name: j.label, p: { job: j.id } } as any); return { ok: true };
}
