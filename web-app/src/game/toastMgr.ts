// V4.3.127: Merkezi toast yöneticisi. Tek ortak görünüm (ui/Toast.tsx), tek kategori tablosu, tek kuyruk.
// - Aynı anahtar (aynı olay) tekrar eklenmez; aynı anda tek toast görünür, diğerleri öncelik sırasıyla bekler.
// - Toast kapanınca hiçbir işlem/ödül değişmez: yalnız gösterim. Kalıcı uyarılar (alerts.ts) ve Bildirimler kutusu AYRIDIR.
// - Maç toast'ları (MatchToast) ve sohbet sayacı ayrı kalır; rakip taktik bildirimi buradan, maç kimliğiyle gelir ve maç bitince silinir.
import { create } from 'zustand';
import { getLang } from '../i18n';

export type TCat = 'success' | 'warning' | 'error' | 'info' | 'tactic' | 'medical' | 'reward' | 'transfer' | 'training' | 'discipline' | 'gold' | 'diamond' | 'cup';
export interface TData {
  key: string; cat: TCat; title: string; msg: string;
  /** Sağdaki değer/sonuç/dakika göstergesi (ör. "1 → 0 maç", "90+3'") */
  value?: string; dur: number; prio: number; closable: boolean; sticky?: boolean;
  /** Ekrana bağlı toast: ekrandan çıkılınca silinir */ screen?: string; /** Maça bağlı: maç bitince silinir */ matchId?: string; /** Dokununca açılacak ekran (düğme gösterilmez) */ onOpen?: () => void; /** Küçük logo (ör. moderatörlük kabulü) */ logo?: string; at: number; id: number;
}
export const ACCENT: Record<TCat, string> = { success: '#37d67a', warning: '#f5b335', error: '#ff5a5f', info: '#4aa3ff', tactic: '#f3cf6a', medical: '#37d67a', reward: '#f3cf6a', transfer: '#2ed3c6', training: '#4aa3ff', discipline: '#f5b335', gold: '#f3cf6a', diamond: '#5ad1ff', cup: '#f3cf6a' };
const TITLES: Record<TCat, [string, string]> = {
  success: ['İŞLEM TAMAM', 'DONE'], warning: ['UYARI', 'WARNING'], error: ['HATA', 'ERROR'], info: ['BİLGİ', 'INFO'], tactic: ['TAKTİK DEĞİŞİKLİĞİ', 'TACTICAL CHANGE'],
  medical: ['TEDAVİ UYGULANDI', 'TREATMENT APPLIED'], reward: ['ÖDÜL', 'REWARD'], transfer: ['TRANSFER', 'TRANSFER'], training: ['ANTRENMAN', 'TRAINING'], discipline: ['DİSİPLİN', 'DISCIPLINE'], gold: ['ALTIN', 'GOLD'], diamond: ['ELMAS', 'DIAMOND'], cup: ['KUPA', 'CUP'],
};
export const titleOf = (c: TCat, tr: boolean) => TITLES[c][tr ? 0 : 1];
/** Önem: büyük = önce gösterilir */
const PRIO: Record<TCat, number> = { error: 6, warning: 5, medical: 4, reward: 4, gold: 4, diamond: 4, transfer: 4, discipline: 4, cup: 4, success: 3, training: 3, tactic: 2, info: 2 };
/** V4.3.209: bütün bildirimler 4 sn sonra kendiliğinden kapanır. */
export const TOAST_MS = 4000;
export const DUR: Record<TCat, number> = { success: TOAST_MS, info: TOAST_MS, tactic: TOAST_MS, medical: TOAST_MS, reward: TOAST_MS, transfer: TOAST_MS, training: TOAST_MS, gold: TOAST_MS, diamond: TOAST_MS, discipline: TOAST_MS, cup: TOAST_MS, warning: TOAST_MS, error: TOAST_MS };

