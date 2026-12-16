// V4.3.13: Menajer kariyer geçmişi — sezon sezon maç/gol/kupa, klan ve başarı özeti. Futbolcu adı içermez (oyuncu kariyeri ayrı ekrandır).
import { useMemo } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { GIcon } from '../ui/GIcon';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const n = (v: number) => Math.round(v).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
const Tile = ({ ic, label, v }: { ic: string; label: string; v: React.ReactNode }) => <div className="mc-t"><span><GIcon n={ic} size={20} /></span><small>{label}</small><b>{v}</b></div>;
export function ManagerCareer() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const st = s.stats;
  const seasons = useMemo(() => { const m = new Map<number, { p: number; w: number; d: number; l: number; gf: number; ga: number }>(); for (const h of s.history || []) { const r = m.get(h.season) || { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }; r.p++; r.gf += h.gf; r.ga += h.ga; if (h.gf > h.ga) r.w++; else if (h.gf === h.ga) r.d++; else r.l++; m.set(h.season, r); } return [...m.entries()].sort((a, b) => b[0] - a[0]); }, [s.history]);
  const rate = st.played ? Math.round((st.won / st.played) * 100) : 0; const c = s.clan as any;
  const lose = st.played ? Math.round((st.lost / st.played) * 100) : 0, draw = st.played ? Math.round((st.drawn / st.played) * 100) : 0, win = st.played ? 100 - lose - draw : 0;
  const avg = st.played ? (st.gf / st.played).toFixed(2) : '—', gd = st.gf - st.ga;
  return <Page title={L('Kariyer Geçmişi', 'Career History')} back><div className="mc">
    <section className="mc-hero"><div className="mc-hl"><small>{L('Kazanma oranı', 'Win rate')}</small><b>{st.played ? `%${rate}` : '—'}</b><span>{n(st.played)} {L('maç', 'matches')} · {L('averaj', 'GD')} {gd > 0 ? '+' : ''}{n(gd)}</span></div>
      <div className="mc-hr"><div className="mc-bar" role="img" aria-label="G-B-M"><i style={{ width: `${win}%`, background: '#2fbf71' }} /><i style={{ width: `${draw}%`, background: '#e6b84a' }} /><i style={{ width: `${lose}%`, background: '#e0525a' }} /></div>
        <div className="mc-lg"><span><u style={{ background: '#2fbf71' }} />{L('Galibiyet', 'Wins')} {st.won}</span><span><u style={{ background: '#e6b84a' }} />{L('Beraberlik', 'Draws')} {st.drawn}</span><span><u style={{ background: '#e0525a' }} />{L('Mağlubiyet', 'Losses')} {st.lost}</span></div></div></section>
    <div className="mc-g"><Tile ic="chart" label={L('Toplam maç', 'Matches')} v={n(st.played)} /><Tile ic="check" label={L('G-B-M', 'W-D-L')} v={`${st.won}-${st.drawn}-${st.lost}`} /><Tile ic="bolt" label={L('Atılan gol', 'Goals for')} v={n(st.gf)} /><Tile ic="shield" label={L('Yenilen gol', 'Goals against')} v={n(st.ga)} /><Tile ic="trophy" label={L('Kupa', 'Trophies')} v={s.trophies} /><Tile ic="trophy" label={L('Lig şampiyonluğu', 'League titles')} v={s.titles} /><Tile ic="bolt" label={L('Maç başı gol', 'Goals / match')} v={avg} /><Tile ic="shield" label={L('Gol yemeden', 'Clean sheets')} v={st.cleanSheets} /></div>
    <div className="mc-2"><section className="card"><b>{L('Klan geçmişi', 'Clan history')}</b><p className="sm mut" style={{ margin: '4px 0 0' }}>{c ? L(`Şu an: ${c.name} [${c.tag}]${c.role ? ' • ' + c.role : ''}`, `Current: ${c.name} [${c.tag}]`) : L('Şu an bir klanda değilsin.', 'You are not in a clan.')}</p><button className="btn sec sm" style={{ marginTop: 6 }} onClick={() => go(c ? 'clanCenter' : 'clanDiscover')}>{c ? L('Klanıma git', 'Open my clan') : L('Klan Keşfet', 'Discover clans')}</button></section>
    <section className="card"><b>{L('Başarılar', 'Achievements')}</b><p className="sm mut" style={{ margin: '4px 0 0' }}>{L(`Menajer seviyesi ${s.managerLevel} • ${s.titles} lig şampiyonluğu • ${s.trophies} kupa`, `Level ${s.managerLevel} • ${s.titles} titles • ${s.trophies} trophies`)}</p><div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}><button className="btn sec sm" onClick={() => go('awards')}>{L('Sezon ödülleri', 'Season awards')}</button><button className="btn sec sm" onClick={() => go('cupMuseum')}>{L('Kupa müzesi', 'Trophy museum')}</button></div></section></div>
    <section className="card"><b>{L('Sezon sezon', 'Season by season')}</b>{seasons.length === 0 ? <p className="sm mut">{L('Henüz tamamlanmış maç kaydı yok.', 'No match records yet.')}</p> : <div className="tw"><table className="mc-tb"><thead><tr><th>{L('Sezon', 'Season')}</th><th>{L('Maç', 'P')}</th><th>G</th><th>B</th><th>M</th><th>{L('Atılan', 'GF')}</th><th>{L('Yenilen', 'GA')}</th></tr></thead><tbody>{seasons.map(([k, r]) => <tr key={k}><td>{k}</td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{n(r.gf)}</td><td>{n(r.ga)}</td></tr>)}</tbody></table></div>}</section>
  </div></Page>;
}
