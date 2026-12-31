import { useTurn } from '../game/present';
import * as FIN from '../game/finReport';
import { toastPush, useToasts } from '../game/toastMgr';
import { tacticSpec } from '../game/toastSpecs';
import { SeasonFinanceReport } from '../ui/SeasonFinanceReport';
import { SponsorStrip } from '../ui/SponsorStrip';
import * as MD from '../game/matchday';
import * as V36A from '../game/v36';
import * as RP from '../game/replay';
import { VarIcon } from '../ui/VarIcon';
import { Whistle } from '../ui/Whistle';
import { halftimeAdvice } from '../game/halftimeAdvice';
import { adviseTactic, TAdvice } from '../game/tacticAdvice';
import * as KC from '../game/coach';
import { varLine } from '../game/varView';
import { NextCupBar, nextIsCup } from '../ui/NextCupBar';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as CV from '../game/champVideo';
import { MatchEngine, MatchConfig, MatchEvent, MatchResult, Side, Frame, HEAT_COLS, HEAT_ROWS } from '@fi/match-engine';
import { Tactics, getFormation, FORMATIONS } from '@fi/shared';
import { FormationMini } from '../ui/FormationMini';
import { t, tv, tCount, getLang } from '../i18n';
import * as Contracts from '../game/contracts';
import { useStore } from '../game/store';
import * as TD from '../game/autoTd';
import { LineupFix, problemsOf } from './lineupFix';
import { WaitArena } from '../ui/WaitArena';
import { MatchTimeCard, jumpToMatch, fmtMs, SkipWaitBtn } from './matchTimeCard';
import * as G from '../game/state';
import * as SF from '../game/seasonFlow';
import * as CF from '../game/contractFlow';
import * as PF from '../game/prepFlow';
import * as Cups from '../game/cups';
import { ContractTable } from '../ui/ContractTable';
import { SeasonStatsPanel } from './seasonStats';
import { SeasonCelebration } from '../ui/SeasonCelebration';
import * as C from '../game/club';
import { setCrowdEnabled, playEvent, setSfxEnabled, unlockSfx, setVolumes, playContext } from '../ui/sfx';
import { Bar, Emblem, HeatMap, Modal, Nav, Tag, TopBar, Icon, FormBadges, PlayerCard } from '../ui/common';
import { PlayerDetail } from './main';
const EvIcon = ({ t }: { t: string }) => {
  if (t === 'varReview' || t === 'varDecision') return <VarIcon size={13} glow={false} />;
  if (t === 'yellow') return <span className="cardi"><i className="cd y" /></span>;
  if (t === 'red') return <span className="cardi"><i className="cd r" /></span>;
  if (t === 'secondYellow') return <span className="cardi two"><i className="cd y" /><i className="cd r" /></span>;
  const m: Record<string, string> = { goal: 'ball', penaltyScored: 'ball', injury: 'injury', sub: 'swap' };
  return m[t] ? <Icon name={m[t]} size={13} style={{ marginInlineEnd: 5, color: t === 'goal' ? '#fff' : undefined }} /> : null;
};
import { Page, TacticsPanel } from './main';
import { LIVE } from '../game/live';
import * as MS from '../game/matchservice';
import * as LR from '../game/liveRender';
import { clockText, matchLabel } from '../game/headerState';
export const evIcon = (ty: string) => ({ goal: '⚽', penaltyScored: '⚽', yellow: '🟨', secondYellow: '🟨', red: '🟥', injury: '🩹', sub: '🔄', substitution: '🔄', varReview: '📺', varDecision: '📺', goalDisallowed: '📺', offside: '🚩' } as Record<string, string>)[ty] || '•';
import * as D from '../game/discipline';
import * as S from '@fi/shared';
import * as Cal from '../game/calendar';


