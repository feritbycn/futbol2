// Aşama 88: ödül bildirimi (altın ikonu + küçük kutlama animasyonu). Tutar sunucudan gelen ödül kaydındandır; burada yalnız gösterilir.
import React from 'react';
import { getLang } from '../i18n';
import { useFb, closePopup } from '../game/feedback';
import { BAL_ICON } from './balIcons';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const num = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
export function RewardPopup() {
  const p = useFb((x) => x.popup); if (!p) return null;
  const what = p.cat === 'bug' ? L('Bildirdiğin hata doğrulandı.', 'The bug you reported was verified.') : L('Önerin değerlendirildi.', 'Your idea was reviewed.');
  return <div className="modal fbr-wrap" role="dialog" aria-modal="true" onClick={closePopup}><div className="fbr" onClick={(e) => e.stopPropagation()}>
    <div className="fbr-spark" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ['--a' as any]: `${i * 25.7}deg`, animationDelay: `${(i % 5) * 0.08}s` }} />)}</div>
    <img className="fbr-coin" src={BAL_ICON.gold} alt="" width={84} height={84} />
    <h3>{L('Tebrikler!', 'Congratulations!')}</h3>
    <p>{what} {L('Oyunun gelişmesine sağladığın katkı için', 'For your contribution to the game you earned')} <b>{num(p.gold)} {L('altın', 'gold')}</b>{p.dia > 0 && <> {L('ve', 'and')} <b>{num(p.dia)} {L('elmas', 'diamonds')}</b></>} {L('kazandın.', '!')}</p>
    <button className="btn full" onClick={closePopup}>{L('Harika!', 'Great!')}</button></div></div>;
}
