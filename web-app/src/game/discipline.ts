import { noteSpend } from './earnLog';
import * as IR from './injuryRt';
// Disiplin Merkezi: ceza kayıtları, reklamla azaltma, mağaza ürünleri, itiraz. Ücretsiz kariyer yerel kayıtta tutulur
// (sunucu doğrulaması YOK; klan/resmi mod ayrımı için bkz. docs). Reklam akışı SDK bağlanana kadar TEST reklamıdır.
import * as IC from './injuryCase';
import * as S from '@fi/shared';
import type { Save } from './state';
import { liveMatchId } from './live';
import { coreProblem, CORE_MORALE_CAP } from './locker';
import { pushNews } from '@fi/shared';

export interface DiscLog { id?: string; ver?: 'local' | 'server'; diamonds?: number; t: number; ty: 'penalty' | 'ad' | 'product' | 'appeal' | 'buy' | 'pack'; pid?: string; name?: string; msg: string; p?: Record<string, any> }
export interface DiscState { pen: S.Penalty[]; inv: Record<S.ProductId, number>; use: S.DayUse; ads: Record<string, number>; hist: DiscLog[]; appealsUsed: string[]; cfg?: any; txs: string[]; seq?: number }
export const newDisc = (): DiscState => ({ pen: [], inv: Object.fromEntries(Object.keys(S.DISC_PRODUCTS).map((k) => [k, 0])) as Record<S.ProductId, number>, use: { day: 0, total: 0, cat: 0, players: [] }, ads: {}, hist: [], appealsUsed: [], txs: [] });
export const disc = (s: Save): DiscState => ((s as any).disc ||= newDisc());
export const cfgOf = (s: Save): S.DiscCfg => S.mergeDiscCfg(disc(s).cfg ?? { adsEnabled: true }); // yerel kariyerde test reklam açık; admin/sunucu ayarı kayıtta cfg ile gelir
export let lastVerified = false; export const setVerified = (v: boolean) => { lastVerified = v; };
const log = (s: Save, l: Omit<DiscLog, 't' | 'id' | 'ver'>) => { const d = disc(s); d.seq = (d.seq || 0) + 1; d.hist.unshift({ id: `T${String(d.seq).padStart(5, '0')}`, ver: lastVerified ? 'server' : 'local', t: Date.now(), ...l }); d.hist.length = Math.min(d.hist.length, 80); scheduleBackup(); };
export const rollDay = (s: Save, now = Date.now()) => { const d = disc(s), day = S.istDay(now); if (d.use.day !== day) d.use = { day, total: 0, cat: 0, players: [] }; return d.use; };
export const todayUse = (s: Save, now = Date.now()) => { const d = disc(s); const day = S.istDay(now); return d.use.day === day ? d.use : { day, total: 0, cat: 0, players: [] as string[] }; };

/** Maç sonucunda oluşan cezayı kayda geçirir (türü, maçı, rakibi, toplamı ve kalanı ile). */
export function recordPenalty(s: Save, playerId: string, o: { kind: S.PenaltyKind; total: number; matchId: string; opponent: string; comp: 'league' | 'cup' | 'clan'; round: number; minute: number; reason: string; ctx?: Record<string, any> }) {
  const id = `${playerId}:${o.matchId}:${o.kind}`; const d = disc(s); if (d.pen.some((x) => x.id === id)) return;
  d.pen.push({ id, kind: o.kind, total: o.total, matchId: o.matchId, opponent: o.opponent, comp: o.comp, round: o.round, season: s.season, minute: o.minute, severity: S.severityOf(o.kind, o.total), ads: 0, adDay: 0, reducedDay: 0, reason: o.reason, ctx: o.ctx, ...({ playerId } as any) });
  const p = s.players.find((x) => x.id === playerId); log(s, { ty: 'penalty', pid: playerId, name: p?.name, msg: `${o.kind}:${o.total}`, p: { total: o.total, opp: o.opponent } }); if (d.pen.length > 60) d.pen.splice(0, d.pen.length - 60);
}
/** Oyuncunun etkin cezası: kayıttaki en yeni, hâlâ cezalı olan. */
export const activeOf = (s: Save, playerId: string): (S.Penalty & { playerId: string }) | undefined => {
  const p = s.players.find((x) => x.id === playerId); if (!p || p.suspension <= 0) return undefined;
  const rec = [...disc(s).pen].reverse().find((x: any) => x.playerId === playerId) as any;
  return rec || ({ id: `${playerId}:legacy`, kind: p.suspension >= 3 ? 'redSevere' : 'redNormal', total: p.suspension, matchId: '', opponent: '', comp: 'league', round: 0, season: s.season, minute: 0, severity: 2, ads: 0, adDay: 0, reducedDay: 0, reason: 'legacy', playerId });
};
export const suspended = (s: Save) => s.players.filter((p) => p.suspension > 0);
export const adKey = (pen: { id: string }) => pen.id;