export function PreMatch() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate);
  React.useEffect(() => { mut((x: G.Save) => V36A.announce(x, Date.now(), true)); }, []);
  const params = (useStore((x) => x.params) || {}) as { fixtureId?: string }; const cupSel = params.fixtureId ? Cups.findFix(s, params.fixtureId) : undefined;
  const f = (cupSel ? { id: cupSel.f.id, home: cupSel.f.home, away: cupSel.f.away, round: cupSel.f.round, played: false } : G.myFixture(s)!) as G.Save['fixtures'][number]; const matchDayOf = cupSel ? cupSel.f.day : S.matchDay(f.round); const opp = G.clubDef(s, f.home === G.MY_ID ? f.away : f.home);
  const warn = s.lineupIds.some((id) => { const p = s.players.find((x) => x.id === id); return p && (p.injury || p.suspension > 0); });
  const banned = s.lineupIds.map((id) => s.players.find((x) => x.id === id)).filter((p) => p && p.suspension > 0) as G.Save['players']; const [bm, setBm] = useState(false); const [fix, setFix] = useState(false); const [act, setAct] = useState<string | null>(null); const [det, setDet] = useState<string | null>(null); const [, tick] = useState(0); useEffect(() => { const fit = () => { const el = document.querySelector('.pm2') as HTMLElement | null; if (!el) return; el.style.height = ''; let sc: HTMLElement | null = el.parentElement; while (sc && sc.scrollHeight <= sc.clientHeight + 1) sc = sc.parentElement; if (sc) sc.scrollTop = 0; const top = el.getBoundingClientRect().top; el.style.height = Math.max(220, Math.floor(window.innerHeight - top - 6)) + 'px'; }; fit(); const r1 = requestAnimationFrame(fit), t1 = setTimeout(fit, 400); window.addEventListener('resize', fit); window.addEventListener('orientationchange', fit); return () => { cancelAnimationFrame(r1); clearTimeout(t1); window.removeEventListener('resize', fit); window.removeEventListener('orientationchange', fit); }; }, []); useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); const v = () => tick((n) => n + 1); document.addEventListener('visibilitychange', v); return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); }; }, []); const tr = getLang() === 'tr';
  const doStart = () => { { const g = MD.gate(useStore.getState().save as G.Save); if (!g.ok) { useStore.getState().mutate((x: G.Save) => { MD.logBlocked(x, g.waitMs || 0); }); } if (!g.ok) return useStore.getState().notify(getLang() === 'tr' ? `Maç saatine ${Math.ceil((g.waitMs || 0) / 60000)} dk var. ${g.published ? 'Kadro açıklandı ve kilitli; ' : 'Kadro maçtan 5 dk önce açıklanır; '}maç saatinde “Maçı Başlat” açılır.` : `Kickoff in ${Math.ceil((g.waitMs || 0) / 60000)} min. ${g.published ? 'Lineups are locked; ' : 'Lineups are announced 5 min before; '}Start unlocks at kickoff.`); } if (MS.isActive() && MS.get()!.fixtureId !== f.id) return useStore.getState().notify(getLang() === 'tr' ? 'Başka bir maç sürüyor; aynı anda tek maç.' : 'Another match is running; one match at a time.'); unlockSfx(); mut((x: G.Save) => { RF.countStart(x, f.id); const ff = x.fixtures.find((q) => q.id === f.id) || (cupSel ? f : undefined); if (ff) C.beginMatch(x, ff); }); go('live', { fixtureId: f.id }); };
  /* V4.3.220: kadro ve saat denetimleri geçildikten sonra, uygunsa kiralama önerisi; değilse maç doğrudan başlar */
  const [ro, setRo] = useState(false); const launch = () => { const x = useStore.getState().save as G.Save; if (!cupSel && !MS.isActive() && MD.gate(x).ok && RF.shouldOffer(x, f.id)) { mut((y: G.Save) => RF.markShown(y, f.id)); setRo(true); } else doStart(); };
  return (
    <Page title={t('match.start')} back>
      <SponsorStrip slot="prematch" compact />
      {fix && <LineupFix onClose={() => setFix(false)} onStart={launch} />}
      {ro && <RentOffer onClose={() => setRo(false)} onStart={() => { setRo(false); doStart(); }} />}
      {act && (() => { const ap = s.players.find((x) => x.id === act); if (!ap) return null; const close = () => setAct(null); return <Modal onClose={close}><h3 style={{ marginTop: 0 }}>{ap.name}</h3>
        <p className="sm">{ap.injury ? (tr ? 'Sakat: bu maçta oynayamaz. Sakatlığı gidermeyi deneyebilir ya da yerine uygun bir yedek seçebilirsin.' : 'Injured: cannot play. You can treat the injury or pick an eligible replacement.') : (tr ? 'Cezalı: bu maçta oynayamaz. Disiplin Merkezi\'nde ücretsiz itiraz veya başka kart işlemleri yapabilirsin.' : 'Suspended: cannot play. Use the Discipline Center to appeal or manage the card.')}</p>
        {ap.injury && <button className="btn full" onClick={() => { close(); setFix(true); }}>{tr ? 'Sakatlığı Gider' : 'Treat injury'}</button>}
        {ap.suspension > 0 && <button className="btn full" onClick={() => { close(); go('discipline'); }}>{tr ? 'Kart İşlemleri (Disiplin Merkezi)' : 'Card actions (Discipline Center)'}</button>}
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { mut((x: G.Save) => G.autoPick(x)); close(); }}>{tr ? 'Uygun Yedek Seç' : 'Pick eligible replacement'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { close(); setDet(ap.id); }}>{tr ? 'Oyuncu Detayı' : 'Player details'}</button></Modal>; })()}
      {bm && <Modal onClose={() => setBm(false)}><h3 style={{ marginTop: 0 }}>{tr ? 'Cezalı oyuncu kadroda' : 'Suspended player in XI'}</h3><p className="sm">{banned.map((p) => p.name).join(', ')} {tr ? 'cezalı olduğu için oynayamaz.' : 'cannot play (suspended).'}</p><button className="btn full" onClick={() => { setBm(false); go('discipline'); }}>{tr ? 'Disiplin Merkezine Git' : 'Go to Discipline Center'}</button><button className="btn full" style={{ marginTop: 6 }} onClick={() => { mut((x: G.Save) => G.autoPick(x)); setBm(false); }}>{tr ? 'Uygun Yedek Seç' : 'Pick eligible replacement'}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setBm(false)}>{tr ? 'İptal' : 'Cancel'}</button></Modal>}
      {(() => {
        const md = matchDayOf, today = Cal.calRead(s).day, wait = md - today, lg = tr; const view = MD.view(s); const pl = V34.prepList(s, f.id, f); const home = f.home === G.MY_ID; const oppId = home ? f.away : f.home;
        const rent = activeRental(s)?.r; const xi = s.lineupIds.map((id) => (rent && rent.origId === id ? rent.player : s.players.find((x) => x.id === id))).filter(Boolean) as any[]; const avg = G.lineupPower(s, rent as any);
        const comp = cupSel ? ((cupSel.ed as any).name || (lg ? 'Kupa' : 'Cup')) : (lg ? 'Lig maçı' : 'League match'); const mandOk = pl.items.filter((i) => i.mandatory).every((i) => i.done); const canGo = wait <= 0 && view.canStart;
        const reason = wait > 0 ? (lg ? `Maç günü bekleniyor (${wait} gün)` : `Waiting for match day (${wait} d)`) : !view.canStart ? (lg ? `Maç saatine ${fmtMs(view.waitMs)} var` : `Kickoff in ${fmtMs(view.waitMs)}`) : !mandOk ? (lg ? 'Zorunlu kadro şartı eksik: düzelt' : 'Required lineup condition missing') : '';
        const skip = async () => { const r = await jumpToMatch(); useStore.getState().notify(r.ok ? (lg ? 'Maç gününe gelindi.' : 'Match day reached.') : r.err === 'no_jumps_left' ? `${lg ? 'Ücretsiz hakkın kalmadı (0 hak); yenilenmesine' : 'No free jumps; renews in'} ${fmtMs(r.resetMs || 0)}` : r.err === 'already_today' ? (lg ? 'Zaten maç gününde ve bekleme yok.' : 'Already match day.') : (lg ? 'Atlanamadı; hak harcanmadı.' : 'Could not jump; nothing spent.')); };
        const start = () => { { const g = MD.gate(useStore.getState().save as G.Save); if (!g.ok) { useStore.getState().mutate((x: G.Save) => { MD.logBlocked(x, g.waitMs || 0); }); return useStore.getState().notify(lg ? `Maç saatine ${Math.ceil((g.waitMs || 0) / 60000)} dk var. ${g.published ? 'Kadro açıklandı ve kilitli; ' : 'Kadro maçtan 5 dk önce açıklanır; '}maç saatinde “Maçı Başlat” açılır.` : `Kickoff in ${Math.ceil((g.waitMs || 0) / 60000)} min.`); } } if (problemsOf(s).injured.length || problemsOf(s).banned.length) return setFix(true); if (banned.length) return setBm(true); launch(); };
        const watch: ('fast' | 'summary' | 'normal' | 'detailed')[] = s.watch === 'detailed' ? ['fast', 'summary', 'normal', 'detailed'] : ['fast', 'summary', 'normal'];
        return <div className="pm2">
          <div className="pm2-main">
            <div className="pm2-col">
              <div className="pm2-match" style={{ backgroundImage: 'linear-gradient(180deg,#071230cc,#0a1a40ee),url(./assets/clan/stadium.webp)' }}>
                <div className="pm2-teams"><div className="pm2-t"><Emblem club={home ? s.club : opp} size={54} /><b className="cl3-nm">{home ? s.club.name : opp.name}</b></div><b className="pm2-vs">VS</b><div className="pm2-t"><Emblem club={home ? opp : s.club} size={54} /><b className="cl3-nm">{home ? opp.name : s.club.name}</b></div></div>
                <div className="pm2-meta">{comp} · {lg ? 'Sezon' : 'Season'} {s.season} · {lg ? 'Hafta' : 'Week'} {f.round} · {home ? (lg ? 'İç saha' : 'Home') : (lg ? 'Deplasman' : 'Away')} · <span className="pm2-form">{s.formationId}</span></div>
                <div className="pm2-time"><span>{view.published ? '🔒 ' : '⏱ '}<b className="gold">{wait > 0 ? (lg ? `Maça ${wait} gün kaldı` : `${wait} day(s) to match day`) : view.canStart ? (lg ? 'Maç saati geldi' : 'Kickoff time') : (lg ? `Maça ${fmtMs(view.waitMs)} kaldı` : `Kickoff in ${fmtMs(view.waitMs)}`)}</b></span><span className="mut">📅 {Cal.dateStr(s, md, lg ? 'tr' : 'en')} · {home ? (lg ? 'İç saha' : 'Home') : (lg ? 'Deplasman' : 'Away')}</span></div></div>
              <div className="pm2-card pm2-xi"><div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><b className="sm sp">👥 {lg ? 'İlk 11' : 'Starting XI'} · {s.formationId}</b><small className="mut">{lg ? 'Kadro gücü' : 'Squad'}: <b className="gold">{avg}</b></small><button className="btn sec sm" onClick={() => go('team')}>{lg ? 'Takımım' : 'My team'}</button></div>
                <div className="pm2-xl">{xi.map((p) => <button key={p.id} className={'pm2-p' + (p.injury || p.suspension > 0 ? ' bad' : '')} onClick={() => (p.rental ? useStore.getState().notify(tr ? `Kiralık: ${p.name}, ${rent!.origName} yerine oynuyor · ${rent!.left} maç kaldı` : `Rental: ${p.name} for ${rent!.origName} · ${rent!.left} left`) : p.injury || p.suspension > 0 ? setAct(p.id) : setDet(p.id))} title={p.name}><i>{p.position}</i><span>{String(p.name).split(' ').slice(-1)[0]}</span><b>{Math.round(p.ovr ?? 0)}</b>{p.injury ? <em>🩹</em> : p.suspension > 0 ? <em>🟥</em> : p.rental ? <em className="ro-k">{tr ? 'KİRALIK' : 'RENTAL'}</em> : null}</button>)}</div></div>
              {warn && <div className="pm2-card" style={{ borderColor: 'var(--red)' }}><Icon name="warn" size={14} /> {t('team.warnInjured')} <button className="btn sm" onClick={() => mut((x: G.Save) => G.autoPick(x))}>{t('team.autoLineup')}</button> <button className="btn sm sec" onClick={() => setFix(true)}>{tr ? 'Sakatlığı gider' : 'Fix'}</button></div>}
              <OppInline oppId={oppId} oppName={opp.name} published={view.published} onFull={() => go('oppAnalysis', { opp: oppId })} onLineups={() => go('lineups')} />
            </div>
            <div className="pm2-col">
              <div className="pm2-card pm2-chk" aria-label={tr ? 'Maç hazırlığı' : 'Match preparation'}><div className="row" style={{ gap: 8 }}><b className="sp">{tr ? 'Maç Hazırlığı' : 'Match prep'}</b><span className="gold" title={tr ? 'Tamamlanan uygulanabilir adım / toplam' : 'Done / applicable steps'}>%{pl.pct} · {pl.done}/{pl.applicable}</span></div><div className="bar y" role="progressbar" aria-valuenow={pl.pct} style={{ margin: '4px 0' }}><i style={{ width: `${pl.pct}%` }} /></div>
                <div className="pm2-cl">{pl.items.filter((i) => i.applicable).map((i) => <button key={i.id} className={`pm2-ci${i.done ? ' ok' : ''}`} onClick={() => go(i.go, i.params)}><i>{i.done ? '✓' : i.mandatory ? '!' : '○'}</i><span><b>{tr ? i.tr : i.en}</b><small>{i.detail}</small></span></button>)}</div></div>
              {!cupSel && <RentalBox fid={f.id} />}
              <div className="pm2-card pm2-plan"><b className="sm">📋 {lg ? 'Oyun Planı' : 'Game plan'}</b><div className="pm2-seg">{(['auto', 'mixed', 'manual'] as const).map((m) => <button key={m} className={s.mode === m ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.mode = m; })}>{t(`match.${m}`)}</button>)}</div><small className="mut">{t(`match.${s.mode}Desc`)}</small>
                <b className="sm">⚡ {lg ? 'Maç Türü / Hız' : 'Match type / speed'}</b><div className="pm2-seg">{watch.map((m) => <button key={m} className={s.watch === m ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.watch = m; })}>{t(`match.watch.${m}`)}</button>)}</div></div>
            </div>
          </div>
          <div className="pm2-bar"><button className="pm2-go" disabled={wait > 0 || !view.canStart} onClick={start}><Icon name="ball" size={16} /> {t('match.start')}</button><SkipWaitBtn disabledBase={wait <= 0 && view.canStart} wait={wait} /* Maç Gününe Git / Beklemeyi Atla: etiket SkipWaitBtn'de */ />{reason && <small className="pm2-why">{reason}</small>}</div>
          {det && s.players.find((x) => x.id === det) && <PlayerDetail p={s.players.find((x) => x.id === det)!} onClose={() => setDet(null)} />}
        </div>;
      })()}
    </Page>
  );
}

