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
  const L = log(s); const first = !(s as any).nlogInit; (s as any).nlogInit = 1;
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
export const visible = (s: Save) => log(s).filter((x) => !x.arch);
export function unreadByCat(s: Save): Record<NCat | 'all', number> {
  const o: any = { all: 0 }; for (const c of NCATS) o[c] = 0; for (const x of visible(s)) if (!x.read) { o[x.cat]++; o.all++; } return o;
}
export const unreadTotal = (s: Save) => unreadByCat(s).all;
/** Yalnız verilen (ekranda yüklenmiş) kayıtları okundu yapar; yüklenmeyenler dokunulmaz. */
export function markRead(s: Save, ids: string[]): number { const set = new Set(ids); let c = 0; for (const x of log(s)) if (set.has(x.id) && !x.read) { x.read = 1; c++; } return c; }
export function markAll(s: Save, cat?: NCat) { let c = 0; for (const x of log(s)) if (!x.read && !x.arch && (!cat || x.cat === cat)) { x.read = 1; c++; } return c; }
/** Okunmuş ve işlem beklemeyen kayıtları temizler (arşivler); bekleyen işlem kayıtları korunur. */
export function clearRead(s: Save): number { let c = 0; for (const x of log(s)) if (x.read && !x.pend && !x.arch) { x.arch = 1; c++; } return c; }
export function archive(s: Save, id: string): boolean { const x = log(s).find((y) => y.id === id); if (!x || x.pend) return false; x.arch = 1; x.read = 1; return true; }
export function pending(s: Save) { return log(s).filter((x) => x.pend && !x.arch); }
export function title(e: NEntry): string { return e.title || (e.key ? t(e.key, e.p) : ''); }
export function ago(at: number, now = Date.now(), tr = true): string {
  const m = Math.floor((now - at) / 60000); if (m < 1) return tr ? 'Şimdi' : 'Now'; if (m < 60) return tr ? `${m} dk önce` : `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return tr ? `${h} saat önce` : `${h}h ago`;
  const d = new Date(at), n = new Date(now); const y = new Date(now - 86400000); if (d.toDateString() === y.toDateString()) return tr ? 'Dün' : 'Yesterday'; void n;
  return d.toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long' });
}
export function dayGroup(at: number, now = Date.now()): 'today' | 'yesterday' | 'older' { const d = new Date(at).toDateString(); if (d === new Date(now).toDateString()) return 'today'; if (d === new Date(now - 86400000).toDateString()) return 'yesterday'; return 'older'; }
