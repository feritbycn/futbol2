import React from 'react';
import { getLang } from '../i18n';
import * as G from '../game/state';
import * as SF from '../game/seasonFlow';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
/** Yön oku: önceki sezon varsa gerçek fark; `better` değerin yönü iyi mi (örn. yenilen gol azalması iyi). */
function Dlt({ cur, prev, lowerBetter, unit = '' }: { cur: number; prev?: number; lowerBetter?: boolean; unit?: string }) {
  if (prev == null) return null; const d = Math.round((cur - prev) * 10) / 10; if (!d) return <span className="sdlt mut">＝</span>;
  const good = lowerBetter ? d < 0 : d > 0; return <span className="sdlt" style={{ color: good ? 'var(--green)' : 'var(--red)' }}>{d > 0 ? '▲' : '▼'} {nf(Math.abs(d))}{unit}</span>;
}
/** Sezon istatistikleri: gerçek tablo/finans kaydı. İlk sezonda karşılaştırma yok. */
export function SeasonStatsPanel({ s }: { s: G.Save }) {
  const cur = SF.statsStore(s)[s.season]; const prev = SF.statsStore(s)[s.season - 1];
  if (!cur) return <div className="card sm mut">{L('Sezon tamamlanınca istatistikler yazılır.', 'Statistics are recorded when the season is finished.')}</div>;
  const T = ({ k, v, d }: { k: string; v: React.ReactNode; d?: React.ReactNode }) => <div className="sst-t"><small>{k}</small><b>{v}</b>{d}</div>;
  return <div>
    <div className="sst-grid">
      <T k={L('Lig sırası', 'Rank')} v={`${cur.rank}/${cur.teams}`} d={<Dlt cur={cur.rank} prev={prev?.rank} lowerBetter />} />
      <T k={L('Puan', 'Points')} v={cur.points} d={<Dlt cur={cur.points} prev={prev?.points} />} />
      <T k={L('Maç', 'Played')} v={cur.played} />
      <T k={L('G / B / M', 'W / D / L')} v={`${cur.won} / ${cur.drawn} / ${cur.lost}`} />
      <T k={L('Atılan gol', 'Goals for')} v={cur.gf} d={<Dlt cur={cur.gf} prev={prev?.gf} />} />
      <T k={L('Yenilen gol', 'Goals against')} v={cur.ga} d={<Dlt cur={cur.ga} prev={prev?.ga} lowerBetter />} />
      <T k={L('Averaj', 'Goal diff.')} v={cur.gd > 0 ? `+${cur.gd}` : cur.gd} d={<Dlt cur={cur.gd} prev={prev?.gd} />} />
      <T k={L('Galibiyet %', 'Win %')} v={`%${cur.winPct}`} d={<Dlt cur={cur.winPct} prev={prev?.winPct} unit="%" />} />
      <T k={L('Net finans (sezon geliri − gideri)', 'Net finance (season income − expense)')} v={`${cur.net >= 0 ? '+' : '−'}${nf(Math.abs(cur.net))} Altın`} d={cur.netPartial ? <small className="mut">{L('defter kısmi olabilir', 'ledger may be partial')}</small> : <Dlt cur={cur.net} prev={prev?.net} />} />
      <T k={L('Taraftar', 'Fans')} v={nf(cur.fans)} d={cur.dFans != null ? <span className="sdlt" style={{ color: cur.dFans >= 0 ? 'var(--green)' : 'var(--red)' }}>{cur.dFans >= 0 ? '▲' : '▼'} {nf(Math.abs(cur.dFans))} {L('sezon içi', 'this season')}</span> : null} />
      <T k={L('Takım gücü (ilk 11 GEN ort.)', 'Team power (XI avg OVR)')} v={cur.power} d={cur.dPower != null ? <span className="sdlt" style={{ color: cur.dPower >= 0 ? 'var(--green)' : 'var(--red)' }}>{cur.dPower >= 0 ? '▲' : '▼'} {Math.abs(cur.dPower)}</span> : null} />
      <T k={L('Menajer seviyesi', 'Manager level')} v={cur.lvl} d={cur.dLvl != null ? <span className="sdlt" style={{ color: cur.dLvl > 0 ? 'var(--green)' : undefined }}>{cur.dLvl > 0 ? `▲ +${cur.dLvl}` : '＝'}</span> : null} />
    </div>
    <div className="sm mut" style={{ marginTop: 6 }}>{prev ? L(`Oklar Sezon ${prev.season} ile karşılaştırır.`, `Arrows compare with season ${prev.season}.`) : L('İlk sezon: karşılaştırma yok.', 'First season: no comparison.')}</div>
  </div>;
}