import { autoLine } from '../game/assistant';
import { RentalBox } from '../ui/RentalBox';
import { RentOffer } from '../ui/RentOffer';
import * as RF from '../game/rentFlow';
import { activeRental } from '../game/rental';
import { SubView } from '../ui/SubView';
import * as V34 from '../game/v34';
import * as O from '../game/oppAnalysis';
import * as SFd from '../game/subFeed';
import { Ceremony } from './awards';
/** Kompakt Hakem Kararı/VAR kartı + temsili ofsayt çizgisi: yalnız motor olay verisinden çizilir (ölçüm iddiası yok). */
function OppInline({ oppId, oppName, published, onFull, onLineups }: { oppId: string; oppName: string; published: boolean; onFull: () => void; onLineups: () => void }) {
  const s = useStore((x) => x.save as G.Save); const [open, setOpen] = useState(false); const lg = getLang() === 'tr'; const a = useMemo(() => (open ? O.analyze(s, oppId) : null), [open, oppId]);
  const R3: Record<string, string> = { W: 'G', D: 'B', L: 'M' };
  return <div className="pm2-card pm2-opp"><button className="pm2-oh" onClick={() => setOpen(!open)} aria-expanded={open}><span>📊 <b>{lg ? 'Rakip Analizi' : 'Opponent analysis'}</b><small className="mut"> {oppName} — {lg ? 'son durum, güçlü/zayıf yönler' : 'form, strengths/weaknesses'}</small></span><span>{open ? '▴' : '▾'}</span></button>
    {open && a && <div className="pm2-ob">{a.empty ? <small className="mut">{lg ? 'Yeterli maç yok.' : 'Not enough matches yet.'}</small> : <>
      {a.power && <div className="pm2-pw">{(['attack', 'midfield', 'defense', 'keeper'] as const).map((k) => <span key={k}><small className="mut">{lg ? ({ attack: 'Hücum', midfield: 'Orta saha', defense: 'Savunma', keeper: 'Kaleci' } as any)[k] : k}</small><b>{a.power!.opp[k]}</b></span>)}</div>}
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>{a.facts && a.facts.form.slice(-5).map((r, i) => <span key={i} className={`pm2-f ${r}`}>{lg ? R3[r] : r}</span>)}{a.formation && <small className="mut">{lg ? 'Bilinen diziliş' : 'Known formation'}: <b>{a.formation}</b></small>}</div>
      {a.strengths.slice(0, 2).map((x) => <small key={x.key} className="pm2-g">▲ {lg ? x.tr : x.en}</small>)}{a.weaknesses.slice(0, 2).map((x) => <small key={x.key} className="pm2-r">▼ {lg ? x.tr : x.en}</small>)}</>}
      <div className="row" style={{ gap: 6 }}><button className="btn sm" onClick={onFull}>{lg ? 'Tam analiz' : 'Full analysis'}</button>{published && <button className="btn sm sec" onClick={onLineups}>{lg ? 'Kadroları karşılaştır' : 'Compare lineups'}</button>}</div></div>}
  </div>;
}
export function VarCard({ events }: { events: MatchEvent[] }) {
  const dec = events.find((e) => e.type === 'varDecision' || e.type === 'goalDisallowed' || e.type === 'penaltyCancelled'); const off = events.find((e) => e.type === 'offside' || (e.type === 'goalDisallowed' && (e.data as any)?.reason === 'offside'));
  if (!dec && !off) return null; const d: any = dec?.data || {}; const o: any = off?.data || {}; const lbl = (k: string) => t(`var.${k}`);
  return <div className="card"><h3>{lbl('title')}</h3>
    {dec && <div className="sm">{d.initial && <div>{lbl('initial')}: <b>{lbl(String(d.initial).replace(/^card:.*/, 'red'))}</b></div>}{d.final && <div>{lbl('final')}: <b>{lbl(String(d.final).replace(/^card:.*/, 'red'))}</b> · {d.status ? lbl(d.status) : ''}</div>}{(d.reason) && <div>{lbl('reason')}: {t(`var.r.${d.reason}`)}</div>}{dec.type === 'goalDisallowed' && <div>{dec.minute}' · {dec.playerName}</div>}</div>}
    {off && o.line != null && <svg viewBox="0 0 200 54" width="100%" style={{ marginTop: 6, background: '#1a5a2a', borderRadius: 6 }} role="img" aria-label={lbl('offsideLine')}><line x1={o.line * 200} y1="4" x2={o.line * 200} y2="50" stroke="#fff" strokeDasharray="3 2" /><circle cx={Math.min(196, (o.line + (o.margin || 0) * 4) * 200)} cy="27" r="4" fill="#ffd34d" /><circle cx={o.line * 200 - 10} cy="18" r="3" fill="#8ab" /><text x="6" y="12" fontSize="8" fill="#fff">{lbl('offsideLine')}</text><text x="6" y="50" fontSize="8" fill="#fff">{(o.margin || 0) > 0 ? lbl('offsideYes') : lbl('offsideNo')}</text></svg>}
    <p className="sm mut" style={{ marginTop: 4 }}>{lbl('replayNote')}</p></div>;
}
/** Oyuncu değişikliği satırına neden ve kullanılan hak kalıcı olarak eklenir (olay geçmişi). */
export function commentary(ev: MatchEvent, home: string, away: string): string | null {
  const base = commentary0(ev, home, away); if (!base || ev.type !== 'sub') return base; const d: any = ev.data || {}; const tr = getLang() !== 'en'; const r = SFd.reasonOf(ev, [], ev.data?.auto === undefined ? true : false);
  return `${base} · ${SFd.reasonText(r.key, tr, r.injuryType)}`+`${''}${d.subNo ? ` · ${tr ? 'Değişiklik hakkı' : 'Sub'} ${d.subNo}/${d.max || ''}` : ''}`;
}
function commentary0(ev: MatchEvent, home: string, away: string): string | null {
  if (ev.type === 'varReview' || ev.type === 'varDecision') { const l = varLine(ev as any, getLang() !== 'en'); return l ? l.replace(/^\d+(\+\d+)?' — /, '') : null; }
  { const al = autoLine(ev, getLang(), ev.side === 'home' ? home : away); if (al) return al; }
  const key = ev.type === 'goal' && ev.assistName ? 'comm.goalAssist' : `comm.${ev.type}`;
  if (!tCount(key)) return null;
  const team = ev.side === 'home' ? home : away, oth = ev.side === 'home' ? away : home;
  return tv(key, ev.variant, { player: ev.playerName || team, assist: ev.assistName || '', team, other: ev.otherName || oth, score: `${ev.score[0]}-${ev.score[1]}`, lane: '' });
}
const BIG = new Set(['goal', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'red', 'secondYellow', 'yellow', 'injury', 'sub', 'halftime', 'fulltime', 'kickoff', 'save', 'post', 'bigChance', 'penaltyAwarded', 'corner', 'offside', 'miss', 'goalDisallowed', 'varReview', 'varDecision', 'penaltyCancelled', 'penaltyRetake', 'handball']);


/** Devre arası paneli: gerçek zamanlayıcıdan geri sayım + ilerleme çubuğu, İkinci Yarıya Başla, TD önerileri (ilk yarı istatistikleri + TD yıldızı/uzmanlığı). Modal/karartma yok. */
function HalftimePanel({ side, save }: { side: 'home' | 'away'; save: G.Save }) {
  const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f((n) => n + 1), 250); return () => clearInterval(i); }, []);
  const sv = MS.get(); if (!sv || sv.holdKind !== 'ht' || sv.holdUntil === undefined) return null; const left = Math.max(0, sv.holdUntil - Date.now()); if (left <= 0) return null;
  const tr = getLang() !== 'en'; const sec = Math.ceil(left / 1000); const snap = sv.engine.snapshot(); const st = snap.stats; const c = KC.coachSt(save).cur;
  const mine = (st as any)[side], opp = (st as any)[side === 'home' ? 'away' : 'home']; const fits = snap.lineups.filter((l: any) => l.side === side && l.active && !l.sentOff).map((l: any) => l.fit);
  const adv = halftimeAdvice({ mine, opp, myGoals: sv.engine.score[side === 'home' ? 0 : 1], oppGoals: sv.engine.score[side === 'home' ? 1 : 0], fits, stars: c?.stars ?? 1, spec: (c as any)?.sp12 || [], seed: sv.id });
  const pct = Math.min(100, Math.max(0, Math.round((1 - left / Math.max(left, (sv as any).htTotal || 15000)) * 100)));
  return <div className="card ht-panel" role="status"><div className="row" style={{ gap: 10, alignItems: 'center' }}><Whistle tone="gold" size={30} /><div className="sp"><b>{tr ? 'DEVRE ARASI' : 'HALF-TIME'}</b><div className="sm mut">{tr ? 'İkinci yarıya' : 'Second half in'} <b className="mt-cd">00:{String(sec).padStart(2, '0')}</b></div></div>
    <button className="btn sm" onClick={() => MS.skipHalftime()}>{tr ? 'İkinci Yarıya Başla' : 'Start Second Half'}</button></div>
    <div className="mtc-bar" style={{ marginTop: 6 }} role="progressbar" aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
    <div className="sm" style={{ marginTop: 6 }}><b>{tr ? 'Teknik direktör önerisi' : "Coach's advice"}</b>{c ? ` · ${c.name}` : ''}{adv.map((a) => <div key={a.id}>• {tr ? a.tr : a.en}</div>)}{!c && <div className="mut">{tr ? 'Teknik direktör atanmadığı için genel öneri.' : 'No head coach assigned: generic advice.'}</div>}</div></div>;
}

export function Live() {
  const { params, go, root } = useStore() as any;
  const fid = String(params?.fixtureId || MS.get()?.fixtureId || ''); const [st] = useState(() => MS.start(fid)); const key0 = useRef(RP.keyOf(useStore.getState().save as G.Save, fid)).current;
  useSyncExternalStore(MS.subscribe, MS.version);
  const sv = MS.get(); const tr = getLang() === 'tr'; const last = useRef<MS.Svc | null>(null); if (sv && sv.fixtureId === fid) last.current = sv; const over = !!last.current?.finished && !!last.current.result;
  useEffect(() => { if (!over) return; const c = last.current!; const tm = setTimeout(() => { const r = { result: c.result, cfg: c.cfg, mySide: c.side }; if (MS.get() === c) MS.dismiss(); go('report', r); }, 900); return () => clearTimeout(tm); }, [over]); // sonuç bu maçın kendi kaydından; servis bu arada boşaltılmış olsa da rapor açılır
  if (st.error === 'played' || (!sv && !over && (useStore.getState().save as G.Save) && MS.fixtureOf(useStore.getState().save as G.Save, fid)?.fx.played)) return <MatchSummary k={key0} />; // geçerken bitmiş maç: O maçın sonucu
  if (over && sv !== last.current) return <LiveView sv={last.current!} />;
  if (!st.ok || !sv || sv.fixtureId !== fid) return (<Page title={t('match.start')} back><div className="card"><b>{st.error === 'not_ready' ? (tr ? 'Maç henüz hazır değil' : 'Match not ready yet') : st.error === 'other_active' || (sv && sv.fixtureId !== fid) ? (tr ? 'Başka bir maç sürüyor' : 'Another match is in progress') : (tr ? 'Maç başlatılamadı' : 'Cannot start match')}</b><p className="sm mut">{st.error === 'not_ready' ? (tr ? 'Maç saati gelince “Maçı Başlat” düğmesi açılır. Maç sen başlatana kadar beklemede kalır.' : 'The Start Match button unlocks at kickoff. The match waits until you start it.') : tr ? 'Aynı anda tek maç oynanabilir. Sürmekte olan maça dön veya bitmesini bekle.' : 'Only one match can run at a time. Return to the running match or wait for it to finish.'}</p>{sv && !sv.finished && <button className="btn full" onClick={() => go('live', { fixtureId: sv.fixtureId })}>{t('match.resume')} ›</button>}<button className="btn sec full" style={{ marginTop: 6 }} onClick={() => root('home')}>{tr ? 'Ana sayfa' : 'Home'}</button></div></Page>);
  return <LiveView sv={sv} />;
}
function LiveView({ sv }: { sv: MS.Svc }) {
  const { save: s, go, root } = useStore() as any;
  const save = s as G.Save;
  const fx = MS.fixtureOf(save, sv.fixtureId)!.fx as any;
  const engine = sv.engine, cfg = sv.cfg, mySide: Side = sv.side, tr = getLang() === 'tr';
  const att = useMemo(() => C.attendanceInfo(save, fx), []);
  const cv = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<string>(''), [exitOpen, setExitOpen] = useState(false), [rtab, setRtab] = useState<'stats' | 'ev'>('stats'), [confirmSkip, setConfirmSkip] = useState(false); const [liveF, setLiveF] = useState<string>(s.formationId);
  const home = cfg.home, away = cfg.away;
  const snap = engine.snapshot(); const events = sv.events.filter((x) => commentary(x, home.name, away.name)).slice(0, 60); const paused = sv.paused, speedMul = sv.speed;
  useEffect(() => { MS.setPanel(!!panel || exitOpen); }, [panel, exitOpen]);
  useEffect(() => () => MS.background(), []); // ekran kapanınca maç arka planda sürer (çizim durur, motor durmaz)
  useEffect(() => MS.onEvents((evs) => { if (!evs.length) return; setSfxEnabled(!!save.settings.sound); setCrowdEnabled(save.settings.crowd !== false); { const v = save.settings.vol; if (v) setVolumes(v); const fxs = save.fixtures.find((q) => q.id === MS.get()?.fixtureId); if (fxs) { const rec = C.ensureEco(save).tickets[fxs.id]; const opp = fxs.home === G.MY_ID ? fxs.away : fxs.home; if (evs.some((e) => e.type === 'kickoff')) playContext({ derby: C.isDerby(save, opp), cup: false, occupancy: rec?.cap ? rec.att / rec.cap : 0.7 }, 'kickoff'); } } const order = ['fulltime', 'halftime', 'red', 'secondYellow', 'goal', 'penaltyScored', 'penaltyAwarded', 'yellow', 'injury', 'offside', 'foul', 'kickoff', 'penaltySaved', 'penaltyMissed', 'post', 'bigChance']; const top = order.find((k) => evs.some((e) => e.type === k)); if (top) playEvent(top); }), []);
  useEffect(() => { // saha logoları: kayıtlı takım logosu ya da üretilen arma; yüklenemezse sessizce yok
    let dead = false; const ld = (club: any) => new Promise<HTMLImageElement | null>((ok) => { try { const url = club?.logo ? `./assets/${S.teamLogoPath(club.logo)}` : club?.emblem ? URL.createObjectURL(new Blob([S.emblemSvg({ ...club.emblem, c1: club.colors[0], c2: club.colors[1], size: 256 })], { type: 'image/svg+xml' })) : ''; if (!url) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; } catch { ok(null); } });
    void Promise.all([ld(clubOf(fx.home)), ld(clubOf(fx.away))]).then(([h, a2]) => { if (!dead) LR.setPitchLogos(h, a2); }); return () => { dead = true; LR.setPitchLogos(null, null); }; }, []);
  const [rstat, setRstat] = useState<LR.RenderStatus>('ok'); const [, tickUi] = useState(0);
  useEffect(() => { const i = setInterval(() => tickUi((n) => n + 1), 500); return () => clearInterval(i); }, []); // bekleme geri sayımı
  useEffect(() => { // TEK döngü; her karede GÜNCEL servis/kare okunur (eski closure yok); hata döngüyü öldürmez
    const stop = LR.startRenderLoop({ render: () => { const cur = MS.get(); const c = cv.current, w = wrap.current; if (!cur || !c || !w) return; LR.drawLive(c, w, Math.min(1, cur.acc), cur.prev as any, cur.cur as any, { home: cur.cfg.home.color, away: cur.cfg.away.color }); }, onStatus: setRstat });
    return stop; }, []);
  /* V4.3.149: duraklama/devre arası/VAR/gol sevinci için ekranda geri sayım bandı YOK; bilgi, arka plandaki maç bildirimleriyle (matchToasts) aynı toast olarak gelir. */
  const st = snap.stats, tot = Math.max(1, st.home.possessionTicks + st.away.possessionTicks), poss = Math.round((st.home.possessionTicks / tot) * 100);
  const cmd = (c: any) => { MS.extendHalftime(10000); const r = engine.command(mySide, c); useStore.getState().notify(r.ok ? t('match.cmd.ok') : r.error === 'cooldown' ? t('match.cmd.cooldown') : r.error || t('common.error')); MS.touch(); };
  const oppSide: Side = mySide === 'home' ? 'away' : 'home';
  const advice: TAdvice | null = useMemo(() => adviseTactic(snap.tactics[mySide] as Tactics, snap.tactics[oppSide] as Tactics, parseInt(String(engine.displayMinute), 10) || 0, snap.score[mySide === 'home' ? 0 : 1], snap.score[mySide === 'home' ? 1 : 0]), [engine.displayMinute, JSON.stringify(snap.tactics), snap.score[0], snap.score[1], mySide]); // eslint-disable-line react-hooks/exhaustive-deps
  const [advSeen, setAdvSeen] = useState('');
  const oppTacSig = JSON.stringify(snap.tactics[oppSide]); const oppTacRef = useRef(oppTacSig);
  useEffect(() => { if (oppTacRef.current !== oppTacSig) { oppTacRef.current = oppTacSig; if (!sv.finished) toastPush(tacticSpec(String(engine.displayMinute), sv.id, oppTacSig, tr)); } }, [oppTacSig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sv.finished) useToasts.getState().clearMatch(sv.id); }, [sv.finished]); useEffect(() => () => useToasts.getState().clearMatch(), []); // maç bitince/ekrandan çıkınca eski maç toast'ları silinir
  const myActive = snap.lineups.filter((l) => l.side === mySide && l.active && !l.sentOff); const bench = snap.lineups.filter((l) => l.side === mySide && !l.active && !l.sentOff);
  const byId = new Map([...home.lineup.map((l) => l.player), ...home.bench, ...away.lineup.map((l) => l.player), ...away.bench].map((p) => [p.id, p]));
  const [subOut, setSubOut] = useState('');
  const clubOf = (id: string) => (id === G.MY_ID ? save.club : G.clubDef(save, id));
  const org = matchLabel(save, sv.fixtureId, tr).label; // üst bar ve ana sayfa ile aynı kaynak
  const shareOf = (h: number, a2: number) => (h + a2 > 0 ? Math.round((h / (h + a2)) * 100) : 50); // sıfır toplamda NaN yok
  const N = (v: any) => (Number.isFinite(+v) ? +v : 0); const hs: any = st.home, as2: any = st.away;
  const statRows: [string, string, string | number, string | number, string][] = [['poss', tr ? 'Topa sahip olma' : 'Possession', poss, 100 - poss, '%'], ['sh', tr ? 'Toplam şut' : 'Shots', N(hs.shots), N(as2.shots), ''], ['on', tr ? 'İsabetli şut' : 'On target', N(hs.onTarget), N(as2.onTarget), ''], ['co', tr ? 'Korner' : 'Corners', N(hs.corners), N(as2.corners), ''], ['fo', tr ? 'Faul' : 'Fouls', N(hs.fouls), N(as2.fouls), ''], ['of', tr ? 'Ofsayt' : 'Offsides', N(hs.offsides), N(as2.offsides), ''], ['xg', tr ? 'Beklenen gol (xG)' : 'xG', N(hs.xg).toFixed(2), N(as2.xg).toFixed(2), ''], ['pa', tr ? 'Pas' : 'Passes', N(hs.passes), N(as2.passes), ''], ['ye', tr ? 'Sarı kart' : 'Yellow', N(hs.yellow), N(as2.yellow), ''], ['re', tr ? 'Kırmızı kart' : 'Red', N(hs.red), N(as2.red), '']];
  return (
    <div className="app lv" style={{ height: '100%' }}>
      {exitOpen && <Modal onClose={() => setExitOpen(false)}><h3 style={{ marginTop: 0 }}>{tr ? 'Maçtan çık' : 'Leave match'}</h3><p className="sm mut">{tr ? 'Maç tek kimlikle sürer; çıkınca kaybolmaz. Aktif kadro maç başında sabitlendi, transferler sonraki maça etki eder.' : 'The match keeps its single identity; leaving does not lose it. The active squad is fixed at kickoff; transfers apply to the next match.'}</p>
        <button className="btn full" onClick={() => { setExitOpen(false); MS.background(); root('home'); }}>{tr ? 'Arka planda devam et' : 'Continue in background'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { setExitOpen(false); MS.handoff(); root('home'); }}>{tr ? 'Teknik ekibe devret' : 'Hand over to staff'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { setExitOpen(false); MS.handoff(); useStore.getState().mutate((x: G.Save) => { TD.start(x, 'until_back'); }); root('home'); }}>{tr ? 'Kontrolü geri alana kadar otomatik' : 'Auto until I take control back'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { setExitOpen(false); MS.handoff(); useStore.getState().mutate((x: G.Save) => { TD.start(x, 'season'); }); root('home'); }}>{tr ? 'Sezon sonuna kadar otomatik' : 'Auto until season end'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { setExitOpen(false); MS.quick(); }}>{tr ? 'Mevcut durumdan hızlı sonuç' : 'Quick result from current state'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setExitOpen(false)}>{tr ? 'Maça dön' : 'Back to match'}</button></Modal>}
      <div className="lv-top"><button className="btn sm sec lv-exit" onClick={() => setExitOpen(true)} aria-label={t('match.exit')}>← {t('match.exit')}</button>
        <div className="lv-mid"><small className="lv-org">{org}</small><div className="lv-score"><Emblem club={clubOf(fx.home)} size={24} /><b className="sm">{home.short}</b><span className="big lv-sc">{MS.visibleScore(sv)[0]} - {MS.visibleScore(sv)[1]}</span><b className="sm">{away.short}</b><Emblem club={clubOf(fx.away)} size={24} /></div></div>
        <div className="lv-st"><span className="chip gold lv-min">⏱ {clockText(engine, [], tr)}</span><span className="badge-demo">{paused ? 'II' : t('match.live')}</span></div></div>
      <div className="lv-main">
        <div className="lv-pitch"><div ref={wrap} className="lv-pitchbox"><canvas ref={cv} className="pitch2d" />{rstat !== 'ok' && <div className="lv-rc" role="status">{rstat === 'error' ? (tr ? 'Saha görüntüsü çizilemiyor; maç arka planda sürüyor' : 'Pitch view cannot render; match continues') : (tr ? 'Maç görüntüsü yeniden bağlanıyor…' : 'Reconnecting match view…')}</div>}</div></div>
        <div className="lv-side">
          <HalftimePanel side={mySide} save={save} />
          <div className="seg lv-tabs" role="tablist"><button role="tab" aria-selected={rtab === 'stats'} className={rtab === 'stats' ? 'on' : ''} onClick={() => setRtab('stats')}>{tr ? 'İstatistikler' : 'Stats'}</button><button role="tab" aria-selected={rtab === 'ev'} className={rtab === 'ev' ? 'on' : ''} onClick={() => setRtab('ev')}>{tr ? 'Olay Akışı' : 'Events'}</button></div>
          <div className="lv-pane">{rtab === 'stats' ? <div className="lv-stats"><div className="lv-sh"><b>{home.short}</b><b>{away.short}</b></div>{statRows.map(([k, label, h, a2, unit]) => <div className="lv-sr" key={k}><b>{h}{unit}</b><span>{label}<div className="b"><i style={{ width: `${shareOf(+h, +a2)}%`, background: home.color }} /><i style={{ width: `${100 - shareOf(+h, +a2)}%`, background: away.color }} /></div></span><b>{a2}{unit}</b></div>)}</div>
            : <div className="lv-ev">{events.length === 0 && <p className="sm mut">{tr ? 'Henüz olay yok.' : 'No events yet.'}</p>}{events.map((e, i) => <div className={`tl-i ${['goal', 'penaltyScored'].includes(e.type) ? 'goal' : ['red', 'yellow', 'secondYellow'].includes(e.type) ? 'card' : ''}`} key={i}><span className="tl-m">{e.minute}{e.extra ? `+${e.extra}` : ''}'</span><span className="tl-ic">{evIcon(e.type)}</span><span>{commentary(e, home.name, away.name)}</span></div>)}</div>}</div>
        </div>
      </div>
      <div className="lv-bar" role="toolbar" aria-label={tr ? 'Maç kontrolleri' : 'Match controls'}>
        <button className={`mb mb-pp${paused ? ' is-paused' : ''}`} onClick={() => MS.setPaused(!paused)} aria-label={paused ? (tr ? 'Devam' : 'Resume') : (tr ? 'Duraklat' : 'Pause')} aria-pressed={paused}>{paused
          ? <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" /></svg>
          : <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" /><rect x="13.7" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" /></svg>}</button>
        <button className="mb mb-sp" onClick={() => MS.setSpeed(speedMul === 1 ? 2 : speedMul === 2 ? 4 : 1)} aria-label={tr ? 'Hız' : 'Speed'}><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m13 3-8 11h6l-1 7 8-11h-6l1-7Z" fill="currentColor" /></svg><b>x{speedMul}</b></button>
        <button className="mb mb-gold" onClick={() => setPanel('tactics')}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 5l5 5M5 10l5-5M14 14l5 5M14 19l5-5M17 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM7 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg><span>{tr ? 'Taktikler' : 'Tactics'}</span></button>
        {advice && <button className={`mb mb-adv${advSeen === advice.sig ? '' : ' is-new'}`} onClick={() => setPanel('advice')} aria-label={tr ? 'Önerilen taktik' : 'Suggested tactic'}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{tr ? 'Önerilen' : 'Suggested'}</span>{advSeen !== advice.sig && <i className="mb-bang" aria-hidden="true">!</i>}</button>}
        <button className="mb" onClick={() => setPanel('subs')}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{tr ? 'Oyuncu Değiştir' : 'Subs'}</span><i className="mb-n">{snap.subsLeft[mySide]}</i></button>
        <button className="mb lv-opt" onClick={() => setPanel('var')}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="4" y="5" width="16" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M9 20h6M12 16v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg><span>{tr ? 'Hakem/VAR' : 'Referee/VAR'}</span></button>
        <button className="mb lv-opt" onClick={() => setPanel('report')}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 3h8l4 4v14H7V3Z M15 3v4h4M10 12h6M10 16h6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{tr ? 'Maç Raporu' : 'Report'}</span></button>
        <button className="mb mb-skip lv-opt lv-skip" onClick={() => setConfirmSkip(true)}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 5.5v13l8-6.5-8-6.5Zm9 0v13l8-6.5-8-6.5Z" fill="currentColor" /></svg><span>{t('match.skip')}</span></button>
        <button className="mb lv-more" onClick={() => setPanel('more')} aria-label={tr ? 'Diğer' : 'More'}>⋯</button>
      </div>
      {confirmSkip && <Modal onClose={() => setConfirmSkip(false)}><h3 style={{ marginTop: 0 }}>{tr ? 'Sona atla' : 'Skip to end'}</h3><p className="sm mut">{tr ? 'Maç mevcut durumdan hızlı sonuçlandırılır. Emin misin?' : 'The match is simulated to the end from now. Sure?'}</p><button className="btn full" onClick={() => { setConfirmSkip(false); MS.quick(); }}>{tr ? 'Evet, sona atla' : 'Yes, skip'}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setConfirmSkip(false)}>{t('common.close')}</button></Modal>}
      {panel === 'more' && <Modal onClose={() => setPanel('')}><button className="btn full sec" onClick={() => setPanel('var')}>{tr ? 'Hakem/VAR' : 'Referee/VAR'}</button><button className="btn full sec" style={{ marginTop: 6 }} onClick={() => setPanel('report')}>{tr ? 'Maç Raporu' : 'Report'}</button><button className="btn full sec" style={{ marginTop: 6 }} onClick={() => { setPanel(''); setConfirmSkip(true); }}>⏭ {t('match.skip')}</button></Modal>}
      {panel === 'var' && <Modal onClose={() => setPanel('')}><VarCard events={sv.events} />{!sv.events.some((e) => ['varDecision', 'goalDisallowed', 'penaltyCancelled', 'offside'].includes(e.type)) && <p className="sm mut">{tr ? 'Henüz hakem/VAR kararı yok.' : 'No referee/VAR decision yet.'}</p>}<button className="btn full" onClick={() => setPanel('')}>{t('common.close')}</button></Modal>}
      {panel === 'report' && <Modal onClose={() => setPanel('')}><h3 className="gold" style={{ marginTop: 0 }}>{home.short} – {away.short} · {engine.displayMinute}'</h3>{att && <div className="sm mut">{att.att.toLocaleString()} / {att.cap.toLocaleString()}</div>}<div className="lv-stats">{statRows.map(([k, label, h, a2, unit]) => <div className="lv-sr" key={k}><b>{h}{unit}</b><span>{label}</span><b>{a2}{unit}</b></div>)}</div><button className="btn full" onClick={() => setPanel('')}>{t('common.close')}</button></Modal>}
      {panel === 'advice' && advice && <Modal onClose={() => { setAdvSeen(advice.sig); setPanel(''); }}><div className="adv-p"><h3 className="gold adv-h"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>{tr ? 'Taktik önerisi' : 'Tactic suggestion'}</h3>
        <p className="adv-why">{tr ? advice.tr : advice.en}</p><hr className="adv-hr" />
        {([['mentality', 'tactic.mentality', 'mentality.'], ['attackSide', 'tactic.side', 'side.'], ['tempo', 'tactic.tempo', 'tempo.'], ['press', 'tactic.press', 'press.'], ['passing', 'tactic.passing', 'passing.'], ['defLine', 'tactic.line', 'line.']] as [string, string, string][]).filter(([k]) => (advice.patch as any)[k] !== undefined).map(([k, lab, pre]) => <div className="adv-r" key={k}><span>{t(lab)}</span><b>{t(pre + (advice.patch as any)[k])}</b></div>)}
        {advice.patch.counter !== undefined && <div className="adv-r"><span>{t('tactic.counter')}</span><b>{advice.patch.counter ? (tr ? 'Açık' : 'On') : (tr ? 'Kapalı' : 'Off')}</b></div>}
        {advice.warn.map((w, i) => <div className="adv-w" key={i}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4 3 20h18L12 4Zm0 6v5m0 3v.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{tr ? w.tr : w.en}</span></div>)}
        <p className="sm mut adv-n">{tr ? 'Öneri kazanmayı garanti etmez; rakibin taktiğine göre fırsat doğurur. Rakip taktiğini değiştirirse öneri yenilenir.' : 'A suggestion does not guarantee a win; it targets the opponent’s current setup and refreshes if they change.'}</p>
        <button className="btn full adv-ok" onClick={() => { cmd({ type: 'tactics', patch: advice.patch }); setAdvSeen(advice.sig); setPanel(''); }}>{tr ? 'Önerilen Taktiği Uygula' : 'Apply suggested tactic'}</button>
        <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { setAdvSeen(advice.sig); setPanel(''); }}>{tr ? 'Kapat' : 'Close'}</button></div></Modal>}
      {panel === 'tactics' && <Modal onClose={() => setPanel('')}><h3 className="gold">{t('match.intervene')}</h3><p className="sm mut">{t('tactic.warnDisruption')}</p>
        <div className="trlab">{tr ? 'Diziliş' : 'Formation'}</div><div className="fgrid fgrid-sm">{FORMATIONS.filter((f) => f.unlockLevel <= s.managerLevel).map((f) => <button key={f.id} className={`fcard${liveF === f.id ? ' act sel' : ''}`} onClick={() => { if (f.id !== liveF) { const r = engine.command(mySide, { type: 'formation', id: f.id }); useStore.getState().notify(r.ok ? t('match.cmd.ok') : r.error === 'cooldown' ? t('match.cmd.cooldown') : r.error || t('common.error')); if (r.ok) { setLiveF(f.id); MS.extendHalftime(10000); } MS.touch(); } }}><FormationMini id={f.id} w={40} active={liveF === f.id} /><b>{f.id}</b></button>)}</div>
        <TacticsPanel tactics={snap.tactics[mySide] as Tactics} onChange={(patch) => cmd({ type: 'tactics', patch })} />
        <div className="grid2" style={{ marginTop: 10 }}><button className="btn sec" onClick={() => cmd({ type: 'calm' })}>{t('match.calm')}</button><button className="btn sec" onClick={() => cmd({ type: 'encourage' })}>{t('match.encourage')}</button></div>
        <button className="btn full" style={{ marginTop: 10 }} onClick={() => setPanel('')}>{t('common.close')}</button></Modal>}
      {panel === 'subs' && <div className="sv-ov"><SubView power={mySide === 'home' ? home : away} matchId={sv.id} getActiveMatchId={() => MS.get()?.id} finished={!!sv.finished} active={myActive} bench={bench} byId={byId} subsLeft={snap.subsLeft[mySide]} tr={tr} onClose={() => setPanel('')} onApply={(o, i) => { if (MS.get()?.id !== sv.id || sv.finished) return { ok: false, error: tr ? 'Maç artık aktif değil.' : 'Match not active.' }; MS.extendHalftime(10000); const r = engine.command(mySide, { type: 'sub', outId: o, inId: i }); MS.touch(); if (r.ok) useStore.getState().notify(t('match.cmd.ok')); return r; }} /></div>}
    </div>
  );
}
const luminance = (hex: string) => { const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

/** Rapor verisi (params) yoksa (yenileme/geri dönüş/bildirimden açılış) çökmek yerine güvenli ekran gösterir. */
export function Report() {
  const params = useStore((x: any) => x.params) as any; const go = useStore((x: any) => x.go);
  if (!params || !params.result || !params.cfg) return <Page title={t('match.report')} back><div className="card center"><p className="sm">{getLang() === 'tr' ? 'Bu maçın raporu artık açık değil. Maç geçmişinden özetine bakabilirsin.' : 'This report is no longer open. See the match in your history.'}</p><button className="btn" style={{ minHeight: 44 }} onClick={() => go('matches')}>{getLang() === 'tr' ? 'Maçlar' : 'Matches'}</button></div></Page>;
  return <ReportBody />;
}
function ReportBody() {
  const { params, root, save } = useStore() as any; const s = save as G.Save;
  const r: MatchResult = params.result, cfg = params.cfg, my: Side = params.mySide;
  const [heat, setHeat] = useState<string>('team');
  const hm = G.myFixture; void hm;
  const gf = r.score[my === 'home' ? 0 : 1], ga = r.score[my === 'home' ? 1 : 0];
  const mine = r.players.filter((p) => p.side === my).sort((a, b) => b.rating - a.rating);
  const motm = r.players.find((p) => p.id === r.motm);
  const last = s.history[0];
  const st = r.stats; const tot = Math.max(1, st.home.possessionTicks + st.away.possessionTicks);
  const rows: [string, string, number, number][] = [['match.possession', '%', Math.round((st.home.possessionTicks / tot) * 100), 100 - Math.round((st.home.possessionTicks / tot) * 100)], ['match.shots', '', st.home.shots, st.away.shots], ['match.shotsOn', '', st.home.onTarget, st.away.onTarget],
    ['match.xg', '', +st.home.xg.toFixed(2), +st.away.xg.toFixed(2)], ['match.passes', '', st.home.passes, st.away.passes], ['match.corners', '', st.home.corners, st.away.corners], ['match.offsides', '', st.home.offsides, st.away.offsides], ['match.fouls', '', st.home.fouls, st.away.fouls], ['match.yellow', '', st.home.yellow, st.away.yellow], ['match.red', '', st.home.red, st.away.red], ['match.saves', '', st.home.saves, st.away.saves]];
  const goals = r.events.filter((e) => e.type === 'goal' || e.type === 'penaltyScored');
  return (
    <Page title={t('match.report')}>
      <SponsorStrip slot="result" compact />
      <div className="card center"><div className="row" style={{ justifyContent: 'space-around' }}><b>{cfg.home.name}</b><span className="big">{r.score[0]} - {r.score[1]}</span><b>{cfg.away.name}</b></div>
        {r.penalties && <div className="sm gold">{t('match.penalties')}: {r.penalties[0]}-{r.penalties[1]}</div>}
        <Tag c={gf > ga ? 'g' : gf < ga ? 'r' : 'y'}>{t(gf > ga ? 'result.win' : gf < ga ? 'result.loss' : 'result.draw')}</Tag>
        <div className="sm mut" style={{ marginTop: 6 }}>{t('match.xpGained')}: +{last?.xp} · {t('match.moneyGained')}: {last && (last.money >= 0 ? '+' : '')}{last?.money.toLocaleString()}</div></div>
      {motm && <div className="card"><h3>{t('match.motm')}</h3><b>{motm.name}</b> · {motm.rating.toFixed(1)} · <Icon name="ball" size={13} /> {motm.goals} · <Icon name="boot" size={13} /> {motm.assists}</div>}
      <div className="card"><h3>{t('match.goals')}</h3>{goals.map((e, i) => <div className="ev" key={i}><b>{e.minute}'</b><span>{e.side === 'home' ? cfg.home.short : cfg.away.short} · {e.playerName}{e.assistName ? ` (${e.assistName})` : ''} · {e.score[0]}-{e.score[1]}</span></div>)}{!goals.length && <span className="mut">-</span>}</div>
      <div className="card"><h3>{t('var.title')}</h3><div className="sm">{t('var.referee')}: {(r as any).referee?.name || '-'} · {t('var.rule')}: {(r as any).ruleVersion || '-'}</div>{((r as any).incidents || []).length ? ((r as any).incidents as any[]).map((i) => <div className="ev" key={i.incidentId}><b>{i.minute}'</b><span>{t(`var.${i.kind === 'goal' ? 'goal' : i.kind}`, i.kind)}: {t(`var.${i.status}`)} · {t(`var.r.${i.reason}`)}</span></div>) : <div className="sm mut">{t('var.none')}</div>}</div>
      <div className="card"><h3>{t('match.commentary')}</h3><div className="tl tlscroll">{r.events.map((e) => ({ e, c: commentary(e, cfg.home.name, cfg.away.name) })).filter((x) => x.c && BIG.has(x.e.type)).map((x, i) => <div className="tl-i" key={i}><b>{x.e.minute}'</b> {x.c}</div>)}</div></div>
      <div className="card"><h3>{cfg.home.short} – {cfg.away.short}</h3>{rows.map(([k, u, a, b]) => <div className="stat" key={k}><b>{a}{u}</b><span>{t(k)}<div className="b"><i style={{ width: `${(a / Math.max(1, a + b)) * 100}%`, background: cfg.home.color }} /><i style={{ width: `${(b / Math.max(1, a + b)) * 100}%`, background: cfg.away.color }} /></div></span><b>{b}{u}</b></div>)}</div>
      <div className="card"><h3>{t('match.heatmap')}</h3><div className="seg" style={{ marginBottom: 8 }}><button className={heat === 'team' ? 'on' : ''} onClick={() => setHeat('team')}>{t('match.heat.team')}</button>{mine.slice(0, 3).map((p) => <button key={p.id} className={heat === p.id ? 'on' : ''} onClick={() => setHeat(p.id)}>{p.name.split(' ').pop()}</button>)}</div>
        <HeatMap data={heat === 'team' ? r.heat.ball[my] : r.heat.players[heat]} cols={HEAT_COLS} rows={HEAT_ROWS} /></div>
      <div className="card"><h3>{t('match.ratings')}</h3>{mine.map((p) => <div className="plist" key={p.id}><span className="sp sm">{p.name} ({t(`pos.${p.pos}`)})</span><span className="sm mut">{p.minutes}'</span><b style={{ color: p.rating >= 7.5 ? 'var(--green)' : p.rating < 6 ? 'var(--red)' : 'var(--txt)' }}>{p.rating.toFixed(1)}</b></div>)}</div>
      {(r.injuries.filter((i) => i.side === my).length > 0) && <div className="card"><h3>{t('match.newInjuries')}</h3>{r.injuries.filter((i) => i.side === my).map((i) => <div key={i.playerId} className="sm"><Icon name="injury" size={13} /> {mine.find((p) => p.id === i.playerId)?.name} – {i.matches} {t('common.matches')}</div>)}</div>}
      {(() => { const ys = mine.filter((p) => p.yellow > 0 && (s.players.find((x) => x.id === p.id)?.suspension || 0) > 0 && !r.suspensions.some((q) => q.playerId === p.id)); return ys.length > 0 && <div className="card"><h3>{t('match.yellowBan')}</h3>{ys.map((p) => <div key={p.id} className="sm"><Icon name="redcard" size={13} /> {p.name} – {t('match.yellowBanNote', { n: G.YELLOW_LIMIT })}</div>)}</div>; })()}
      {(r.suspensions.filter((i) => i.side === my).length > 0) && <div className="card"><h3>{t('match.newSuspensions')}</h3>{r.suspensions.filter((i) => i.side === my).map((i) => <div key={i.playerId} className="sm"><Icon name="redcard" size={13} /> {mine.find((p) => p.id === i.playerId)?.name} – {i.matches}</div>)}</div>}
      <div className="stickybtn"><button className="btn full" onClick={() => root('home')}>{t('match.continue')}</button></div>
      <div style={{ height: 24 }} />
    </Page>
  );
}

const L2 = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nfm = (n: number) => Math.round(n).toLocaleString('tr-TR');
/** Yenilenmeyecek (ayrılacak) oyuncular: kartlı görünüm, tek tek veya toplu yenileme; ayrılış etkisi tahmini ilk 11 gücü. */
function LeaversPanel() {
  const s = useStore((x) => x.save as G.Save); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const lv = [...CF.leavers(s)].sort((a, b) => b.ovr - a.ovr); const im = CF.impact(s); const td = CF.coachContract(s);
  const [ask, setAsk] = useState(false); const [det, setDet] = useState<string | null>(null); const plan = CF.renewAllPlan(s); const tr = getLang() === 'tr';
  const one = (id: string) => { const p = s.players.find((x) => x.id === id)!; const sal = Contracts.demand(s, p, 2); const r = mut((x: G.Save) => CF.offerOne(x, id, sal, 2)) as any; notify(r?.status === 'accepted' ? L2('Sözleşme uzatıldı.', 'Contract extended.') : r?.err === 'transfer.noMoney' ? L2('Yeterli bakiye yok.', 'Not enough money.') : L2('Oyuncu teklifi kabul etmedi.', 'Player refused.')); };
  const all = () => { setAsk(false); const r = mut((x: G.Save) => CF.renewAll(x)) as any; if (r) notify(tr ? `${r.done} oyuncu yenilendi${r.failed ? `, ${r.failed} oyuncu yenilenemedi (bakiye/ret)` : ''} · ${nfm(r.spent)} Altın` : `${r.done} renewed${r.failed ? `, ${r.failed} failed` : ''}`); };
  return <div className="card sm sef-full lv-panel"><div className="row2"><b>{L2('Yenilenmeyecek / ayrılacak oyuncular', 'Players leaving')} · {lv.length}</b>
    {plan.rows.length > 0 && <button className="btn sm" style={{ minHeight: 40 }} onClick={() => setAsk(true)}>{L2('Tümünü yenile', 'Renew all')} ({plan.rows.length})</button>}</div>
    {lv.length === 0 ? <div className="mut">{L2('Ayrılacak oyuncu yok.', 'Nobody is leaving.')}</div> : <><div className="mut">{L2('Yeni sezon başlarken takımdan ayrılırlar (kariyerleri silinmez). Kartlara dokunarak oyuncuyu açabilir, tek tek yenileyebilirsin.', 'They leave when the new season starts (careers are kept).')}</div>
      <div className="lv-grid">{lv.map((p) => { const st = CF.stateOf(s, p.id); const sal = Contracts.demand(s, p, 2); const can = p.contract.seasonsLeft + 2 <= 5 && st !== 'renewed';
        return <div key={p.id} className={`lv-it st-${st}`}><PlayerCard p={p} variant="mini" onClick={() => setDet(p.id)} /><div className="lv-i"><b className="mut">{L2(CF.STATE_TXT[st][0], CF.STATE_TXT[st][1])}{s.lineupIds.includes(p.id) ? ` · ${L2('ilk 11', 'XI')}` : ''}</b><span className="mut">{nfm(sal)} Altın/{L2('hf', 'wk')}</span>{can && <button className="btn sm" style={{ minHeight: 34 }} onClick={() => one(p.id)}>{L2('Yenile', 'Renew')}</button>}</div></div>; })}</div>
      <div style={{ marginTop: 4 }}>{L2('Tahmini ilk 11 gücü', 'Est. XI power')}: <b>{im.before}</b> → <b style={{ color: im.after < im.before ? 'var(--red)' : undefined }}>{im.after}</b></div></>}
    {td && td.ending && <div style={{ marginTop: 4, color: 'var(--amber, #f59e0b)' }}>{L2('TD sözleşmesi bu sezon bitiyor: ', 'Head coach contract ends: ')}<button className="btn sec sm" style={{ minHeight: 36 }} onClick={() => useStore.getState().go('contracts')}>{L2('TD sözleşmesi', 'Coach contract')} ›</button></div>}
    {det && s.players.find((x) => x.id === det) && <PlayerDetail p={s.players.find((x) => x.id === det)!} onClose={() => setDet(null)} />}
    {ask && <Modal onClose={() => setAsk(false)}><b>{L2('Tüm sözleşmeleri yenile', 'Renew all contracts')}</b><p className="sm">{tr ? `${plan.rows.length} oyuncu, her biri 2 sezon, talep ettikleri maaşla yenilenir.` : `${plan.rows.length} players, 2 seasons each.`}</p><p className="sm">{L2('İmza primi toplamı', 'Total signing fees')}: <b>{nfm(plan.total)} Altın</b> · {L2('Haftalık maaş yükü', 'Weekly wages')}: <b>{nfm(plan.weekly)} Altın</b> · {L2('Bakiye', 'Balance')}: {nfm(s.money)} Altın</p>{s.money < plan.total && <p className="sm" style={{ color: 'var(--red)' }}>{L2('Bakiye yetmiyor: en yüksek GEN\'li oyunculardan başlanır, yetmeyenler yenilenmez.', 'Not enough balance: highest OVR first.')}</p>}<div className="row2" style={{ gap: 8 }}><button className="btn" style={{ flex: 1, minHeight: 44 }} onClick={all}>{L2('Onayla ve yenile', 'Confirm')}</button><button className="btn sec" style={{ flex: 1, minHeight: 44 }} onClick={() => setAsk(false)}>{L2('Vazgeç', 'Cancel')}</button></div></Modal>}
  </div>;
}
/** Yeni sezon son onayı: engel (kaleci/11 oyuncu) veya ayrılacaklar, yeni lig/fikstür bilgisiyle açık onay. */
function BeginGate({ onClose, onStart, onGo }: { onClose: () => void; onStart: () => void; onGo: () => void }) {
  const s = useStore((x) => x.save as G.Save); const g = CF.gate(s); const xi = g.leavers.filter((p) => s.lineupIds.includes(p.id)); const ni = PF.nextInfo(s);
  const rounds = ni ? 2 * (ni.teams - 1) : 0; const lgName = ni ? ni.names[getLang() === 'en' ? 'en' : 'tr'] : '';
  return <Modal onClose={onClose}><b>{g.block ? L2('Yeni sezon başlatılamaz', 'Cannot start the new season') : L2('Yeni sezona başlıyoruz', 'Starting the new season')}</b>
    <div className="sm" style={{ margin: '6px 0' }}>
      {g.block === 'noGK' && L2('Kalan kadroda kaleci yok. Bir kalecinin sözleşmesini yenile veya serbest pazardan kaleci al.', 'No goalkeeper would remain. Renew a goalkeeper or sign one.')}
      {g.block === 'tooFew' && L2(`Kalan kadro ${g.after} oyuncu; en az 11 gerekir. Sözleşme yenile.`, `Only ${g.after} players would remain; at least 11 needed. Renew contracts.`)}
      {!g.block && <>
        {ni && <div>{L2('Lig', 'League')}: <b>{lgName}</b> ({ni.changed === 'promoted' ? L2('yükseldin', 'promoted') : ni.changed === 'relegated' ? L2('düştün', 'relegated') : L2('aynı lig', 'same league')}) • {L2(`yeni fikstür: ${rounds} maç`, `new fixture list: ${rounds} matches`)}</div>}
        {g.leavers.length > 0 ? <div style={{ marginTop: 4 }}>{L2(`${g.leavers.length} oyuncu ayrılacak: `, `${g.leavers.length} players will leave: `)}{g.leavers.map((p) => p.name).join(', ')}{xi.length > 0 && <b style={{ color: 'var(--red)' }}> • {L2(`ilk 11'den ${xi.length}`, `${xi.length} from the XI`)}</b>}.<br />{L2('Tahmini ilk 11 gücü', 'Est. XI power')}: {g.powerBefore} → {g.powerAfter}.</div> : <div style={{ marginTop: 4 }}>{L2('Ayrılacak oyuncu yok.', 'Nobody is leaving.')}</div>}
        <div className="mut" style={{ marginTop: 4 }}>{L2('Yaşlar +1, ayrılışlar, lig değişimi ve yeni fikstür tek işlemde yapılır; geri alınamaz.', 'Ageing, departures, league change and the new fixtures happen in one step; it cannot be undone.')}</div></>}
    </div>
    <div className="row2" style={{ gap: 6 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={g.block ? onGo : onClose}>{g.block ? L2('Sözleşmelere git', 'Go to contracts') : L2('Vazgeç', 'Cancel')}</button>{!g.block && <button className="btn" style={{ minHeight: 44 }} onClick={onStart}>{L2('Onayla ve Başlat', 'Confirm & start')}</button>}</div></Modal>;
}
export function SeasonEnd() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), root = useStore((x) => x.root), go = useStore((x) => x.go), setFx = useStore((x) => x.setSeasonFx);
  const res = SF.seasonRes(s); const [replay, setReplay] = React.useState<SF.Achievement | null>(null); const [auto, setAuto] = React.useState(true); const [tab, setTab] = React.useState<'sum' | 'stats' | 'stars'>('sum'); const busy = React.useRef(false);
  const sum = useMemo(() => (res ? (res as any) : G.endSeason(structuredClone(s))), [res?.season]);
  const close = () => { if (busy.current) return; busy.current = true; mut((x: G.Save) => { const had = !!SF.seasonRes(x); const r = SF.closeSeason(x); if (!had && r.champion) void import('../game/push').then((m) => m.relayEvent('champion', `s${x.season}`, { name: `${x.club.name} — ${getLang() === 'en' ? `Season ${x.season} champions` : `Sezon ${x.season} şampiyonu`}` })); }); busy.current = false; };
  const [gateOpen, setGateOpen] = React.useState(false);
  const [finOpen, setFinOpen] = React.useState(false); const finRep = res ? FIN.reportOf(s, res.season) : undefined;
  const doBegin = () => { if (busy.current) return; busy.current = true; const ok = mut((x: G.Save) => SF.beginNextSeason(x)) as boolean; if (ok) setFx({ season: useStore.getState().save!.season, club: s.club.name }); root('home'); };
  const begin = () => setGateOpen(true);
  const first = res && !res.celebSeen && auto ? res.ach[0] : null; const items = res ? PF.checklist(s) : []; const ni = res ? PF.nextInfo(s) : null; const lgn = (n: { tr: string; en: string }) => n[getLang() === 'en' ? 'en' : 'tr'];
  /* V4.3.97: resmî lig şampiyonluğu → cinsiyete uygun şampiyonluk videosu (bir kez); bitince/atlanınca mevcut kutlama + sonuç ekranı */
  const cvKey = first && first.kind === 'champion' ? `league:${first.season}` : null; const cvBusy = useSyncExternalStore(CV.subscribe, CV.version) >= 0 && !!CV.current(); const cvPending = !!cvKey && !CV.played(s, cvKey) && !!CV.genderOf(s);
  const celebTurn = useTurn('season', !!first); // V4.3.218: kutlama → (ödül efekti) → finans raporu; aynı anda tek pencere
  useEffect(() => { if (celebTurn && cvKey && cvPending) CV.playReal(s, cvKey, (fn) => mut(fn as any)); }, [celebTurn, cvKey, cvPending]);
  /* V4.3.116: sezon sonu finans raporu — şampiyonluk videosu/kutlamasından SONRA otomatik, bir kez; sonra sekmeden tekrar açılabilir */
  const celebDone = !!res && (!first || !!res.celebSeen) && !cvPending && !cvBusy;
  const finWant = celebDone && !!finRep && !(res as any).finSeen; const finTurn = useTurn('seasonFin', finWant || finOpen); useEffect(() => { if (finTurn && finWant) setFinOpen(true); }, [finTurn, finWant]);
  const closeFin = () => { setFinOpen(false); mut((x: G.Save) => { const r = SF.seasonRes(x) as any; if (r) r.finSeen = true; }); };
  const card = <div className="card center"><div className="big gold">{sum.rank}.</div>{sum.champion && <h2><Icon name="trophy" size={22} /> {t('league.champion')}</h2>}{sum.promoted && <h3 style={{ color: 'var(--green)' }}>{t('league.promoted')}</h3>}{sum.relegated && <h3 style={{ color: 'var(--red)' }}>{t('league.relegated')}</h3>}
    <p>{L2(sum.champion ? 'Şampiyonluk Ödülü' : 'Lig Ödülü', sum.champion ? 'Championship Prize' : 'League Prize')}: <Icon name="coin" size={14} /> {sum.prize.toLocaleString()}{res ? <b style={{ color: 'var(--green)' }}> · {L2('Hesaba aktarıldı', 'Credited')}</b> : <span className="mut sm"> · {L2('Sezonu tamamlayınca hesaba geçer', 'credited when you finish the season')}</span>}</p></div>;
  return (
    <Page title={t('league.seasonEnd')}>
      {finOpen && finRep && <SeasonFinanceReport rep={finRep} save={s} onClose={closeFin} onContinue={() => { closeFin(); begin(); }} />}
      {first && celebTurn && !cvPending && !cvBusy && <SeasonCelebration ach={first} credited onDone={() => { setAuto(false); mut((x: G.Save) => { SF.markCelebSeen(x); }); }} />}
      {replay && <SeasonCelebration ach={replay} credited replay onDone={() => setReplay(null)} />}
      {!res ? <>{card}{G.pendingUserDay(s) !== undefined && <><div className="card sm" style={{ borderColor: 'var(--gold)' }}>{L2('Lig bitti ama kupa maçların sürüyor: yeni sezona geçmeden önce kalan kupa maçlarını oyna.', 'The league is over but your cup run continues: play your remaining cup matches first.')}</div><NextCupBar /></>}<button className="btn full" disabled={G.pendingUserDay(s) !== undefined} onClick={close}>{L2('Sezonu Tamamla ve Ödülleri Al', 'Finish season & collect rewards')}</button></> :
      <><div className="pp3">
        <div className="pp-l">{card}
          <div className="sef-tabs">{finRep && <button className="btn sm sec" onClick={() => setFinOpen(true)}>{L2('Finans Raporu', 'Finance Report')}</button>}{(['sum', 'stats', 'stars'] as const).map((k) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} onClick={() => setTab(k)}>{L2(({ sum: 'Özet', stats: 'İstatistik', stars: 'Yıldızlar' } as any)[k], ({ sum: 'Summary', stats: 'Statistics', stars: 'Stars' } as any)[k])}</button>)}</div>
          {tab === 'sum' && <div className="card sm">{res.ach.map((a) => <div key={a.id} className="row2" style={{ margin: '3px 0' }}><span>{L2(({ champion: 'Şampiyonluk', second: 'İkincilik', third: 'Üçüncülük', promoted: 'Yükselme', mid: 'Sezon tamamlandı', relegated: 'Düşme' } as any)[a.kind], ({ champion: 'Champions', second: 'Runners-up', third: 'Third place', promoted: 'Promoted', mid: 'Season complete', relegated: 'Relegated' } as any)[a.kind])}{a.prize > 0 ? ` · ${L2(a.prizeType === 'championPrize' ? 'Şampiyonluk Ödülü' : 'Lig Ödülü', a.prizeType === 'championPrize' ? 'Championship Prize' : 'League Prize')} ${a.prize.toLocaleString('tr-TR')} Altın` : ''}</span><button className="btn sec sm" onClick={() => setReplay(a)}>{L2('Tekrar izle', 'Replay')}</button></div>)}<button className="btn sec sm" style={{ marginTop: 4 }} onClick={() => go('cupMuseum')}>{L2('Müze', 'Museum')} ›</button></div>}
          {tab === 'stats' && <SeasonStatsPanel s={s} />}
          {tab === 'stars' && res.awards && <Ceremony set={res.awards} instant />}
        </div>
        <div className="pp-m"><LeaversPanel /><ContractTable /></div>
        <div className="pp-r">
          <div className="card pp-box"><h4>{L2('Hazırlık kontrol listesi', 'Preparation checklist')}</h4><div className="pp-chk">{items.map((it) => <button key={it.id} className="pp-it" onClick={() => go(it.go)}><b>{L2(it.tr, it.en)}{it.note && <small>{L2(it.note.tr, it.note.en)}</small>}</b><span className={`pp-st ${it.status}`} style={{ borderColor: 'currentColor' }}>{L2(...PF.PSTATUS_TXT[it.status])}</span><span className="mut">›</span></button>)}</div></div>
          {ni && <div className="card pp-box sm"><h4>{L2('Gelecek sezon', 'Next season')}</h4><div>{lgn(ni.names)} • {ni.teams} {L2('takım', 'teams')} ({ni.changed === 'promoted' ? L2('yükselme', 'promotion') : ni.changed === 'relegated' ? L2('düşme', 'relegation') : L2('aynı lig', 'same league')})</div>{ni.rights.length > 0 && <div>{L2('Kupa hakları', 'Cup rights')}: {ni.rights.map((c) => Cups.CUP_NAME_TR[c as keyof typeof Cups.CUP_NAME_TR] || c).join(', ')}</div>}<div className="mut">{L2(`Tahmini beklenen sıra: ${ni.expectedRank}. Yönetim hedefleri yeni sezon başında belirlenir.`, `Estimated expected rank: ${ni.expectedRank}. Board goals are set when the season starts.`)}</div></div>}
        </div>
      </div>
      <div className="pp-start"><button className="btn full" onClick={begin}>{t('league.newSeason')}</button></div></>}
      {gateOpen && <BeginGate onClose={() => setGateOpen(false)} onGo={() => setGateOpen(false)} onStart={() => { setGateOpen(false); doBegin(); }} />}
    </Page>
  );
}

const evBall = (ty: string) => ty === 'goal' || ty === 'penaltyScored';
/** Özet kaydı: anahtar verildiyse YALNIZ o maç (kupa maçı tekrar kaydından). Bulunamazsa başka maç gösterilmez. */
export function summaryOf(s: G.Save, p: { i?: number; key?: string } | null | undefined): G.HistoryItem | undefined {
  if (!p?.key) return s.history[p?.i ?? 0]; const h = s.history.find((x) => x.rk === p.key); if (h) return h; const r = RP.recOf(s, p.key); if (!r) return undefined; const mine = r.mine === 'home';
  const KEEP = new Set(['goal', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'yellow', 'secondYellow', 'red', 'injury', 'sub']);
  return { rk: r.key, season: r.season, round: r.round, opp: mine ? r.away.id : r.home.id, home: mine, gf: r.score[mine ? 0 : 1], ga: r.score[mine ? 1 : 0], xp: 0, money: 0, motm: '', sc: r.score, st: r.stats as any, ev: r.ev.filter((e) => KEEP.has(e.ty)).map((e) => ({ m: e.m, ty: e.ty, side: e.sd, n: (e.p && r.names[e.p]) || '', a: (e.a && r.names[e.a]) || (e.o && r.names[e.o]) || undefined })) };
}
export function MatchSummary({ k }: { k?: string } = {}) {
  const { params, save, back, go } = useStore() as any; const s = save as G.Save; const h = summaryOf(s, k ? { key: k } : params); const run = MS.isActive() ? RP.keyOf(s, MS.get()!.fixtureId) : '';
  if (!h) return <Page title={t('match.summary')} back><div className="card center mut">{getLang() === 'tr' ? 'Bu maçın özet kaydı bulunamadı.' : 'No summary record for this match.'}</div></Page>;
  const opp = G.clubDef(s, h.opp), hd = h.home ? s.club : opp, ad = h.home ? opp : s.club, sc = h.sc || (h.home ? [h.gf, h.ga] : [h.ga, h.gf]); const res = h.gf > h.ga ? 'W' : h.gf === h.ga ? 'D' : 'L';
  const evs = (h.ev || []).filter((e) => e.ty !== 'sub' && e.ty !== 'injury' || true);
  const nm = (side: 'home' | 'away') => (side === 'home' ? hd : ad).short;
  return (
    <Page title={t('match.summary')} back>
      {h.rk && h.rk !== run && RP.recOf(s, h.rk) ? <button className="btn span2" onClick={() => go('replay', { key: h.rk })}>▶ {getLang() === 'tr' ? 'Tekrar İzle' : 'Watch replay'}</button> : <div className="card center sm mut">{getLang() === 'tr' ? 'Tekrar kaydı yok' : 'No replay record'}</div>}
      <div className="card center"><div className="row" style={{ justifyContent: 'space-around' }}><div><Emblem club={hd} size={54} /><div className="sm bold">{hd.short}</div></div><b className="big">{sc[0]} - {sc[1]}</b><div><Emblem club={ad} size={54} /><div className="sm bold">{ad.short}</div></div></div>
        <div className="sm mut" style={{ marginTop: 6 }}>{t('home.season')} {h.season} · {t('league.round')} {h.round}</div><div style={{ marginTop: 6 }}><FormBadges res={[res]} n={1} /></div></div>
      <div className="card"><h3>{t('match.timeline')}</h3>{evs.length === 0 && <span className="mut sm">{t('match.noEvents')}</span>}
        {evs.map((e, i) => <div key={i} className="row sm plist" style={{ gap: 8 }}><b style={{ width: 34 }}>{e.m}'</b><span><EvIcon t={e.ty} /></span><span className="sp">{e.n} <span className="mut">({nm(e.side)})</span>{e.a && e.ty !== 'goal' ? '' : e.a ? <span className="mut"> · {e.a}</span> : null}</span></div>)}</div>
      {h.st && <div className="card"><h3>{t('match.stats')}</h3>
        {([['match.shots', h.st.shots], ['match.onTarget', h.st.onT], ['match.corners', h.st.corners], ['match.fouls', h.st.fouls]] as const).map(([k, v]) => <div key={k} className="row sm plist"><b style={{ width: 40 }}>{v[0]}</b><span className="sp center mut">{t(k)}</span><b style={{ width: 40, textAlign: 'end' }}>{v[1]}</b></div>)}
        <div className="row sm plist"><b style={{ width: 40 }}>%{h.st.poss}</b><span className="sp center mut">{t('match.possession')}</span><b style={{ width: 40, textAlign: 'end' }}>%{100 - h.st.poss}</b></div></div>}
      {h.motm && (() => { const p = s.players.find((x) => x.id === h.motm); return p ? <div className="card"><h3>{t('match.motm')}</h3><b>{p.name}</b></div> : null; })()}
      <button className="btn sec full" onClick={back}>{t('common.back')}</button>
    </Page>
  );
}

const ResTag = ({ h }: { h: { gf: number; ga: number } }) => { const r = h.gf > h.ga ? 'W' : h.gf < h.ga ? 'L' : 'D'; return <i className={`fb ${r}`}>{t(`form.${r}`)}</i>; };
export function Matches() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const tr = getLang() === 'tr'; const [n, setN] = useState(12);
  const up = s.fixtures.filter((f) => !f.played && f.round >= s.round && (f.home === G.MY_ID || f.away === G.MY_ID)).sort((a, b) => a.round - b.round).slice(0, 5);
  return (
    <Page title={t('nav.matches')} nav>
      <div className="mt-l"><NextCupBar /><MatchTimeCard /><WaitArena /></div>
      <div className="mt-r">
        <div className="mt-acts"><button className="btn mt-go" disabled={G.seasonOver(s) || s.seasonStarted === false || nextIsCup(s)} onClick={() => go('prematch')}><Icon name="ball" size={18} /> {t('home.playMatch')}</button>
          <button className="btn sec sm" onClick={() => go('prematch')}><Icon name="clipboard" size={15} /> {tr ? 'Maç hazırlığı' : 'Match prep'}</button><button className="btn sec sm" onClick={() => go('friendly')}><Icon name="handshake" size={15} /> {tr ? 'Dostluk maçı' : 'Friendly'}</button></div>
        {up.length > 0 && <div className="card"><h3>{tr ? 'Yaklaşan maçlar' : 'Upcoming matches'}</h3>{up.map((f, i) => { const out = s.players.filter((p) => p.suspension > i); const ret = i > 0 ? s.players.filter((p) => p.suspension === i) : []; const hm = f.home === G.MY_ID; const o = G.clubDef(s, hm ? f.away : f.home); return <div key={f.id} className="up-r"><span className="up-w">{tr ? 'Hf' : 'Wk'} {f.round}</span><Emblem club={o} size={20} /><b>{o.name}</b><small>{hm ? (tr ? 'İç saha' : 'Home') : (tr ? 'Deplasman' : 'Away')}</small>{out.length > 0 && <em className="bad">{tr ? 'Cezalı (oynayamaz)' : 'Suspended'}: {out.map((p) => p.name).join(', ')}</em>}{ret.length > 0 && <em className="good">{tr ? 'Dönüş' : 'Returns'}: {ret.map((p) => p.name).join(', ')}</em>}</div>; })}</div>}
      </div>
      <div className="card span2"><div className="mr-h"><h3>{t('league.results')}</h3>{s.history.length > 0 && <span className="fbs">{s.history.slice(0, 10).map((h, i) => <ResTag key={i} h={h} />)}</span>}<span className="sp" /><button className="btn sm sec" onClick={() => go('league')}><Icon name="table" size={14} /> {t('more.table')}</button><button className="btn sm sec" onClick={() => go('replays')}><Icon name="screen" size={14} /> {tr ? 'Tekrar Arşivi' : 'Replay archive'}</button></div>
        {s.history.length === 0 && <span className="mut">-</span>}
        <div className="mr-g">{s.history.slice(0, n).map((h, i) => { const o = G.clubDef(s, h.opp), H = h.home ? s.club : o, A = h.home ? o : s.club; return <button key={i} className="mr-c" onClick={() => go('matchsummary', { i })}><small>{t('league.round')} {h.round}</small><span><b className={h.home ? 'me' : ''}>{H.short}</b><i>{h.home ? `${h.gf}–${h.ga}` : `${h.ga}–${h.gf}`}</i><b className={h.home ? '' : 'me'}>{A.short}</b></span><ResTag h={h} /></button>; })}</div>
        {s.history.length > n && <button className="btn sm sec full" style={{ marginTop: 8 }} onClick={() => setN(n + 24)}>{tr ? 'Daha fazla göster' : 'Show more'} ({s.history.length - n})</button>}</div>
    </Page>
  );
}
