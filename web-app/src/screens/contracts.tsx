// 34/64 sözleşme merkezi: kalan gün/uyarı, maaş talebi + teklif, serbest kalma, ön sözleşme, geçmiş kayıt, kadro kuralı.
import { useSubPage } from '../game/friendsLive';
import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as K from '../game/contracts';
import * as WM from '../game/worldmkt';
import { Modal } from '../ui/common';
import { ContractTable, ContractDetail } from '../ui/ContractTable';
import * as F from '../game/contractFlow';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const COL: Record<K.CStatus, string> = { ok: '#22c55e', warn: '#f59e0b', urgent: '#ef4444', expired: '#9ca3af' };
export function ContractCenter() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const prm = (useStore((x) => x.params) || {}) as { pid?: string }; const [sel, setSel] = useState<string | null>(prm.pid || null); const [tab, setTab] = useState<'mine' | 'bulk' | 'td' | 'pre' | 'log'>('mine'); useSubPage('contracts', tab);
  const list = [...s.players].filter((p) => (p as any)._loanLeft == null).sort((a, b) => K.daysLeft(s, a) - K.daysLeft(s, b)); const p = sel ? s.players.find((x) => x.id === sel) : null; const rule = K.squadRule(s); const cs = K.cOf(s);
  const open = (id: string) => setSel(id);
  const pre = tab === 'pre' ? K.preCandidates(s, 25) : [];
  return <Page title={L('Sözleşme merkezi', 'Contract center')} back>
    <div className="card sm"><b>{L('Kadro kuralı', 'Squad rule')}</b><br />{L(`Sezon sonunda ${rule.leaving} oyuncunun sözleşmesi bitiyor; yenilenmezse serbest kalır. Kadro en az ${rule.min} oyuncu olmalı${rule.autoFill ? ': eksik kalırsa serbest pazardan en ucuz uygun oyuncular 1 sezonluk alınır.' : '.'}`, `${rule.leaving} contracts end at season end; unrenewed players become free agents. Minimum squad ${rule.min}${rule.autoFill ? ': a shortfall is filled with cheap free agents for 1 season.' : '.'}`)}</div>
    <div className="row2" style={{ gap: 6, margin: '6px 0' }}>{([['mine', L('Oyuncularım', 'My players')], ['bulk', L('Toplu yenileme', 'Bulk renewal')], ['td', L('Teknik direktör', 'Head coach')], ['pre', L('Ön sözleşme', 'Pre-contract')], ['log', L('Geçmiş', 'History')]] as const).map(([k, l]) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'mine' && list.map((pl) => { const st = K.statusOf(s, pl), d = K.daysLeft(s, pl); return <button key={pl.id} className="card row2 sm" style={{ width: '100%', minHeight: 44, textAlign: 'left', borderLeft: `4px solid ${COL[st]}` }} onClick={() => open(pl.id)}><span style={{ flex: 1 }}><b>{pl.name}</b> • {pl.position} • {pl.ovr}<br /><span className="mut">{st === 'expired' ? L('Sözleşme sona erdi', 'Expired') : `${d} ${L('gün kaldı', 'days left')} (${pl.contract.seasonsLeft} ${L('sezon', 'seasons')})`} • {fmt(pl.contract.salary)} Altın/{L('hf', 'wk')}</span></span><span style={{ color: COL[st] }}>{st === 'ok' ? L('Yenile', 'Renew') : st === 'warn' ? L('Uyarı', 'Warning') : st === 'urgent' ? L('Acil', 'Urgent') : L('Serbest', 'Free')}</span></button>; })}
    {tab === 'bulk' && <ContractTable />}
    {tab === 'pre' && <><div className="sm mut">{L('Son sözleşme sezonundaki rakip oyuncular: imza primi şimdi ödenir, oyuncu sezon sonunda katılır.', 'Players in their last contract season: the fee is paid now; they join at season end.')}</div>{pre.length === 0 && <div className="card sm mut">{L('Uygun aday yok', 'No candidates')}</div>}
      {pre.map(({ p: pl, club, demand }) => <div key={pl.id} className="card row2 sm"><span style={{ flex: 1 }}><b>{pl.name}</b> • {pl.position} • {pl.age} • {pl.ovr}<br /><span className="mut">{WM.clubName(s, club)} • {fmt(demand)} Altın/{L('hf', 'wk')}</span></span><button className="btn sm" style={{ minHeight: 44 }} onClick={() => { const r = mut((x) => K.signPre(x as G.Save, pl.id, { salary: demand, seasons: 3 })); notify(r.ok ? L('Ön sözleşme imzalandı', 'Pre-contract signed') : r.err || 'err'); }}>{L('İmzala', 'Sign')}</button></div>)}
      {cs.pre.length > 0 && <div className="card sm"><b>{L('Bekleyen ön sözleşmeler', 'Pending pre-contracts')}</b>{cs.pre.map((x) => <div key={x.id}>{WM.playerOf(s, x.id)?.name} • {L('sezon', 'season')} {x.season} • {fmt(x.salary)} Altın/{L('hf', 'wk')}</div>)}</div>}</>}
    {tab === 'log' && <div className="card sm">{cs.log.length === 0 ? <span className="mut">{L('Kayıt yok', 'No records')}</span> : cs.log.map((l, i) => <div key={i}>{L('Sezon', 'S')}{l.season}: {l.name} • {l.kind === 'renew' ? L('yenilendi', 'renewed') : l.kind === 'expire' ? L('serbest kaldı', 'expired') : l.kind === 'pre' ? L('ön sözleşme', 'pre-contract') : l.kind === 'autofill' ? L('kadro dolgusu', 'squad fill') : l.kind} • {fmt(l.salary)} Altın/{L('hf', 'wk')}</div>)}</div>}
    {tab === 'td' && <TdContract />}
    {sel && <ContractDetail id={sel} onClose={() => setSel(null)} />}
  </Page>;
}

