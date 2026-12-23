// V4.3.217: Maaş talepleri — mevcut talep/pazarlık kuralları (game/wageReq) aynen kullanılır; bu dosya yalnız sunumdur.
import React, { useState } from 'react';
import { matchDay } from '@fi/shared';
import * as G from '../game/state';
import * as W from '../game/wageReq';
import * as Cal from '../game/calendar';
import { liveMatchId } from '../game/live';
import { getLang, t } from '../i18n';
import { useStore } from '../game/store';
import { Icon, PlayerCard } from '../ui/common';
import { Page, PlayerDetail } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const CAUSE: Record<W.Cause, [string, string]> = { topScorer: ['Gol kralı adayı', 'Top scorer'], performance: ['Yüksek performans', 'High performance'], offer: ['Başka kulüpten teklif', 'Offer from another club'] };
const TR: Record<W.Trait, [string, string]> = { ambitious: ['Hırslı', 'Ambitious'], loyal: ['Sadık', 'Loyal'], aggressive: ['Agresif', 'Aggressive'], professional: ['Profesyonel', 'Professional'] };
const ERR: Record<string, [string, string]> = { in_match: ['Aktif maçta yapılamaz.', 'Not during a match.'], below_current: ['Teklif mevcut maaşın altında.', 'Below current wage.'], no_more: ['Pazarlık hakkı bitti.', 'No more tries.'], already_postponed: ['Zaten ertelendi.', 'Already postponed.'], none: ['Bu talep artık açık değil.', 'This request is no longer open.'], gone: ['Futbolcu artık kadronda değil.', 'The player is no longer in your squad.'] };
const nf = (n: number) => Math.round(n || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
/** Ekrandaki tutarlar tek yerden: istenen (varsa oyuncunun karşı teklifi), fark, yüzde ve bizim karşı teklifimiz (%90, onluğa yuvarlı — mevcut kural). */
export function wageView(r: Pick<W.Req, 'cur' | 'ask' | 'counter'>) { const ask = r.counter ?? r.ask; return { cur: r.cur, ask, diff: ask - r.cur, pct: r.cur > 0 ? Math.round(((ask - r.cur) / r.cur) * 100) : 0, offer: Math.round((ask * 0.9) / 10) * 10 }; }

export function WageReqScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const w = W.wOf(s); const list = w.reqs.filter((r) => r.status === 'open' && s.players.some((p) => p.id === r.pid)); const [det, setDet] = useState<string | null>(null); const lg = getLang() === 'tr' ? 'tr' : 'en';
  const run = (f: (x: G.Save) => any, ok: string) => { const r = mut((x: G.Save) => f(x)) as any; notify(r.ok ? (r.result === 'counter' ? `${L('Oyuncunun karşı teklifi', 'Player counter')}: ${nf(r.salary)} ${L('Altın', 'Gold')}` : r.result === 'accepted' ? L('Karşı teklifin kabul edildi', 'Your counter was accepted') : r.result === 'refused' ? L('Oyuncu reddetti', 'Player refused') : ok) : (ERR[r.err] ? L(...ERR[r.err]) : String(r.err))); };
  const live = !!liveMatchId(); const dp = det ? s.players.find((x) => x.id === det) : undefined; const prom = w.tprom.filter((x) => x.status === 'open');
  const Info = ({ ic, k, v }: { ic: string; k: string; v: React.ReactNode }) => <div className="wgq-i"><Icon name={ic} size={14} /><span><small>{k}</small><b>{v}</b></span></div>;
  return <Page title={L('Maaş Talepleri', 'Wage Requests')} back>
    {dp && <PlayerDetail p={dp} ctx="squad" onClose={() => setDet(null)} />}
    {live && list.length > 0 && <div className="wgq-live span2"><Icon name="lock" size={13} /> {L('Maç sürüyor: kabul ve karşı teklif maç bitince açılır.', 'Match in progress: accept and counter unlock after the match.')}</div>}
    {!list.length && <div className="wgq-prom span2"><Icon name="handshake" size={20} /><div><b>{L('Bekleyen maaş talebi yok', 'No open wage requests')}</b><small>{L('Otomatik yönetim talepleri asla kabul etmez; son tarihte talebin süresi dolar.', 'Auto-management never accepts; requests expire at the deadline.')}</small></div></div>}
    {list.map((r) => { const p = s.players.find((x) => x.id === r.pid)!; const v = wageView(r); const late = r.deadline > 900; const left = r.deadline - s.round;
      return <article key={r.id} className="wgq span2" aria-label={`${p.name} ${L('maaş talebi', 'wage request')}`}>
        <button className="wgq-card" onClick={() => setDet(p.id)} aria-label={L(`${p.name} ayrıntıları`, `${p.name} details`)}><PlayerCard p={p} variant="large" width={122} hideStatus /></button>
        <div className="wgq-b">
          <div className="wgq-h"><b>{p.name}</b><span>{t(`pos.${p.position}`)}</span><em>{L(...TR[W.traitOf(p)])}</em></div>
          <div className="wgq-pay">
            <div><small>{L('Mevcut maaş', 'Current wage')}</small><b>{nf(v.cur)}</b><i>{L('Altın / hafta', 'Gold / week')}</i></div>
            <span className="wgq-ar" aria-hidden="true">›</span>
            <div className="ask"><small>{r.counter ? L('Oyuncunun son teklifi', 'Player’s final ask') : L('Talep edilen maaş', 'Requested wage')}</small><b>{nf(v.ask)}</b><i>{L('Altın / hafta', 'Gold / week')}</i></div>
            <div className="up"><small>{L('Haftalık artış', 'Weekly rise')}</small><b>+{nf(v.diff)}</b><i>%{v.pct} {L('zam', 'rise')}</i></div>
          </div>
          <div className="wgq-g">
            <Info ic="chat" k={L('Talep nedeni', 'Reason')} v={L(...CAUSE[r.cause])} />
            <Info ic="clock" k={L('Son karar', 'Deadline')} v={late ? L('Sezon sonu', 'Season end') : <>{Cal.dateStr(s, matchDay(r.deadline), lg)}<u>{left > 0 ? L(`${left} hafta kaldı`, `${left} wk left`) : L('bu hafta', 'this week')}</u></>} />
            <Info ic="captain" k={L('Liderlik', 'Leadership')} v={W.leadership(p)} />
          </div>
        </div>
        <div className="wgq-f">
          <button className="btn" disabled={live} onClick={() => run((x) => W.accept(x, r.id), L('Kabul edildi', 'Accepted'))}>{L('Kabul Et', 'Accept')}</button>
          <button className="btn sec" disabled={live} onClick={() => run((x) => W.counter(x, r.id, v.offer), '')}>{L('Karşı Teklif', 'Counter')}<small>{nf(v.offer)}</small></button>
          <button className="btn sec" disabled={late} onClick={() => run((x) => W.postpone(x, r.id), L('Sezon sonuna ertelendi', 'Postponed'))}>{late ? L('Ertelendi', 'Postponed') : L('Sezon Sonuna Ertele', 'Postpone to Season End')}</button>
          <button className="btn wgq-no" onClick={() => run((x) => W.refuse(x, r.id), L('Reddedildi', 'Refused'))}>{L('Reddet', 'Refuse')}</button>
        </div>
      </article>; })}
    <section className="wgq-prom span2"><Icon name="swap" size={20} /><div><b>{L('Transfer sözü', 'Transfer promise')}</b><small>{L('Söz verilen oyuncu sezon sonuna kadar satılmazsa moral ve yönetim güveni düşer.', 'If a promised player is not sold by season end, morale and board trust drop.')}</small>
      {prom.length > 0 ? <span className="wgq-pl">{prom.map((x) => { const p = s.players.find((y) => y.id === x.pid); return p ? <button key={x.id} onClick={() => setDet(p.id)}>{p.name}</button> : null; })}</span> : <small className="mut">{L('Şu anda verilmiş söz yok.', 'No active promises.')}</small>}</div></section>
  </Page>;
}
