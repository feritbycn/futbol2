// Kalıcı bildirim günlüğü (kayıtla birlikte saklanır): her kayıt benzersiz kimlik + gerçek oluşturulma zamanı taşır.
// "Okundu" (read) ile "işlem bekliyor" (pend) AYRIDIR: okunan kayıt silinmez, bekleyen işlem uyarısı sonuçlanana kadar kalır.
import type { Save } from './state';
import * as G from './state';
import { newsCatOf } from '@fi/shared';
import { t } from '../i18n';

export type NCat = 'match' | 'transfer' | 'team' | 'training' | 'finance' | 'clan' | 'system';
export const NCATS: NCat[] = ['match', 'transfer', 'team', 'training', 'finance', 'clan', 'system'];
export interface NEntry { id: string; at: number; cat: NCat; icon: string; tone?: 'pos' | 'neg' | 'neu'; key?: string; p?: Record<string, string | number>; title?: string; body?: string; go?: string; params?: Record<string, any>; read?: 1; arch?: 1; pend?: 1 }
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
    const id = `d:${d.sig}`; live.add(id); const act = ACTION.has(d.key);
    const ex = L.find((x) => x.id === id);
    if (!ex) { addEntry(s, { id, cat: catOfDerived(d), icon: d.icon, key: d.key, p: d.p, go: d.go, params: d.params, ...(act ? { pend: 1 as const } : {}), ...(first || (d as any).seen ? { read: 1 as const } : {}) }, now); }
    else if (act) ex.pend = 1;
  }
  for (const x of L) if (x.id.startsWith('d:') && !live.has(x.id)) { delete x.pend; x.read = 1; } // durum çözüldü / değişti → geçmişte kalır, sayıdan düşer
  const e = (s as any).eco; if (e?.news) for (const n of e.news.slice(0, 80)) { const id = `n:${n.id}`; if (L.some((x) => x.id === id)) continue; addEntry(s, { id, cat: catOfNews(n), icon: n.icon, tone: n.tone, key: n.key, p: n.p, go: n.go, ...(n.read || first ? { read: 1 as const } : {}) }, now); }
  for (const h of (s.history || []).slice(0, 12)) {
    const id = `m:${h.season}:${h.round}`; if (L.some((x) => x.id === id)) continue; const opp = G.clubDef(s, h.opp)?.name || h.opp; const me = s.club?.name || '';
    const sc = h.home ? `${me} ${h.gf}–${h.ga} ${opp}` : `${opp} ${h.ga}–${h.gf} ${me}`;
    addEntry(s, { id, cat: 'match', icon: h.gf > h.ga ? 'trophy' : 'ball', tone: h.gf > h.ga ? 'pos' : h.gf < h.ga ? 'neg' : 'neu', title: t('notif.matchDone'), body: sc, go: 'matches', ...(first ? { read: 1 as const } : {}) }, now);
  }
}
/** Oyun içi kategori tercihi: kapalı kategoriler sayıdan ve listeden çıkar (kayıtlar silinmez; telefon bildirimi tercihlerinden AYRI). */
export const catOff = (s: Save): Partial<Record<NCat, boolean>> => ((s.settings as any).nOff ||= {});
export const visible = (s: Save) => { const off = (s.settings as any)?.nOff || {}; return log(s).filter((x) => !x.arch && !off[x.cat]); };
export function unreadByCat(s: Save): Record<NCat | 'all', number> {
  const o: any = { all: 0 }; for (const c of NCATS) o[c] = 0; for (const x of visible(s)) if (!x.read) { o[x.cat]++; o.all++; } return o;
}
export const unreadTotal = (s: Save) => unreadByCat(s).all;
/** Yalnız verilen (ekranda yüklenmiş) kayıtları okundu yapar; yüklenmeyenler dokunulmaz. */
export function markRead(s: Save, ids: string[]): number { const set = new Set(ids); let c = 0; for (const x of log(s)) if (set.has(x.id) && !x.read) { x.read = 1; c++; } return c; }
export function markAll(s: Save, cat?: NCat) { let c = 0; for (const x of log(s)) if (!x.read && !x.arch && (!cat || x.cat === cat)) { x.read = 1; c++; } return c; }
/** Okunmuş ve işlem beklemeyen kayıtları temizler (arşivler); bekleyen işlem kayıtları korunur. */
export function clearRead(s: Save): number { let c = 0; for (const x of log(s)) if (x.read && !x.pend && !x.arch && !x.id.startsWith('ann:')) { x.arch = 1; c++; } return c; }
export function archive(s: Save, id: string): boolean { const x = log(s).find((y) => y.id === id); if (!x || x.pend || x.id.startsWith('ann:')) return false; x.arch = 1; x.read = 1; return true; }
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
  for (const x of [...a, ...b]) { const o = m.get(x.id); if (!o) { m.set(x.id, { ...x }); continue; } if (x.read || o.read) o.read = 1; if (x.arch || o.arch) o.arch = 1; if (!(x.pend && o.pend)) delete o.pend; o.at = Math.min(o.at, x.at); }
  return [...m.values()].sort((p, q) => q.at - p.at).slice(0, NLOG_MAX + 100);
}
/** Bulut kaydı yerel kayda alınırken yerel bildirim durumu kaybolmasın (okunmuşlar tekrar yeni görünmesin). */
export function mergeSaveJson(remoteJson: string, localJson: string): string {
  try { const r = JSON.parse(remoteJson), l = JSON.parse(localJson); if (!r || !l || (!r.nlog && !l.nlog)) return remoteJson; r.nlog = mergeNlog(r.nlog, l.nlog); r.nlogInit = 1; return JSON.stringify(r); } catch { return remoteJson; }
}

