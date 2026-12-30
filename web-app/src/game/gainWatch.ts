// V4.3.164 — Altın/elmas artışı: bildirim (toast) yerine bakiye kapsülüne uçan efekt.
// V4.3.237: artış artık kaynağına göre ayrılır (kulüp finans defteri + bildirilen kaynak); gelir, gider ve net ayrıdır. kayıt yükleme/hesap geçişi (setSave) efekt SAYILMAZ. Efekt yalnız görseldir; bakiye zaten kalıcıdır.
import { useStore } from './store';
import { addGainItem, usePresent, type GainItem } from './present';
import { takeHints, type Hint } from './earnLog';

let loadAt = 0; let started = false; 
/** setSave çağrıldığında: kayıt yükleme kaynaklı sıçramalar efekt üretmesin. */
export const markSaveLoad = () => { loadAt = Date.now(); };
/** "… Altın/Elmas … eklendi" türü metinler efektle verildiği için ayrıca bildirim olarak gösterilmez. */
/** V4.3.211: "Gün 4 ödülü: 50,000 Altın", "Günlük hediye: 3,000 Altın", "Gün 2 ödülü: 10 💎", "Eğitim ödülü: …" gibi YALNIZ para içeren ödüller; paket/oyuncu ödülü bildirim olarak kalır. */
const CUR_REWARD = /(ödülü|hediye|hediyesi|reward|gift)[^:]*:\s*\+?[\d.,]+\s*(Altın|Elmas|Gold|Diamonds?|💎)\.?$/i;
export const isGainToast = (m: string) => CUR_REWARD.test(m) || /(Altın|Elmas|Gold|Diamonds?)/i.test(m) && /(eklendi|added|yatırıldı|hesabına geçti)/i.test(m) && !/(paket|pack|kart|card|futbolcu|player)/i.test(m);
/** Olağan ticari/işletme gelirleri: ödül gibi kutlanmaz; gelir–gider–net olarak gösterilir. */
export const TRADE = new Set(['match', 'ticket', 'sponsor', 'tv', 'shop', 'sale', 'offline', 'loan', 'buy', 'other', 'admin']);
const OFFLINE = new Set(['match', 'ticket', 'sponsor', 'tv', 'shop']);
type Row = { cat: string; amt: number; key?: string; note?: string };
/** Tek defter satırının kaynağı. */
export function srcOf(e: Row): string {
  const k = e.key || '', n = e.note || ''; if (k.startsWith('starter:')) return 'daily'; /* günlük hediye takvimi */
  switch (e.cat) {
    case 'sales': return 'sale'; case 'tickets': case 'combine': return 'ticket'; case 'sponsor': return 'sponsor'; case 'tv': case 'broadcast': return 'tv'; case 'loanIn': case 'loans': return 'loan'; case 'events': return 'event';
    case 'prizes': return /^prz:.*:p1$/.test(k) ? 'champion' : k.startsWith('prz:') ? 'cup' : k.startsWith('prize:') ? 'league' : k.startsWith('board:') ? 'task' : 'award';
    case 'adminGift': return 'adminGift';
    case 'other': return /^(guide|event|mis|pass):/.test(k) ? 'task' : n === 'clubmoney' ? 'buy' : 'other';
    default: return 'shop';
  }
}
/** Bir kayıt değişikliğindeki defter satırları + bakiye farkı → kaynak başına ayrı kazanç. Lig haftası kapanışı (yayın satırı 'tv:' anahtarlı) tek "maç günü" kaydıdır: o haftanın gelir ve giderleri birlikte. */
export function classify(rows: Row[], dm: number, dd: number, hints: Hint[], o: { offline?: boolean; title?: boolean } = {}): GainItem[] {
  const out = new Map<string, GainItem>(); const at = (src: string) => { let x = out.get(src); if (!x) out.set(src, (x = { src, inc: 0, exp: 0, d: 0 })); return x; };
  const week = rows.some((r) => String(r.key || '').startsWith('tv:')); const list = rows.slice(); let rest = dm - rows.reduce((a, r) => a + r.amt, 0);
  if (rest < 0) { const i = list.findIndex((r, j) => r.cat === 'sales' && r.amt === -rest && list.findIndex((x) => x.cat === 'sales' && x.amt === r.amt) < j); if (i >= 0) { rest = 0; list.splice(i, 1); } } // aynı satış deftere iki satır yazılmışsa bir kez gösterilir
  for (const r of list) {
    let src = srcOf(r); const own = ['adminGift', 'daily', 'sale', 'champion', 'cup', 'league', 'award', 'task', 'event', 'buy', 'loan'].includes(src) && r.amt > 0; if (src === 'league' && o.title) src = 'champion';
    if (week && !own && r.cat !== 'transfers' && r.cat !== 'contracts') src = 'match'; else if (r.amt < 0) { if (r.cat !== 'stadiumStaff' || !list.some((x) => x.cat === 'tickets')) continue; src = 'ticket'; }
    if (o.offline && OFFLINE.has(src)) src = 'offline';
    const x = at(src); if (r.amt > 0) { x.inc += r.amt; if (src === 'match' || src === 'offline') { const p = srcOf(r); (x.parts ||= {})[p] = (x.parts[p] || 0) + r.amt; } } else x.exp -= r.amt;
  }
  for (const h of hints) { const g = Math.min(h.g, Math.max(0, rest)), d = Math.min(h.d, Math.max(0, dd)); rest -= g; dd -= d; if (h.src !== 'shown' && (g || d)) { const x = at(h.src); x.inc += g; x.d += d; } }
  if (rest >= 10 || dd > 0) { const x = at('other'); x.inc += Math.max(0, rest); x.d += Math.max(0, dd); }
  return [...out.values()].filter((x) => x.inc > 0 || x.d > 0);
}
export function startGainWatch() {
  if (started || typeof window === 'undefined') return; started = true;
  const led = (s: any): number => Number(s?.eco?.nextLedger) || 0;
  const s0: any = useStore.getState().save; let pm = s0 ? Number(s0.money) || 0 : -1, pd = s0 ? Number(s0.diamonds) || 0 : -1, pid = s0 ? `${s0.username || ''}` : '', pl = led(s0), pt = Number(s0?.titles) || 0; /* açılışta işlenen çevrimdışı kazanç da efekt olarak bekler */
  useStore.subscribe((st) => {
    const s: any = st.save; if (!s) { pm = -1; pd = -1; pid = ''; pl = 0; takeHints(); return; }
    const id = `${s.username || ''}`; const m = Number(s.money) || 0, d = Number(s.diamonds) || 0, l = led(s), t = Number(s.titles) || 0;
    if (id === pid && m === pm && d === pd && l === pl) return;
    const hints = takeHints(); const skip = id !== pid || pm < 0 || Date.now() - loadAt < 1500; const dm = m - pm, dd = d - pd, from = pl, title = t > pt; pid = id; pm = m; pd = d; pl = l; pt = t; if (skip) return;
    const L: any[] = s.eco?.ledger || []; const rows: Row[] = []; if (l > from) for (let i = L.length - 1; i >= 0 && L[i].id >= from; i--) rows.unshift(L[i]);
    /* bakiye zaten değişti; burada yalnız gösterim sırası beslenir. Kapı kapalıysa (yükleme/eşitleme) olağan gelir "çevrimdışı gelir" olarak bekler. */
    for (const x of classify(rows, dm, dd, hints, { offline: !usePresent.getState().gate, title })) addGainItem(x);
  });
}
