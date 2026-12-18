import React, { useMemo, useState } from 'react';
import { Select } from './Select';
import type { Player } from '@fi/shared';
import { getLang } from '../i18n';
import { Modal, Flag, Bar, Icon } from './common';
import { PlayerCard } from './card';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const POS = ['GK', 'DEF', 'MID', 'FWD'] as const; const GRP: Record<string, string> = { GK: 'GK', CB: 'DEF', LB: 'DEF', RB: 'DEF', LWB: 'DEF', RWB: 'DEF', CDM: 'MID', CM: 'MID', CAM: 'MID', LM: 'MID', RM: 'MID', LW: 'FWD', RW: 'FWD', ST: 'FWD', CF: 'FWD' };

/** Modern oyuncu seçici: kapalıyken seçili oyuncunun kartı + özet, dokununca arama/mevkî filtreli kartlı liste. Yerel <Select> yerine. */
export function PlayerPicker({ players, value, onChange, label }: { players: Player[]; value: string; onChange: (id: string) => void; label?: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [pos, setPos] = useState<string>(''), [sort, setSort] = useState<'ovr' | 'pot' | 'age' | 'name'>('ovr');
  const cur = players.find((p) => p.id === value) || players[0];
  const rows = useMemo(() => players.filter((p) => (!pos || GRP[p.position] === pos) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'age' ? a.age - b.age : sort === 'pot' ? b.potential - a.potential : b.ovr - a.ovr), [players, q, pos, sort]);
  if (!cur) return null;
  return <>
    {label && <label>{label}</label>}
    <button type="button" className="pp-btn" onClick={() => setOpen(true)} aria-haspopup="dialog"><PlayerCard p={cur} variant="mini" /><span className="pp-txt"><b>{cur.name}</b><small>{cur.position} · {cur.age} · {cur.ovr}/{cur.potential}</small></span><Icon name="chevdown" size={18} /></button>
    {open && <Modal onClose={() => setOpen(false)}>
      <div className="pp-head"><input className="inp pp-q" placeholder={L('Futbolcu ara…', 'Search player…')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <div className="pp-chips">{[['', L('Hepsi', 'All')], ...POS.map((x) => [x, x])].map(([k, l]) => <button key={k} className={`pp-chip${pos === k ? ' on' : ''}`} onClick={() => setPos(k)}>{l}</button>)}</div>
        <div className="pp-chips">{([['ovr', L('Güç', 'OVR')], ['pot', L('Potansiyel', 'POT')], ['age', L('Yaş', 'Age')], ['name', L('İsim', 'Name')]] as const).map(([k, l]) => <button key={k} className={`pp-chip${sort === k ? ' on' : ''}`} onClick={() => setSort(k)}>{l}</button>)}</div></div>
      <div className="pp-list">{rows.length === 0 && <div className="sm mut">{L('Sonuç yok', 'No results')}</div>}{rows.map((p) => <button key={p.id} className={`pp-row${p.id === cur.id ? ' sel' : ''}`} onClick={() => { onChange(p.id); setOpen(false); }}>
        <PlayerCard p={p} variant="mini" /><span className="pp-txt"><b><Flag cc={p.nationality} /> {p.name}</b><small>{p.position} · {p.age} {L('yaş', 'y')} · {p.ovr}/{p.potential}</small><Bar v={p.fitness} kind={p.fitness < 40 ? 'r' : 'g'} /></span>{p.id === cur.id && <Icon name="check" size={22} style={{ color: '#ffcb2f' }} />}</button>)}</div>
      <button className="btn sec full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setOpen(false)}>{L('Kapat', 'Close')}</button>
    </Modal>}
  </>;
}
