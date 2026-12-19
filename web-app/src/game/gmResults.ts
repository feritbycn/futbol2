// V4.3.137: Global Pazar / transfer sonuç pencereleri için ortak içerik üreticileri.
// Yalnız GÖSTERİM: tüm değerler sunucunun döndürdüğü gerçek işlem verisinden gelir; burada hiçbir veri uydurulmaz,
// pencereyi açmak/kapatmak işlemi yeniden tetiklemez.
import type { ReactNode } from 'react';
import { getLang } from '../i18n';
import type { RSpec } from './resultMgr';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const gmMoney = (n: number) => `${Number(n || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} ${L('Altın', 'Gold')}`;

export interface GmPlayerInfo { name?: string; ovr?: number; position?: string; age?: number; card?: ReactNode }
const chipsOf = (p: GmPlayerInfo) => [p.ovr != null ? `${L('GEN', 'OVR')} ${p.ovr}` : '', p.position || '', p.age != null ? `${L('Yaş', 'Age')} ${p.age}` : ''].filter(Boolean);
const who = (p: GmPlayerInfo) => ({ card: p.card, player: p.name, chips: chipsOf(p) });

/** Satın alma başarılı. delivered: kart gerçekten kadroya işlendi mi (envanter eşitlemesinden sonra kontrol edilir). */
export function buyOkSpec(p: GmPlayerInfo, price: number, left: number | undefined, delivered: boolean, go?: () => void): RSpec {
  return {
    tone: 'success', title: L('Transfer Başarılı!', 'Transfer Complete!'), icon: 'check', ...who(p),
    rows: [{ k: L('Transfer bedeli', 'Transfer fee'), v: gmMoney(price) }, ...(left !== undefined ? [{ k: L('Kalan doğrulanmış bakiye', 'Verified balance left'), v: gmMoney(left), tone: 'neu' as const }] : [])],
    status: delivered ? { text: L('Transfer tamamlandı · Kadrona eklendi', 'Completed · Added to your squad'), tone: 'success' } : { text: L('Satın alma onaylandı · Kadrona eklenecek', 'Purchase confirmed · Will be added to your squad'), tone: 'pending' },
    actions: go ? [{ label: L('Kadromu Gör', 'View squad'), run: go }] : undefined,
  };
}
/** Teklif verildi (açık artırma): tutar emanette, durum bekliyor (sarı). */
export function bidOkSpec(p: GmPlayerInfo, amount: number, left: number | undefined): RSpec {
  return {
    tone: 'pending', title: L('Teklifin Alındı', 'Bid Placed'), icon: 'gavel', ...who(p),
    rows: [{ k: L('Teklif tutarın', 'Your bid'), v: gmMoney(amount) }, ...(left !== undefined ? [{ k: L('Kalan doğrulanmış bakiye', 'Verified balance left'), v: gmMoney(left), tone: 'neu' as const }] : [])],
    status: { text: L('Açık artırma sürüyor · Tutar emanette', 'Auction running · Amount held in escrow'), tone: 'pending' },
    next: L('Teklifin geçilirse emanet tutar hesabına iade edilir; müzayedeyi kazanırsan futbolcu kadrona eklenir.', 'If you are outbid your held amount is refunded; if you win the player joins your squad.'),
  };
}
/** Hemen Sat / satış geliri. */
export function soldOkSpec(p: GmPlayerInfo, paid: number): RSpec {
  return { tone: 'success', title: L('Satış Tamamlandı', 'Sale Complete'), icon: 'tag', ...who(p), rows: [{ k: L('Hesabına eklenen', 'Added to your account'), v: gmMoney(paid), tone: 'good' }], status: { text: L('Futbolcu kadrodan çıkarıldı', 'Player removed from your squad'), tone: 'success' } };
}
/** İlan oluşturuldu (yayın bekliyor). */
export function listedOkSpec(p: GmPlayerInfo, price: number, kind: 'fixed' | 'auction', hours: number): RSpec {
  return {
    tone: 'pending', title: L('İlan Oluşturuldu', 'Listing Created'), icon: 'tag', ...who(p),
    rows: [{ k: kind === 'auction' ? L('Başlangıç fiyatı', 'Start price') : L('İstenen fiyat', 'Asking price'), v: gmMoney(price) }, { k: L('İlan süresi', 'Duration'), v: L(`${hours} saat`, `${hours} h`) }],
    status: { text: L('Yayın bekliyor', 'Awaiting publication'), tone: 'pending' },
    next: L('İlan bir sonraki yayın döngüsünde pazara düşer; süre yayından itibaren başlar.', 'The listing goes live in the next publish cycle; the timer starts when published.'),
  };
}
/** Genel bilgilendirme/sonuç (teklif kabul/ret, karşı teklif, ilan iptali, iade vb.). */
export function dealSpec(o: { tone: RSpec['tone']; title: string; icon: RSpec['icon']; text: string; rows?: RSpec['rows']; spent?: RSpec['spent']; next?: string }): RSpec {
  return { tone: o.tone, title: o.title, icon: o.icon, status: { text: o.text, tone: o.tone }, rows: o.rows, spent: o.spent, next: o.next };
}

/** Başarısız işlem: nedenini ve (varsa) gereken/kullanılabilir/eksik tutarı gösterir. errText = ekranın mevcut hata çevirisi. */
export function gmFailSpec(err: string | undefined, d: any, errText: string, p: GmPlayerInfo, action: string): RSpec {
  const base = { ...who(p) };
  if (err === 'no_funds' && Number.isFinite(d?.have) && Number.isFinite(d?.need)) {
    const have = Math.max(0, Math.floor(d.have)), need = Math.max(0, Math.floor(d.need)), miss = Math.max(0, need - have);
    return { tone: 'error', title: L('Yetersiz Bakiye', 'Insufficient Balance'), icon: 'wallet', ...base, action,
      rows: [{ k: L('Gereken tutar', 'Required'), v: gmMoney(need) }, { k: L('Kullanılabilir (doğrulanmış)', 'Available (verified)'), v: gmMoney(have), tone: 'neu' }, { k: L('Eksik tutar', 'Missing'), v: gmMoney(miss), tone: 'bad' }],
      reason: { title: L('Neden başarısız?', 'Why did it fail?'), text: L('Çevrimiçi pazarda yalnızca sunucunun doğruladığı Altın harcanabilir. Ekranda görünen toplam bakiyenin bir kısmı henüz doğrulanmamış olabilir.', 'Only server-verified Gold can be spent in the online market. Part of the balance shown on screen may not be verified yet.') },
      spent: { text: L('Altın harcanmadı.', 'No Gold was spent.'), tone: 'success' }, next: L('Doğrulanmış bakiyen yeterli olunca işlemi tekrar deneyebilirsin.', 'Try again once your verified balance is enough.') };
  }
  const soft = err === 'already' || err === 'not_active' || err === 'not_found' || err === 'bid_too_low' || err === 'self_top';
  return { tone: soft ? 'warning' : 'error', title: soft ? L('İşlem Gerçekleşmedi', 'Not Completed') : L('İşlem Başarısız', 'Action Failed'), icon: soft ? 'info' : 'cancel', ...base, action,
    ...(err === 'bid_too_low' && Number(d?.min) > 0 ? { rows: [{ k: L('Yeni asgari teklif', 'New minimum bid'), v: gmMoney(d.min) }] } : {}),
    reason: { title: L('Neden?', 'Why?'), text: errText }, spent: { text: L('Altın harcanmadı.', 'No Gold was spent.'), tone: 'success' } };
}
