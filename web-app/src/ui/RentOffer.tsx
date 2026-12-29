import { adFree } from '../game/adPause';
import { useRef, useState } from 'react';
import { useStore } from '../game/store';
import { getLang } from '../i18n';
import * as R from '../game/rental';
import { rentNow } from '../game/rentFlow';
import type { Save } from '../game/state';
import { Icon, Modal } from './common';
import { PlayerCard } from './card';
import { ERR } from './RentalBox';

/** V4.3.220 — "Maçı Başlat"ta uygun koşullarda açılan kiralama önerisi. Teklifler, haklar ve futbolcu mevcut kiralama sisteminden gelir (game/rental + rentFlow). */
export function RentOffer({ onClose, onStart }: { onClose: () => void; onStart: () => void }) {
  const s = useStore((x) => x.save as Save), mutate = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const tr = getLang() !== 'en'; const L = (a: string, b: string) => (tr ? a : b);
  const [slot] = useState(() => R.suggestSlot(s)); /* sorulmaz: ilk 11'in en güçsüz uygun futbolcusu */ const orig = s.players.find((p) => p.id === slot); const [busy, setBusy] = useState(''); const [won, setWon] = useState(false); const [msg, setMsg] = useState(''); const gone = useRef(false);
  const cur = R.rentalOf(s); const free = R.RS.freeAvailable; const cands = won ? [] : R.candidates(s, slot); const none = !free && R.RS.adLeft <= 0;
  const close = () => { if (!busy) onClose(); }; const start = () => { if (busy || gone.current) return; gone.current = true; onStart(); };
  const rent = async (c: R.RCand) => { if (busy) return; setBusy(c.offer.id); setMsg(''); try { const r = await rentNow(c, slot, () => useStore.getState().save as Save, mutate); if (r.ok) setWon(true); else setMsg((ERR[r.err] || ['İşlem yapılamadı; hak düşmedi.', 'Could not complete; nothing used.'])[tr ? 0 : 1]); } catch { setMsg(ERR.offline[tr ? 0 : 1]); } finally { setBusy(''); } };
  const X = <button type="button" className="ro-x" disabled={!!busy} onClick={close} aria-label={L('Kapat', 'Close')}><Icon name="close" size={16} /></button>;
  if (won && cur) {
    return <Modal onClose={close}><div className="ro ro-w">
      <div className="ro-h"><div><b>{L('Kiralık Futbolcun Hazır', 'Your rental is ready')}</b><small>{L("İlk 11'e yerleştirildi.", 'Placed in your XI.')}</small></div>{X}</div>
      <div className="ro-res"><PlayerCard p={cur.player} variant="medium" width={128} />
        <div className="ro-i"><b className="ro-n">{cur.player.name}</b>
          <div className="ro-dl"><span><small>{L('Mevki', 'Position')}</small><b>{cur.player.position}</b></span><span><small>GEN</small><b>{Math.round(cur.player.ovr)}</b></span><span><small>{L('Kiralama', 'Rental')}</small><b>{cur.left} {L('maç', 'match(es)')}</b></span></div>
          <div className="ro-t"><small>{L('Yerine oynayacağı futbolcu', 'Plays instead of')}</small><b>{cur.origName}</b></div>
          <small className="mut">{L('Süre yalnız oynadığı maçlarda azalır. Bitince eski futbolcun geri döner.', 'Only matches played count. Your player returns afterwards.')}</small></div></div>
      <button type="button" className="btn full ro-go" onClick={() => { notify(L(`${cur.player.name} ilk 11'de.`, `${cur.player.name} is in your XI.`)); onClose(); }}>{L('Maç Hazırlığına Dön', 'Back to match prep')}</button>
    </div></Modal>; }
  return <Modal onClose={close}><div className="ro">
    <div className="ro-h"><div><b>{L('Kadronu Güçlendir', 'Strengthen Your Squad')}</b><small>{free ? L('İlk kiralaman reklamsız ve ücretsiz.', 'Your first rental is free, no ad needed.') : adFree('rental') ? L('Günlük ücretsiz kiralama hakkını kullan.', 'Use your free daily rental.') : L('Reklam izleyerek ücretsiz futbolcu kiralayabilirsin.', 'Watch an ad to rent a player for free.')}</small></div>{X}</div>
    {orig && <div className="ro-y">{L('Kiralık futbolcu, en güçsüz oyuncun', 'The rental replaces your weakest player,')} <b>{orig.name}</b> ({orig.position} · {Math.round(orig.ovr)}) {L('yerine oynar.', '')}</div>}
    {cands.length ? <div className="ro-g">{cands.map((c) => <div key={c.offer.id} className="ro-c">
      <span className="ro-p"><img src={`./assets/player-portraits/${c.player.portrait}.webp`} alt="" width={46} height={46} onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} /><i>{c.player.position}</i></span>
      <b className="ro-gen">{c.gen} <em>GEN</em></b><span className="ro-m">{c.matches} {L('maçlık', c.matches > 1 ? 'matches' : 'match')}</span>
      <button type="button" className="btn ro-b" disabled={!!busy || none} onClick={() => void rent(c)}>{busy === c.offer.id ? L('Bekle…', 'Wait…') : free || adFree('rental') ? L('Ücretsiz Kirala', 'Rent Free') : L('Reklam İzle', 'Watch Ad')}</button></div>)}</div>
      : <p className="ro-e">{L('Şu an kadrona uygun kiralık futbolcu yok.', 'No suitable rental right now.')}</p>}
    <div className="ro-s" role="status">{msg ? <span className="bad">{msg}</span> : !free && <span>{L('Bugün kalan hak', 'Left today')}: <b>{R.RS.adLeft}</b></span>}</div>
    <button type="button" className="btn full ro-go" disabled={!!busy} onClick={start}>{L('Kiralamadan Maça Başla', 'Start Without Renting')}</button>
  </div></Modal>;
}