const R_ERR = /hata|error|başarısız|failed|yetersiz|insufficient|reddedil|rejected|geçersiz|invalid|yetkin (yok|dol)|yetkisiz|yetki gerek|yetkin yetm|not authorized|unauthorized|bağlan|connection|zaman aşım|timeout|çevrimdışı|offline|sunucu|server|olmadı|yapılamaz|cannot|can't|kullanılamıyor|unavailable|bulunamad|not found/i;
const R_WARN = /uyarı|warning|dikkat|henüz|not yet|tamamlanmad|incomplete|iptal|cancel|dolu\b|full\b|limit|kapalı|closed|hakkın|doğrulama bekleniyor|pending|reklam yok|no ad/i;
/** Olumlu maç/takvim sonuçları: içinde "yetki", "sunucu" gibi sözcükler geçse de hata DEĞİLDİR. */
const R_GOOD = /maç(ın)? hazır|match (is )?ready|maç gün(ü|üne|ündesin).*gelindi|match day reached|sonraki maça geçildi|advanced to next match|gün ilerledi|advanced \d+ day|maç başla(dı|tıldı)|match started|kalan süre yarıya indi|remaining time cut/i;
const R_CUP = /kupa|\bcup\b|turnuva|tournament|şampiyon|champion/i;
/** V4.3.213: başarıyla biten işlemler — içinde "bağlantı", "limit", "reddedildi" geçse de hata/uyarı DEĞİLDİR. */
const R_BAD = /hata|başarısız|geçersiz|yetersiz|ulaşılamad|bulunamad|yapılamad|edilemedi|kaydedilemedi|error|failed|invalid/i;
const R_DONE = /korundu[;.]|çıkış yapıldı|oturum kapatıldı|limiti (kaydedildi|güncellendi)/i;
const R_NEUTRAL = /^(\S+ ){0,3}(iptal edildi|reddedildi)( \(.*\))?\.?$/i;
const R_FIN = /(tamamlandı|yapıldı|satıldı|kabul edildi|yenilendi|kaydedildi|satın alındı|sağlandı|aktarıldı|imzalandı)[.!]?$/i;
/** Metinden kategori: sıra önemli (özel → genel). Yalnız kategori seçer; metin değiştirilmez. */
export function catOf(msg: string): TCat {
  const m = String(msg || '');
  if (R_GOOD.test(m)) return R_CUP.test(m) ? 'cup' : 'success';
  if (!R_BAD.test(m)) { if (R_DONE.test(m)) return 'success'; if (R_NEUTRAL.test(m)) return 'info'; }
  if (R_ERR.test(m) && !/başarı(yla|lı) |succeed/i.test(m)) return 'error';
  if (R_WARN.test(m)) return 'warning';
  if (/taktik|tactic|diziliş|formation/i.test(m)) return 'tactic';
  if (/tedavi|iyileş|sakat|treat|heal|injur|doktor|fizyoterapist/i.test(m)) return 'medical';
  if (/kırmızı kart|sarı kart|ceza|disiplin|red card|yellow card|suspen|discipl/i.test(m)) return 'discipline';
  if (/elmas|diamond/i.test(m)) return 'diamond';
  if (R_CUP.test(m)) return 'cup';
  if (/ödül|reward|hediye|gift|kupa|trophy|görev|task|başarım|achievement|paket açıl|pack|bonus|kazandın|claimed|toplandı/i.test(m)) return 'reward';
  if (/transfer|teklif|sözleşme|satın|satıl|anlaşma|antrenman|gelişim/i.test(m) && R_FIN.test(m)) return 'success';
  if (/transfer|teklif|offer|pazar|market|kirala|loan|takas|swap|sözleşme|contract|açık artırma|auction|satın|satıl|bought|sold/i.test(m)) return 'transfer';
  if (/antrenman|train|gelişim|develop|yetenek/i.test(m)) return 'training';
  if (/altın|gold|bakiye|balance/i.test(m)) return 'gold';
  if (/✓|başar|kaydedildi|saved|tamam|okay|^ok$|uygulandı|applied|güncellendi|updated|seçildi|selected|kopyaland|copied|gönderildi|sent|eklendi|added/i.test(m)) return 'success';
  return 'info';
}