// ---- "Sen yokken" özeti: yalnız gerçek günlük kayıtlarından ----
export interface Digest { mins: number; matches: number; wins: number; draws: number; losses: number; trainings: number; genUps: number; rests: number; offers: number; healed: number; finance: number; total: number }
export const touchSeen = (s: Save, now = Date.now()) => { (s as any).lastSeen = now; };
export function awayDigest(s: Save, since: number, now = Date.now()): Digest {
  const d: Digest = { mins: Math.round((now - since) / 60000), matches: 0, wins: 0, draws: 0, losses: 0, trainings: 0, genUps: 0, rests: 0, offers: 0, healed: 0, finance: 0, total: 0 };
  for (const x of log(s)) { if (x.at <= since || x.id.startsWith('away:')) continue;
    if (x.id.startsWith('m:')) { d.matches++; if (x.tone === 'pos') d.wins++; else if (x.tone === 'neg') d.losses++; else d.draws++; }
    else if (x.id.startsWith('gen:')) d.genUps++; else if (x.id.startsWith('tr:')) { if (x.icon === 'heart') d.rests++; else d.trainings++; }
    else if (x.key === 'notif.offers') d.offers++; else if (/healed|disc\.ended/.test(x.key || '')) d.healed++; else if (x.cat === 'finance') d.finance++; }
  d.total = d.matches + d.trainings + d.genUps + d.rests + d.offers + d.healed + d.finance; return d;
}
export function digestLines(d: Digest, tr = true): string[] {
  const o: string[] = []; const T = (a: string, b: string) => (tr ? a : b);
  if (d.matches) o.push(T(`${d.matches} maç oynandı${d.matches ? ` (${[d.wins && `${d.wins} galibiyet`, d.draws && `${d.draws} beraberlik`, d.losses && `${d.losses} mağlubiyet`].filter(Boolean).join(', ')})` : ''}.`, `${d.matches} match(es) played (${[d.wins && `${d.wins} W`, d.draws && `${d.draws} D`, d.losses && `${d.losses} L`].filter(Boolean).join(', ')}).`));
  if (d.trainings) o.push(T(`${d.trainings} antrenman tamamlandı.`, `${d.trainings} training session(s) completed.`)); if (d.genUps) o.push(T(`${d.genUps} futbolcu GEN kazandı.`, `${d.genUps} player(s) gained OVR.`));
  if (d.rests) o.push(T(`${d.rests} futbolcu dinlenip toparlandı.`, `${d.rests} player(s) rested and recovered.`)); if (d.healed) o.push(T(`${d.healed} futbolcu iyileşti / cezası bitti.`, `${d.healed} player(s) recovered/served ban.`));
  if (d.offers) o.push(T(`${d.offers} yeni transfer teklifi.`, `${d.offers} new transfer offer(s).`)); if (d.finance) o.push(T(`${d.finance} finansal gelişme.`, `${d.finance} financial update(s).`)); return o;
}
/** Özeti bir kez üretir (aynı "yokluk" için tekrar göstermez) ve Bildirim Merkezi'ne kalıcı kayıt olarak ekler. */
export function takeAwayDigest(s: Save, now = Date.now(), minMs = 5 * 60_000): { d: Digest; lines: string[] } | null {
  const since = (s as any).lastSeen as number | undefined; if (!since || now - since < minMs || (s as any).awayShown === since) return null;
  const d = awayDigest(s, since, now); (s as any).awayShown = since; if (!d.total) return null; const tr = s.lang !== 'en'; const lines = digestLines(d, tr);
  addEntry(s, { id: `away:${since}`, cat: 'system', icon: 'clock', title: tr ? 'SEN YOKKEN KULÜBÜNDE' : 'WHILE YOU WERE AWAY', body: lines.join(' '), read: 1 }, now); return { d, lines };
}
