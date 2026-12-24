// 32/64 → V4.3.226: "Sen yokken neler oldu?" kulüp faaliyet raporu. Yalnız gösterim: tüm sayılar game/awayReport (kayıtlardan okur); ekranın açılması para/ödül işlemi üretmez.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getLang, t } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as R from '../game/awayReport';
import * as Cups from '../game/cups';
import * as CV from '../game/champVideo';
import * as NL from '../game/notifLog';
import { api, getSess } from '../game/online';
import { newsText } from './club';
import { Emblem, Icon, PlayerCard } from '../ui/common';
import { TrophyImg } from '../ui/TrophyImg';
import { FxView } from '../ui/fx';
import { openClanWars } from './clanv2';
import { warTab } from './clanWars';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(Math.abs(n)).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
const sg = (n: number) => `${n < 0 ? '−' : '+'}${nf(n)}`;
const SRV: Record<string, [string, string]> = { tournament_final: ['Turnuva finali oynandı', 'Tournament final played'], tournament_draw: ['Turnuva kurası çekildi', 'Tournament draw made'], tournament_round: ['Turnuva turu tamamlandı', 'Tournament round finished'], tournament_cancelled: ['Turnuva iptal edildi', 'Tournament cancelled'], league_promotion: ['Klan üst lige yükseldi', 'Clan promoted'], league_relegation: ['Klan alt lige düştü', 'Clan relegated'], center_upgrade: ['Klan tesisi geliştirildi', 'Clan facility upgraded'] };
/** Sunucu klan olayının açık adı; bilinmeyen tür ham kimlikle yazılmaz. */
export function srvTitle(e: R.SrvEv): string {
  if (e.kind === 'finance') return e.type === 'sponsor' ? L('Klan sponsor ödemesi', 'Clan sponsor payment') : e.type === 'prize' ? L('Klan ödülü', 'Clan prize') : L('Turnuva geliri', 'Tournament income');
  if (e.type === 'war_result') return `${L('Klan savaşı', 'Clan war')}: ${e.data?.mine ?? '?'}–${e.data?.theirs ?? '?'}${e.data?.opponent ? ` · ${e.data.opponent}` : ''}`; if (e.type === 'announcement') return `${L('Duyuru', 'Announcement')}: ${e.data?.text || ''}`;
  if (e.type === 'tournament_result') return `${L('Turnuva sonucu', 'Tournament result')}${e.data?.rank ? `: ${e.data.rank}. ${L('sıra', 'place')}` : ''}`; if (SRV[e.type]) return L(...SRV[e.type]); const k = `v2.news.${e.type}`, v = t(k); return v === k ? L('Klan gelişmesi', 'Clan update') : v;
}
const RES: Record<R.Res, [string, string]> = { W: ['Galibiyet', 'Win'], D: ['Beraberlik', 'Draw'], L: ['Mağlubiyet', 'Loss'] };
const nav = (go: string, params?: any) => { const st = useStore.getState(); if (go === 'clanWar') { warTab.next = 'hist'; openClanWars(); st.go('clan'); } else if (go === 'offers') st.go(getSess() ? 'gmarket' : 'transferWindow'); else if (go === 'home') st.root('home'); else st.go(go as any, params); };
/** Kategori açık/kapalı durumu oturum boyunca korunur (maç özetinden dönünce liste kapanmasın). */
const openMem: Partial<Record<R.CatId, boolean>> = {};

