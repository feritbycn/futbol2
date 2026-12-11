// 34/64 sözleşme merkezi: kalan gün/uyarı, maaş talebi + teklif, serbest kalma, ön sözleşme, geçmiş kayıt, kadro kuralı.
import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as K from '../game/contracts';
import * as WM from '../game/worldmkt';
import { Modal } from '../ui/common';
import { ContractTable } from '../ui/ContractTable';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const COL: Record<K.CStatus, string> = { ok: '#22c55e', warn: '#f59e0b', urgent: '#ef4444', expired: '#9ca3af' };
export function ContractCenter() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [sel, setSel] = useState<string | null>(null); const [sal, setSal] = useState(0); const [yrs, setYrs] = useState(2); const [msg, setMsg] = useState(''); const [tab, setTab] = useState<'mine' | 'bulk' | 'pre' | 'log'>('mine');
  const list = [...s.players].filter((p) => (p as any)._loanLeft == null).sort((a, b) => K.daysLeft(s, a) - K.daysLeft(s, b)); const p = sel ? s.players.find((x) => x.id === sel) : null; const rule = K.squadRule(s); const cs = K.cOf(s);
  const open = (id: string) => { const pl = s.players.find((x) => x.id === id)!; setSel(id); setYrs(2); setSal(K.demand(s, pl, 2)); setMsg(''); };
  const send = () => { const r = mut((x) => K.offer(x as G.Save, sel!, { salary: sal, seasons: yrs })); if (r.status === 'accepted') { notify(L('Sözleşme yenilendi', 'Contract renewed')); setSel(null); } else if (r.status === 'counter') { setMsg(L(`Oyuncu talebi: ${fmt(r.salary!)} TL/hafta`, `Player demands ${fmt(r.salary!)}/wk`)); setSal(r.salary!); } else setMsg(r.err || L('Reddedildi', 'Refused')); };
  const pre = tab === 'pre' ? K.preCandidates(s, 25) : [];
  return <Page title={L('Sözleşme merkezi', 'Contract center')} back>
    <div className="card sm"><b>{L('Kadro kuralı', 'Squad rule')}</b><br />{L(`Sezon sonunda ${rule.leaving} oyuncunun sözleşmesi bitiyor; yenilenmezse serbest kalır. Kadro en az ${rule.min} oyuncu olmalı${rule.autoFill ? ': eksik kalırsa serbest pazardan en ucuz uygun oyuncular 1 sezonluk alınır.' : '.'}`, `${rule.leaving} contracts end at season end; unrenewed players become free agents. Minimum squad ${rule.min}${rule.autoFill ? ': a shortfall is filled with cheap free agents for 1 season.' : '.'}`)}</div>
    <div className="row2" style={{ gap: 6, margin: '6px 0' }}>{([['mine', L('Oyuncularım', 'My players')], ['bulk', L('Toplu yenileme', 'Bulk renewal')], ['pre', L('Ön sözleşme', 'Pre-contract')], ['log', L('Geçmiş', 'History')]] as const).map(([k, l]) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'mine' && list.map((pl) => { const st = K.statusOf(s, pl), d = K.daysLeft(s, pl); return <button key={pl.id} className="card row2 sm" style={{ width: '100%', minHeight: 44, textAlign: 'left', borderLeft: `4px solid ${COL[st]}` }} onClick={() => open(pl.id)}><span style={{ flex: 1 }}><b>{pl.name}</b> • {pl.position} • {pl.ovr}<br /><span className="mut">{st === 'expired' ? L('Sözleşme sona erdi', 'Expired') : `${d} ${L('gün kaldı', 'days left')} (${pl.contract.seasonsLeft} ${L('sezon', 'seasons')})`} • {fmt(pl.contract.salary)} TL/{L('hf', 'wk')}</span></span><span style={{ color: COL[st] }}>{st === 'ok' ? L('Yenile', 'Renew') : st === 'warn' ? L('Uyarı', 'Warning') : st === 'urgent' ? L('Acil', 'Urgent') : L('Serbest', 'Free')}</span></button>; })}
    {tab === 'bulk' && <ContractTable />}
    {tab === 'pre' && <><div className="sm mut">{L('Son sözleşme sezonundaki rakip oyuncular: imza primi şimdi ödenir, oyuncu sezon sonunda katılır.', 'Players in their last contract season: the fee is paid now; they join at season end.')}</div>{pre.length === 0 && <div className="card sm mut">{L('Uygun aday yok', 'No candidates')}</div>}
      {pre.map(({ p: pl, club, demand }) => <div key={pl.id} className="card row2 sm"><span style={{ flex: 1 }}><b>{pl.name}</b> • {pl.position} • {pl.age} • {pl.ovr}<br /><span className="mut">{WM.clubName(s, club)} • {fmt(demand)} TL/{L('hf', 'wk')}</span></span><button className="btn sm" style={{ minHeight: 44 }} onClick={() => { const r = mut((x) => K.signPre(x as G.Save, pl.id, { salary: demand, seasons: 3 })); notify(r.ok ? L('Ön sözleşme imzalandı', 'Pre-contract signed') : r.err || 'err'); }}>{L('İmzala', 'Sign')}</button></div>)}
      {cs.pre.length > 0 && <div className="card sm"><b>{L('Bekleyen ön sözleşmeler', 'Pending pre-contracts')}</b>{cs.pre.map((x) => <div key={x.id}>{WM.playerOf(s, x.id)?.name} • {L('sezon', 'season')} {x.season} • {fmt(x.salary)} TL/{L('hf', 'wk')}</div>)}</div>}</>}
    {tab === 'log' && <div className="card sm">{cs.log.length === 0 ? <span className="mut">{L('Kayıt yok', 'No records')}</span> : cs.log.map((l, i) => <div key={i}>{L('Sezon', 'S')}{l.season}: {l.name} • {l.kind === 'renew' ? L('yenilendi', 'renewed') : l.kind === 'expire' ? L('serbest kaldı', 'expired') : l.kind === 'pre' ? L('ön sözleşme', 'pre-contract') : l.kind === 'autofill' ? L('kadro dolgusu', 'squad fill') : l.kind} • {fmt(l.salary)} TL/{L('hf', 'wk')}</div>)}</div>}
    {p && <Modal onClose={() => setSel(null)}><b>{p.name}</b><div className="sm">{L('Kalan', 'Left')}: {K.daysLeft(s, p)} {L('gün', 'days')} • {L('Mevcut maaş', 'Current wage')}: {fmt(p.contract.salary)} TL/{L('hf', 'wk')}<br />{L('Talep', 'Demand')}: {fmt(K.demand(s, p, yrs))} TL/{L('hf', 'wk')} • {L('İmza primi', 'Signing fee')}: {fmt(Math.round(sal * 2))} TL</div>
      <div className="grid2" style={{ margin: '6px 0' }}><input className="inp" type="number" style={{ minHeight: 44 }} value={sal} onChange={(e) => setSal(Number(e.target.value))} /><select value={yrs} onChange={(e) => setYrs(Number(e.target.value))} style={{ minHeight: 44 }}>{[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y} {L('sezon', 'seasons')}</option>)}</select></div>
      <button className="btn full" style={{ minHeight: 44 }} onClick={send}>{L('Sözleşme teklif et', 'Offer contract')}</button>{msg && <div className="sm gold" style={{ marginTop: 6 }}>{msg}</div>}<button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => setSel(null)}>{L('Kapat', 'Close')}</button></Modal>}
  </Page>;
}
