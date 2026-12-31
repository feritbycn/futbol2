// V4.3.261 — Online Arena haftalık ödül ekranı. Ödül sunucuda oluşturulmuştur (gifts altyapısı); burada yalnız gösterilir ve alınır. Oyuncu almadıkça kaybolmaz.
import React, { useState } from 'react';
import { PACKS } from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as GF from '../game/gifts';
import { asset } from './card';
import { BAL_ICON } from './balIcons';
import { ArenaCup, ChampTag } from './ArenaCup';
import { giftTxt, GIFT_ERR } from './GiftPopup';
const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
export function ArenaPrize({ g, onLater }: { g: GF.Gift; onLater: () => void }) {
  const [busy, setBusy] = useState(false), [packs, setPacks] = useState<string[] | null>(null); const notify = useStore((x) => x.notify), go = useStore((x) => x.go); const rank = g.arena!.rank;
  const take = async () => { if (busy) return; setBusy(true); try { const r = await GF.claim(g, true); if (!r.ok) { notify(L(...(GIFT_ERR[r.err] || ['Ödül alınamadı; tekrar dene. Ödülün kaybolmaz.', 'Could not claim; try again. Your reward is safe.']))); return; } setPacks(r.packs); } finally { setBusy(false); } }; const done = !!packs; const close = () => { GF.dismiss(g.id); };
  return <div className="modal apz-w" role="dialog" aria-modal="true" aria-labelledby="apz-h" data-testid="arena-prize"><div className={`apz r${rank}`}>
    <div className="apz-l" aria-hidden><i className="apz-ray" /><ArenaCup n={rank} size={112} /><img src="./assets/arena/01_online_arena.png" alt="" /></div>
    <div className="apz-r"><h2 id="apz-h">{L('TEBRİKLER!', 'CONGRATULATIONS!')}</h2><p>{L(`Online Arena haftasını ${rank}. sırada tamamladın.`, `You finished the Online Arena week in place ${rank}.`)}</p>{rank === 1 && <p className="apz-c"><ChampTag /> {L('unvanı 7 gün senin.', 'title is yours for 7 days.')}</p>}
      <ul>{g.rewards.map((r, i) => <li key={i}>{r.type === 'pack' ? <span className="apz-pk"><img src={asset(`packs/${r.pack}.webp`)} alt="" />{r.amount > 1 && <b>x{r.amount}</b>}</span> : <img className="apz-ic" src={r.type === 'money' ? BAL_ICON.gold : BAL_ICON.diamond} alt="" />}<span>{giftTxt(r)}{r.type === 'pack' && r.pack && <small>{PACKS[r.pack].ovr[0]}–{PACKS[r.pack].ovr[1]} GEN</small>}</span></li>)}</ul>
      {done ? <><p className="apz-ok" role="status">{L('Ödüllerin hesabına eklendi.', 'Your rewards were added.')}</p><div className="apz-b">{packs!.length > 0 && <button type="button" className="btn" onClick={() => { close(); go('packs', { open: packs![0] }); }}>{L('Paketi Aç', 'Open Pack')}</button>}<button type="button" className="btn sec" onClick={close}>{packs!.length ? L('Sonra Aç', 'Open Later') : L('Kapat', 'Close')}</button></div>{packs!.length > 1 && <small className="mut">{L('Diğer paketler Paketlerim bölümünde bekler.', 'Other packs wait in My Packs.')}</small>}</>
        : <div className="apz-b"><button type="button" className="btn" disabled={busy} onClick={() => void take()}>{busy ? '…' : L('ÖDÜLLERİ AL', 'CLAIM REWARDS')}</button><button type="button" className="btn sec" disabled={busy} onClick={onLater}>{L('Daha Sonra', 'Later')}</button></div>}
    </div></div></div>;
}