function MatchRow({ m }: { m: R.MatchCard }) {
  return <div className={`syk-m ${m.res}`}><div className="syk-mt"><small>{m.comp}</small><small>{m.date}</small></div>
    <div className="syk-ms"><span><Emblem club={m.home} size={28} /><b>{m.home.short || m.home.name}</b></span><strong>{m.score[0]}–{m.score[1]}{m.pens && <small>({m.pens[0]}–{m.pens[1]} p.)</small>}</strong><span><Emblem club={m.away} size={28} /><b>{m.away.short || m.away.name}</b></span></div>
    <div className="syk-mf"><em>{L(...RES[m.res])}</em><button type="button" className="btn sm sec" onClick={() => useStore.getState().go('matchsummary', sumParams(m))}>{L('Maç Özeti', 'Match Summary')}</button></div></div>;
}
/** O maçın kendi kaydı: tekrar anahtarı; arşivden düşmüş eski lig maçında maç geçmişindeki satır. */
function sumParams(m: R.MatchCard) { if (m.rk) return { key: m.rk }; const h = (useStore.getState().save as G.Save).history; const [, se, ro] = m.key.split(':'); return { i: h.findIndex((x) => x.season === Number(se) && x.round === Number(ro)) }; }
function Finance({ f }: { f: R.Fin }) {
  const row = (x: R.Fin['rows'][number]) => <div key={x.id} className={`syk-fr ${x.amt < 0 ? 'neg' : 'pos'}`}><span>{L(...R.FIN_TXT[x.id])}{x.subs.length > 1 && <small>{x.subs.map((q) => `${q.label} ${nf(q.amt)}`).join(' · ')}</small>}</span><b>{sg(x.amt)}</b></div>;
  return <div className="syk-fin"><div>{f.rows.filter((x) => x.amt >= 0).map(row)}</div><div>{f.rows.filter((x) => x.amt < 0).map(row)}</div><div className={`syk-net ${f.net < 0 ? 'neg' : 'pos'}`}><span>{L('Net bakiye değişimi', 'Net balance change')}</span><b>{sg(f.net)} {L('Altın', 'Gold')}</b></div></div>;
}
const STEP = 12;
function CatCard({ c, r }: { c: R.Cat; r: R.Report }) {
  const m = R.CATS[c.id]; const [on, setOn] = useState(openMem[c.id] ?? c.id === 'matches'); const [lim, setLim] = useState(STEP); const flip = () => { openMem[c.id] = !on; setOn(!on); }; const wide = on && (c.id === 'matches' || c.id === 'finance'); const len = c.id === 'matches' ? r.matches.length : c.items.length;
  return <section className={`syk-c${on ? ' on' : ''}${wide ? ' wide' : ''}`} style={{ '--c': m.color } as React.CSSProperties}>
    <button type="button" className="syk-ch" aria-expanded={on} onClick={flip}><i><Icon name={m.icon} size={18} /></i><span><b>{L(m.tr, m.en)}</b>{c.lines.slice(0, 3).map((x, i) => <small key={i}>{x}</small>)}</span>{c.id !== 'finance' && <strong>{c.n}</strong>}<em aria-hidden>{on ? '−' : '+'}</em></button>
    {on && <div className="syk-cb">{c.id === 'matches' ? <div className="syk-mg">{r.matches.slice(0, lim).map((x) => <MatchRow key={x.key} m={x} />)}</div> : <>{c.id === 'finance' && r.fin.rows.length > 0 && <Finance f={r.fin} />}
      {c.items.slice(0, lim).map((x) => { const inner = <><span>{x.title}</span>{x.amt ? <b className="pos">{sg(x.amt)}</b> : null}{x.at ? <small>{NL.ago(x.at, Date.now(), getLang() === 'tr')}</small> : null}{x.go && <em>›</em>}</>; return x.go ? <button type="button" key={x.key} className={`syk-i ${x.tone || ''}`} onClick={() => nav(x.go!, x.params)}>{inner}</button> : <div key={x.key} className={`syk-i ${x.tone || ''}`}>{inner}</div>; })}</>}
      {len > lim && <button type="button" className="syk-more" onClick={() => setLim(lim + STEP * 2)}>{L('Daha fazla göster', 'Show more')} ({len - lim})</button>}</div>}
  </section>;
}
export function AwayScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), root = useStore((x) => x.root), go = useStore((x) => x.go); const [fx, setFx] = useState<any>(null); const [allImp, setAllImp] = useState(false); const tr = getLang() === 'tr'; const done = useRef(false); const rv = (s as any).awayRep;
  useEffect(() => { if (done.current) return; done.current = true; mut((x) => R.openRep(x as G.Save)); if (!getSess()) return;
    /* sunucu imleci ancak olaylar kayda alındıktan sonra ilerletilir: bağlantı koparsa olay kaybolmaz */
    void api<any>('GET', '/api/me/away').then((r) => { if (!r.ok || !r.data?.events?.length) return; mut((x) => R.openRep(x as G.Save, r.data.events)); if (r.data.max) void api('POST', '/api/me/away/read', { news: r.data.max.news, ledger: r.data.max.ledger }).catch(() => undefined); }).catch(() => undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useMemo(() => R.buildReport(s, { tr, news: newsText, srv: srvTitle }), [s, rv, tr]);
  const celeb = (c: R.Champ) => { const show = () => setFx({ kind: 'trophy', title: tr ? 'ŞAMPİYON!' : 'CHAMPIONS!', sub: Cups.CUP_NAME_TR[c.cup as 'national'], trophy: c.cup }); const g = CV.genderOf(s); /* yalnız tekrar gösterim: "izlendi" işareti ve ödül yazılmaz */ if (!g || !CV.play({ gender: g, club: String(s.club?.name || ''), mode: 'real', onEnd: show })) show(); };
  const St = ({ ic, k, v, c }: { ic: string; k: string; v: React.ReactNode; c?: string }) => <div className={`syk-st ${c || ''}`}><Icon name={ic} size={16} /><span><small>{k}</small><b>{v}</b></span></div>; const empty = !r.total && !r.fin.rows.length && !r.imp.length && !r.champs.length; const imp = allImp ? r.imp : r.imp.slice(0, 4);
  return <Page title={L('Sen yokken neler oldu?', 'While you were away')} back><div className="syk-r span2">
    {empty ? <div className="syk-e"><Icon name="check" size={26} /><b>{L('Yeni gelişme yok', 'Nothing new')}</b><small>{L('Sen yokken kayda geçen bir olay olmadı.', 'Nothing was recorded while you were away.')}</small></div> : <>
      {(r.total > 0 || r.fin.rows.length > 0) && <div className="syk-sum">
        {r.mins > 0 && <St ic="clock" k={L('Çevrimdışı', 'Time away')} v={R.duration(r.mins, tr)} />}<St ic="bell" k={L('Yeni gelişme', 'Updates')} v={r.total} /><St ic="ball" k={L('Oynanan maç', 'Matches')} v={r.matches.length} /><St ic="dumbbell" k={L('Antrenman', 'Trainings')} v={r.trainings} />
        <St ic="coin" k={L('Kazanılan altın', 'Gold earned')} v={r.fin.inc ? `+${nf(r.fin.inc)}` : '0'} c="pos" /><St ic="wallet" k={L('Harcanan altın', 'Gold spent')} v={r.fin.exp ? `−${nf(r.fin.exp)}` : '0'} c="neg" /></div>}
      {r.champs.map((c) => <div key={c.id} className="syk-ch-p"><TrophyImg kind={c.cup} size={58} fx={false} /><div><small>{L('ŞAMPİYONLUK', 'CHAMPIONS')} · {L('Sezon', 'Season')} {c.season}</small><b>{Cups.CUP_NAME_TR[c.cup as 'national'] || c.cup}</b>{c.sub && <span>{c.sub}</span>}{c.prize > 0 && <span className="syk-pz">{L('Ödül', 'Prize')}: +{nf(c.prize)} {L('Altın (hesabına işlendi)', 'Gold (already credited)')}</span>}</div><button type="button" className="btn" onClick={() => celeb(c)}><Icon name="screen" size={15} /> {L('Kutlamayı İzle', 'Watch Celebration')}</button></div>)}
      {r.imp.length > 0 && <div className="syk-imp"><h3><Icon name="warn" size={16} /> {L('İlgilenmen gerekenler', 'Needs your attention')} <i>{r.imp.length}</i>{r.imp.length > 4 && <button type="button" onClick={() => setAllImp(!allImp)}>{allImp ? L('Daralt', 'Less') : L('Hepsi', 'All')}</button>}</h3>
        <div className="syk-ig">{imp.map((x) => { const p = x.pid ? s.players.find((q) => q.id === x.pid) : undefined; return <button type="button" key={x.key} className="syk-ii" onClick={() => nav(x.go, x.params)}>{p ? <span className="syk-pc"><PlayerCard p={p} variant="large" width={48} hideStatus /></span> : <i><Icon name={x.icon} size={20} /></i>}<span><b>{x.title}</b>{p && <u>{p.name}</u>}<small>{x.sub}</small></span><em>›</em></button>; })}</div></div>}
      <div className="syk-g">{r.cats.map((c) => <CatCard key={c.id} c={c} r={r} />)}</div>
      {r.other > 0 && <small className="syk-o">{L(`Bildirim Merkezi'nde ${r.other} kayıt daha var.`, `${r.other} more in the Notification Center.`)}</small>}</>}
    <div className="syk-f"><button type="button" className="btn sec" onClick={() => go('notifications')}><Icon name="bell" size={15} /> {L('Tümünü Gör', 'See All')}</button><button type="button" className="btn" onClick={() => root('home')}><Icon name="home" size={15} /> {L('Ana Sayfaya Dön', 'Back to Home')}</button></div>
    {fx && <FxView fx={fx} onClose={() => setFx(null)} />}</div></Page>;
}
