// V4.3.25: Menajer Kariyer Geçmişi — kompakt, çok sütunlu kariyer paneli. Tüm değerler gerçek oyun kayıtlarından (s.stats, s.history, kupa sayacı, sunucu klan geçmişi) hesaplanır.
// Futbolcu adı içermez (oyuncu kariyeri ayrı ekrandır). Yatay ekranda: kulüp → iki prestij kartı → istatistikler → (sol maç performansı | sağ sezon geçmişi) → kupa müzesi + klan geçmişi.
import React, { useEffect, useMemo, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { api } from '../game/online';
import { GIcon } from '../ui/GIcon';
import { Crest, Emblem, Modal } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const n = (v: number) => Math.round(v).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
type Row = { p: number; w: number; d: number; l: number; gf: number; ga: number };
const ROLE: Record<string, [string, string]> = { leader: ['Lider', 'Leader'], deputy: ['Yardımcı', 'Deputy'], officer: ['Subay', 'Officer'], member: ['Üye', 'Member'] };
const LEAVE: Record<string, [string, string]> = { left: ['Kendi isteğiyle ayrıldı', 'Left'], kicked: ['Klandan çıkarıldı', 'Removed'], removed: ['Yönetim tarafından çıkarıldı', 'Removed by staff'] };
const Stat = ({ ic, label, v }: { ic: string; label: string; v: React.ReactNode }) => <div className="mcx-st"><GIcon n={ic} size={16} /><b>{v}</b><small>{label}</small></div>;
const dstr = (t: number) => (t ? new Date(t).toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : 'en-GB') : '—');
/** Galibiyet / beraberlik / mağlubiyet oranına göre üç renkli çubuk. */
export function WdlBar({ w, d, l }: { w: number; d: number; l: number }) {
  const t = w + d + l; const pw = t ? (w / t) * 100 : 0, pd = t ? (d / t) * 100 : 0, pl = t ? 100 - pw - pd : 0;
  return <div className="mcx-bar" role="img" aria-label={`${w}-${d}-${l}`}>{t === 0 ? <i style={{ width: '100%', background: '#1f2f5c' }} /> : <><i style={{ width: `${pw}%`, background: '#2fbf71' }} /><i style={{ width: `${pd}%`, background: '#e6b84a' }} /><i style={{ width: `${pl}%`, background: '#e0525a' }} /></>}</div>;
}
export function ManagerCareer() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const st = s.stats;
  const [all, setAll] = useState(false), [sel, setSel] = useState<number | null>(null), [clan, setClan] = useState<any[] | null | false>(null), [clanAll, setClanAll] = useState(false);
  useEffect(() => { let off = false; void api<any>('GET', '/api/clan/myhistory').then((r) => { if (!off) setClan(r.ok ? r.data.list || [] : false); }); return () => { off = true; }; }, []);
  const seasons = useMemo(() => { const m = new Map<number, Row>(); for (const h of s.history || []) { const r = m.get(h.season) || { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }; r.p++; r.gf += h.gf; r.ga += h.ga; if (h.gf > h.ga) r.w++; else if (h.gf === h.ga) r.d++; else r.l++; m.set(h.season, r); } return [...m.entries()].sort((a, b) => b[0] - a[0]); }, [s.history]);
  const rate = st.played ? Math.round((st.won / st.played) * 100) : 0, gd = st.gf - st.ga; const shown = all ? seasons : seasons.slice(0, 3);
  const det = sel == null ? null : seasons.find(([k]) => k === sel); const detMatches = sel == null ? [] : (s.history || []).filter((h) => h.season === sel).slice(-12).reverse();
  const cur = Array.isArray(clan) ? clan.find((x) => x.current) : null; const cShow = Array.isArray(clan) ? (clanAll ? clan : clan.slice(0, 2)) : [];
  const ClanRow = ({ r }: { r: any }) => <div className="mcx-cr"><Crest id={r.crest} size={30} /><div className="sp" style={{ minWidth: 0 }}><b className="mcx-cn">{r.name} <span className="mut">[{r.tag}]</span></b><small>{L(...(ROLE[r.role] || [r.role, r.role]))} · {dstr(r.joinedAt)} → {r.leftAt ? dstr(r.leftAt) : L('devam ediyor', 'ongoing')}</small>
    <small className="mut">{L(`Savaş katkısı: ${n(r.pts)} puan · üyelikte klanın ${n(r.clanWins)} savaş galibiyeti`, `War contribution: ${n(r.pts)} pts · ${n(r.clanWins)} clan war wins during membership`)}{r.leftAt && r.reason ? ` · ${L(...(LEAVE[r.reason] || ['', '']))}` : ''}</small></div></div>;
  return <Page title={L('Kariyer Geçmişi', 'Career History')} back><div className="mcx">
    <section className="mcx-club"><Emblem club={s.club} size={44} /><div className="sp" style={{ minWidth: 0 }}><b className="mcx-cn2">{s.club.name} <span className="mut">· {L('Menajer seviyesi', 'Manager level')} {s.managerLevel}</span></b><small>{L('Mevcut sezon', 'Current season')}: {s.season}</small></div></section>
    <div className="mcx-pr">
      <div className="mcx-pc"><GIcon n="trophy" size={30} /><div><b>{s.titles}</b><small>{L('Lig şampiyonluğu', 'League titles')}</small></div></div>
      <div className="mcx-pc"><GIcon n="trophy" size={30} /><div><b>{s.trophies}</b><small>{L('Toplam kupa', 'Total trophies')}</small></div></div>
    </div>
    <div className="mcx-sg"><Stat ic="chart" label={L('Toplam maç', 'Matches')} v={n(st.played)} /><Stat ic="check" label={L('Kazanma oranı', 'Win rate')} v={st.played ? `%${rate}` : '—'} /><Stat ic="shield" label={L('Gol yemeden', 'Clean sheets')} v={n(st.cleanSheets)} /><Stat ic="bolt" label={L('Atılan gol', 'Goals for')} v={n(st.gf)} /><Stat ic="shield" label={L('Yenilen gol', 'Goals against')} v={n(st.ga)} /><Stat ic="chart" label={L('Gol averajı', 'Goal diff.')} v={`${gd > 0 ? '+' : ''}${n(gd)}`} /></div>
    <div className="mcx-mid">
      <section className="card mcx-perf"><b>{L('Maç performansı', 'Match performance')}</b><WdlBar w={st.won} d={st.drawn} l={st.lost} />
        <div className="mcx-lg"><span><u style={{ background: '#2fbf71' }} />{L('Galibiyet', 'Wins')} <b>{n(st.won)}</b></span><span><u style={{ background: '#e6b84a' }} />{L('Beraberlik', 'Draws')} <b>{n(st.drawn)}</b></span><span><u style={{ background: '#e0525a' }} />{L('Mağlubiyet', 'Losses')} <b>{n(st.lost)}</b></span></div></section>
      <section className="card mcx-seas"><div className="row" style={{ alignItems: 'center' }}><b className="sp">{L('Sezon geçmişi', 'Season history')}</b>{seasons.length > 3 && <button className="btn sec sm" onClick={() => setAll(!all)}>{all ? L('Daralt', 'Collapse') : L('Tümünü Gör', 'See all')}</button>}</div>
        {seasons.length === 0 ? <p className="sm mut">{L('Henüz tamamlanmış maç kaydı yok.', 'No match records yet.')}</p> : <div className="tw"><table className="mcx-tb"><thead><tr><th>{L('Sezon', 'Season')}</th><th>{L('Maç', 'P')}</th><th>{L('G', 'W')}</th><th>{L('B', 'D')}</th><th>{L('M', 'L')}</th><th>{L('Atılan', 'GF')}</th><th>{L('Yenilen', 'GA')}</th></tr></thead>
          <tbody>{shown.map(([k, r]) => <tr key={k} tabIndex={0} role="button" onClick={() => setSel(k)} onKeyDown={(e) => { if (e.key === 'Enter') setSel(k); }}><td>{k}</td><td>{r.p}</td><td className="gw">{r.w}</td><td className="gd">{r.d}</td><td className="gl">{r.l}</td><td>{n(r.gf)}</td><td>{n(r.ga)}</td></tr>)}</tbody></table></div>}</section>
    </div>
    <div className="mcx-low">
      <section className="card mcx-mus"><div className="row" style={{ gap: 10, alignItems: 'center' }}><GIcon n="trophy" size={34} /><div className="sp"><b>{L('Kupa Müzesi', 'Trophy Museum')}</b><div className="sm mut">{L(`Toplam ${s.trophies} kupa`, `${s.trophies} trophies in total`)}</div></div></div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}><button className="btn sm" onClick={() => go('cupMuseum')}>{L('Kupa müzesini aç', 'Open museum')}</button><button className="btn sec sm" onClick={() => go('awards')}>{L('Sezon ödülleri', 'Season awards')}</button></div></section>
      <section className="card mcx-clan"><div className="row" style={{ alignItems: 'center' }}><b className="sp">{L('Klan geçmişi', 'Clan history')}</b>{Array.isArray(clan) && clan.length > 2 && <button className="btn sec sm" onClick={() => setClanAll(!clanAll)}>{clanAll ? L('Daralt', 'Collapse') : L('Tümünü Gör', 'See all')}</button>}</div>
        {clan === null && <p className="sm mut">{L('Yükleniyor…', 'Loading…')}</p>}{clan === false && <p className="sm mut">{L('Klan geçmişi şu an alınamadı.', 'Clan history is unavailable right now.')}</p>}
        {Array.isArray(clan) && clan.length === 0 && <p className="sm mut">{L('Henüz bir klana katılmadın.', 'You have not joined a clan yet.')}</p>}
        {cShow.map((r, i) => <ClanRow key={`${r.clanId}-${r.joinedAt}-${i}`} r={r} />)}
        <button className="btn sec sm" style={{ marginTop: 6 }} onClick={() => go(cur ? 'clanCenter' : 'clanDiscover')}>{cur ? L('Klanıma git', 'Open my clan') : L('Klan Keşfet', 'Discover clans')}</button></section>
    </div>
    {det && <Modal onClose={() => setSel(null)}><div className="mcx-dt"><div className="row" style={{ alignItems: 'center' }}><b className="sp" style={{ fontSize: 17 }}>{L(`Sezon ${sel} detayı`, `Season ${sel} details`)}</b><button className="btn sec sm" onClick={() => setSel(null)} aria-label={L('Kapat', 'Close')}>✕</button></div>
      <WdlBar w={det[1].w} d={det[1].d} l={det[1].l} />
      <div className="mcx-sg"><Stat ic="chart" label={L('Maç', 'Matches')} v={det[1].p} /><Stat ic="check" label={L('Kazanma oranı', 'Win rate')} v={`%${det[1].p ? Math.round((det[1].w / det[1].p) * 100) : 0}`} /><Stat ic="bolt" label={L('Atılan', 'GF')} v={n(det[1].gf)} /><Stat ic="shield" label={L('Yenilen', 'GA')} v={n(det[1].ga)} /><Stat ic="chart" label={L('Averaj', 'GD')} v={`${det[1].gf - det[1].ga > 0 ? '+' : ''}${det[1].gf - det[1].ga}`} /><Stat ic="bolt" label={L('Maç başı gol', 'Goals/match')} v={det[1].p ? (det[1].gf / det[1].p).toFixed(2) : '—'} /></div>
      <b className="sm gold">{L('Son maçlar', 'Latest matches')}</b>{detMatches.map((h, i) => <div key={i} className="mcx-mr"><span className="mut">{L('Hf', 'R')}{h.round}</span><span className="sp">{h.home ? '' : '@ '}{h.opp}</span><b className={h.gf > h.ga ? 'gw' : h.gf === h.ga ? 'gd' : 'gl'}>{h.gf}-{h.ga}</b></div>)}</div></Modal>}
  </div></Page>;
}
