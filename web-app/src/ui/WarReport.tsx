// V4.3.181 — Klan maçı sonu raporu (normal maç sonu raporunun klan sürümü). Veriler sunucunun maç etkilerinden gelir.
import { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { pullWarFx } from '../game/warSquad';
import { Modal } from './common';

const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
const EVT: Record<string, [string, string]> = { goal: ['Gol', 'Goal'], penaltyScored: ['Penaltı golü', 'Penalty goal'], penaltyMissed: ['Kaçan penaltı', 'Missed penalty'], penaltySaved: ['Kurtarılan penaltı', 'Saved penalty'], penaltyAwarded: ['Penaltı kararı', 'Penalty awarded'], yellow: ['Sarı kart', 'Yellow card'], secondYellow: ['İkinci sarı → kırmızı', 'Second yellow'], red: ['Kırmızı kart', 'Red card'], injury: ['Sakatlık', 'Injury'], sub: ['Oyuncu değişikliği', 'Substitution'], offside: ['Ofsayt', 'Offside'], varReview: ['VAR incelemesi', 'VAR review'], varDecision: ['VAR kararı', 'VAR decision'], goalDisallowed: ['Gol iptal', 'Goal disallowed'] };
/** Maç raporu penceresi. key = `${warId}:${idx}`; etkiler henüz çekilmediyse sunucudan alınır. */
export function WarReport({ k, onClose }: { k: string; onClose: () => void }) {
  const rep = useStore((x) => ((x.save as any)?.warRep || []).find((r: any) => r.key === k)); const [wait, setWait] = useState(!rep);
  useEffect(() => { if (rep) return; let n = 0; const run = async () => { await pullWarFx(k.split(':')[0]); if (++n < 5 && !((useStore.getState().save as any)?.warRep || []).some((r: any) => r.key === k)) setTimeout(run, 2500); else setWait(false); }; void run(); }, [k]); // eslint-disable-line
  if (!rep) return <Modal onClose={onClose}><div className="sm mut" style={{ padding: 8 }}>{wait ? L('Maç raporu hazırlanıyor…', 'Preparing report…') : L('Maç raporu bulunamadı.', 'Report not found.')}</div><button className="btn sec full" style={{ minHeight: 44 }} onClick={onClose}>{L('Kapat', 'Close')}</button></Modal>;
  const fx = rep.fx; const mine = rep.mine === 'a'; const gf = mine ? rep.ga : rep.gb, ga = mine ? rep.gb : rep.ga; const pts = S.matchPoints(gf, ga); const res = gf > ga ? L('GALİBİYET', 'WIN') : gf === ga ? L('BERABERLİK', 'DRAW') : L('MAĞLUBİYET', 'LOSS');
  const tl = (e: any) => `${e.m}' ${L(...(EVT[e.t] || [e.t, e.t]))}${e.n ? ' — ' + e.n : ''}${e.a ? ` (${e.a})` : ''}`;
  const cards = fx.ev.filter((e: any) => ['yellow', 'secondYellow', 'red'].includes(e.t) && e.s === fx.side); const goals = fx.ev.filter((e: any) => ['goal', 'penaltyScored'].includes(e.t) && e.s === fx.side); const refs = fx.ev.filter((e: any) => ['varReview', 'varDecision', 'goalDisallowed', 'penaltyAwarded', 'penaltyMissed', 'penaltySaved', 'offside'].includes(e.t));
  return <Modal onClose={onClose}><div className="wrp" role="dialog" aria-label={L('Klan maçı raporu', 'Clan match report')}>
    <div className="wrp-h"><img src="./assets/klan-mac/logo.webp" alt="" width={26} height={26} /><b>{L('Klan Maçı Raporu', 'Clan Match Report')}</b></div>
    <div className="wrp-sc"><span>{res}</span><b>{gf} – {ga}</b><small className="gold">+{pts} {L('klan savaş puanı', 'war points')}</small></div>
    {fx.motm && <div className="card sm">{L('Maçın oyuncusu', 'Man of the match')}: <b>{fx.motm.name}</b></div>}
    <div className="card sm"><b>{L('Goller ve asistler', 'Goals & assists')}</b>{goals.length ? goals.map((e: any, i: number) => <div key={i}>{tl(e)}</div>) : <div className="mut">{L('Gol yok', 'No goals')}</div>}</div>
    <div className="card sm"><b>{L('Hakem ve VAR kararları', 'Referee & VAR decisions')}</b>{refs.length ? refs.slice(0, 14).map((e: any, i: number) => <div key={i}>{tl(e)}</div>) : <div className="mut">{L('Kayda değer karar yok', 'None')}</div>}</div>
    <div className="card sm"><b>{L('Kartlar', 'Cards')}</b>{cards.length ? cards.map((e: any, i: number) => <div key={i}>{tl(e)}</div>) : <div className="mut">{L('Kart yok', 'No cards')}</div>}{fx.bans.length > 0 && <div className="gold">{L('Klana özel ceza: ', 'Clan-only suspension: ')}{fx.bans.map((b: any) => `${(fx.players.find((p: any) => p.id === b.playerId)?.name) || b.playerId} (${b.matches} ${L('klan maçı', 'clan matches')})`).join(', ')}</div>}</div>
    <div className="card sm"><b>{L('Sakatlıklar', 'Injuries')}</b>{fx.injuries.length ? fx.injuries.map((x: any, i: number) => <div key={i}>{fx.players.find((p: any) => p.id === x.playerId)?.name || x.playerId} — {x.type} ({x.matches} {L('maç', 'matches')})</div>) : <div className="mut">{L('Sakatlık yok', 'None')}</div>}{fx.injuries.length > 0 && <div className="mut">{L('Sakatlıklar Takımım ve Sağlık Merkezi ekranlarına işlendi.', 'Injuries were added to My Team and the Health Center.')}</div>}</div>
    <div className="card sm"><b>{L('Oyuncu performansları ve kondisyon', 'Player ratings & fitness')}</b><div className="wrp-t">{fx.players.slice().sort((a: any, b: any) => b.rating - a.rating).map((p: any) => { const f = rep.fit?.[p.id]; return <div key={p.id} className="wrp-r"><span className="sp">{p.name} <small className="mut">{p.pos} · {p.minutes}'</small></span><b>{p.rating.toFixed(1)}</b><span className="mut">{f ? `${f[0]}→${f[1]}` : `${Math.round(p.fitnessEnd)}`}</span></div>; })}</div></div>
    <div className="sm mut">{L(`Moral değişimi: ${fx.moraleDelta > 0 ? '+' : ''}${fx.moraleDelta}. Kondisyon ve yorgunluk normal kariyer maçlarını da etkiler.`, `Morale ${fx.moraleDelta > 0 ? '+' : ''}${fx.moraleDelta}.`)}</div>
    <button className="btn full" style={{ minHeight: 46 }} onClick={onClose}>{L('Kapat', 'Close')}</button></div></Modal>;
}
