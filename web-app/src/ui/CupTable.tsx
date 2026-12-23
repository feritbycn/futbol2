// V4.3.213: kupa geçmişi tablosu (Kupalar ekranı + Kupa müzesi) — gerçek arşiv kayıtları; şampiyonlukta altın kupa simgesi.
import React from 'react';
import { getLang } from '../i18n';
import * as Cups from '../game/cups';
import * as P from '../game/prizes';
import * as G from '../game/state';
import type { CupKind } from '@fi/shared';
import { useStore } from '../game/store';
import { Icon } from './common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PLACE: Record<string, [string, string]> = { champion: ['Şampiyon', 'Champion'], final: ['Finalist', 'Finalist'], semi: ['Yarı final', 'Semi-final'], quarter: ['Çeyrek final', 'Quarter-final'], knockout: ['Eleme turu', 'Knockout'], group: ['Grup aşaması', 'Group stage'] };
export function CupHistory({ onPick }: { onPick?: (a: Cups.CupRecord) => void }) {
  const s = useStore((x) => x.save as G.Save); const rows = [...Cups.cupsOf(s).archive].sort((a, b) => b.season - a.season || b.day - a.day);
  if (!rows.length) return <div className="sm mut">{L('Henüz tamamlanan kupa yok.', 'No finished cups yet.')}</div>;
  return <div className="lt-scroll"><table className="lt ct"><thead><tr><th>{L('Sezon', 'Season')}</th><th className="l">{L('Turnuva', 'Tournament')}</th><th className="l">{L('Aşama', 'Stage')}</th><th className="l">{L('Sonuç', 'Result')}</th>{onPick && <th />}</tr></thead>
    <tbody>{rows.map((a) => <tr key={a.id} className={a.place === 'champion' ? 'champ' : ''}><td>{a.season}</td><td className="l">{Cups.CUP_NAME_TR[a.cup]}</td>
      <td className="l"><span className="ct-s">{a.place === 'champion' && <Icon name="trophy" size={17} style={{ color: '#f6c647' }} />}{L(...(PLACE[a.place] || ['Katılım', 'Entered']))}</span></td>
      <td className="l">{a.opp ? `${G.clubDef(s, a.opp).name} ${a.score || ''}` : a.league ? L(`${a.league.rank}. sıra · ${a.league.pts} puan`, `Rank ${a.league.rank} · ${a.league.pts} pts`) : '—'}</td>{onPick && <td><button className="btn sm sec ct-b" onClick={() => onPick(a)}>{L('İncele', 'View')}</button></td>}</tr>)}</tbody></table></div>;
}
/** Ödül tablosu: ilk üç sıra; tutarlar mevcut ödül hesabından (değiştirilmez). */
export function PrizeTable({ kind }: { kind: CupKind | 'league' }) {
  const s = useStore((x) => x.save as G.Save); const f = (n: number) => n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
  return <div className="card pz"><h3>{L('Ödül tablosu', 'Prize table')}</h3><div className="pz-g">{([1, 2, 3] as const).map((n) => <div key={n} className={`pz-i p${n}`}><Icon name={n === 1 ? 'trophy' : 'medal'} size={20} /><span><small>{n}. {L('sıra', 'place')}</small><b>{f(P.placementAmount(s, kind, n))}</b><small>{L('Altın', 'Gold')}</small></span></div>)}</div>
    <div className="sm mut">{L('Ödül yalnız kesinleşince hesaba yazılır; her başarı bir kez ödenir.', 'Paid once, only when earned.')}</div></div>;
}
