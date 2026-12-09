// 32/64 "Sen yokken neler oldu?" (yerel kısım): okunmuş imleç + yalnız KAYITLI olaylar (haber, sponsor/ödül defter girişi, biten süreli iş).
// Manuel kariyerde oynanmayan maç yoktur: oynanmamışsa özet boş kalır; sahte kazanç üretilmez. Okunan olay tekrar gösterilmez.
import type { Save } from './state';
import * as C from './club';
import { jobsOf } from './jobs';

export interface AwayCursor { news: number; ledger: number; jobs: string[]; at: number }
export interface AwayEvent { key: string; kind: 'news' | 'finance' | 'job'; title: string; detail?: string; amount?: number; go: string; tone: 'pos' | 'neg' | 'neu'; ref?: string }
export const awayOf = (s: Save): AwayCursor => { const a = s as any; return (a.away ||= { news: 0, ledger: 0, jobs: [], at: 0 } as AwayCursor); };
/** Yerel "yokken" olayları yalnız OYUNCU EYLEMİ OLMADAN işlenenlerdir: otomatik oynanan kupa maçı, süresi dolan söz, ayrılan personel, biten süreli iş. Oyuncunun kendi oynadığı maçın haberleri burada tekrar edilmez. */
export const AWAY_NEWS = new Set(['news.cupAuto', 'news.press.kept', 'news.press.broken', 'news.staffLeft']);
export function localDigest(s: Save, name: (key: string, p?: any) => string): AwayEvent[] {
  const cur = awayOf(s), e = C.ensureEco(s), out: AwayEvent[] = [];
  for (const n of e.news) if (n.id > cur.news && AWAY_NEWS.has(n.key)) out.push({ key: `n:${n.id}`, kind: 'news', title: name(n.key, n.p), go: n.go || 'news', tone: n.tone, ref: String(n.id) });
  for (const j of jobsOf(s)) if (j.done && !cur.jobs.includes(j.id)) out.push({ key: `j:${j.id}`, kind: 'job', title: j.label, go: 'jobs', tone: 'pos', ref: j.id });
  return out;
}
/** Okundu: imleç yalnız ileri gider (gerçek en yüksek kayıt numarasına kadar). Tekrar çağrı değişiklik yapmaz. */
export function markRead(s: Save) {
  const cur = awayOf(s), e = C.ensureEco(s); const maxN = e.news.reduce((m, n) => Math.max(m, n.id), 0), maxL = e.ledger.reduce((m, l) => Math.max(m, l.id), 0);
  cur.news = Math.max(cur.news, maxN); cur.ledger = Math.max(cur.ledger, maxL); for (const j of jobsOf(s)) if (j.done && !cur.jobs.includes(j.id)) cur.jobs.push(j.id); if (cur.jobs.length > 200) cur.jobs.splice(0, cur.jobs.length - 200); cur.at = Date.now();
}
export const unreadCount = (s: Save) => localDigest(s, (k) => k).length;
