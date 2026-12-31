import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { useTurn } from '../game/present';
import * as GF from '../game/gifts';
import { asset } from './card';
import { BAL_ICON } from './balIcons';
import { Icon, PlayerCard } from './common';
import { ArenaPrize } from './ArenaPrize';
import type { ProductId } from '@fi/shared';
import { PROD } from '../screens/discipline';

const L = (a: string, b: string) => (getLang() === 'tr' ? a : b); const N = (n: number) => n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const PK: Record<string, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], premium: ['Premium', 'Premium'], gk: ['Kaleci', 'Goalkeeper'], def: ['Defans', 'Defender'], mid: ['Orta Saha', 'Midfielder'], fwd: ['Forvet', 'Forward'], wing: ['Kanat', 'Winger'], youth: ['Genç', 'Youth'], veteran: ['Tecrübeli', 'Veteran'] };
export const giftTxt = (r: GF.GRw) => r.type === 'pack' ? L(`${r.amount} Adet ${PK[r.pack!]?.[0] || r.pack} Futbolcu Paketi`, `${r.amount}× ${PK[r.pack!]?.[1] || r.pack} Player Pack`) : r.type === 'money' ? `+${N(r.amount)} ${L('Altın', 'Gold')}` : r.type === 'diamonds' ? `+${N(r.amount)} ${L('Elmas', 'Diamonds')}` : r.type === 'xp' ? `+${N(r.amount)} XP` : r.type === 'product' ? `${r.amount}× ${PROD[r.product as ProductId]?.[getLang() === 'tr' ? 'tr' : 'en'] || r.product}` : L(`${r.card?.name} (${r.card?.gen} GEN)`, `${r.card?.name} (${r.card?.gen} OVR)`);
export const GIFT_ERR: Record<string, [string, string]> = { store_full: ['Kart deposu dolu. Hediyen bekliyor; yer açınca alabilirsin.', 'Card storage is full. Your gift is kept; free some space first.'], already_claimed: ['Bu hediye zaten alındı.', 'This gift was already claimed.'], cancelled: ['Bu hediye yönetim tarafından geri çekildi.', 'This gift was withdrawn.'], expired: ['Bu hediyenin süresi doldu.', 'This gift has expired.'], offline: ['Sunucuya ulaşılamadı; hediyen bekliyor.', 'Server unreachable; your gift is kept.'], busy: ['İşlem sürüyor…', 'In progress…'] };
const hasPack = (g: GF.Gift) => g.rewards.some((r) => r.type === 'pack');
function Pic({ g, r, i, big }: { g: GF.Gift; r: GF.GRw; i: number; big?: boolean }) {
  if (r.type === 'pack') return <img className="gfp-pk" src={asset(`packs/${r.pack}.webp`)} alt="" />; if (r.type === 'player' && r.card) return <PlayerCard p={GF.cardOf(g, r.card, i) as any} variant="mini" width={big ? 96 : 60} />;
  if (r.type === 'money' || r.type === 'diamonds') return <img className="gfp-ic" src={r.type === 'money' ? BAL_ICON.gold : BAL_ICON.diamond} alt="" />; return <span className="gfp-x">{r.type === 'xp' ? 'XP' : <Icon name="gem" size={26} />}</span>;
}
/** Al/Aç: paket varsa mevcut paket açılış ekranı (sinematik + sonuç) açılır. */
function useTake() {
  const notify = useStore((x) => x.notify), go = useStore((x) => x.go); const [busy, setBusy] = useState(false);
  return { busy, take: async (g: GF.Gift): Promise<boolean> => { if (busy) return false; setBusy(true); try { const r = await GF.claim(g); if (!r.ok) { notify(L(...(GIFT_ERR[r.err] || ['Hediye alınamadı; tekrar dene.', 'Could not claim; try again.']))); return false; } if (r.packs[0]) go('packs', { open: r.packs[0] }); else if (!g.rewards.some((x) => x.type === 'money' || x.type === 'diamonds')) notify(`${L('Hediyen eklendi', 'Gift added')}: ${g.rewards.map(giftTxt).join(' + ')}`); return true; } finally { setBusy(false); } } };
}
/** Açılışta tek tek gösterilir. Yalnız ana ekranda ve sıra kapısı (present) izin verince: yükleme, sıralama, bağlantı, maç, kutlama ve paket animasyonu ekranlarında açılmaz. */
export function GiftPopup() {
  const g = GF.useGifts(GF.nextGift); const home = useStore((x) => x.screen === 'home'); const has = useStore((x) => !!x.save && !x.save.pendingClub); const turn = useTurn('gift', !!g && home); const { busy, take } = useTake();
  useEffect(() => { if (!has) return; const f = () => { if (!document.hidden) void GF.loadGifts().catch(() => undefined); }; f(); const t = setInterval(f, 120_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); }; }, [has]);
  if (!g || !turn) return null; const close = () => GF.later(g.id); if (g.arena) return <ArenaPrize g={g} onLater={close} />;
  return <div className="modal gfp-wrap" role="dialog" aria-modal="true" aria-label={L('Yönetimden hediye', 'Gift from management')}><div className="gfp">
    <button type="button" className="gfp-close" onClick={close} aria-label={L('Kapat', 'Close')}><Icon name="close" size={18} /></button>
    <div className={`gfp-pics${g.rewards.length > 1 ? ' many' : ''}`} aria-hidden><i className="gfp-ray" />{g.rewards.slice(0, 4).map((r, i) => <Pic key={i} g={g} r={r} i={i} big={g.rewards.length === 1} />)}</div>
    <div className="gfp-t"><small>{L('YÖNETİMDEN HEDİYE!', 'A GIFT FROM MANAGEMENT!')}</small><h3>{g.title}</h3><p>{g.desc || L('Futbol İmparatorluğu yönetiminden sana özel hediye.', 'A special gift for you from Futbol İmparatorluğu.')}</p>
      <ul>{g.rewards.map((r, i) => <li key={i}>{giftTxt(r)}</li>)}</ul>{g.exp > 0 && <span className="gfp-e">{L('Son gün', 'Until')}: {new Date(g.exp).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' })}</span>}
      <div className="gfp-b"><button type="button" className="btn" disabled={busy} onClick={() => void take(g)}>{busy ? '…' : hasPack(g) ? L('Aç', 'Open') : L('Hediyeyi Al', 'Claim Gift')}</button><button type="button" className="btn sec" disabled={busy} onClick={close}>{L('Daha Sonra', 'Later')}</button></div></div>
  </div></div>;
}
/** Hediyeler bölümü: ertelenen/bekleyen hediyeler burada durur. */
export function GiftList() {
  const w = GF.useGifts((s) => s.waiting), c = GF.useGifts((s) => s.claimed); const { busy, take } = useTake(); useEffect(() => { void GF.loadGifts().catch(() => undefined); }, []); if (!w.length && !c.length) return null;
  return <div className="card"><b>{L('Hediyelerim ve ödüllerim', 'My gifts and rewards')}</b>{w.map((g) => <div key={g.id} className="gfp-row"><Pic g={g} r={g.rewards[0]} i={0} /><span className="sp"><b>{g.title}</b><small>{g.rewards.map(giftTxt).join(' • ')}</small></span><button type="button" className="btn sm" disabled={busy} onClick={() => void take(g)}>{hasPack(g) ? L('Aç', 'Open') : L('Hediyeyi Al', 'Claim')}</button></div>)}
    {c.slice(0, 10).map((g) => <div key={g.id} className="gfp-row old"><span className="sp"><b>{g.title}</b><small>{g.rewards.map(giftTxt).join(' • ')}</small></span><small className="mut">{L('Alındı', 'Claimed')}</small></div>)}</div>;
}
