import { useStore } from './store';
import * as NL from './notifLog';
import { getLang } from '../i18n';
/** V4.3.96: sunucudan (yönetim yönergesi / Pazar bakiyesi) Altın ya da Elmas yüklenince anında efekt + toast + bildirim listesi kaydı. */
export function announceCredit(gold: number, diamonds: number, source: string, key: string): void {
  const g = Math.trunc(gold) || 0, d = Math.trunc(diamonds) || 0; if (g <= 0 && d <= 0) return; const tr = getLang() !== 'en'; const f = (n: number) => n.toLocaleString(tr ? 'tr-TR' : 'en-US');
  const parts = [g > 0 ? `+${f(g)} ${tr ? 'Altın' : 'Gold'}` : '', d > 0 ? `+${f(d)} ${tr ? 'Elmas' : 'Diamonds'}` : ''].filter(Boolean).join(' · '); const st = useStore.getState();
  /* V4.3.237: ayrı 'HESABINA YÜKLENDİ' kutlaması kaldırıldı; aynı tutar kaynağıyla (Yönetim / Futbolcu satışı) sıradaki kazanç gösteriminde bir kez görünür */
  try { st.notify(`${tr ? 'Hesabına yüklendi' : 'Credited'} (${source}): ${parts}`); } catch { /* */ }
  try { st.mutate((x: any) => { NL.addEntry(x, { id: `credit:${key}`, cat: 'finance' as any, icon: 'coin', tone: 'pos', title: tr ? 'ALTIN YÜKLENDİ' : 'FUNDS CREDITED', body: `${parts} · ${source}`, go: 'home' }); }); } catch { /* */ }
}
