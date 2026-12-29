/** V4.3.220 — Reklamlı kiralamanın TEK işlem yolu (hazırlık kutusu ve maç öncesi öneri aynı işlevi kullanır) + önerinin gösterim kuralları.
 *  Hak, reklam doğrulaması ve tek aktif kiralama sunucudadır; burada çift dokunuş engellenir, izlenmiş reklam boşa gitmez. */
import type { Save } from './state';
import * as R from './rental';
import { playAd, adMode } from './ads';

type Mut = (f: (x: Save) => any) => any;
export type RentRes = { ok: true; rental: R.LocalRental } | { ok: false; err: string };
let running = false; export const renting = () => running;
const KEY = 'fi.rentAd'; // izlenmiş ama henüz kullanılmamış reklam (yalnız teklif kimliği); doğrulama geç gelirse ikinci reklam istenmez
const seen = { get: () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, set: (v: string) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* */ } } };

export async function rentNow(cand: R.RCand, slot: string, get: () => Save, mutate: Mut): Promise<RentRes> {
  if (running) return { ok: false, err: 'busy' }; running = true;
  try {
    const e0 = R.canRent(get(), slot); if (e0) return { ok: false, err: e0 }; const { api } = await import('./online'); const id = cand.offer.id;
    const via: 'free' | 'ad' = R.RS.freeAvailable ? 'free' : 'ad'; const post = () => api('POST', '/api/rental/start', { offerId: id, via });
    const paid = seen.get().split('|')[0] === id; const mark = `${id}|${slot}`; if (via === 'free') seen.set(mark);
    let r = via === 'free' || paid ? await post() : null;
    if (via === 'ad' && (!r || (!r.ok && errOf(r) === 'ad_not_verified'))) {
      const a = await playAd({ cat: 'rental', pid: id }); if (!a.ok) { if (a.err === 'verification_pending') seen.set(mark); return { ok: false, err: a.err }; } /* reklam bırakılırsa/doğrulanmazsa kiralama ve hak düşümü yok */
      seen.set(mark); r = await post();
    }
    let rec: any = r!.ok ? (r!.data as any).rental : null;
    if (!rec && (r!.status === 0 || r!.status >= 500 || errOf(r!) === 'already_active')) { /* yanıt yolda kaybolduysa: sunucuda bu teklif başlamışsa AYNI kayıt kullanılır, ikinci hak harcanmaz */
      const q = await api('GET', '/api/rental/state'); const act: any = q.ok ? (q.data as any).active : null; if (act && act.offerId === id && act.left > 0) rec = act; }
    if (!rec) { const err = errOf(r!); if (err !== 'offline' && err !== 'ad_not_verified') { seen.set(''); await R.syncRental(get()); } return { ok: false, err }; }
    seen.set(''); const res = mutate((x) => R.applyRental(x, rec, slot)) as { ok: boolean; err?: string };
    if (!res?.ok) { await api('POST', '/api/rental/end', { id: rec.id }); return { ok: false, err: res?.err || 'fail' }; }
    await R.syncRental(get()); return { ok: true, rental: R.rentalOf(get())! };
  } finally { running = false; }
}
/** Uygulama tam kiralama anında kapandıysa: sunucuda başlamış ama kadroya yazılmamış kiralama yerine konur (yoksa çağıran sonlandırır). */
export async function recover(act: any): Promise<boolean> {
  const [id, slot] = seen.get().split('|'); if (!id || act?.offerId !== id || !(act.left > 0)) return false; const { useStore } = await import('./store'); const st = useStore.getState(); if (!st.save) return false;
  const to = R.canRent(st.save as Save, slot) ? R.suggestSlot(st.save as Save) : slot; const res = st.mutate((x: Save) => R.applyRental(x, act, to)) as { ok: boolean }; seen.set(''); return !!res?.ok;
}
const errOf = (r: { ok: boolean; status: number; data: any }): string => r.data?.err || r.data?.error || (r.status === 0 || r.status >= 500 ? 'offline' : 'fail');

// ---- maç öncesi öneri: ne zaman gösterilir
export const GAP = 3, GAP_CALM = 6, LOW = 5;
/** n: son gösterimden (yoksa ilk sayımdan) beri başlatılan maç; last: son sayılan maç; shown: önerinin en son gösterildiği maç. */
interface Ask { n: number; last?: string; shown?: string }
export const askOf = (s: Save): Ask => (s as any).rentAsk || { n: 0 };
/** Maç başlatılınca bir kez sayılır (aynı maçın yeniden açılması sayılmaz). */
export function countStart(s: Save, fid: string) { const a: Ask = { ...askOf(s) }; if (a.last === fid) return; a.last = fid; a.n = Math.min(99, a.n + 1); (s as any).rentAsk = a; }
export function markShown(s: Save, fid: string) { (s as any).rentAsk = { n: 0, last: askOf(s).last, shown: fid } as Ask; }
export type Need = 'missing' | 'out' | 'weak' | null;
/** Kadronun öneriyi öne alan durumu: eksik ilk 11, sakat/cezalı futbolcu ya da ilk 11 ortalamasının belirgin altında kalan futbolcu. */
export function needOf(s: Save): Need {
  const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter((p) => p && !(p as any)._loanedOut) as Save['players']; if (xi.length < 11) return 'missing';
  if (s.players.some((p) => p.injury || p.suspension > 0)) return 'out';
  const avg = xi.reduce((a, p) => a + p.ovr, 0) / xi.length; return xi.some((p) => avg - p.ovr >= LOW) ? 'weak' : null;
}
export function shouldOffer(s: Save, fid: string, now = Date.now()): boolean {
  const S = R.RS; if (!S.loaded || !S.enabled || !S.adOk && !S.freeAvailable) return false; if (R.rentalOf(s)) return false;
  if (!S.freeAvailable && (S.adLeft <= 0 || adMode('rental') === 'off')) return false;
  if (!S.offers.some((o) => o.expiresAt > now)) return false; const a = askOf(s); if (a.shown === fid) return false;
  const need = needOf(s); if (need ? !!a.shown && a.n < GAP : a.n < GAP_CALM) return false;
  const slot = R.suggestSlot(s); return !!slot && !R.canRent(s, slot) && R.candidates(s, slot).length > 0;
}
