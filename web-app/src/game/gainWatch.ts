// V4.3.164 — Altın/elmas artışı: bildirim (toast) yerine bakiye kapsülüne uçan efekt.
// Artış yerel bakiyedeki değişimden anlaşılır; kayıt yükleme/hesap geçişi (setSave) efekt SAYILMAZ. Efekt yalnız görseldir; bakiye zaten kalıcıdır.
import { useStore } from './store';
import { showFx } from '../ui/FeedbackUi';

let loadAt = 0; let started = false; let accG = 0, accD = 0; let timer: ReturnType<typeof setTimeout> | undefined;
/** setSave çağrıldığında: kayıt yükleme kaynaklı sıçramalar efekt üretmesin. */
export const markSaveLoad = () => { loadAt = Date.now(); };
/** "… Altın/Elmas … eklendi" türü metinler efektle verildiği için ayrıca bildirim olarak gösterilmez. */
export const isGainToast = (m: string) => /(Altın|Elmas|Gold|Diamonds?)/i.test(m) && /(eklendi|added|yatırıldı|hesabına geçti)/i.test(m) && !/(paket|pack|kart|card|futbolcu|player)/i.test(m);
export function startGainWatch() {
  if (started || typeof window === 'undefined') return; started = true;
  let pm = -1, pd = -1, pid = '';
  useStore.subscribe((st) => {
    const s: any = st.save; if (!s) { pm = -1; pd = -1; pid = ''; return; }
    const id = `${s.username || ''}`; const m = Number(s.money) || 0, d = Number(s.diamonds) || 0;
    if (id !== pid || pm < 0 || Date.now() - loadAt < 1500) { pid = id; pm = m; pd = d; return; }
    const dm = m - pm, dd = d - pd; pm = m; pd = d;
    if (dm > 0 && dm >= 10) accG += dm; if (dd > 0) accD += dd;
    if ((accG > 0 || accD > 0) && !timer) timer = setTimeout(() => { timer = undefined; const g = accG, dd2 = accD; accG = 0; accD = 0; if (useStore.getState().screen === 'live') return; showFx({ gold: g, dia: dd2, title: '', cat: 'gain' }); }, 500);
  });
}
