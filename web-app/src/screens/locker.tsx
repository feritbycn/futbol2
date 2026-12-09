// 36/64 soyunma odası: oyuncu ruh hali (oynama/maaş/moral), kaptan, menajer güveni, takım konuşması/toplantı, söz/prim/açıklama, ayrılma istekleri.
import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as LR from '../game/locker';
import { Modal } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const col = (m: number) => (m >= 70 ? '#22c55e' : m >= 45 ? '#f59e0b' : '#ef4444');
const REASON: Record<LR.Reason, [string, string]> = { ok: ['Mutlu', 'Happy'], bench: ['Yedek kalmaktan mutsuz', 'Unhappy on the bench'], wage: ['Maaş beklentisi', 'Wage expectation'], play: ['Oynama süresi memnuniyeti', 'Playing-time satisfaction'], morale: ['Düşük moral', 'Low morale'] };
const err = (e?: string) => ({ cooldown: L('Şimdilik tekrar yapılamaz', 'On cooldown'), exists: L('Açık söz zaten var', 'Open promise exists'), already: L('Bu sezon verildi', 'Already given'), 'common.insufficient': L('Yetersiz bakiye', 'Insufficient funds'), low_trust: L('Menajer güveni yetersiz', 'Trust too low'), same: L('Zaten kaptan', 'Already captain') } as Record<string, string>)[e || ''] || e || 'err';
export function LockerRoom() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [sel, setSel] = useState<string | null>(null); const l = LR.lOf(s);
  const act = (f: (x: G.Save) => { ok: boolean; err?: string }, ok: string) => { const r = mut((x) => f(x as G.Save)); notify(r.ok ? ok : err(r.err)); };
  const list = s.players.map((p) => ({ p, m: LR.moodOf(s, p) })).sort((a, b) => a.m - b.m); const p = sel ? s.players.find((x) => x.id === sel) : null; const cap = s.players.find((x) => x.id === l.captain); const leaves = LR.openLeaves(s);
  return <Page title={L('Soyunma odası', 'Locker room')} back>
    <div className="card sm"><b>{L('Kaptan', 'Captain')}</b>: {cap ? cap.name : L('seçilmedi', 'none')} • {L('Menajer güveni', 'Manager trust')} %{l.trust} • {L('Kimya', 'Chemistry')} %{Math.round(s.chemistry)}</div>
    <div className="card"><b>{L('Takımla konuş', 'Team talk')}</b><div className="row2" style={{ gap: 6, marginTop: 6 }}>{([['motivate', L('Motive et', 'Motivate')], ['calm', L('Sakinleştir', 'Calm')], ['demand', L('Talep et', 'Demand')]] as const).map(([k, t]) => <button key={k} className="btn sm" style={{ minHeight: 44 }} onClick={() => act((x) => LR.teamTalk(x, k), L('Konuşma yapıldı', 'Talk given'))}>{t}</button>)}</div>
      <button className="btn sec sm full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => act((x) => LR.meeting(x), L('Takım toplantısı yapıldı', 'Meeting held'))}>{L('Takım toplantısı (kaptan ve motivasyon) — Planla', 'Team meeting — Plan')}</button></div>
    {leaves.length > 0 && <div className="card" style={{ borderLeft: '4px solid #ef4444' }}><b>{L('Ayrılma istekleri', 'Leave requests')}</b>{leaves.map((x) => <div key={x.id} className="row2 sm" style={{ gap: 6, marginTop: 6 }}><span style={{ flex: 1 }}>{x.name}</span><button className="btn sm" style={{ minHeight: 44 }} onClick={() => act((y) => LR.resolveLeave(y, x.id, 'persuade'), L('İkna edildi', 'Persuaded'))}>{L('İkna et', 'Persuade')}</button><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => act((y) => LR.resolveLeave(y, x.id, 'list'), L('Listeye alındı', 'Listed'))}>{L('Listeye al', 'List')}</button></div>)}</div>}
    {list.map(({ p: pl, m }) => <button key={pl.id} className="card row2 sm" style={{ width: '100%', minHeight: 44, textAlign: 'left', borderLeft: `4px solid ${col(m)}` }} onClick={() => setSel(pl.id)}><span style={{ flex: 1 }}><b>{pl.name}</b>{l.captain === pl.id && ' ©'} • {pl.position}<br /><span className="mut">{REASON[LR.reasonOf(s, pl)][getLang() === 'tr' ? 0 : 1]}</span></span><b style={{ color: col(m) }}>%{m}</b></button>)}
    {p && <Modal onClose={() => setSel(null)}><b>{p.name}</b><div className="sm">{L('Oynama', 'Playing time')} %{LR.satOf(s, p.id).play} • {L('Maaş', 'Wage')} %{LR.wageSat(s, p)} • {L('Moral', 'Morale')} %{Math.round(p.morale)} • {L('Son maçlar', 'Recent')}: {LR.satOf(s, p.id).recent.join(' ') || '-'}</div>
      <div className="grid2" style={{ gap: 6, margin: '8px 0' }}><button className="btn sm" style={{ minHeight: 44 }} onClick={() => act((x) => LR.explain(x, p.id), L('Durum açıklandı', 'Explained'))}>{L('Durumu açıkla', 'Explain')}</button><button className="btn sm" style={{ minHeight: 44 }} onClick={() => act((x) => LR.promiseStart(x, p.id), L('Söz verildi', 'Promise made'))}>{L('Oynatma sözü', 'Promise starts')}</button>
        <button className="btn sm" style={{ minHeight: 44 }} onClick={() => act((x) => LR.bonus(x, p.id), L('Prim verildi', 'Bonus paid'))}>{L('Prim', 'Bonus')} ({fmt(p.contract.salary * LR.BONUS_WEEKS)})</button><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => act((x) => LR.setCaptain(x, p.id), L('Kaptan atandı', 'Captain set'))}>{L('Kaptan yap', 'Make captain')}</button></div>
      <button className="btn sec full" style={{ minHeight: 44 }} onClick={() => setSel(null)}>{L('Kapat', 'Close')}</button></Modal>}
  </Page>;
}
