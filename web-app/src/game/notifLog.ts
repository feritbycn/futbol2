// Kalıcı bildirim günlüğü (kayıtla birlikte saklanır): her kayıt benzersiz kimlik + gerçek oluşturulma zamanı taşır.
// "Okundu" (read) ile "işlem bekliyor" (pend) AYRIDIR: okunan kayıt silinmez, bekleyen işlem uyarısı sonuçlanana kadar kalır.
import type { Save } from './state';
import * as G from './state';
import { newsCatOf } from '@fi/shared';
import { t } from '../i18n';
import * as AR from './awayReport';

export type NCat = 'match' | 'transfer' | 'team' | 'training' | 'finance' | 'clan' | 'system';
export const NCATS: NCat[] = ['match', 'transfer', 'team', 'training', 'finance', 'clan', 'system'];
export interface NEntry { id: string; at: number; cat: NCat; icon: string; tone?: 'pos' | 'neg' | 'neu'; key?: string; p?: Record<string, string | number>; title?: string; body?: string; go?: string; params?: Record<string, any>; read?: 1; arch?: 1; pend?: 1; /** Aynı olaya ait ana kaydın kimliği (yalnız gösterimde birleşir; kayıt silinmez) */ grp?: string; /** Sunucu olay anahtarı */ k?: string }
export const NLOG_MAX = 400;
/** Yönetim panelinden gelen saklama süresi (gün). */
export const NC = { retentionDays: 30 };
export async function syncNotifCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/notif/config'); if (r.ok && r.data?.cfg?.retentionDays) NC.retentionDays = Math.max(1, Math.min(365, Number(r.data.cfg.retentionDays) || 30)); } catch { /* çevrimdışı: varsayılan */ } }
/** Süresi dolan OKUNMUŞ veya arşivlenmiş ve İŞLEM BEKLEMEYEN kayıtlar silinir; okunmamış/bekleyen kayıtlar korunur. */
export function prune(s: Save, now = Date.now(), days = NC.retentionDays): number { const L = ((s as any).nlog || []) as NEntry[]; const cut = now - days * 86_400_000; const keep = L.filter((x) => !(x.at < cut && !x.pend && (x.read || x.arch) && !(x.id.startsWith('ann:') && !x.arch))); const n = L.length - keep.length; if (n) { L.length = 0; L.push(...keep); } return n; }
const ACTION = new Set(['notif.offers', 'notif.wageReq', 'notif.contractWarn', 'notif.suspended', 'notif.injured', 'notif.starReady', 'notif.pressOpen', 'notif.cupDue', 'notif.away', 'notif.seasonEnd']);
const log = (s: Save): NEntry[] => ((s as any).nlog ||= []) as NEntry[];

/** Kategoriyi simge/anahtardan çıkarır (uydurma sayı yok; yalnız sınıflandırma). */
export function catOfDerived(n: { icon: string; key: string }): NCat {
  if (/offers|transfer/.test(n.key) || n.icon === 'swap') return 'transfer';
  if (/match|autoNext|autoLast|cup|seasonEnd/.test(n.key) || n.icon === 'ball' || n.icon === 'trophy') return 'match';
  if (/train|dev|starReady/.test(n.key)) return 'training';
  if (/wage|contract|bank|sponsor|income|loan/.test(n.key) || n.icon === 'coin' || n.icon === 'handshake') return 'finance';
  if (/clan/.test(n.key)) return 'clan';
  if (/news|away|press/.test(n.key) || n.icon === 'bell' || n.icon === 'clock' || n.icon === 'press') return 'system';
  return 'team';
}
function catOfNews(n: { key: string; icon: string; cat?: any }): NCat {
  const c = newsCatOf(n as any);
  if (c === 'transfer') return 'transfer'; if (c === 'cups' || c === 'league') return 'match'; if (c === 'clan') return 'clan';
  if (/bank|sponsor|loan|award|income|coin|stadium|ticket|salary/i.test(n.key) || n.icon === 'coin') return 'finance';
  if (/disc|injur|heal|health/i.test(n.key)) return 'team'; return 'system';
}