/** Sportif gelişme haberi (özel reklam/satın alma ayrıntısı HABER OLMAZ). */
export function discNews(s: Save, key: string, p: Record<string, any>, tone: 'pos' | 'neu' | 'neg' = 'neu') { const e: any = (s as any).eco; if (!e) return; pushNews(e, { tone, icon: 'redcard', key, p } as any, s.season, s.round, false); }
export type R = { ok: boolean; err?: string; info?: any };
/** Tek reklam izleme (test): ceza kaydında ilerleme tutar; gerekli sayıya ulaşınca ceza 1 maç düşer. Yarım kalan reklamda çağrılmaz. */
export function adWatched(s: Save, playerId: string, now = Date.now()): R {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; // devam eden maçta alınan kart etkisi kaldırılamaz
  const a = activeOf(s, playerId); if (!a) return { ok: false, err: 'no_penalty' }; const cfg = cfgOf(s), d = disc(s), u = rollDay(s, now);
  const watched = d.ads[a.id] || 0; const chk = S.adAllowed(u, playerId, a.kind, cfg); if (!chk.ok) return { ok: false, err: chk.reason };
  const done = (d.pen as any[]).find((x) => x.id === a.id); if (done && done.reducedDay === u.day && cfg.perPenaltyPerDay <= 1) return { ok: false, err: 'penalty_daily_limit' };
  const rec = S.canComplete({ ...u, total: u.total - 0, cat: u.cat }, playerId, a.kind, watched, cfg); if (!rec.ok && watched === 0) return { ok: false, err: rec.reason };
  u.total++; u.cat++; if (!u.players.includes(playerId)) u.players.push(playerId); d.ads[a.id] = watched + 1; log(s, { ty: 'ad', pid: playerId, name: s.players.find((x) => x.id === playerId)?.name, msg: `${watched + 1}/${chk.need}` });
  if (watched + 1 >= chk.need) { const p = s.players.find((x) => x.id === playerId)!; const before = p.suspension; p.suspension = Math.max(0, p.suspension - 1); d.ads[a.id] = 0; if (p.suspension === 0) discNews(s, 'news.disc.ended', { name: p.name }, 'pos'); if (done) { done.reducedDay = u.day; done.ads = (done.ads || 0) + chk.need; } log(s, { ty: 'ad', pid: playerId, name: p.name, msg: `reduced:${before}>${p.suspension}` }); return { ok: true, info: { reduced: true, left: p.suspension, watched: watched + 1, need: chk.need } }; }
  return { ok: true, info: { reduced: false, watched: watched + 1, need: chk.need } };
}
/** Disiplin ürünü: günlük 2 farklı oyuncu sınırı reklamla ORTAKTIR; aynı oyuncu aynı ceza günde en fazla 1 maç azalır (reklam+ürün birlikte). Resmi klan, ağır ceza ve kurul cezası ürünle azalmaz. */
export function useProduct(s: Save, product: S.ProductId, playerId: string, now = Date.now()): R {
  if (liveMatchId()) return { ok: false, err: 'in_match' };
  const d = disc(s); if ((d.inv[product] || 0) <= 0) return { ok: false, err: 'none_owned' }; const a = activeOf(s, playerId); if (!a) return { ok: false, err: 'no_penalty' };
  const p = s.players.find((x) => x.id === playerId)!; const r = S.productUse(product, { kind: a.kind, left: p.suspension }, !!s.clan && a.comp === 'clan'); if (!r.ok) return { ok: false, err: r.reason };
  const cfg = cfgOf(s), u = rollDay(s, now), rec = (d.pen as any[]).find((x) => x.id === a.id);
  if (!u.players.includes(playerId) && u.players.length >= cfg.playersPerDay) return { ok: false, err: 'player_limit' };
  if (rec && rec.reducedDay === u.day && cfg.perPenaltyPerDay <= 1) return { ok: false, err: 'penalty_daily_limit' };
  p.suspension = r.after; if (!u.players.includes(playerId)) u.players.push(playerId); if (rec) { rec.reducedDay = u.day; rec.byProduct = (rec.byProduct || 0) + 1; }
  if (r.after === 0) discNews(s, 'news.disc.ended', { name: p.name }, 'pos'); d.inv[product]--; log(s, { ty: 'product', pid: playerId, name: p.name, msg: product, p: { after: r.after } }); return { ok: true, info: { left: r.after } };
}
/** Mağaza işlem kimliği: aynı tx ID ikinci kez uygulanmaz (çift tıklama / yeniden deneme / sunucu tekrarı). */
export const txSeen = (s: Save, tx?: string) => !!tx && ((disc(s) as any).txDone ||= []).includes(tx); export const txMark = (s: Save, tx?: string) => { if (tx) { const l: string[] = ((disc(s) as any).txDone ||= []); l.push(tx); if (l.length > 300) l.splice(0, l.length - 300); } };
export const newTx = () => `tx${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
export function buyProduct(s: Save, product: S.ProductId, tx?: string, qty = 1): R {
  if (txSeen(s, tx)) return { ok: true, info: { replay: true } };
  const cfg = cfgOf(s); if (!cfg.enabled[product]) return { ok: false, err: 'disabled' }; const n = Math.min(99, Math.max(1, Math.floor(qty) || 1)); const unit = cfg.prices[product]; const price = unit * n; if (s.diamonds < price) return { ok: false, err: 'common.insufficient' };
  s.diamonds -= price; noteSpend('d_disc', price); const iv = disc(s).inv; iv[product] = (iv[product] || 0) + n; txMark(s, tx); log(s, { ty: 'buy', msg: n > 1 ? `${product} x${n}` : product, diamonds: price, p: { price, qty: n } }); return { ok: true, info: { price, qty: n } };
}
export function openPack(s: Save, tx?: string): R {
  if (txSeen(s, tx)) return { ok: true, info: { replay: true } }; const d = disc(s); if (d.inv.disciplinePack <= 0) return { ok: false, err: 'none_owned' }; d.inv.disciplinePack--; txMark(s, tx); for (const [k, n] of Object.entries(S.PACK_CONTENT)) d.inv[k as S.ProductId] = (d.inv[k as S.ProductId] || 0) + (n as number); log(s, { ty: 'pack', msg: 'open' }); return { ok: true };
}
/** Ücretsiz itiraz: ceza başına bir kez; sonuç deterministik ve cezaya uygulanır. Savunma Dosyası yalnız kanıt puanı ekler. */
export function appealPenalty(s: Save, playerId: string, useDefense: boolean): R {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; // aktif maçta karar değişmez
  const a = activeOf(s, playerId); if (!a) return { ok: false, err: 'no_penalty' }; const d = disc(s); if (d.appealsUsed.includes(a.id)) return { ok: false, err: 'appeal_used' };
  if (useDefense) { if ((d.inv.defenseFile || 0) <= 0) return { ok: false, err: 'none_owned' }; d.inv.defenseFile--; }
  const p = s.players.find((x) => x.id === playerId)!; const hist = { yellow: p.stats.yellow, red: p.stats.red };
  const res = S.evaluateAppeal({ ...(a as any), defense: useDefense }, hist); const factors = S.appealFactors({ ...(a as any), defense: useDefense }, hist); const before = p.suspension; p.suspension = S.appealLeft(res, p.suspension); d.appealsUsed.push(a.id);
  const rec = (d.pen as any[]).find((x) => x.id === a.id); if (rec) rec.appeal = res; discNews(s, `news.disc.${res}`, { name: p.name, before, after: p.suspension }, res === 'rejected' ? 'neg' : 'pos'); if (p.suspension === 0) discNews(s, 'news.disc.ended', { name: p.name }, 'pos'); if (d.appealsUsed.length > 80) d.appealsUsed.shift();
  log(s, { ty: 'appeal', pid: playerId, name: p.name, msg: res, p: { before, after: p.suspension, defense: useDefense } }); return { ok: true, info: { result: res, before, after: p.suspension, factors, name: p.name } };
}

// ---- Genel reklam ödülleri (sağlık / kondisyon / moral). Kategori limitleri ve toplam 10 birlikte uygulanır; oyuncu başına günde 1 destek (kondisyon/moral).
/** Doktor ve fizyoterapist seviyeleri sağlık reklamındaki iyileşme oranına en çok +20 puan ekler. */
export const staffHealth = (s: Save) => Math.min(20, ((s.staff?.doctor || 0) + (s.staff?.physio || 0)) * 2);
export type RewardCat = 'health' | 'fitness' | 'morale';
export const catUse = (s: Save, c: RewardCat, now = Date.now()) => ((todayUse(s, now) as any).cats?.[c] || 0) as number;
/** Sakatlıkta reklam başına ~%20 kalan süre azalır; en az 1 maç azalır, ancak 1 maçlık sakatlık dışında 0'a inmez (ağır sakatlık tek reklamla geçmez). */
export const healAfter = (left: number, pct: number, type = 'fatigue') => S.reduceInjury(left, Math.max(1, Math.round((left * pct) / 100)), type);
export function rewardAd(s: Save, cat: RewardCat, playerId: string | null, now = Date.now(), inMatch = false): R {
  const cfg = cfgOf(s), u: any = rollDay(s, now); if (!cfg.adsEnabled) return { ok: false, err: 'ads_disabled' }; if (inMatch || liveMatchId()) return { ok: false, err: 'in_match' }; u.cats ||= {}; u.byPlayer ||= {};
  if (u.total >= cfg.totalAdsPerDay) return { ok: false, err: 'total_limit' }; if ((u.cats[cat] || 0) >= cfg.limits[cat]) return { ok: false, err: 'category_limit' };
  const p = playerId ? s.players.find((x) => x.id === playerId) : undefined; const d = disc(s);
  if (cat === 'health' && !p?.injury) return { ok: false, err: 'no_injury' }; if (!p) return { ok: false, err: 'no_player' }; if (cat === 'health' && (p.injury as any)?._planned) return { ok: false, err: 'plan_used' };
  if (cat === 'fitness' && p.fitness >= 100) return { ok: false, err: 'already_full' }; if (cat === 'morale' && p.morale >= cfg.moraleProdCap) return { ok: false, err: 'already_full' };
  if (cat !== 'health' && (u.byPlayer[`${cat}:${p.id}`] || 0) >= 1) return { ok: false, err: 'player_once' };
  u.total++; u.cats[cat] = (u.cats[cat] || 0) + 1; u.byPlayer[`${cat}:${p.id}`] = 1; let before = 0, after = 0;
  if (cat === 'health' && p.injury) { before = p.injury.matchesLeft; after = healAfter(before, cfg.reward.healthPct + staffHealth(s), p.injury.type); if (after === before) { u.total--; u.cats[cat]--; u.byPlayer[`${cat}:${p.id}`] = 0; return { ok: false, err: 'min_reached' }; } IR.rescale(p, before, after, Date.now()); p.injury.matchesLeft = after; if (after <= 0) { const c0 = IC.caseOf(s, p); if (c0) IC.markEarly(s, p, { ...c0, left: 0, treated: Math.max(1, c0.normalLeft) }); p.injury = null; discNews(s, 'news.disc.healed', { name: p.name }, 'pos'); } }
  if (cat === 'fitness') { before = p.fitness; p.fitness = Math.min(100, p.fitness + cfg.reward.fitness); after = p.fitness; }
  if (cat === 'morale') { before = p.morale; const lim = moraleLimit(s, p); p.morale = Math.max(p.morale, Math.min(lim, p.morale + cfg.reward.morale)); after = p.morale; if (after === before) { u.total--; u.cats[cat]--; u.byPlayer[`${cat}:${p.id}`] = 0; return { ok: false, err: lim < cfg.moraleProdCap ? 'core_problem' : 'already_full' }; } }
  log(s, { ty: 'ad', pid: p.id, name: p.name, msg: `reward:${cat}`, p: { before, after } }); return { ok: true, info: { done: true, before, after } };
}

/** Çevrimiçi hesapta hak/ödül SUNUCUDA doğrulanır (gerçek sunucu günü, tek nonce). Çevrimdışı/misafirde yerel test akışı kullanılır. */
const on = () => import('./online'); // dinamik: state ↔ store döngüsel içe aktarmasını önler
/** Maç sonrası: doğal bitmiş cezaların tamamlanmamış reklam ilerlemesi kapatılır ve haber verilir. */
export function onSuspensionsTick(s: Save, before: string[]) {
  const d = disc(s); for (const id of before) { const p = s.players.find((x) => x.id === id); if (!p || p.suspension > 0) continue;
    for (const rec of d.pen as any[]) if (rec.playerId === id) { if (d.ads[rec.id]) delete d.ads[rec.id]; if (!rec.ended) rec.ended = { season: s.season, round: s.round }; /* doğal bitiş: kayıt kapanır, ilerleme silinir */ } discNews(s, 'news.disc.ended', { name: p.name }, 'pos'); log(s, { ty: 'penalty', pid: id, name: p.name, msg: 'ended' }); }
}

/** Sağlık / enerji / moral ürünü kullan (envanterden). Başarısızsa ürün düşmez. */
/** Moral tavanı: ürün/reklam yalnız cfg.moraleProdCap'e kadar; temel sorunu olan oyuncuda (maaş, kadro dışı, ayrılma isteği, bozulan söz) en fazla CORE_MORALE_CAP. */
export const moraleLimit = (s: Save, p: Save['players'][number]) => (coreProblem(s, p) ? Math.min(CORE_MORALE_CAP, cfgOf(s).moraleProdCap) : cfgOf(s).moraleProdCap);
export function applyProduct(s: Save, product: S.ProductId, playerId?: string, tx?: string): R {
  if (txSeen(s, tx)) return { ok: true, info: { replay: true } }; if (liveMatchId()) return { ok: false, err: 'in_match' }; const d = disc(s), cfg = cfgOf(s), def = S.DISC_PRODUCTS[product]; if (!def || def.cat === 'discipline') return { ok: false, err: 'wrong_kind' };
  if ((d.inv[product] || 0) <= 0) return { ok: false, err: 'none_owned' }; const val = cfg.effects[product]; const p = playerId ? s.players.find((x) => x.id === playerId) : undefined; if (def.target === 'player' && !p) return { ok: false, err: 'no_player' };
  const list = def.target === 'team' ? s.players.filter((x) => !x.injury && x.suspension <= 0) : p ? [p] : []; let changed = 0; const before = p ? (def.cat === 'health' ? p.injury?.matchesLeft ?? 0 : def.cat === 'energy' ? p.fitness : p.morale) : 0;
  if (def.cat === 'health') { if (!p!.injury) return { ok: false, err: 'no_injury' }; { const b0 = p!.injury.matchesLeft; const a0 = S.reduceInjury(b0, val, p!.injury.type); if (a0 === b0) return { ok: false, err: 'min_reached' }; IR.rescale(p!, b0, a0, Date.now()); p!.injury.matchesLeft = a0; } if (p!.injury.matchesLeft <= 0) { p!.injury = null; discNews(s, 'news.disc.healed', { name: p!.name }, 'pos'); } changed = 1; }
  else if (def.cat === 'energy') { for (const x of list) { const n = Math.min(100, x.fitness + val); if (n > x.fitness) { x.fitness = n; changed++; } } if (!changed) return { ok: false, err: 'already_full' }; if (def.target === 'team') discNews(s, 'news.disc.fitness', { n: changed }, 'pos'); }
  else { let blocked = 0; for (const x of list) { const lim = moraleLimit(s, x), n = Math.min(Math.max(x.morale, lim), x.morale + val); if (n > x.morale) { x.morale = n; changed++; } else if (lim < cfgOf(s).moraleProdCap) blocked++; } if (!changed) return { ok: false, err: blocked ? 'core_problem' : 'already_full' }; } // ürünle moral tavanı: kötü yönetim ürünle tamamen çözülmez
  d.inv[product]--; txMark(s, tx); const after = p ? (def.cat === 'health' ? p.injury?.matchesLeft ?? 0 : def.cat === 'energy' ? p.fitness : p.morale) : changed; log(s, { ty: 'product', pid: p?.id, name: p?.name || 'team', msg: product, p: { before, after, n: changed } }); return { ok: true, info: { before, after, n: changed, name: p?.name || '' } };
}

/** Çevrimiçi hesapta yönetim panelindeki ayarlar (fiyat, limit, etki, açık/kapalı) sunucudan alınıp kayda işlenir. Çevrimdışıysa son bilinen ayar kullanılır. */
export async function syncCfg(): Promise<S.DiscCfg | null> {
  const { api, getSess } = await on(); if (!getSess()) return null; void syncInventory().catch(() => false); const r = await api('GET', '/api/disc/cfg'); if (!r.ok) return null; const c = S.mergeDiscCfg(r.data); const { useStore } = await import('./store'); useStore.getState().mutate((x: Save) => { disc(x).cfg = c; }); void restoreBackup(); return c;
}

// ---- Sunucu yedeği (çevrimiçi hesap): envanter + geçmiş cihaz değişiminde geri yüklenir. İçerik doğrulanmamıştır (istemci bildirimli).
let bakTimer: any = null;
export function scheduleBackup() { if (typeof window === 'undefined' || bakTimer) return; bakTimer = setTimeout(() => { bakTimer = null; void pushBackup(); }, 1500); }
export async function pushBackup(): Promise<boolean> {
  const { api, getSess } = await on(); if (!getSess()) return false; const { useStore } = await import('./store'); const sv = useStore.getState().save; if (!sv) return false; const d = disc(sv); const seqOf = (id?: string) => Number((id || '').replace('T', '')) || 0;
  const r = await api('POST', '/api/disc/backup', { seq: d.seq || 0, inv: d.inv, hist: d.hist.slice(0, 80), appealsUsed: d.appealsUsed, events: d.hist.filter((h) => (h.ty === 'buy' || h.ty === 'product') && seqOf(h.id) > ((d as any).sentSeq || 0)).map((h) => ({ n: seqOf(h.id), ty: h.ty, msg: h.msg, diamonds: h.diamonds || 0 })) });
  if (r.ok) (d as any).sentSeq = d.seq || 0; return r.ok;
}
/** Sunucudaki yedek yerelden yeniyse (yeni cihaz / yeniden kurulum) envanteri ve geçmişi geri yükler. */
export async function restoreBackup(): Promise<boolean> {
  const { api, getSess } = await on(); if (!getSess()) return false; const r = await api('GET', '/api/disc/backup'); if (!r.ok) return false; const { useStore } = await import('./store'); const b = r.data; let did = false;
  useStore.getState().mutate((x: Save) => { const d = disc(x); if ((b.seq || 0) > (d.seq || 0)) { d.inv = { ...d.inv, ...b.inv }; d.hist = b.hist; d.appealsUsed = b.appealsUsed; d.seq = b.seq; (d as any).sentSeq = b.seq; did = true; } }); return did;
}

/** Mağaza ağ katmanı: oturum varsa fiyat/stok SUNUCUDA doğrulanır; sunucu reddederse yerel işlem YAPILMAZ. Oturum/ağ yoksa yerel kural (çevrimdışı) geçerlidir. */
export async function shopTx(kind: 'buy' | 'use' | 'pack', product: S.ProductId, doLocal: (tx: string) => R, price?: number, qty = 1): Promise<R> {
  const tx = newTx(); let srv: any = null; let ask: number | null = null;
  try { const { api, getSess } = await on(); if (getSess()) { if (kind !== 'buy') await pushBackup().catch(() => false); const path = kind === 'pack' ? '/api/shop/pack' : kind === 'buy' ? '/api/shop/buy' : '/api/shop/use'; srv = await api('POST', path, kind === 'pack' ? { tx } : kind === 'buy' ? { tx, product, price, ...(qty > 1 ? { qty } : {}) } : { tx, product }); if (!srv.ok && kind === 'buy' && srv.data?.error === 'insufficient') { await (await import('./adminSync')).syncNow(); srv = await api('POST', path, { tx, product, price, ...(qty > 1 ? { qty } : {}) }); } /* yeni kazanılan elmas henüz eşitlenmemiş olabilir */ if (!srv.ok && srv.data?.error === 'price_mismatch' && Number.isInteger(srv.data.price)) ask = srv.data.price; else if (!srv.ok && srv.status && srv.status < 500 && srv.status !== 401) return { ok: false, err: srv.data?.error === 'insufficient' ? 'common.insufficient' : (srv.data && srv.data.error) || 'server_rejected' }; if (!srv.ok) srv = null; } } catch { srv = null; }
  if (ask !== null) { /* fiyat değişmiş: sunucudaki geçerli fiyat gösterilir, onaysız hiçbir ücret alınmaz */ const np = ask; const { useStore } = await import('./store'); useStore.getState().mutate((x: Save) => { const d = disc(x); const c: any = d.cfg ?? { adsEnabled: true }; d.cfg = { ...c, prices: { ...(c.prices || {}), [product]: np } } as any; }); const { askConfirm } = await import('../ui/confirmBox'); const { getLang } = await import('../i18n'); const tr = getLang() === 'tr'; const q = await askConfirm(tr ? `Bilgiler güncellendi. Güncel fiyat: ${(np * qty).toLocaleString('tr-TR')} Elmas. Satın almak istiyor musun?` : `Details updated. Current price: ${np * qty} Diamonds. Do you want to buy?`); return q ? shopTx(kind, product, doLocal, np, qty) : { ok: false, err: 'price_declined' }; }
  const r = doLocal(tx);
  if (!srv && r.ok && kind === 'buy' && !(r.info && r.info.replay)) { const { useStore } = await import('./store'); useStore.getState().mutate((x: Save) => { const l: any[] = (((disc(x) as any).offlineBuys) ||= []); for (let i = 0; i < Math.max(1, qty); i++) { const t2 = i === 0 ? tx : `${tx}:${i}`; if (!l.some((o) => o.tx === t2)) l.push({ tx: t2, product, price }); } }); } // çevrimdışı alım: bağlanınca ID'siyle sunucuya işlenir
  if (srv && kind === 'use') { try { const { api } = await on(); await api('POST', r.ok ? '/api/shop/use/confirm' : '/api/shop/use/cancel', { tx, meta: r.ok ? { target: r.info?.name, before: r.info?.before, after: r.info?.after, effect: product } : undefined }); } catch { /* sunucu bekleyen kaydı sonra düzeltilir */ } }
  return r;
}

/** Sunucu envanteri GERÇEK kaynaktır: cihaz değişince/giriş yapınca önce çevrimdışı alımlar işlenir, sonra yerel envanter sunucununkiyle değiştirilir. */
export async function syncInventory(): Promise<boolean> {
  const { api, getSess } = await on(); if (!getSess()) return false; const { useStore } = await import('./store'); const sv0 = useStore.getState().save as Save | null; if (!sv0) return false;
  const pend: any[] = [...(((disc(sv0) as any).offlineBuys) || [])]; if (pend.length) { const r = await api('POST', '/api/shop/offline', { list: pend.slice(0, 40) }); if (r.ok) useStore.getState().mutate((x: Save) => { (disc(x) as any).offlineBuys = ((disc(x) as any).offlineBuys || []).filter((o: any) => !pend.slice(0, 40).some((p) => p.tx === o.tx)); }); }
  const m = await api('GET', '/api/shop/me'); if (!m.ok) return false; useStore.getState().mutate((x: Save) => { const d = disc(x); const left: any[] = (d as any).offlineBuys || []; const inv = { ...d.inv }; for (const k of Object.keys(inv)) (inv as any)[k] = ((m.data.inv || {})[k] || 0) + left.filter((o) => o.product === k).length; d.inv = inv as any; }); return true;
}
/** Kalıcı sayfalı işlem geçmişi (sunucu). Çevrimdışıysa yerel (son 80) kayıt gösterilir. */
export async function loadHistory(before?: number): Promise<{ items: any[]; next: number | null; total: number; local: boolean }> {
  try { const { api, getSess } = await on(); if (getSess()) { const r = await api('GET', `/api/shop/history?limit=30${before ? `&before=${before}` : ''}`); if (r.ok) return { ...r.data, local: false }; } } catch { /* yerel */ }
  const { useStore } = await import('./store'); const h = disc(useStore.getState().save as Save).hist; return { items: h.map((x, i) => ({ n: h.length - i, t: x.t, ty: x.ty, product: x.msg, target: x.name, before: x.p?.before, after: x.p?.after, verified: false })), next: null, total: h.length, local: true };
}

/** Resmi maç takvimi (lig + kupa, oynanmamış): oyun günü sırasıyla. Sakatlık/ceza maç bazlı düştüğünden dönüş tarihi buradan okunur. */
export async function upcomingOfficialDays(s: Save): Promise<number[]> {
  const { cupsOf } = await import('./cups'); const { MY_ID } = await import('./state'); const days = s.fixtures.filter((f) => !f.played && (f.home === MY_ID || f.away === MY_ID)).map((f) => S.matchDay(f.round));
  for (const ed of cupsOf(s).eds) for (const f of ed.fixtures) if (!f.played && (f.home === MY_ID || f.away === MY_ID)) days.push(f.day);
  return days.filter((d) => d >= 0).sort((x, y) => x - y);
}
/** Dönüş günü: oyuncu, kalan `left` resmi maçı kaçırır; ilk uygun maç = (left+1). maç. Takvimde yoksa null (sezon sonrası). */
export const returnDayFrom = (days: number[], left: number): number | null => (left >= 0 && days[left] !== undefined ? days[left] : null);
