// V4.3.164 — Altın/elmas artışı: bildirim (toast) yerine bakiye kapsülüne uçan efekt.
// Artış yerel bakiyedeki değişimden anlaşılır; kayıt yükleme/hesap geçişi (setSave) efekt SAYILMAZ. Efekt yalnız görseldir; bakiye zaten kalıcıdır.
import { useStore } from './store';
import { addGain } from './present';

let loadAt = 0; let started = false; let accG = 0, accD = 0; let timer: ReturnType<typeof setTimeout> | undefined;
/** setSave çağrıldığında: kayıt yükleme kaynaklı sıçramalar efekt üretmesin. */
export const markSaveLoad = () => { loadAt = Date.now(); };
/** "… Altın/Elmas … eklendi" türü metinler efektle verildiği için ayrıca bildirim olarak gösterilmez. */
/** V4.3.211: "Gün 4 ödülü: 50,000 Altın", "Günlük hediye: 3,000 Altın", "Gün 2 ödülü: 10 💎", "Eğitim ödülü: …" gibi YALNIZ para içeren ödüller; paket/oyuncu ödülü bildirim olarak kalır. */
const CUR_REWARD = /(ödülü|hediye|hediyesi|reward|gift)[^:]*:\s*\+?[\d.,]+\s*(Altın|Elmas|Gold|Diamonds?|💎)\.?$/i;
export const isGainToast = (m: string) => CUR_REWARD.test(m) || /(Altın|Elmas|Gold|Diamonds?)/i.test(m) && /(eklendi|added|yatırıldı|hesabına geçti)/i.test(m) && !/(paket|pack|kart|card|futbolcu|player)/i.test(m);
export function startGainWatch() {
  if (started || typeof window === 'undefined') return; started = true;
  const s0: any = useStore.getState().save; let pm = s0 ? Number(s0.money) || 0 : -1, pd = s0 ? Number(s0.diamonds) || 0 : -1, pid = s0 ? `${s0.username || ''}` : ''; /* açılışta işlenen çevrimdışı kazanç da efekt olarak bekler */
  useStore.subscribe((st) => {
    const s: any = st.save; if (!s) { pm = -1; pd = -1; pid = ''; return; }
    const id = `${s.username || ''}`; const m = Number(s.money) || 0, d = Number(s.diamonds) || 0;
    if (id !== pid || pm < 0 || Date.now() - loadAt < 1500) { pid = id; pm = m; pd = d; return; }
    const dm = m - pm, dd = d - pd; pm = m; pd = d;
    if (dm > 0 && dm >= 10) accG += dm; if (dd > 0) accD += dd;
    if ((accG > 0 || accD > 0) && !timer) timer = setTimeout(() => { timer = undefined; const g = accG, dd2 = accD; accG = 0; accD = 0; addGain(g, dd2); /* sırası gelince gösterilir; açılışta bekler, kapanırsa kaybolmaz */ }, 500);
  });
}