export function addEntry(s: Save, e: Omit<NEntry, 'at'> & { at?: number }, now = Date.now()): boolean {
  const L = log(s); if (L.some((x) => x.id === e.id)) return false; L.unshift({ ...e, at: e.at ?? now } as NEntry);
  if (L.length > NLOG_MAX) { const keep = L.filter((x, i) => i < NLOG_MAX || x.pend); L.length = 0; L.push(...keep); } return true;
}
/** Oyun durumundan türeyen bildirimleri, haberleri ve maç sonuçlarını kalıcı günlüğe yansıtır (idempotent). İlk görüldüğü an gerçek zaman olur. */
export function sync(s: Save, now = Date.now()): void {
  prune(s, now); const L = log(s); const first = !(s as any).nlogInit; (s as any).nlogInit = 1;
  const derived = G.notifications(s); const live = new Set<string>();
  for (const d of derived) {
    const id = `d:${d.sig}`; live.add(id); const act = ACTION.has(d.key) && !d.info;
    const ex = L.find((x) => x.id === id);
    if (!ex) { addEntry(s, { id, cat: catOfDerived(d), icon: d.icon, key: d.key, p: d.p, go: d.go, params: d.params, ...(act ? { pend: 1 as const } : {}), ...(first || (d as any).seen ? { read: 1 as const } : {}) }, now); }
    else { ex.go = d.go; ex.params = d.params; if (act) ex.pend = 1; else delete ex.pend; } // önceden kaydedilmiş bildirim de güncel hedefe gider
  }
  for (const x of L) if (x.id.startsWith('d:') && !live.has(x.id)) { delete x.pend; x.read = 1; } // durum çözüldü / değişti → geçmişte kalır, sayıdan düşer
  const e = (s as any).eco; if (e?.news) for (const n of e.news.slice(0, 80)) { const id = `n:${n.id}`; if (L.some((x) => x.id === id)) continue; addEntry(s, { id, cat: catOfNews(n), icon: n.icon, tone: n.tone, key: n.key, p: n.p, go: n.go, ...(n.read || first ? { read: 1 as const } : {}) }, now); }
  for (const h of (s.history || []).slice(0, 12)) {
    const id = `m:${h.season}:${h.round}`; if (L.some((x) => x.id === id)) continue; const opp = G.clubDef(s, h.opp)?.name || h.opp; const me = s.club?.name || '';
    const sc = h.home ? `${me} ${h.gf}–${h.ga} ${opp}` : `${opp} ${h.ga}–${h.gf} ${me}`;
    addEntry(s, { id, cat: 'match', icon: h.gf > h.ga ? 'trophy' : 'ball', tone: h.gf > h.ga ? 'pos' : h.gf < h.ga ? 'neg' : 'neu', title: t('notif.matchDone'), body: sc, go: 'matches', ...(first ? { read: 1 as const } : {}) }, now);
  }
  link(s);
}