interface TS { cur: TData | null; queue: TData[]; push: (t: Partial<TData> & { msg: string; cat?: TCat }) => void; pushText: (m: string, tr?: boolean) => void; dismiss: (id?: number) => void; clearMatch: (matchId?: string) => void; clearScreen: (screen?: string) => void; clearAll: () => void; /** 'all': yükleme ekranı (hiçbiri) · 'soft': pencere açık (yalnız hata gösterilir) · '': serbest */ hold: '' | 'soft' | 'all'; setHold: (h: '' | 'soft' | 'all') => void; }
let seq = 0, timer: ReturnType<typeof setTimeout> | null = null; const MAXQ = 4; /** Aynı bildirim, gösterildikten sonra bu süre içinde yeniden açılmaz. */ export const DEDUP_MS = 7000;
const last = new Map<string, number>();
function arm(get: () => TS, set: (p: Partial<TS>) => void) {
  if (timer) { clearTimeout(timer); timer = null; } const c = get().cur; if (!c || c.sticky) return;
  timer = setTimeout(() => { timer = null; next(get, set); }, c.dur);
}
function next(get: () => TS, set: (p: Partial<TS>) => void) {
  const q = [...get().queue].sort((a, b) => b.prio - a.prio || a.at - b.at); const h = get().hold; const n = h && !(h === 'soft' && q[0]?.cat === 'error') ? null : q.shift() || null; set({ cur: n, queue: q }); arm(get, set);
}
export const useToasts = create<TS>((set, get) => ({
  cur: null, queue: [], hold: '', setHold: (h) => { if (get().hold === h) return; set({ hold: h }); if (!get().cur) next(get, set); },
  push: (p) => {
    const cat = p.cat || catOf(p.msg), tr = getLang() === 'tr'; const key = p.key || `${cat}:${p.msg}:${p.value || ''}`; const now = Date.now();
    const t: TData = { key, cat, title: p.title || (cat === 'success' && R_GOOD.test(p.msg) ? (tr ? 'MAÇ' : 'MATCH') : titleOf(cat, tr)), onOpen: p.onOpen, logo: p.logo, msg: p.msg, value: p.value, dur: p.dur || DUR[cat], prio: p.prio ?? PRIO[cat], closable: p.closable ?? (cat === 'error' || cat === 'warning' || !!p.sticky), sticky: p.sticky, screen: p.screen, matchId: p.matchId, at: now, id: ++seq };
    const cur = get().cur;
    if (cur && cur.key === key) return; /* aynı olay zaten ekranda: yeniden gösterme, süresini uzatma */
    if (get().queue.some((q) => q.key === key)) return;
    const prev = last.get(key); if (prev && now - prev < DEDUP_MS) return; if (last.size > 80) last.clear(); last.set(key, now);
    const h = get().hold; if (h && !(h === 'soft' && cat === 'error')) { set({ queue: [...get().queue, t].slice(-12) }); return; }
    if (!cur) { set({ cur: t }); arm(get, set); return; }
    // yüksek öncelikli (hata/uyarı) olan, düşük öncelikli görünen toast'ı öne geçer; gösterilen geri kuyruğa girmez (eskimiş olur)
    if (t.prio > cur.prio && !cur.sticky) { set({ cur: t }); arm(get, set); return; }
    let q = [...get().queue, t]; if (q.length > MAXQ) { q.sort((a, b) => b.prio - a.prio || b.at - a.at); q = q.slice(0, MAXQ); } set({ queue: q });
  },
  pushText: (m) => get().push({ msg: m }),
  dismiss: (id) => { const c = get().cur; if (!c || (id !== undefined && c.id !== id)) return; next(get, set); },
  clearMatch: (matchId) => { const f = (x: TData) => !!x.matchId && (matchId === undefined || x.matchId === matchId); const c = get().cur; set({ queue: get().queue.filter((x) => !f(x)) }); if (c && f(c)) next(get, set); },
  clearScreen: (screen) => { const f = (x: TData) => !!x.screen && x.screen !== screen; const c = get().cur; set({ queue: get().queue.filter((x) => !f(x)) }); if (c && f(c)) next(get, set); },
  clearAll: () => { if (timer) { clearTimeout(timer); timer = null; } last.clear(); set({ cur: null, queue: [] }); },
}));
export const toastPush = (p: Parameters<TS['push']>[0]) => useToasts.getState().push(p);
