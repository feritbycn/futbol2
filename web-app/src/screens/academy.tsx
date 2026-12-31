// 35/64 akademi ve gözlemciler: gençler (geliştir/profesyonel yap/sat), gözlemci araştırması (ülke+uzmanlık, süreli job), raporlar (güven aralığı).
import { useSubPage } from '../game/friendsLive';
import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as A from '../game/academy';
import * as J from '../game/jobs';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const TR_TRAIT: Record<A.Trait, [string, string]> = { sprint: ['Hız canavarı', 'Sprinter'], vision: ['Oyun vizyonu', 'Vision'], wall: ['Duvar', 'Wall'], sniper: ['Keskin nişancı', 'Sniper'], engine: ['Motor', 'Engine'], lateBloom: ['Geç açılan', 'Late bloomer'] };
const errTxt = (e?: string) => ({ squad_full: L('Kadro dolu', 'Squad full'), too_young: L('Henüz yaşı uygun değil', 'Too young'), academy_full: L('Akademi dolu', 'Academy full'), 'common.insufficient': L('Yetersiz bakiye', 'Insufficient funds'), no_scout: L('Önce gözlemci işe alın', 'Hire a scout first'), job_exists: L('Zaten bir araştırma sürüyor', 'A research job is running'), already: L('Bu sezon yapıldı', 'Done this season'), too_old: L('Aday çok büyük', 'Too old') } as Record<string, string>)[e || ''] || e || 'err';
export function AcademyScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [tab, setTab] = useState<'youth' | 'scout' | 'rep'>('youth'); useSubPage('academy', tab); const [country, setCountry] = useState('TR'); const [spec, setSpec] = useState<string>('any'); const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { if (A.aOf(s).intake < s.season) mut((x) => { A.intake(x as G.Save); }); }, []); // eslint-disable-line
  const a = A.aOf(s), info = A.scoutInfo(s), job = J.jobsOf(s).find((j: any) => j.kind === 'scout' && !j.done && j.meta?.mode === 'youth');
  const act = (f: (x: G.Save) => { ok: boolean; err?: string }, ok: string) => { const r = mut((x) => f(x as G.Save)); notify(r.ok ? ok : errTxt(r.err)); };
  return <Page title={L('Akademi ve gözlemciler', 'Academy & scouts')} back>
    <div className="card sm"><b>{L('Akademi', 'Academy')}</b> • {L('seviye', 'level')} {s.facilities.academy || 0} • {a.youth.length}/{A.capacity(s)} {L('genç', 'youths')} • {L('Gençlik antrenörü', 'Youth coach')}: {'★'.repeat(s.staff.youth || 0) || L('yok', 'none')}<br /><span className="mut">{L('Gençler her sezon başı gelir, sezon sonunda potansiyele doğru gelişir; tesis ve antrenör hızı artırır.', 'Youths arrive each season and grow toward their potential at season end; facility and coach raise the pace.')}</span></div>
    <div className="row2" style={{ gap: 6, margin: '6px 0' }}>{([['youth', L('Genç yetenekler', 'Youths')], ['scout', L('Gözlemci', 'Scout')], ['rep', L('Raporlar', 'Reports')]] as const).map(([k, l]) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'youth' && <>{a.youth.length === 0 && <div className="card sm mut">{L('Akademide genç yok; yeni sezonda otomatik gelir veya gözlemciyle bulun.', 'No youths yet; they arrive next season or via scouting.')}</div>}
      {[...a.youth].sort((x, y) => y.potential - x.potential).map((y) => <div key={y.id} className="card sm"><b>{y.name}</b> • {y.age} {L('yaş', 'y')} • {y.position} • OVR {y.ovr} • {L('potansiyel', 'pot')} {y.potential}{y.trait && <span className="gold"> • {TR_TRAIT[y.trait][getLang() === 'tr' ? 0 : 1]}</span>}<br />
        <div className="row2" style={{ gap: 6, marginTop: 6 }}>{A.ready(y) ? <button className="btn sm" style={{ minHeight: 44 }} onClick={() => act((x) => A.promote(x, y.id), L('Profesyonel oldu', 'Promoted'))}>{L('Hazır → Profesyonel', 'Promote')}</button> : <button className="btn sm sec" style={{ minHeight: 44 }} disabled={y.boosted === s.season} onClick={() => act((x) => A.boost(x, y.id), L('Çalışma başladı', 'Training boosted'))}>{L('Geliştir', 'Develop')} ({fmt(A.BOOST_COST)})</button>}
          <button className="btn sm sec" style={{ minHeight: 44 }} disabled={y.age < 16} onClick={() => act((x) => A.sell(x, y.id), L('Satıldı', 'Sold'))}>{L('Sat', 'Sell')} {fmt(A.saleValue(y))}</button></div></div>)}</>}
    {tab === 'scout' && <><div className="card sm"><b>{L('Gözlemci', 'Scout')}</b>: {info.hired ? '★'.repeat(info.stars) : L('işe alınmadı (Personel pazarı)', 'not hired (staff market)')} • {L('deneyim', 'experience')} {info.exp} • {L('tesis', 'facility')} {info.facility}<br />{L('Rapor güveni', 'Report confidence')}: %{A.confidence(s, country, spec)}</div>
      <div className="grid2" style={{ margin: '6px 0' }}><Select value={country} onChange={(e) => setCountry(e.target.value)} style={{ minHeight: 44 }}>{S.COUNTRIES.map((c) => <option key={c.cc} value={c.cc}>{getLang() === 'tr' ? c.tr : c.en}</option>)}</Select><Select value={spec} onChange={(e) => setSpec(e.target.value)} style={{ minHeight: 44 }}>{A.SPECS.map((p) => <option key={p} value={p}>{p === 'any' ? L('Tüm mevkiler', 'Any position') : p}</option>)}</Select></div>
      {job ? <div className="card sm">{L('Araştırma sürüyor', 'Research running')}: {job.left}/{job.total} {L('saat', 'h')} • {(job as any).meta.country}/{(job as any).meta.spec}<br /><span className="mut">{L('Hızlandırma süreyi kısaltır, sonucu değiştirmez.', 'Speed-ups shorten time, never the result.')}</span></div> : <button className="btn full" style={{ minHeight: 44 }} onClick={() => act((x) => J.startYouthScout(x, country, spec), L('Araştırma başladı', 'Research started'))}>{L('Araştırmayı başlat', 'Start research')} ({fmt(J.SCOUT_COST)})</button>}</>}
    {tab === 'rep' && <>{a.reports.length === 0 && <div className="card sm mut">{L('Henüz rapor yok.', 'No reports yet.')}</div>}
      {[...a.reports].reverse().map((r) => <div key={r.id} className="card sm">{r.opened ? <><b>{r.name}</b> • {r.age} • {r.pos} • OVR {r.ovr}<br />{L('Potansiyel', 'Potential')}: {r.est - r.w}–{r.est + r.w} • {L('güvenilirlik', 'confidence')} %{r.conf} • {L('Fiyat', 'Price')} {fmt(r.price)}{r.trait && <span className="gold"> • {TR_TRAIT[r.trait][getLang() === 'tr' ? 0 : 1]}</span>}<br /><button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} disabled={r.signed} onClick={() => act((x) => A.signProspect(x, r.id), L('Akademiye alındı', 'Signed'))}>{r.signed ? L('Alındı', 'Signed') : L('Akademiye al', 'Sign')}</button></> : <><b>{L('Gözlem raporu', 'Scout report')}</b> • {r.country}/{r.spec}<br /><button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} onClick={() => mut((x) => { A.openReport(x as G.Save, r.id); })}>{L('Aç', 'Open')}</button></>}</div>)}</>}
  </Page>;
}