/** TD sözleşmesi: kart, GEN, yıldız, seviye, maaş, süre, performans, yeni talep. Devam ediyorsa tekrar ücret yok; bitiyorsa yenile veya yeni TD seç. */
function TdContract() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const q = F.coachContract(s);
  if (!q) return <div className="card sm"><b>{L('Teknik direktör yok', 'No head coach')}</b><div className="sm mut">{L('Yeni bir teknik direktör seçebilirsin.', 'You can hire a head coach.')}</div><button className="btn full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => go('coachHub')}>{L('TD Merkezi', 'Coach hub')}</button></div>;
  const c = q.c; const wp = Math.round(c.rec.m ? (c.rec.w / c.rec.m) * 100 : 0);
  const renew = (n: 1 | 2) => { const r = mut((x: G.Save) => F.renewCoach(x, n)) as { ok: boolean; err?: string }; notify(r.ok ? L('TD sözleşmesi yenilendi', 'Coach contract renewed') : r.err === 'transfer.noMoney' ? L('Yetersiz bakiye', 'Insufficient funds') : L('Yenilenemedi', 'Could not renew')); };
  return <div className="card sm"><b>{c.name}</b> • {'★'.repeat(c.stars)} • {L('GEN', 'OVR')} {c.gen} • {L('Seviye', 'Level')} {c.level}
    <div style={{ margin: '4px 0' }}>{L('Maaş', 'Wage')}: <b>{fmt(c.salary)} Altın/{L('hf', 'wk')}</b> • {L('Kalan', 'Left')}: <b>{q.seasonsLeft} {L('sezon', 'season(s)')}</b> • {L('Performans', 'Record')}: {c.rec.w}G {c.rec.d}B {c.rec.l}M (%{wp})</div>
    {q.ending ? <><div className="mut">{L(`Sözleşme bu sezon bitiyor. Yeni talep: ${fmt(q.req)} Altın/hf., imza parası ${fmt(q.fee)} Altın.`, `Contract ends this season. New request: ${fmt(q.req)}/wk, signing fee ${fmt(q.fee)}.`)}</div>
      <div className="row2" style={{ gap: 6, marginTop: 6 }}><button className="btn" style={{ minHeight: 44 }} onClick={() => renew(1)}>{L('1 sezon yenile', 'Renew 1 season')}</button><button className="btn" style={{ minHeight: 44 }} onClick={() => renew(2)}>{L('2 sezon yenile', 'Renew 2 seasons')}</button></div>
      <button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => go('coachHub')}>{L('Yeni TD seç', 'Choose a new coach')}</button></> : <div className="mut">{L('Sözleşme sürüyor: yenileme ücreti alınmaz.', 'Contract is running: no renewal fee.')}</div>}
  </div>;
}
