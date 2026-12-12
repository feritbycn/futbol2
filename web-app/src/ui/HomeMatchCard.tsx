import { useEffect } from 'react';
import * as MD from '../game/matchday';
import React, { useState } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { headerVM } from '../game/headerState';
import { nextCardVM, penalizedForNext, penKindTr } from '../game/nextMatchCard';
import { getLang } from '../i18n';
import { Emblem, Icon, Modal, PlayerCard, asset } from './common';
import { TrophyImg } from './TrophyImg';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** V3.1/8-9: Yaklaşan maç kartı — gerçek organizasyon adı/simgesi/sezon-hafta-tur/oyun tarihi/iki arma+kısaltma+güç/bekleme durumu/CTA. */
export function HomeMatchCard() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate); const tr = getLang() === 'tr';
  const [open, setOpen] = useState(false); const [nowT, setNowT] = useState(Date.now()); useEffect(() => { const i = setInterval(() => setNowT(Date.now()), 1000); return () => clearInterval(i); }, []); const vm = nextCardVM(s, tr); const pens = penalizedForNext(s);
  if (!vm) return <div className="hero"><div className="hero-body"><small className="gold">{L('SEZON TAMAMLANDI', 'SEASON COMPLETE')}</small><p>{L('Bu sezonun tüm maçları oynandı.', 'All matches of this season are played.')}</p><button className="btn full" onClick={() => go('seasonEnd')}>{L('Sezon finaline git', 'Go to season final')} ›</button></div></div>;
  const { m } = vm; const club = (id: string) => (id === G.MY_ID ? s.club : G.clubDef(s, id)); const pw = (id: string) => { try { return G.setupPower(id === G.MY_ID ? G.mySetup(s) : G.botSetup(s, id)).effective; } catch { return undefined; } };
  const eta = headerVM(s).eta; const wait = eta && eta.kind !== 'none' ? (eta.kind === 'matchday' ? eta.text : `${L('Bekleniyor', 'Waiting')} ${eta.text}`) : '';
  const mdv = MD.view(s, nowT); const mdOn = mdv.status !== 'NONE'; const mmss = (ms: number) => { const t = Math.ceil(ms / 1000); const h = Math.floor(t / 3600), m2 = Math.floor((t % 3600) / 60), s2 = t % 60; return `${h ? h + ':' : ''}${String(m2).padStart(2, '0')}:${String(s2).padStart(2, '0')}`; };
  const ready = mdOn ? mdv.ready : vm.due || eta?.kind === 'matchday'; const notStarted = s.seasonStarted === false;
  const cta = () => (m.comp === 'cup' && !vm.due ? go('cups') : go('prematch', m.comp === 'cup' ? { fixtureId: m.fixtureId } : undefined));
  const side = (id: string) => <div className="center hm-side"><Emblem club={club(id) as any} size={54} /><div className="sm bold">{club(id).short}</div><small className="mut">{L('Takım gücü', 'Power')} {pw(id) ?? '–'}</small></div>;
  return <div className={`hero hm hm-${vm.theme}`} style={{ backgroundImage: `linear-gradient(180deg,rgba(4,10,30,.72) 0%,rgba(5,11,34,.38) 34%,rgba(5,11,34,.55) 62%,#050b22 100%),url(${asset('branding/stadyum-son-seviye-532.webp')})`, backgroundSize: 'cover', backgroundPosition: 'center 60%' }}>
    <div className="hero-body">
      <div className="hm-top"><span className="hm-org">{vm.trophy ? <TrophyImg kind={vm.trophy} size={30} fx={false} /> : <Icon name="shield" size={18} />}<b>{vm.org}</b></span><small className="mut hm-sub">{vm.sub}</small></div>
      <div className="hm-date"><Icon name="calendar" size={13} /> {vm.dateText} · {m.isHome ? L('İç saha', 'Home') : L('Deplasman', 'Away')}</div>
      <div className="row hm-vs" style={{ justifyContent: 'space-around' }}>{side(vm.homeId)}<div className="center"><b className="big">VS</b></div>{side(vm.awayId)}</div>
      {pens.length > 0 && <button className="hm-pen" onClick={() => setOpen(true)} aria-label={L('Cezalı futbolcular', 'Suspended players')}><i className="hm-redcard" />{pens.length} {L('cezalı futbolcu', 'suspended players')} ›</button>}
      {notStarted ? <button className="btn full" onClick={() => mut((x: G.Save) => { x.seasonStarted = true; x.nextMatchAt = Date.now() + 4 * G.MATCH_INTERVAL_MS; })}>{L('Sezonu başlat', 'Start season')} ›</button>
        : <><div className={`hm-wait${ready ? ' rdy' : ''}`}>{mdOn && mdv.locked && <Icon name="lock" size={13} />} {ready ? (mdOn ? L('MAÇ HAZIR · 00:00', 'MATCH READY · 00:00') : L('Maç hazır', 'Match ready')) : mdOn ? `${mdv.published ? L('Kadrolar açıklandı ve kilitli · ', 'Lineups locked · ') : L('Hazırlık · ', 'Preparation · ')}${L('Maça', 'Kickoff in')} ${mmss(mdv.waitMs)}` : wait}</div><button className="btn full" onClick={cta}>{m.comp === 'cup' && !vm.due ? L('Kupayı aç', 'Open cup') : mdOn && ready ? L('Maçı Başlat', 'Start Match') : mdOn && mdv.published ? L('Kadroları Gör', 'See Lineups') : L('Maça Hazırlan', 'Prepare for match')} ›</button></>}
    </div>
    {open && <Modal onClose={() => setOpen(false)}><h3>{L('Cezalı futbolcular', 'Suspended players')}</h3><p className="sm mut">{L('Bu oyuncular sıradaki maçta forma giyemez; ceza lig ve kupa maçlarında birlikte düşer.', 'These players cannot play the next match; bans count down across league and cup matches.')}</p>
      <div className="hm-penlist">{pens.map((r) => { const p = s.players.find((x) => x.id === r.id)!; return <div key={r.id} className="hm-penrow"><PlayerCard p={p} small hideStatus /><div className="sp"><b>{p.name}</b><div className="sm">{r.pos} · {penKindTr[r.reason] || r.reason}</div><div className="sm mut">{L('Kalan ceza', 'Left')}: {r.left} {L('maç', 'match(es)')} · {r.org === 'league' ? L('Lig', 'League') : r.org === 'cup' ? L('Kupa', 'Cup') : r.org === 'clan' ? L('Klan', 'Clan') : L('Tüm organizasyonlar', 'All competitions')}</div></div></div>; })}</div>
      <button className="btn full sec" onClick={() => { setOpen(false); go('discipline'); }}>{L('Disiplin Merkezi', 'Discipline Center')} ›</button></Modal>}
  </div>;
}
