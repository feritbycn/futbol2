import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as W from '../game/watch';
import { Page } from './main';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const KEY: Record<string, [string, string]> = { age: ['Yaş', 'Age'], pos: ['Mevki', 'Position'], ovr: ['GEN', 'OVR'], pot: ['Potansiyel', 'Potential'], pace: ['Hız', 'Pace'], shoot: ['Şut', 'Shooting'], pass: ['Pas', 'Passing'], dribble: ['Top sürme', 'Dribbling'], defend: ['Defans', 'Defending'], physical: ['Fizik', 'Physical'], salary: ['Maaş', 'Salary'], value: ['Değer', 'Value'], contract: ['Sözleşme (sezon)', 'Contract (seasons)'], 'gk.div': ['Plonjon', 'Diving'], 'gk.han': ['Yakalama', 'Handling'], 'gk.kic': ['Dağıtım', 'Distribution'], 'gk.ref': ['Refleks', 'Reflexes'], 'gk.spd': ['Hız', 'Pace'], 'gk.pos': ['Konum', 'Positioning'] };
const fmt = (k: string, v: number | string) => (k === 'salary' || k === 'value') && typeof v === 'number' ? money(v) : String(v);

/** Takip listesi (kalıcı, kimlik bazlı), arama/filtre, iki oyuncu karşılaştırma, isteğe bağlı fiyat değişimi bildirimi. */
export function WatchScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), go = useStore((x) => x.go);
  const [q, setQ] = useState(''), [pos, setPos] = useState('ALL'), [pick, setPick] = useState<string[]>([]); const rows = W.rows(s, { q, pos }); const cmp = pick.length === 2 ? W.compare(s, pick[0], pick[1]) : null; const on = W.wOf(s).notify;
  const toggle = (id: string) => setPick((p) => p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1], id] : [...p, id]);
  return <Page title={L('Takip ve karşılaştırma', 'Watchlist and compare')} back>
    <div className="row2" style={{ gap: 6 }}><input className="inp" style={{ flex: 1, minHeight: 44 }} placeholder={L('Takipte ara', 'Search watchlist')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L('Ara', 'Search')} /><Select value={pos} onChange={(e) => setPos(e.target.value)} style={{ minHeight: 44 }}>{['ALL', 'GK', 'DEF', 'MID', 'ATT'].map((g) => <option key={g} value={g}>{g === 'ALL' ? L('Hepsi', 'All') : g}</option>)}</Select></div>
    <label className="card row sm" style={{ gap: 8, marginTop: 6 }}><input type="checkbox" checked={on} onChange={(e) => mut((x: G.Save) => W.setNotify(x, e.target.checked))} /><span>{L(`Fiyat değişimi bildirimi (gerçek piyasa değeri ±%${W.THRESHOLD * 100} ve üzeri)`, `Price-change alerts (real market value ±${W.THRESHOLD * 100}% or more)`)}</span></label>
    {rows.length === 0 && <div className="card sm mut">{L('Takip listesi boş. Transfer ekranında kalp simgesiyle oyuncu ekleyin.', 'Empty. Add players with the heart on the Transfer screen.')} <button className="btn sm" onClick={() => go('transfer')}>{L('Transfer', 'Transfer')}</button></div>}
    {rows.map((r) => <div key={r.id} className="card row" style={{ gap: 8, borderColor: pick.includes(r.id) ? 'var(--gold,#e8b923)' : undefined }}>
      <div className="sp"><b>{r.p ? r.p.name : r.id}</b>{r.p && <div className="sm">{r.p.position} • {r.p.age} {L('yaş', 'y')} • {r.p.ovr} {L('GEN', 'OVR')} • {money(r.price!)}</div>}
        <div className="sm mut">{!r.p ? L('Oyuncu kaydı bulunamadı', 'Player record missing') : r.mine ? L('Kadromuzda', 'In our squad') : r.club ? r.clubName : L('Serbest', 'Free agent')}{r.listed ? ` • ${L('pazarda', 'listed')}` : ''}{r.delta ? ` • ${r.delta > 0 ? '▲' : '▼'} ${money(Math.abs(r.delta))}` : ''}</div></div>
      <button className="btn sm" aria-pressed={pick.includes(r.id)} onClick={() => toggle(r.id)}>{pick.includes(r.id) ? '✓' : L('Seç', 'Pick')}</button><button className="btn sec sm" onClick={() => { setPick((p) => p.filter((x) => x !== r.id)); mut((x: G.Save) => W.toggle(x, r.id)); }}>{L('Bırak', 'Unfollow')}</button></div>)}
    <div className="sm mut" style={{ margin: '6px 0' }}>{pick.length < 2 ? L(`Karşılaştırmak için ${2 - pick.length} oyuncu daha seçin.`, `Pick ${2 - pick.length} more to compare.`) : ''}</div>
    {cmp && <div className="card" role="table" aria-label={L('Karşılaştırma', 'Comparison')}><div className="row" style={{ fontWeight: 700 }}><span style={{ flex: 1 }}>{cmp.a.name}</span><span style={{ flex: 1, textAlign: 'center' }}>{L('Özellik', 'Stat')}</span><span style={{ flex: 1, textAlign: 'end' }}>{cmp.b.name}</span></div>
      {cmp.rows.map((r) => <div key={r.key} className="row sm" style={{ marginTop: 4 }}><span style={{ flex: 1, fontWeight: r.better === 'a' ? 700 : 400, color: r.better === 'a' ? 'var(--green,#3ecf8e)' : undefined }}>{fmt(r.key, r.a)}</span><span style={{ flex: 1, textAlign: 'center' }} className="mut">{L(...(KEY[r.key] || [r.key, r.key]))}</span><span style={{ flex: 1, textAlign: 'end', fontWeight: r.better === 'b' ? 700 : 400, color: r.better === 'b' ? 'var(--green,#3ecf8e)' : undefined }}>{fmt(r.key, r.b)}</span></div>)}
      {cmp.mixed && <div className="sm mut" style={{ marginTop: 6 }}>{L('Kaleci ve saha oyuncusu: yalnız ortak ölçütler karşılaştırıldı.', 'Goalkeeper vs outfield: only shared measures compared.')}</div>}</div>}
  </Page>;
}