// ---- V4.3.216: aynı olayın kayıtları tek satırda toplanır. Bağ yalnız KESİN eşleşmede kurulur (aynı sezon+hafta, aynı fikstür, aynı iş kimliği ya da aynı futbolcu+aynı an); işlem bekleyen kayıt asla başka kayda katılmaz.
const MATCH_NEWS = new Set(['news.bigWin', 'news.heavyLoss', 'news.winStreak', 'news.lossStreak', 'news.derbyWin', 'news.derbyLoss', 'news.derbyDraw', 'news.hatTrick', 'news.sellout', 'news.emptyStands']);
const NEAR = 15 * 60_000;
const SAME: Record<string, (x: NEntry) => boolean> = { injury: (x) => x.key === 'news.injuryNew', suspension: (x) => x.key === 'news.redCard', injuryHealed: (x) => x.id.startsWith('inj:') || x.key === 'news.returnedInj' || x.key === 'news.disc.healed' };
export function link(s: Save): void {
  const L = log(s); const ids = new Map(L.map((x) => [x.id, x])); let news: Map<string, { season: number; round: number }> | undefined; const me = (s.history || []).slice(0, 40);
  const set = (x: NEntry, lead: NEntry | undefined) => { if (lead && lead !== x && !lead.grp && !x.pend) x.grp = lead.id; };
  for (const x of L) { if (x.grp || x.pend || x.arch) continue;
    if (x.id.startsWith('n:')) {
      if (MATCH_NEWS.has(x.key || '')) { news ||= new Map(((s as any).eco?.news || []).map((n: any) => [`n:${n.id}`, n])); const n = news.get(x.id); if (n) set(x, ids.get(`m:${n.season}:${n.round}`)); }
      else if (x.key === 'news.returnedInj' || x.key === 'news.disc.healed') { const nm = who(x); if (nm) set(x, L.find((y) => y.id.startsWith('inj:') && who(y) === nm && Math.abs(y.at - x.at) < NEAR)); }
    } else if (x.key === 'notif.autoLast') { const h = me.find((h) => `${h.gf}-${h.ga}` === x.p?.sc && G.clubDef(s, h.opp)?.name === x.p?.opp && Math.abs((ids.get(`m:${h.season}:${h.round}`)?.at ?? 0) - x.at) < NEAR); if (h) set(x, ids.get(`m:${h.season}:${h.round}`)); }
    else if (x.key === 'notif.match') { const m = ids.get(`mt:s${s.season}:${x.id.slice(8)}`); if (m && m.at >= x.at && m.at - x.at < 2 * 86_400_000) set(x, m); }
    else if (x.k?.startsWith('ev:')) { const [, kind, ...r] = x.k.split(':'); const rest = r.join(':');
      if (kind === 'matchResult' && r[0] === 'm') { const f = s.fixtures?.find((q) => q.id === r.slice(1).join(':')); const m = f && ids.get(`m:${s.season}:${f.round}`); if (m && Math.abs(m.at - x.at) < 86_400_000) set(x, m); }
      else if (kind === 'trainDone' || kind === 'genUp') set(x, ids.get(rest));
      else if (SAME[kind]) { const nm = String(x.params?.name || ''); if (nm) set(x, L.find((y) => y !== x && !y.grp && SAME[kind](y) && who(y) === nm && Math.abs(y.at - x.at) < NEAR)); } }
  }
}
export interface NGroup { e: NEntry; sub: NEntry[]; unread: boolean }
/** Listedeki kayıtları olaya göre toplar; ana kayıt listede yoksa (kapalı kategori, arşiv) kayıt tek başına kalır. */
export function groupsOf(list: NEntry[]): NGroup[] {
  const lead = new Map<string, NGroup>(); const out: NGroup[] = []; for (const e of list) if (!e.grp) { const g = { e, sub: [], unread: !e.read } as NGroup; lead.set(e.id, g); }
  for (const e of list) { const g = e.grp ? lead.get(e.grp) : lead.get(e.id); if (!g) out.push({ e, sub: [], unread: !e.read }); else if (e.grp) { g.sub.push(e); if (!e.read) g.unread = true; } else out.push(g); } return out;
}
const family = (s: Save, ids: string[]) => { const S = new Set(ids); for (const x of log(s)) if (x.grp && S.has(x.grp)) S.add(x.id); return S; };

