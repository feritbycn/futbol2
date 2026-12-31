// V4.3.260 — Maç sonu taktik analiz raporu (motorun gerçek maç verileri) ve ana takıma uygulama.
import React from 'react';
import * as S from '@fi/shared';
import type { MatchConfig, MatchResult } from '@fi/match-engine';
import { useStore } from '../game/store';
import * as AR from '../game/arena';
import { Modal } from '../ui/common';
import { applyLab } from './arenaUi';
const L = AR.L; const NM: Record<string, [string, string]> = { atk: ['Hücum', 'Attack'], def: ['Savunma', 'Defence'], press: ['Pres', 'Press'], pass: ['Pas', 'Passing'] };
export function ArenaReport({ r, cfg, tac, form, canApply, onClose }: { r: MatchResult; cfg: MatchConfig; tac: S.Tactics; form: string; canApply: boolean; onClose: () => void }) {
  const p = AR.report(r, cfg, 'home', tac); const save = useStore((x) => x.save) as any; const fs = p.flank[0] + p.flank[1] + p.flank[2];
  return <Modal onClose={onClose}><h3 style={{ marginTop: 0 }}>{L('Taktik Analiz Raporu', 'Tactical Report')} · {r.score[0]}-{r.score[1]}</h3>
    <div className="arr-g">{p.grades.map((g) => <div key={g.k}><span><b>{L(...NM[g.k])}</b><em>{g.v}/100</em></span><i><u style={{ width: `${g.v}%` }} /></i><small>{g.note}</small></div>)}</div>
    <div className="arr-c"><div><b className="ok">{L('İyi çalışanlar', 'What worked')}</b>{p.good.map((x) => <p key={x}>{x}</p>)}{p.bad.length > 0 && <><b className="bad">{L('Sorunlar', 'Problems')}</b>{p.bad.map((x) => <p key={x}>{x}</p>)}</>}</div><div><b className="gold">{L('Öneriler', 'Suggestions')}</b>{p.tips.map((x) => <p key={x}>{x}</p>)}{fs > 0 && <p className="mut">{L(`Şut bölgesi: sol ${p.flank[0]}, orta ${p.flank[1]}, sağ ${p.flank[2]}`, `Shot zones: left ${p.flank[0]}, centre ${p.flank[1]}, right ${p.flank[2]}`)}</p>}</div></div>
    <b className="sm">{L('Futbolcuların mevki performansı', 'Performance by position')}</b><div className="arr-p">{p.players.map((x) => <div key={x.id}><em>{x.pos}</em><span>{x.name}</span><small className={x.fit < 85 ? 'bad' : ''}>%{x.fit} · {x.ovr}{x.eff !== x.ovr ? ` → ${x.eff}` : ''}</small><b>{x.rating ? x.rating.toFixed(1) : '—'}</b></div>)}</div>
    <div className="grid2" style={{ gap: 6, marginTop: 8 }}>{canApply && <button className="btn" onClick={() => void applyLab({ formationId: form, lineupIds: AR.labOf(save).lineupIds, tactics: tac })}>{L('Ana Takıma Uygula', 'Apply to Main Team')}</button>}<button className="btn sec" onClick={onClose}>{L('Kapat', 'Close')}</button></div>
  </Modal>;
}