// ---- sunucu gelen kutusu → günlük
const SRV_CAT: Record<string, NCat> = { match: 'match', tournament: 'match', transfer: 'transfer', health: 'team', develop: 'training', sponsor: 'finance', message: 'clan', clan: 'clan', system: 'system' };
const T_POS = new Set(['champion', 'prize', 'discEnded', 'injuryHealed', 'jobDone', 'trainDone', 'genUp', 'stadiumLevel', 'clanAppOk', 'clanInviteJoin', 'awRenewOk', 'wkReward', 'modReward', 'modAccepted', 'cvoteWin', 'fbReward', 'gift', 'simClanOk', 'clanCdEnd', 'clanMatchDone']);
const T_NEG = new Set(['injury', 'suspension', 'clanAppNo', 'awRenewLow', 'hireFunds', 'sanction', 'simClanNo', 'modRejected']);
/** Sonuçlanana kadar silinmemesi gereken sunucu kaydı: alınmamış ödül ve yanıt bekleyen gelen transfer teklifi. */
const needsAct = (k = '') => /^wkr:|^modrew:|^td:.+:(open|countered)$/.test(k);
export function missingInbox(s: Save, inbox: any[]): any[] { const have = new Map(log(s).map((x) => [x.id, x])); return inbox.filter((n) => { const x = have.get(`srv:${n.id}`); return !x || (!x.k && n.key) || (n.read && !x.read); }); }
export function importInbox(s: Save, inbox: any[]): void {
  const have = new Map(log(s).map((x) => [x.id, x]));
  for (const n of [...inbox].reverse()) { const id = `srv:${n.id}`; const x = have.get(id); if (x) { if (!x.k && n.key) { x.k = String(n.key); x.tone ||= T_POS.has(n.tpl) ? 'pos' : T_NEG.has(n.tpl) ? 'neg' : undefined; if (needsAct(x.k)) { x.pend = 1; delete x.arch; } } if (n.read) x.read = 1; continue; }
    addEntry(s, { id, at: n.at || Date.now(), cat: SRV_CAT[n.cat] || 'system', icon: /^(wkReward|prize|champion|draw)$/.test(n.tpl) ? 'trophy' : 'bell', title: n.title, body: n.body, go: n.go, params: n.params, k: n.key ? String(n.key) : undefined, ...(T_POS.has(n.tpl) ? { tone: 'pos' as const } : T_NEG.has(n.tpl) ? { tone: 'neg' as const } : {}), ...(needsAct(n.key) ? { pend: 1 as const } : {}), ...(n.read ? { read: 1 as const } : {}) }); }
  link(s);
}
/** İşlem bekleyen sunucu kayıtları gerçek durumla karşılaştırılır: ödül alındıysa / teklif sonuçlandıysa bekleme kalkar. Verilmeyen (ulaşılamayan) kaynak hiçbir kaydı değiştirmez. */
export function settleSrv(s: Save, o: { rewards?: any[]; deals?: any[] }, dry = false): number {
  let c = 0; for (const x of log(s)) { if (!x.pend || !x.k) continue; let on: boolean | undefined;
    if (o.rewards && x.k.startsWith('wkr:')) on = o.rewards.some((r) => `wkr:${r.id}` === x.k && r.state === 'granted'); else if (o.rewards && x.k.startsWith('modrew:')) on = o.rewards.some((r) => r.kind === 'mod' && `modrew:${r.wk}` === x.k && r.state === 'granted');
    else if (o.deals && x.k.startsWith('td:')) on = o.deals.some((d) => `td:${d.id}:${d.status}` === x.k);
    if (on === false) { c++; if (!dry) { delete x.pend; x.read = 1; } } } return c;
}
/** Tek bir sunucu işleminin sonuçlandığı kesin biliniyorsa (ör. ödül az önce alındı). */
export const resolveSrv = (s: Save, k: string) => { for (const x of log(s)) if (x.k === k && x.pend) { delete x.pend; x.read = 1; } };
export const srvPending = (s: Save) => log(s).some((x) => x.pend && x.k);
/** Oyun içi kategori tercihi: kapalı kategoriler sayıdan ve listeden çıkar (kayıtlar silinmez; telefon bildirimi tercihlerinden AYRI). */
export const catOff = (s: Save): Partial<Record<NCat, boolean>> => ((s.settings as any).nOff ||= {});
export const visible = (s: Save) => { const off = (s.settings as any)?.nOff || {}; return log(s).filter((x) => !x.arch && !off[x.cat]); };
/** Kapalı kategorinin kısa uyarısı da gösterilmez. */
export const catOn = (s: Save | null | undefined, c: NCat) => !(s?.settings as any)?.nOff?.[c];
export function unreadByCat(s: Save): Record<NCat | 'all', number> {
  const o: any = { all: 0 }; for (const c of NCATS) o[c] = 0; for (const g of groupsOf(visible(s))) if (g.unread) { o[g.e.cat]++; o.all++; } return o;
}
export const unreadTotal = (s: Save) => unreadByCat(s).all;
/** Verilen kayıtları (ve aynı olaya bağlı olanları) okundu yapar; diğerlerine dokunulmaz. */
export function markRead(s: Save, ids: string[]): number { const set = family(s, ids); let c = 0; for (const x of log(s)) if (set.has(x.id) && !x.read) { x.read = 1; c++; } return c; }
export function markAll(s: Save, cat?: NCat) { const set = cat ? family(s, log(s).filter((x) => x.cat === cat && !x.grp).map((x) => x.id)) : null; let c = 0; for (const x of log(s)) if (!x.read && !x.arch && (!cat || x.cat === cat || set!.has(x.id))) { x.read = 1; c++; } return c; }
/** Okunmuş ve işlem beklemeyen kayıtları temizler (arşivler); bekleyen işlem ve okunmamış ayrıntısı olan olaylar korunur. Dönen: temizlenen satır sayısı. */
export function clearRead(s: Save, cat?: NCat): number { let c = 0; for (const g of groupsOf(log(s).filter((x) => !x.arch))) { if (g.unread || g.e.pend || g.e.id.startsWith('ann:') || (cat && g.e.cat !== cat)) continue; for (const x of [g.e, ...g.sub]) x.arch = 1; c++; } return c; }
export function archive(s: Save, id: string): boolean { const x = log(s).find((y) => y.id === id); if (!x || x.pend || x.id.startsWith('ann:')) return false; for (const y of log(s)) if (y === x || y.grp === id) { y.arch = 1; y.read = 1; } return true; }
export function pending(s: Save) { return log(s).filter((x) => x.pend && !x.arch); }
export function title(e: NEntry): string { return e.title || (e.key ? t(e.key, e.p) : ''); }
export function ago(at: number, now = Date.now(), tr = true): string {
  const m = Math.floor((now - at) / 60000); if (m < 1) return tr ? 'Şimdi' : 'Now'; if (m < 60) return tr ? `${m} dk önce` : `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return tr ? `${h} saat önce` : `${h}h ago`;
  const d = new Date(at), n = new Date(now); const y = new Date(now - 86400000); if (d.toDateString() === y.toDateString()) return tr ? 'Dün' : 'Yesterday'; void n;
  return d.toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long' });
}
export function dayGroup(at: number, now = Date.now()): 'today' | 'yesterday' | 'older' { const d = new Date(at).toDateString(); if (d === new Date(now).toDateString()) return 'today'; if (d === new Date(now - 86400000).toDateString()) return 'yesterday'; return 'older'; }

// ---- cihazlar arası birleştirme: kimliğe göre birleşim; okundu/arşiv "herhangi bir cihazda" ise okundu/arşiv ----
export function mergeNlog(a: NEntry[] = [], b: NEntry[] = []): NEntry[] {
  const m = new Map<string, NEntry>();
  for (const x of [...a, ...b]) { const o = m.get(x.id); if (!o) { m.set(x.id, { ...x }); continue; } if (x.read || o.read) o.read = 1; if (x.arch || o.arch) o.arch = 1; if (!(x.pend && o.pend)) delete o.pend; if (!o.grp && x.grp) o.grp = x.grp; if (!o.k && x.k) o.k = x.k; o.at = Math.min(o.at, x.at); }
  return [...m.values()].sort((p, q) => q.at - p.at).filter((x, i) => i < NLOG_MAX + 100 || x.pend);
}
/** Bulut kaydı yerel kayda alınırken yerel bildirim durumu kaybolmasın (okunmuşlar tekrar yeni görünmesin). */
export function mergeSaveJson(remoteJson: string, localJson: string): string {
  try { const r = JSON.parse(remoteJson), l = JSON.parse(localJson); if (!r || !l || (!r.nlog && !l.nlog)) return remoteJson; r.nlog = mergeNlog(r.nlog, l.nlog); r.nlogInit = 1; return JSON.stringify(r); } catch { return remoteJson; }
}

// ---- "Sen yokken" özeti: yalnız gerçek kayıtlardan (bildirim günlüğü, kasa defteri, paket envanteri; klan savaşları sunucudan). Hiçbir işlem/ödül üretmez.
export interface WarSum { n: number; w: number; d: number; l: number; names?: string[] }
export type DTone = 'pos' | 'neg' | 'gold' | 'info';
export interface DRow { k: string; icon: string; tone: DTone; label: string; val: string; sub?: string; go: string }
export interface Digest { mins: number; matches: number; wins: number; draws: number; losses: number; trainings: number; genUps: number; rests: number; offers: number; healed: number; bansOver: number; injured: number; transfers: number; income: number; expense: number; rewards: number; gifts: number; packs: number; wars: WarSum; finance: number; total: number; names: Record<string, string[]> }
const nextLedger = (s: Save): number => Number((s as any).eco?.nextLedger) || 0;
/** Kullanıcı oyundayken nabız: bundan sonrası "yokken" sayılır. Kasa defterinin sırası da işaretlenir (defterde saat yok). */
export const touchSeen = (s: Save, now = Date.now()) => { (s as any).lastSeen = now; (s as any).seenLedger = nextLedger(s); AR.markSeen(s); };
const who = (x: NEntry): string => String(x.p?.name || (x.body || '').split(' · ')[0].replace(/ (yeniden oynayabilir|is available again)\.?$/, '') || '');
export function awayDigest(s: Save, since: number, now = Date.now(), wars?: WarSum, ledgerFrom?: number): Digest {
  const names: Record<string, string[]> = {}; const seen: Record<string, Set<string>> = {};
  const add = (k: string, n: string): boolean => { const S = (seen[k] ||= new Set()); if (n && S.has(n)) return false; if (n) { S.add(n); (names[k] ||= []).push(n); } return true; };
  const d: Digest = { mins: Math.round((now - since) / 60000), matches: 0, wins: 0, draws: 0, losses: 0, trainings: 0, genUps: 0, rests: 0, offers: 0, healed: 0, bansOver: 0, injured: 0, transfers: 0, income: 0, expense: 0, rewards: 0, gifts: 0, packs: 0, wars: wars || { n: 0, w: 0, d: 0, l: 0 }, finance: 0, total: 0, names };
  for (const x of log(s)) { if (x.at <= since || x.at > now || x.id.startsWith('away:')) continue; const k = x.key || '';
    if (x.id.startsWith('m:')) { d.matches++; if (x.tone === 'pos') d.wins++; else if (x.tone === 'neg') d.losses++; else d.draws++; }
    else if (x.id.startsWith('gen:')) d.genUps++; else if (x.id.startsWith('tr:')) { if (x.icon === 'heart') { d.rests++; add('rests', who(x)); } else { d.trainings++; add('trainings', who(x)); } }
    /* aynı futbolcunun iyileşmesi hem saat hem maç kaydından gelebilir: isimle tek sayılır */
    else if (x.id.startsWith('inj:') || k === 'news.disc.healed' || k === 'news.returnedInj') { if (add('healed', who(x))) d.healed++; }
    else if (k === 'news.disc.ended' || k === 'news.returnedBan') { if (add('bans', who(x))) d.bansOver++; }
    else if (x.id.startsWith('trinj:') || k === 'news.injuryNew') { if (add('injured', who(x))) d.injured++; }
    else if (k === 'news.transferIn' || k === 'news.transferOut') { d.transfers++; add('transfers', who(x)); }
    else if (x.id.startsWith('al:gift:')) d.gifts++; else if (x.cat === 'finance' && !x.id.startsWith('d:')) d.finance++; }
  for (const o of s.offers || []) { const e = log(s).find((x) => x.key === 'notif.offers' && x.at > since); if (!e) break; if (s.players.some((p) => p.id === o.playerId)) { d.offers++; add('offers', `${s.players.find((p) => p.id === o.playerId)!.name} · ${o.club}`); } }
  if (ledgerFrom != null) for (const l of ((s as any).eco?.ledger || []) as { id: number; cat: string; amt: number }[]) if (l.id >= ledgerFrom) { if (l.amt > 0) { if (l.cat === 'prizes') d.rewards += l.amt; else d.income += l.amt; } else d.expense -= l.amt; }
  for (const p of ((s as any).packs?.inv || []) as { boughtAt: number; source: string }[]) if (p.boughtAt > since && p.boughtAt <= now && p.source !== 'store') d.packs++;
  d.total = d.matches + d.trainings + d.genUps + d.rests + d.offers + d.healed + d.bansOver + d.injured + d.transfers + d.packs + d.gifts + d.wars.n + (d.income ? 1 : 0) + (d.expense ? 1 : 0) + (d.rewards ? 1 : 0) + (ledgerFrom == null ? d.finance : 0); return d;
}
/** Ekran satırları: yalnız gerçekleşenler (sıfır olan satır hiç üretilmez). */
export function digestRows(d: Digest, tr = true): DRow[] {
  const o: DRow[] = []; const T = (a: string, b: string) => (tr ? a : b); const m = (n: number) => Math.round(n).toLocaleString(tr ? 'tr-TR' : 'en-GB'); const nm = (k: string) => { const l = d.names[k] || []; return l.length ? l.slice(0, 3).join(', ') + (l.length > 3 ? ` +${l.length - 3}` : '') : undefined; };
  const wdl = (w: number, dr: number, l: number) => [w && T(`${w} galibiyet`, `${w} W`), dr && T(`${dr} beraberlik`, `${dr} D`), l && T(`${l} mağlubiyet`, `${l} L`)].filter(Boolean).join(', ');
  const R = (n: number, r: Omit<DRow, 'val'> & { val?: string }) => { if (n > 0) o.push({ ...r, val: r.val ?? String(n) }); };
  R(d.wars.n, { k: 'wars', icon: 'shield', tone: d.wars.w > d.wars.l ? 'pos' : d.wars.l > d.wars.w ? 'neg' : 'info', label: T('Tamamlanan klan savaşı', 'Clan wars finished'), sub: wdl(d.wars.w, d.wars.d, d.wars.l), go: 'wars' });
  R(d.matches, { k: 'matches', icon: 'ball', tone: d.wins > d.losses ? 'pos' : d.losses > d.wins ? 'neg' : 'info', label: T('Oynanan maç', 'Matches played'), sub: wdl(d.wins, d.draws, d.losses), go: 'matches' });
  R(d.offers, { k: 'offers', icon: 'swap', tone: 'info', label: T('Gelen transfer teklifi', 'Transfer offers received'), sub: nm('offers'), go: 'offers' });
  R(d.transfers, { k: 'transfers', icon: 'handshake', tone: 'info', label: T('Sonuçlanan transfer', 'Transfers completed'), sub: nm('transfers'), go: 'finance' });
  R(d.injured, { k: 'injured', icon: 'injury', tone: 'neg', label: T('Yeni sakatlık', 'New injuries'), sub: nm('injured'), go: 'health' });
  R(d.healed, { k: 'healed', icon: 'heart', tone: 'pos', label: T('İyileşen futbolcu', 'Players recovered'), sub: nm('healed'), go: 'health' });
  R(d.bansOver, { k: 'bans', icon: 'check', tone: 'pos', label: T('Cezası biten futbolcu', 'Suspensions served'), sub: nm('bans'), go: 'discipline' });
  R(d.trainings, { k: 'trainings', icon: 'dumbbell', tone: 'pos', label: T('Tamamlanan antrenman', 'Training completed'), sub: nm('trainings'), go: 'training' });
  R(d.genUps, { k: 'gen', icon: 'trend', tone: 'pos', label: T('GEN kazanan futbolcu', 'Players who gained OVR'), go: 'training' });
  R(d.rests, { k: 'rests', icon: 'battery', tone: 'pos', label: T('Dinlenip toparlanan futbolcu', 'Players rested'), sub: nm('rests'), go: 'fitness' });
  R(d.income, { k: 'income', icon: 'coin', tone: 'gold', label: T('Kulüp geliri', 'Club income'), val: `+${m(d.income)}`, go: 'finance' });
  R(d.expense, { k: 'expense', icon: 'wallet', tone: 'neg', label: T('Kulüp gideri', 'Club expenses'), val: `−${m(d.expense)}`, go: 'finance' });
  R(d.rewards, { k: 'rewards', icon: 'trophy', tone: 'gold', label: T('Kazanılan ödül', 'Prizes won'), val: `+${m(d.rewards)}`, go: 'finance' });
  R(d.gifts, { k: 'gifts', icon: 'medal', tone: 'gold', label: T('Hesabına gelen hediye', 'Gifts received'), go: 'notifications' });
  R(d.packs, { k: 'packs', icon: 'box', tone: 'gold', label: T('Kazanılan futbolcu paketi', 'Player packs won'), go: 'packs' });
  if (!d.income && !d.expense) R(d.finance, { k: 'fin', icon: 'coin', tone: 'info', label: T('Finansal gelişme', 'Financial updates'), go: 'finance' });
  return o;
}
export function digestLines(d: Digest, tr = true): string[] {
  return digestRows(d, tr).map((r) => (r.k === 'matches' ? (tr ? `${r.val} maç oynandı (${r.sub}).` : `${r.val} match(es) played (${r.sub}).`) : r.k === 'trainings' ? (tr ? `${r.val} antrenman tamamlandı.` : `${r.val} training session(s) completed.`) : `${r.label}: ${r.val}${r.k === 'wars' && r.sub ? ` (${r.sub})` : ''}.`));
}
export const awayGap = (s: Save | null | undefined, now = Date.now()) => { const l = (s as any)?.lastSeen as number | undefined; return l ? now - l : 0; };
export const AWAY_MIN = 5 * 60_000;
/** Özeti bir kez üretir (aynı "yokluk" için tekrar göstermez) ve Bildirim Merkezi › Sistem'e tarihli kayıt ekler.
 *  opts.seen: hesabın sunucudaki son özet anı — başka cihazda gösterilenler yeniden sayılmaz (saat bilgisi olmayan kasa satırları da bu durumda atlanır). */
export function takeAwayDigest(s: Save, now = Date.now(), minMs = AWAY_MIN, opts: { wars?: WarSum; seen?: number } = {}): { d: Digest; lines: string[]; rows: DRow[] } | null {
  const last = (s as any).lastSeen as number | undefined; if (!last || now - last < minMs || (s as any).awayShown === last) return null;
  const since = Math.max(last, opts.seen || 0); const other = since > last; const lf = (s as any).seenLedger as number | undefined;
  const d = awayDigest(s, since, now, opts.wars, other ? undefined : lf); if (other) d.finance = 0; { const n = AR.newMatches(s, { from: since, to: now, hk: other ? undefined : (s as any).seenHist }); if (n.length > d.matches) { d.total += n.length - d.matches; d.matches = n.length; d.wins = n.filter((m) => m.res === 'W').length; d.losses = n.filter((m) => m.res === 'L').length; d.draws = n.length - d.wins - d.losses; } } /* günlük bir seferde en çok 12 maç yazar; sayı maç geçmişinden */
  AR.addSpan(s, { from: since, to: now, lf: other ? undefined : lf, lt: nextLedger(s), hk: other ? undefined : (s as any).seenHist, ar: other ? undefined : (s as any).seenArc, wars: opts.wars }, d.total > 0); (s as any).awayShown = last; touchSeen(s, now); const tr = s.lang !== 'en'; const rows = digestRows(d, tr); if (!rows.length) return null; const lines = digestLines(d, tr);
  addEntry(s, { id: `away:${last}`, cat: 'system', icon: 'clock', title: tr ? 'SEN YOKKEN KULÜBÜNDE' : 'WHILE YOU WERE AWAY', body: lines.join(' '), read: 1 }, now); return { d, lines, rows };
}
