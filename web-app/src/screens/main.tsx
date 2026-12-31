import { useSubPage } from '../game/friendsLive';
import * as IRT from '../game/injuryRt';
import { injuryText } from '../game/subFeed';
import { ModAnnounce } from '../ui/ModApplyUi';
import { useWide } from '../ui/useWide';
import * as TX from '../game/tactics';
import * as TR from '../game/train';
import { fatLevel, effFatigue, FAT_COLOR, sortBench, canPlayAt, ovrAt, fitBand } from '@fi/shared';
import { FormationMini } from '../ui/FormationMini';
import { BenchStrip, setPitchCw } from '../ui/BenchStrip';
import * as MDY from '../game/matchday';
import * as TW from '../game/transferWindow';
import { CareerOffers } from './offerDetail';
import { PrizeTable } from '../ui/CupTable';
import * as WM from '../game/worldmkt';
import { nextUserMatch } from '../game/fixtureHub';
import type { CupKind } from '@fi/shared';
import { CompPicker, CupStandings } from './compStandings';
import { HomeMatchCard } from '../ui/HomeMatchCard';
import { WaitArena } from '../ui/WaitArena';
import { HomeAnnounce } from '../ui/HomeAnnounce';
import { NextCupBar, nextIsCup } from '../ui/NextCupBar';
import { sectionOf, TAB_LABEL } from '../game/sectionTabs';
import { ROUTE_LABEL } from '../game/centerMap';
import { hintGain } from '../game/earnLog';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FlipBox } from '../ui/FlipBox';
import * as CHist from '../game/careerHist';
import { askConfirm } from '../ui/confirmBox';
import { useGenMoves, useNumMove, GenNum } from '../ui/genAnim';
import { CardBack, posWarnText, keeperMsg, BAND_TXT } from '../ui/card';
import { CoachPanel } from '../ui/CoachPanel';
import * as KC from '../game/coach';
import { PlayerPicker } from '../ui/PlayerPicker';
import { LineupFix } from './lineupFix';
import { CardUpgrade } from './cardUpgrade';
import { Player, FORMATIONS, getFormation, OUTFIELD_ATTRS, GK_ATTRS, TRAININGS, TrainingId, xpForNextLevel, canStarUp, starUpRequirements,
  ROLES, isAvailable, leagueName, countryName, flag, Tactics, LOAN_MATCHES, loanFee, LoanTerm, transferTax, posGroup, cardClass, faceStats, positionFit, teamStrength, autoLineup, autoBench, COUNTRIES, SKILL_FOR_FIELD, SKILL_FOR_GK } from '@fi/shared';
import { t, fmt, getLang, tCount } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { Bar, Emblem, Modal, Tag, TopBar, Nav, Jersey, HeatMap, Icon, PlayerCard, LargeCard, Stars, Flag, money, wrongPos, asset, UserName, Avatar, FormBadges } from '../ui/common';
import { SkillBadge } from '../ui/icons';
import { OnlineSellBtn } from '../ui/OnlineSellBtn';
import * as GM from '../game/gm';
import { TransferStatusCard } from '../ui/TransferStatusCard';
import * as V34 from '../game/v34';
import * as Gl from '../game/goals';
import * as C from '../game/club';
import { SAT_COLORS, satLevel, clubCfg, repClass } from '@fi/shared';
import { NewsList } from './club';
import { liveMatchId } from '../game/live';
import * as MS from '../game/matchservice';
import { openMatch } from '../game/openMatch';
import { headerVM } from '../game/headerState';
import * as Guide from '../game/guide';
import * as Watch from '../game/watch';
import { GuideCard } from './guide';
import { EventsCard } from './events';
import { RankCard } from './rankCard';
import { SponsorStrip } from '../ui/SponsorStrip';
import { Select } from '../ui/Select';

/** V3.1/3: normal alt sayfalar (Taraftarlar, Finans, Stadyum, Antrenman…) ana sayfalarla AYNI navigasyonu kullanır; tam ekran/akış istisnaları NO_NAV. */
const NO_NAV = new Set(['splash', 'onboarding', 'live', 'report', 'prematch', 'matchsummary', 'seasonEnd', 'login', 'register', 'celebrate']);
export const Page = ({ title, back, children, nav, right, sub, banner }: { title: string; back?: boolean; children: React.ReactNode; nav?: boolean; right?: React.ReactNode; sub?: string; banner?: string }) => {
  const sc = useStore((x) => x.screen); const showNav = nav ?? !NO_NAV.has(sc);
  return <><TopBar title={title} back={back} right={right} sub={sub} banner={banner} /><div className="content"><SectionTabs /><CtxTip sc={sc} />{children}</div>{showNav && <Nav />}</>;
};
function SectionTabs() {
  useGatesTick(); const sc = useStore((x) => x.screen), go = useStore((x) => x.go); const sec = sc === 'camp' ? { name: 'Antrenman Merkezi', routes: ['training', 'development', 'fitness'] } : sectionOf(sc); if (!sec || sc === 'transfer') return null; /* V3.2/4: Transfer'in kendi tek sekme satırı var */
  if (sec.name === 'Antrenman Merkezi') { /* V4.0.1: tek kompakt sekme satırı */ const prm = useStore.getState().params as any; const tm = sc === 'training' && prm?.tab === 'team'; const tr = getLang() !== 'en';
    const tabs: [string, string, boolean, () => void][] = [[tr ? 'Futbolcu Antrenmanı' : 'Player Training', 'dumbbell', sc === 'training' && !tm, () => go('training')], [tr ? 'Takım Antrenmanı' : 'Team Training', 'friends', tm, () => go('training', { tab: 'team' })], [tr ? 'Kamp' : 'Camp', 'building', sc === 'camp', () => go('camp')], [tr ? 'Oyuncu Gelişimi' : 'Development', 'trend', sc === 'development', () => go('development')], [tr ? 'Kondisyon ve Motivasyon' : 'Fitness & Morale', 'heart', sc === 'fitness', () => go('fitness')]];
    return <div className="sectabs tc-tabs" role="tablist" aria-label={sec.name}>{tabs.map(([lab, ic, on, fn]) => <button key={lab} role="tab" aria-selected={on} className={`chip${on ? ' on' : ''}`} onClick={() => !on && fn()}><Icon name={ic} size={14} /> <span>{lab}</span></button>)}</div>; }
  return <div className="sectabs" role="tablist" aria-label={sec.name}>{sec.routes.filter((r) => r === sc || !isOff(r)).map((r) => <button key={r} role="tab" aria-selected={r === sc} className={`chip${r === sc ? ' on' : ''}`} onClick={() => r !== sc && (r === 'oppAnalysis' ? go(r, { opp: nextUserMatch(useStore.getState().save as G.Save)?.opp }) : go(r))}>{TAB_LABEL[r] ? TAB_LABEL[r][getLang() === 'tr' ? 0 : 1] : t(ROUTE_LABEL[r][1])}</button>)}</div>;
}
import { CtxTip } from '../ui/CtxTip';
import { isOff, useGatesTick } from '../game/screenGate';
const useSave = () => useStore((s) => s.save as G.Save);
function usePulse(v: number) { const prev = useRef(v); const [k, setK] = useState(0); useEffect(() => { if (v > prev.current) setK((x) => x + 1); prev.current = v; }, [v]); return k; }


const HEmb = ({ id }: { id: string }) => { const s = useSave(); const club = id === G.MY_ID ? s.club : G.clubDef(s, id); return <Emblem club={club as any} size={46} />; };
export function Home() {
  const s = useSave(), go = useStore((x) => x.go), root = useStore((x) => x.root), mut = useStore((x) => x.mutate);
  const f = G.myFixture(s), over = G.seasonOver(s);
  const my = G.mySetup(s), pw = G.setupPower(my);
  const opp = f ? G.clubDef(s, f.home === G.MY_ID ? f.away : f.home) : null;
  const oppPw = f && opp ? G.setupPower(G.botSetup(s, opp.id)) : null;
  const need = xpForNextLevel(s.managerLevel);
  const hurt = s.players.filter((p) => p.injury || p.suspension > 0);
  const last = s.history[0];
  useSyncExternalStore(MS.subscribe, MS.version);
  const vmh = headerVM(s); const lvm = vmh.mode === 'live' ? vmh.live : undefined;
  return (
    <Page title={s.club.name} nav>
      <div className="home2">
        <div className="hcol hcol-l">
      <GuideCard /><SponsorStrip slot="homeBanner" />
      {s.pendingClub && <div className="card" style={{ borderColor: 'var(--gold)' }}><b>{t('club.pendingTitle')}</b><p className="sm mut">{t('club.pendingBody')}</p><button className="btn full" onClick={() => go('team')}>{t('club.pendingBtn')}</button></div>}
      {lvm ? <div className="hero hero-live" style={{ backgroundImage: `linear-gradient(180deg,rgba(4,10,30,.78) 0%,rgba(5,11,34,.42) 38%,rgba(5,11,34,.6) 64%,#050b22 100%),url(${asset('branding/stadyum-son-seviye-532.webp')})`, backgroundSize: 'cover', backgroundPosition: 'center 60%' }}>
        <div className="hero-body hl-body"><div className="hl-top"><small className="green">● {t('home.liveMatch').toUpperCase()}</small><small className="mut hl-clk">{lvm.clock}</small></div>
          <div className="row" style={{ justifyContent: 'space-around', margin: '10px 0 4px' }}>
            <div className="center"><HEmb id={lvm.home.id} /><div className="sm bold">{lvm.home.short}</div></div>
            <div className="center"><b className="big hl-score">{lvm.score[0]} – {lvm.score[1]}</b><small className="hl-info">{lvm.label}<br />{getLang() === 'tr' ? 'Sezon' : 'Season'} {lvm.season}</small></div>
            <div className="center"><HEmb id={lvm.away.id} /><div className="sm bold">{lvm.away.short}</div></div>
          </div>
          <button className="btn full" onClick={() => openMatch(lvm.id)}>{t('match.resume')} ›</button></div></div>
      : <HomeMatchCard />}
      <WaitArena />
      <HomeAnnounce />
        </div>
        <div className="hcol hcol-r">
      <div className="grid3 hstats"><div className="kpi"><b className="gold">{pw.effective}</b><small>{t('home.power')}</small></div><div className="kpi"><b>{G.myRank(s)}.</b><small>{t('home.rank')}</small></div><div className="kpi"><b>%{Math.round(s.morale)}</b><small>{t('home.morale')}</small></div></div>
      <div className="quick quick-c">{([['team', 'team', 'nav.team'], ['training', 'dumbbell', 'more.training'], ['stadium', 'stadium', 'more.stadium'], ['tickets', 'ticket', 'menu.tickets']] as const).map(([id, ic, k]) => <button key={id} onClick={() => go(id)}><Icon name={ic} size={17} /><span className="q-t">{t(k)}</span></button>)}</div>
      <HomePanels />
        </div>
      </div>
    </Page>
  );
}

/** V4.3.95: her öneri ilgili sayfaya gider (to) ve ne yapılacağını söyler (hint). */
type AMsg = { text: string; to: string; hint: string };
function assistantMsgs(s: G.Save): AMsg[] {
  const msgs: AMsg[] = []; const tr0 = getLang() === 'tr'; const A = (text: string, to: string, hintTr: string, hintEn: string) => msgs.push({ text, to, hint: tr0 ? hintTr : hintEn });
  const my = G.mySetup(s);
  const tired = my.lineup.filter((l) => l.player.fitness < 70);
  if (tired[0]) A(t('assistant.lowFitness', { player: tired[0].player.name }), 'fitness', 'Kondisyon merkezine git', 'Open fitness center');
  const inj = s.players.filter((p) => p.injury).length; if (inj) A(t('assistant.injured', { n: inj }), 'health', 'Sakatlığı gider: Sağlık Merkezi', 'Heal injuries: Health Center');
  const sus = s.players.filter((p) => p.suspension > 0).length; if (sus) A(t('assistant.suspended', { n: sus }), 'discipline', 'Cezayı kaldır: Disiplin', 'Remove suspensions: Discipline');
  if (s.tactics.press === 'high' || s.tactics.press === 'full') A(t('assistant.pressTired'), 'tactics', 'Taktikleri düzenle', 'Edit tactics');
  if (s.chemistry < 50) A(t('assistant.chem'), 'training', 'Antrenmana git', 'Go to training');
  const gks = s.players.filter((p) => p.position === 'GK'); if (gks.length && Math.max(...gks.map((g) => g.ovr)) < G.leagueOf(s.leagueId).baseOvr - 6) A(t('assistant.keeper'), 'transfer', 'Transfer ekranına git', 'Open transfers');
  const bf = s.players.find((p) => !s.lineupIds.includes(p.id) && p.position === 'ST' && p.form > 70); if (bf) A(t('assistant.benchForm'), 'team', 'Kadroyu düzenle', 'Edit squad');
  return msgs;
}

const MISSIONS = [{ id: 'play3', k: 'mission.play3', f: (s: G.Save) => s.stats.played, goal: 3, xp: 30 }, { id: 'win', k: 'mission.winLeague', f: (s: G.Save) => s.stats.won, goal: 1, xp: 25 },
  { id: 'train', k: 'mission.train1', f: (s: G.Save) => s.stats.trained, goal: 1, xp: 15 }, { id: 'goals20', k: 'mission.goals20', f: (s: G.Save) => s.stats.gf, goal: 20, xp: 80 }, { id: 'win10', k: 'mission.win10', f: (s: G.Save) => s.stats.won, goal: 10, xp: 150 }];
function Missions() {
  const s = useSave(), mut = useStore((x) => x.mutate);
  return <>{MISSIONS.map((m) => { const v = Math.min(m.f(s), m.goal), done = v >= m.goal, got = s.claimed.includes(m.id);
    return <div key={m.id} className="plist"><div className="sp"><div className="sm">{t(m.k)}</div><Bar v={v} max={m.goal} kind="g" /></div><span className="sm mut">{v}/{m.goal}</span>
      <button className="btn sm" disabled={!done || got} onClick={() => mut((x: G.Save) => { x.claimed.push(m.id); G.addXp(x, m.xp); C.book(x, { cat: 'other', amt: m.xp * 100, key: `mis:${m.id}`, note: 'mission' }); })}>{got ? t('mission.claimed') : `+${m.xp}XP`}</button></div>; })}<p className="mut" style={{ fontSize: 10 }}>{t('mission.noAds')}</p></>;
}


// ---- Takım ----
/** Formasyon yuvalarını satırlara ayırır: satır grupları + ortak kart genişliği (px). */
function rowsOf(slots: { pos: string; x: number; y: number }[]) {
  const idx = slots.map((s, i) => ({ ...s, i })).sort((a, b) => b.y - a.y);
  const rows: typeof idx[] = []; let avg = 0;
  for (const s of idx) { const last = rows[rows.length - 1]; if (last && Math.abs(avg - s.y) < 0.09) { last.push(s); avg = last.reduce((a, b) => a + b.y, 0) / last.length; } else { rows.push([s]); avg = s.y; } }
  return rows;
}
const GAP = 4, PAD_T = 5, PAD_B = 3, MIN_V = 2;
const spanAt = (W: number, R: number, r: number) => W * (0.84 + 0.16 * (R > 1 ? r / (R - 1) : 1)) - 8; // üst satır perspektif nedeniyle biraz dar
const dimsOf = (w: number, R: number) => { const ch = w * 1.3; return { ch, H: Math.round(PAD_T + R * ch + (R - 1) * MIN_V + PAD_B) }; };
/** Tek formasyon için genişlik/yükseklik sınırlı en büyük kart genişliği. */
function cwFor(slots: { pos: string; x: number; y: number }[], W: number, maxH?: number) {
  const rows = rowsOf(slots), R = rows.length; let cw = W * 0.25;
  rows.forEach((row, r) => { cw = Math.min(cw, (spanAt(W, R, r) - GAP * (row.length - 1)) / row.length); });
  cw = Math.max(40, Math.floor(cw));
  if (maxH && maxH > 0) while (cw > 22 && dimsOf(cw, R).H > maxH) cw -= 1;
  return cw;
}
/** V3.1/13: kart ölçüsü FORMASYONDAN BAĞIMSIZ (yükseklik sınırlı yatay ekranda): desteklenen tüm dizilişlerin en kısıtlısına göre tek ölçü.
 *  Önceki hata: 5 satırlı 4-2-3-1 seçilince cw yalnız o dizilişin yüksekliğine göre küçülüyordu (≈%23), diğerlerinde büyük kalıyordu. */
export function layoutLineup(slots: { pos: string; x: number; y: number }[], W: number, maxH?: number, perForm?: boolean) {
  const rows = rowsOf(slots), R = rows.length;
  let cw = cwFor(slots, W, maxH);
  if (maxH && maxH > 0 && !perForm) for (const f of FORMATIONS) cw = Math.min(cw, cwFor(f.slots as any, W, maxH));
  const ch = cw * 1.3; const baseH = dimsOf(cw, R).H; const H = maxH && maxH > 0 ? Math.max(baseH, Math.min(maxH, Math.round(PAD_T + R * ch + (R - 1) * Math.max(MIN_V, ch * 0.18) + PAD_B))) : Math.round(PAD_T + R * ch + (R - 1) * Math.max(6, ch * 0.07) + 12);
  const vgap = R > 1 ? Math.max(MIN_V, (H - PAD_T - PAD_B - R * ch) / (R - 1)) : 0;
  const out: { i: number; x: number; y: number }[] = [];
  rows.forEach((row, r) => {
    const span = spanAt(W, R, r), left = (W - span) / 2, sorted = [...row].sort((a, b) => a.x - b.x);
    const pos = sorted.map((s) => left + cw / 2 + s.x * (span - cw));
    for (let k = 1; k < pos.length; k++) pos[k] = Math.max(pos[k], pos[k - 1] + cw + GAP);
    const over = pos.length ? pos[pos.length - 1] + cw / 2 - (W - 4) : 0; if (over > 0) for (let k = 0; k < pos.length; k++) pos[k] -= over;
    const under = pos.length ? 4 - (pos[0] - cw / 2) : 0; if (under > 0) for (let k = 0; k < pos.length; k++) pos[k] += under;
    const cy = PAD_T + r * (ch + vgap) + ch / 2;
    sorted.forEach((s, k) => out.push({ i: s.i, x: pos[k], y: cy }));
  });
  return { cw, ch, H, cells: out };
}
function PitchBg() {
  return (
    <svg className="pitch-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => { const y0 = 4 + i * 12, y1 = y0 + 12, w0 = 10 - (y0 / 100) * 10, w1 = 10 - (y1 / 100) * 10; return <polygon key={i} points={`${w0},${y0} ${100 - w0},${y0} ${100 - w1},${y1} ${w1},${y1}`} fill={i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'} />; })}
      <polygon points="10,4 90,4 100,100 0,100" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth=".5" />
      <line x1="5" y1="50" x2="95" y2="50" stroke="#fff" strokeOpacity=".5" strokeWidth=".45" />
      <ellipse cx="50" cy="50" rx="13" ry="7.5" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".45" />
      <polygon points="30,100 70,100 66,82 34,82" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".45" />
      <polygon points="41,100 59,100 58,92 42,92" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".45" />
      <polygon points="35,4 65,4 63,15 37,15" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth=".4" />
      <path d="M40 82 Q50 72 60 82" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".4" />
    </svg>
  );
}
export function PitchLineup({ s, selected, onTap, fill, onExpand }: { s: G.Save; selected: string | null; onTap: (id: string) => void; fill?: boolean; onExpand?: () => void }) {
  const ref = useRef<HTMLDivElement>(null); const [W, setW] = useState(340); const [maxH, setMaxH] = useState(0);
  useEffect(() => { const el = ref.current; if (!el) return; const par = el.parentElement as HTMLElement; const land = () => typeof matchMedia !== 'undefined' && matchMedia('(orientation:landscape) and (max-height:620px)').matches;
    const m = () => { /* V4.3.172: küçük (<6px) boyut değişimleri yok sayılır → kart/saha ölçüsü kendi kendine büyüyüp küçülmez (ResizeObserver geri besleme döngüsü) */ const w = el.clientWidth || 340, h = (land() || fill) && par ? Math.max(0, par.clientHeight - 4) : 0; setW((p) => (Math.abs(p - w) < 3 ? p : w)); setMaxH((p) => (h === 0 || p === 0 || Math.abs(p - h) >= 6 ? h : p)); };
    const ro = new ResizeObserver(m); ro.observe(el); if (par) ro.observe(par); m(); return () => ro.disconnect(); }, [fill]);
  const f = getFormation(s.formationId), byId = new Map(s.players.map((p) => [p.id, p]));
  const L = useMemo(() => layoutLineup(f.slots, W, maxH || undefined, true), [f.id, W, maxH]); useEffect(() => { setPitchCw(L.cw); }, [L.cw]); const moves = useGenMoves(s.lineupIds.map((id, i) => ({ p: byId.get(id), pos: f.slots[i]?.pos })));
  return (
    <div className="pitch" ref={ref} style={{ height: L.H }}>
      <PitchBg />
      {L.cells.map((c) => { const p = byId.get(s.lineupIds[c.i]); if (!p) return null; const sl = f.slots[c.i];
        return <div key={p.id} className="pslot" data-pid={p.id} style={{ left: c.x, top: c.y }}><i className="fatdot" title={fatLevel(effFatigue(p))} style={{ background: FAT_COLOR[fatLevel(effFatigue(p))] }} /><PlayerCard p={p} variant="mini" width={L.cw} pos={sl.pos} move={moves.get(p.id)} warnPos={wrongPos(p, sl.pos)} bad={!isAvailable(p)} selected={selected === p.id} onClick={() => onTap(p.id)} /></div>; })}
    </div>
  );
}
function PowerPanel({ s }: { s: G.Save }) {
  const pw = G.setupPower(G.mySetup(s)); const k = usePulse(pw.effective), pm = useNumMove(pw.effective);
  const stars = Math.round(pw.stars * 2) / 2;
  const row = (icon: string, label: string, v: number, kind: string) => <div className="pi"><div className="t"><Icon name={icon} size={14} />{label}</div><b>{v}</b><Bar v={v} max={100} kind={kind} /></div>;
  return (
    <div className="card">
      <div className="pw-sum"><small>{t('team.power')}</small><b><GenNum v={pw.effective} move={pm} dec={1} /></b><span className="stars pstars">{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < Math.round(stars) ? 'on' : ''}>★</i>)}</span></div>
      <div className="power">
        <div className="pshield">
          <svg viewBox="0 0 120 126"><defs><linearGradient id="gs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3a8" /><stop offset=".5" stopColor="#e8b923" /><stop offset="1" stopColor="#8a5c00" /></linearGradient></defs>
            {Array.from({ length: 9 }, (_, i) => <ellipse key={'l' + i} cx={14 + i * 1.4} cy={92 - i * 7.5} rx="3" ry="6.5" fill="url(#gs)" transform={`rotate(${-30 + i * 6} ${14 + i * 1.4} ${92 - i * 7.5})`} />)}
            {Array.from({ length: 9 }, (_, i) => <ellipse key={'r' + i} cx={106 - i * 1.4} cy={92 - i * 7.5} rx="3" ry="6.5" fill="url(#gs)" transform={`rotate(${30 - i * 6} ${106 - i * 1.4} ${92 - i * 7.5})`} />)}
            <path d="M30 14H90L102 28V74Q102 94 84 104L60 118 36 104Q18 94 18 74V28Z" fill="url(#gs)" /><path d="M34 20H86L96 31V73Q96 90 80 99L60 110 40 99Q24 90 24 73V31Z" fill="#0a1330" /></svg>
          <div className="pin"><small>{t('team.power')}</small><b key={k} className={k ? 'pulse' : ''}><GenNum v={pw.effective} move={pm} dec={1} /></b><span className="stars pstars">{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < Math.round(stars) ? 'on' : ''}>★</i>)}</span></div>
        </div>
        <div className="pgrid">{row('sword', t('team.attack'), Math.round(pw.attack), '')}{row('target', t('team.midfield'), Math.round(pw.midfield), 'g')}{row('shield', t('team.defense'), Math.round(pw.defense), '')}{row('glove', t('team.keeper'), Math.round(pw.keeper), 'y')}</div>
      </div>
      <div className="mini3"><div>{t('home.chemistry')} <b>{Math.round(s.chemistry)}</b><Bar v={s.chemistry} kind="g" /></div><div>{t('home.morale')} <b>{Math.round(s.morale)}</b><Bar v={s.morale} kind="y" /></div><div>{t('player.fitness')} <b>{Math.round(pw.avgFit)}%</b><Bar v={pw.avgFit} kind="p" /></div></div>
    </div>
  );
}
export const FORM5 = (s: G.Save): ('W' | 'D' | 'L')[] => [...s.history].slice(0, 5).reverse().map((h) => (h.gf > h.ga ? 'W' : h.gf === h.ga ? 'D' : 'L'));

/** Değişim karşılaştırması (yedek↔ilk 11 ve saha içi yer değiştirme): değişim ONAYA kadar uygulanmaz. Güç tahmini gerçek takım gücü fonksiyonundan hesaplanır. */
function SwapCompare({ s, a, b, onClose, onOk }: { s: G.Save; a: string; b: string; onClose: () => void; onOk: () => void }) {
  const tr = getLang() === 'tr'; const pa = s.players.find((p) => p.id === a), pb = s.players.find((p) => p.id === b); const idx = s.lineupIds.indexOf(b);
  if (!pa || !pb || idx < 0) return null; const f = getFormation(s.formationId); const slot = f.slots[idx]?.pos; const ai = s.lineupIds.indexOf(a), aSlot = ai >= 0 ? f.slots[ai]?.pos : undefined; const pit = !!aSlot; // pit = saha içi yer değiştirme
  const after = { ...s, lineupIds: s.lineupIds.map((i) => (i === b ? a : i === a ? b : i)), benchIds: s.benchIds.map((i) => (i === a ? b : i)) } as G.Save;
  const w0 = G.setupPower(G.mySetup(s)), w1 = G.setupPower(G.mySetup(after)); const r1 = (n: number) => Math.round(n * 10) / 10; const p0 = w0.effective, p1 = w1.effective, d = r1(p1 - p0);
  const warns: string[] = []; if (wrongPos(pa, slot)) warns.push(`${pa.name}: ${posWarnText(pa, slot)}`); if (aSlot && wrongPos(pb, aSlot)) warns.push(`${pb.name}: ${posWarnText(pb, aSlot)}`);
  if (pa.injury) warns.push(tr ? 'Sakat oyuncu sahaya konulamaz.' : 'Injured player cannot start.'); if (pa.suspension > 0) warns.push(tr ? 'Oyuncu cezalı.' : 'Player is suspended.'); if (fatLevel(effFatigue(pa)) === 'exhausted') warns.push(tr ? 'Aşırı yorgun: sakatlık riski yüksek.' : 'Exhausted: high injury risk.');
  const blocked = !pit && (!!pa.injury || pa.suspension > 0); const row = (p: Player, lab: string, at: string) => <div className="cmp-p"><small className="mut">{lab}</small><PlayerCard p={p} variant="mini" width={64} pos={at} /><b className="sm">{p.name.split(' ').slice(-1)[0]}</b><span className="sm">GEN {ovrAt(p, at as any)}{ovrAt(p, at as any) !== p.ovr ? ` (${p.ovr})` : ''} · {Math.round(p.fitness)}%</span><span className={`fit-t ft-${fitBand(p, at as any)}`}>{BAND_TXT[fitBand(p, at as any)][tr ? 0 : 1]}</span></div>;
  const line = (lab: string, x: number, y: number) => { const q = r1(y - x); return <div><span>{lab}</span><b>{x} → {y}</b><i className={q > 0 ? 'up' : q < 0 ? 'dn' : ''}>{q > 0 ? '+' : ''}{q}</i></div>; };
  return <Modal onClose={onClose}><h3 style={{ marginTop: 0 }}>{pit ? (tr ? 'Yer değiştirme' : 'Switch positions') : tr ? 'Oyuncu değişikliği' : 'Swap players'}</h3>
    <div className="cmp"><div>{row(pb, pit ? `${t(`pos.${slot}`)} → ${t(`pos.${aSlot}`)}` : tr ? 'Çıkan' : 'Out', aSlot || slot)}</div><span className="cmp-ar">⇄</span><div>{row(pa, pit ? `${t(`pos.${aSlot}`)} → ${t(`pos.${slot}`)}` : tr ? 'Giren' : 'In', slot)}</div></div>
    <p className="sm" style={{ textAlign: 'center' }}>{tr ? 'Takım gücü' : 'Team power'}: <b>{p0}</b> → <b style={{ color: d > 0 ? 'var(--green)' : d < 0 ? 'var(--red)' : undefined }}>{p1}</b> ({d > 0 ? '+' : ''}{d}) · {tr ? 'Mevki' : 'Slot'}: {t(`pos.${slot}`)}</p>
    <div className="cmp-pw">{line(tr ? 'Hücum' : 'Attack', w0.attack, w1.attack)}{line(tr ? 'Orta saha' : 'Midfield', w0.midfield, w1.midfield)}{line(tr ? 'Defans' : 'Defence', w0.defense, w1.defense)}{slot === 'GK' && line(tr ? 'Kaleci' : 'Keeper', w0.keeper, w1.keeper)}</div>
    {warns.map((w) => <p key={w} className="sm" style={{ color: 'var(--red)', margin: '2px 0' }}>⚠ {w}</p>)}
    <div className="row" style={{ gap: 8, marginTop: 10 }}><button className="btn sec sp" onClick={onClose}>{tr ? 'Vazgeç' : 'Cancel'}</button><button className="btn sp" disabled={blocked} title={blocked ? (tr ? 'Bu oyuncu şu an oynayamaz' : 'This player cannot play now') : ''} onClick={onOk}>{tr ? 'Onayla' : 'Confirm'}</button></div></Modal>;
}

/** V4.3.32: Takımım — oyuncu işlem paneli (kart seçimi tek başına değişiklik yapmaz; işlemler burada). */
function PlayerActionPanel({ p, swapping, locked, onClose, onSwap, onInfo, onDev }: { p: Player; swapping: boolean; locked: boolean; onClose: () => void; onSwap: () => void; onInfo: () => void; onDev: () => void }) {
  const go = useStore((x) => x.go); const tr = getLang() === 'tr'; const loan = (p as any)._loanLeft != null;
  const btn = (n: number, ic: string, label: string, fn: () => void, dis?: boolean, cls = 'sec') => <button key={n} type="button" className={`btn ${cls} pp-b`} disabled={dis} onClick={fn}><i className="pp-n">{n}</i><Icon name={ic} size={15} /><span>{label}</span></button>;
  return (
    <aside className="pp" role="complementary" aria-label={tr ? 'Futbolcu işlemleri' : 'Player actions'}>
      <button type="button" className="pp-x" onClick={onClose} aria-label={tr ? 'Kapat' : 'Close'}><Icon name="close" size={16} /></button>
      <div className="pp-top">
        <div className="pp-card"><PlayerCard p={p} variant="mini" width={84} selected /></div>
        <div className="pp-info">
          <b className="pp-name">{p.name}</b>
          <div className="pp-tags"><span className="pp-t gold">OVR {p.ovr}</span><span className="pp-t">{t(`pos.${p.position}`)}</span><span className="pp-t"><Flag cc={p.nationality} /> {countryName(p.nationality, getLang())}</span></div>
          <div className="pp-row"><span>{tr ? 'Gelişim Sv.' : 'Dev. Lv.'} <b>{p.level}</b></span><Stars n={p.stars} small /></div>
          <div className="pp-row"><span>{tr ? 'Kondisyon' : 'Fitness'} <b>{Math.round(p.fitness)}%</b></span>{p.injury ? <span className="pp-t red">{tr ? 'Sakat' : 'Injured'}</span> : p.suspension > 0 ? <span className="pp-t red">{tr ? 'Cezalı' : 'Suspended'} {p.suspension}</span> : <span className="pp-t grn">{tr ? 'Sağlıklı' : 'Fit'}</span>}</div>
        </div>
      </div>
      {swapping && <p className="pp-hint">{tr ? 'Yerine geçecek oyuncuyu saha veya yedek kulübesinden seç.' : 'Pick the replacement from the pitch or bench.'}</p>}
      <div className="pp-btns">
        {btn(1, 'swap', swapping ? (tr ? 'Vazgeç' : 'Cancel') : (tr ? 'Değiştir' : 'Swap'), onSwap, locked, swapping ? 'sec' : '')}
        {btn(2, 'profile', tr ? 'Futbolcu Bilgileri' : 'Player Info', onInfo)}
        {btn(3, 'dumbbell', tr ? 'Antrenman' : 'Training', () => go('training', { pid: p.id }), loan)}
        {btn(4, 'trend', tr ? 'Gelişim' : 'Development', onDev)}
        {btn(5, 'skill', tr ? 'Özel Yetenekler' : 'Special Skills', () => go('skills', { pid: p.id }))}
        {btn(6, 'swap', tr ? 'Antrenman Aktarımı' : 'Training Transfer', () => go('trainXfer', { pid: p.id }), loan)}
      </div>
    </aside>
  );
}

export function Team() {
  const s = useSave(), mut = useStore((x) => x.mutate), go = useStore((x) => x.go);
  const [panelId, setPanelId] = useState<string | null>(null), [swapFrom, setSwapFrom] = useState<string | null>(null), [detailTab, setDetailTab] = useState<'gen' | 'act'>('gen'); const sel = panelId; const [detail, setDetail] = useState<Player | null>(null), [block, setBlock] = useState<Player | null>(null);
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const [riskP, setRiskP] = useState<{ p: Player; a: string; b: string } | null>(null); const [riskOk, setRiskOk] = useState<Set<string>>(new Set());
  const swap = (a: string, b: string) => { mut((x: G.Save) => {
      Guide.mark(x, 'lineup');
      const li = x.lineupIds.indexOf(a), lj = x.lineupIds.indexOf(b), bi = x.benchIds.indexOf(a), bj = x.benchIds.indexOf(b);
      if (li >= 0 && lj >= 0) [x.lineupIds[li], x.lineupIds[lj]] = [x.lineupIds[lj], x.lineupIds[li]];
      else if (li >= 0) { x.lineupIds[li] = b; if (bj >= 0) x.benchIds[bj] = a; else x.benchIds.unshift(a); }
      else if (lj >= 0) { x.lineupIds[lj] = a; if (bi >= 0) x.benchIds[bi] = b; else x.benchIds.unshift(b); }
      x.benchIds = [...new Set(x.benchIds)].filter((q) => !x.lineupIds.includes(q)).slice(0, 9);
    }); setPanelId(null); setSwapFrom(null); };
  const [cmp, setCmp] = useState<{ a: string; b: string } | null>(null); // a = yedek, b = sahadaki
  const selSlot = (() => { const id = swapFrom || panelId; const i = id ? s.lineupIds.indexOf(id) : -1; return i >= 0 ? getFormation(s.formationId).slots[i]?.pos : undefined; })(); const benchP = sortBench(s.benchIds.map((i) => byId.get(i)).filter(Boolean) as Player[], selSlot); const locked = MDY.isLocked(s);
  const notify = useStore((x) => x.notify); const slotOf = (id: string | null) => { const i = id ? s.lineupIds.indexOf(id) : -1; return i >= 0 ? getFormation(s.formationId).slots[i]?.pos : undefined; };
  const noKeeper = !s.players.some((p) => p.position === 'GK' && isAvailable(p)); // hiç uygun kaleci yoksa kale için zorunlu acil durum
  /** Kaleci kuralı: iki futbolcu da gideceği mevkide oynayabilmeli. Kuralı bozan değişim yapılmaz, nedeni yazılır. */
  const keeperBlock = (a: string, b: string): boolean => { for (const [id, to] of [[a, slotOf(b)], [b, slotOf(a)]] as const) { const p = byId.get(id); if (!p || !to || canPlayAt(p, to) || (to === 'GK' && noKeeper)) continue; setSwapFrom(null); notify(keeperMsg(to)); return true; } return false; };
  const askSwap = (a: string, b: string) => { const inL = (i: string) => s.lineupIds.includes(i); if (keeperBlock(a, b)) return; if (inL(a) && inL(b)) return setCmp({ a, b }); if (inL(a) === inL(b)) return; const ben = inL(a) ? b : a, pit = inL(a) ? a : b; setCmp({ a: ben, b: pit }); };
  const doSwapFlow = (sel: string, id: string) => {
    const inL = (i: string) => s.lineupIds.includes(i);
    if (inL(sel) !== inL(id)) return askSwap(sel, id);
    if (!inL(sel)) return; // yedek↔yedek: işlem yok
    askSwap(sel, id);
  };
  /** Kart seçimi tek başına değişiklik yapmaz: ilk dokunuş yalnız seçer ve işlem panelini açar; değişim "Değiştir" ile başlar. */
  const tap = (id: string) => {
    if (swapFrom) { const from = swapFrom; setSwapFrom(null); if (from === id) return; setPanelId(null); return doSwapFlow(from, id); }
    setPanelId(id);
  };
  const closePanel = () => { setPanelId(null); setSwapFrom(null); };
  const forms = G.unlockedFormations(s), fi = forms.findIndex((f) => f.id === s.formationId);
  const step = (d: number) => mut((x: G.Save) => { const l = G.unlockedFormations(x); const n = l[(l.findIndex((f) => f.id === x.formationId) + d + l.length) % l.length]; TX.applyFormation(x, n.id); });
  const my = G.mySetup(s), sp = my.setPieces, nm = (id: string) => (byId.get(id)?.name || '-').split(' ').slice(-1)[0];
  const ready = s.players.filter((p) => !p.injury && p.fitness >= 50).length, dev = s.players.filter((p) => canStarUp(p).ok || p.devPoints > 0).length;
  const skillsN = s.players.reduce((a, p) => a + p.skills.length, 0); const hurtN = s.players.filter((p) => p.injury || p.suspension > 0).length;
  const [fixOpen, setFixOpen] = useState(false); const [mgrOpen, setMgrOpen] = useState(false); const [fs, setFs] = useState(false);
  useEffect(() => { if (!fs) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFs(false); }; window.addEventListener('keydown', esc); document.body.classList.add('team-fs'); return () => { window.removeEventListener('keydown', esc); document.body.classList.remove('team-fs'); }; }, [fs]);
  const warn = s.lineupIds.some((id) => byId.get(id)?.injury) ? t('team.warnInjured') : s.lineupIds.some((id) => (byId.get(id)?.suspension || 0) > 0) ? t('team.warnSuspended') : '';
  /** V4.3.126: tek "Disiplin Merkezi" düğmesi — cezalı + sakat sayısı; iki tür varsa önce seçim, tek tür kaldıysa doğrudan o çözüm açılır. */
  const nSus = s.players.filter((p) => p.suspension > 0).length, nInj = s.lineupIds.filter((id) => byId.get(id)?.injury).length; const [pickFix, setPickFix] = useState(false);
  const discBtn = (nSus > 0 || nInj > 0) ? <button className={`btn sm sec o-disc thead-disc${nInj > 0 ? ' thead-warn' : ''}`} onClick={() => (nSus > 0 && nInj > 0 ? setPickFix(true) : nInj > 0 ? setFixOpen(true) : go('discipline'))}><Icon name="redcard" size={14} /> {getLang() === 'tr' ? `Disiplin Merkezi (${[nSus ? `${nSus} cezalı` : '', nInj ? `${nInj} sakat` : ''].filter(Boolean).join(' · ')})` : `Discipline Center (${[nSus ? `${nSus} suspended` : '', nInj ? `${nInj} injured` : ''].filter(Boolean).join(' · ')})`}</button> : null;
  const box = (ic: string, title: string, info: string | undefined, to: string, span: number, params?: any) => <button key={to + title} className="mbox" style={{ gridColumn: `span ${span}` }} onClick={() => go(to, params)}><Icon name={ic} size={26} /><b>{title}</b>{info && <small>{info}</small>}</button>;
  const ppP = panelId ? byId.get(panelId) : undefined;
  const ppEl = ppP ? <PlayerActionPanel p={ppP} swapping={!!swapFrom} locked={locked} onClose={closePanel} onSwap={() => setSwapFrom((f) => (f ? null : ppP.id))} onInfo={() => { setDetailTab('gen'); setDetail(ppP); }} onDev={() => { setDetailTab('act'); setDetail(ppP); }} /> : null;
  return (
    <Page title={t('team.title')} nav right={<>{discBtn}<span className="fbs thead-l5" aria-label={t('team.last5')}><FormBadges res={FORM5(s)} /></span><button className="btn sec sm" onClick={() => go('tactics')}><Icon name="tactics" size={15} /> {t('tactic.title')}</button></>}>
      <div className={`team3${panelId && byId.get(panelId) ? ' pp-on' : ''}`}>
        <div className="tc-l">
          <div className="o-coach"><TeamCoachStrip /></div>
          <div className="o-power"><PowerPanel s={s} /></div>
          <div className="o-ctrl"><b className="tc-h">{getLang() === 'tr' ? 'İLK 11' : 'STARTING XI'}</b>
      <div className="row tc-ctrl" style={{ marginBottom: 10 }}>
        <div className="row sp" style={{ background: 'linear-gradient(180deg,#12306e,#0a1a45)', border: '1px solid #2a6bff', borderRadius: 14, padding: '4px 6px' }}>
          <button className="rbtn" style={{ width: 32, height: 32 }} onClick={() => step(-1)}><Icon name="back" size={16} /></button>
          <b className="sp center" style={{ fontSize: 17, whiteSpace: 'nowrap' }}>{s.formationId}</b>
          <button className="rbtn" style={{ width: 32, height: 32 }} onClick={() => step(1)}><Icon name="chev" size={16} /></button></div>
        <button className="btn sm" onClick={() => mut((x: G.Save) => G.autoSetup(x))}><Icon name="wand" size={15} /> {t("team.autoSetup")}</button>
        <button className="btn sec sm" onClick={() => mut((x: G.Save) => G.autoPick(x))}><Icon name="crown" size={15} /> {t('team.best11')}</button>
        <button className="btn sec sm tc-mgrbtn" aria-expanded={mgrOpen} onClick={() => setMgrOpen((o) => !o)}><Icon name="grid" size={15} /> {getLang() === 'tr' ? 'Yönetim' : 'Manage'}</button>
      </div>
          </div>
        </div>
        <div className="tc-m">
          <div className="card row2 o-last5"><b className="sp">{t('team.last5')}</b><span className="fbs lg"><FormBadges res={FORM5(s)} /></span></div>
      <div className="o-warn">{fixOpen && <LineupFix onClose={() => setFixOpen(false)} />}{pickFix && <Modal onClose={() => setPickFix(false)}><h3 style={{ marginTop: 0 }}>{getLang() === 'tr' ? 'Önce hangisini çözmek istersin?' : 'Which one to resolve first?'}</h3><button className="btn full" style={{ minHeight: 44 }} onClick={() => { setPickFix(false); go('discipline'); }}><Icon name="redcard" size={14} /> {getLang() === 'tr' ? `Cezalı oyuncular (${nSus})` : `Suspended players (${nSus})`}</button><button className="btn full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { setPickFix(false); setFixOpen(true); }}><Icon name="warn" size={14} /> {getLang() === 'tr' ? `Sakat oyuncular (${nInj})` : `Injured players (${nInj})`}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setPickFix(false)}>{getLang() === 'tr' ? 'İptal' : 'Cancel'}</button></Modal>}
      {riskP && <Modal onClose={() => setRiskP(null)}><h3 style={{ marginTop: 0, color: '#ef4444' }}><Icon name="warn" size={18} /> {getLang() === 'tr' ? 'YÜKSEK SAKATLIK RİSKİ' : 'HIGH INJURY RISK'}</h3><p className="sm"><b>{riskP.p.name}</b> · {getLang() === 'tr' ? 'Kondisyon' : 'Fitness'} %{Math.round(riskP.p.fitness)}</p><p className="sm mut">{getLang() === 'tr' ? 'Bu futbolcu son dönemde çok yoruldu; yorgun şekilde oynarsa sakatlanma ihtimali belirgin artar. Dinlendirilmesi öneriliyor.' : 'This player is exhausted; playing tired raises injury risk sharply. Rest is recommended.'}</p><div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => { const id = riskP.p.id; mut((x: G.Save) => TR.startRest(x, [id])); setRiskP(null); }}>{getLang() === 'tr' ? 'Dinlendir' : 'Rest'}</button><button className="btn sec" onClick={() => { const r = riskP; setRiskOk((o) => new Set(o).add(r.p.id)); setRiskP(null); swap(r.a, r.b); }}>{getLang() === 'tr' ? 'Yine de devam et' : 'Continue anyway'}</button></div></Modal>}
      {block && <Modal onClose={() => setBlock(null)}><h3 style={{ marginTop: 0 }}>{getLang() === 'tr' ? 'Cezalı futbolcu' : 'Suspended player'}</h3><p className="sm">{block.name}: {getLang() === 'tr' ? 'Bu futbolcu kart cezası nedeniyle karşılaşmada forma giyemez.' : 'This player cannot play because of a card suspension.'}</p><button className="btn full" onClick={() => { setBlock(null); go('discipline', { focus: block.id }); }}>{getLang() === 'tr' ? 'Disiplin Merkezine Git' : 'Go to Discipline Center'}</button><button className="btn full" style={{ marginTop: 6 }} onClick={() => { mut((x: G.Save) => G.autoPick(x)); setBlock(null); }}>{getLang() === 'tr' ? 'Uygun Yedek Oyuncu Seç' : 'Pick eligible replacement'}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setBlock(null)}>{getLang() === 'tr' ? 'İptal' : 'Cancel'}</button></Modal>}
      </div>
          <div className="o-pitch"><button type="button" className="pit-fs" aria-label={getLang() === 'tr' ? 'Sahayı tam ekran yap' : 'Expand pitch'} title={getLang() === 'tr' ? 'Tam ekran saha' : 'Full-screen pitch'} onClick={() => setFs(true)}><Icon name="expand" size={18} /></button>{fs ? null : <><div className="pit-area"><PitchLineup s={s} selected={sel} onTap={tap} onExpand={() => setFs(true)} /></div>
          <p className="sm mut pit-hint" style={{ margin: '6px 2px 6px' }}>{t('team.dragHint')}</p><PosWarnNote s={s} />
          <BenchStrip slot={selSlot} bench={benchP} selected={sel && s.benchIds.includes(sel) ? sel : null} locked={locked} onPick={tap} onDropOn={(bid, pid) => askSwap(bid, pid)} /></>}</div>
        </div>
        <div className={`tc-r o-mgr${mgrOpen ? ' open' : ''}`}>
      {panelId && byId.get(panelId) ? ppEl : <div className="mgrid" style={{ gridTemplateColumns: 'repeat(12,1fr)' }}>
        {box('kadro', t('mg.squad'), `${s.players.length}/${G.SQUAD_CAP}`, 'roster', 4)}{box('dumbbell', t('more.training'), t('mg.ready', { n: ready }), 'training', 4)}{box('trend', t('mg.dev'), t('mg.devN', { n: dev }), 'development', 4)}
        {box('skill', t('mg.skills'), t('mg.skillsN', { n: skillsN }), 'skills', 3)}{box('shirt', t('mg.kits'), undefined, 'kits', 3)}{box('formation', t('mg.formations'), s.formationId, 'formations', 3)}{box('captain', t('mg.captain'), nm(sp.captain), 'picker', 3, { kind: 'captain' })}
        {box('bench', t('mg.bench'), `${s.benchIds.length}`, 'bench', 3)}{box('ball', t('mg.penalty'), nm(sp.penalty), 'picker', 3, { kind: 'penalty' })}{box('freekick', t('mg.freekick'), nm(sp.freeKick), 'picker', 3, { kind: 'freeKick' })}{box('corner', t('mg.corners'), `${nm(sp.cornerLeft)}/${nm(sp.cornerRight)}`, 'picker', 3, { kind: 'corners' })}
        {box('star', getLang() === 'tr' ? 'Takım Uzmanları' : 'Specialists', undefined, 'specialists', 4)}{box('handshake', getLang() === 'tr' ? 'Sözleşmeler' : 'Contracts', undefined, 'contracts', 4)}{box('injury', getLang() === 'tr' ? 'Sağlık ve Disiplin' : 'Health & Discipline', hurtN ? `${hurtN}` : undefined, 'health', 4)}{box('staff', getLang() === 'tr' ? 'Teknik Ekip' : 'Staff', undefined, 'autotd', 4)}
      </div>}
        </div>
      </div>
      {fs && <div className="team-fsv" role="dialog" aria-modal="true" aria-label={getLang() === 'tr' ? 'Genişletilmiş saha' : 'Expanded pitch'}>
        <div className="fsv-bar"><div className="row" style={{ background: 'linear-gradient(180deg,#12306e,#0a1a45)', border: '1px solid #2a6bff', borderRadius: 14, padding: '2px 6px', gap: 4 }}><button className="rbtn" style={{ width: 30, height: 30 }} onClick={() => step(-1)} aria-label="-"><Icon name="back" size={15} /></button><b className="center" style={{ fontSize: 15, minWidth: 54 }}>{s.formationId}</b><button className="rbtn" style={{ width: 30, height: 30 }} onClick={() => step(1)} aria-label="+"><Icon name="chev" size={15} /></button></div><button className="btn sm" onClick={() => mut((x: G.Save) => G.autoSetup(x))}>{t('team.autoSetup')}</button><button className="btn sec sm" onClick={() => mut((x: G.Save) => G.autoPick(x))}>{t('team.best11')}</button><span className="sp" /><button className="btn sec sm" onClick={() => setFs(false)}><Icon name="shrink" size={15} /> {getLang() === 'tr' ? 'Normal görünüm' : 'Normal view'}</button></div>
        <div className={`fsv-body${ppP ? ' pp-on' : ''}`}><div className="fsv-main"><div className="fsv-pit"><PitchLineup s={s} selected={sel} onTap={tap} fill /></div>
        <BenchStrip slot={selSlot} bench={benchP} selected={sel && s.benchIds.includes(sel) ? sel : null} locked={locked} onPick={tap} onDropOn={(bid, pid) => askSwap(bid, pid)} /></div>{ppEl}</div></div>}
      {cmp && <SwapCompare s={s} a={cmp.a} b={cmp.b} onClose={() => setCmp(null)} onOk={() => { const c = cmp; setCmp(null); const enter = byId.get(c.a); if (enter && enter.suspension > 0) return setBlock(enter); if (enter && fatLevel(effFatigue(enter)) === 'exhausted' && !riskOk.has(enter.id)) return setRiskP({ p: enter, a: c.a, b: c.b }); swap(c.a, c.b); }} />}
      {detail && <PlayerDetail p={byId.get(detail.id) || detail} tab0={detailTab} ctx="squad" onClose={() => setDetail(null)} extra={s.benchIds.includes(detail.id) && !locked ? <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => { setPanelId(detail.id); setDetail(null); }}>{t('team.dragHint') ? (getLang() === 'tr' ? 'Kadro değişikliği için seç' : 'Select for a squad change') : ''}</button> : undefined} />}
    </Page>
  );
}

export function PlayerDetail({ p, onClose, ctx = 'squad', extra, tab0 }: { p: Player; onClose: () => void; tab0?: 'gen' | 'act'; ctx?: 'squad' | 'market'; extra?: React.ReactNode }) {
  const s = useSave(), mut = useStore((x) => x.mutate), go = useStore((x) => x.go), notify = useStore((x) => x.notify), celebrate = useStore((x) => x.celebrate);
  const isMine = s.players.some((x) => x.id === p.id), star = canStarUp(p), avg = p.stats.apps ? (p.stats.ratingSum / p.stats.apps).toFixed(1) : '-';
  const cls = cardClass(p.ovr, p.gender), fs = faceStats(p), watched = (s.watchlist || []).includes(p.id), inXI = s.lineupIds.includes(p.id);
  const loan = (p as any)._loanLeft != null;
  const info: [string, string][] = [[t('player.ovr'), String(p.ovr)], [t('player.level'), String(p.level)], [t('player.potential'), String(p.potential)], [t('player.age'), String(p.age)], [t('player.position'), t(`pos.${p.position}`)], [t('player.nation'), countryName(p.nationality, getLang())],
    [t('player.value'), money(p.marketValue)], [t('player.salary'), money(p.contract.salary)], [t('player.contract'), `${p.contract.seasonsLeft} ${t('player.seasons')}`], [t('player.fitness'), `${Math.round(p.fitness)}%`], [t('player.morale'), String(Math.round(p.morale))], [t('player.form'), String(Math.round(p.form))]];
  const [upgOpen, setUpgOpen] = useState(false); const [tab, setTab] = useState<'gen' | 'skill' | 'career' | 'act'>(tab0 || 'gen'); const tr = getLang() === 'tr';
  const ATR_TR: Record<string, string> = { pace: 'Hız', acceleration: 'İvmelenme', shotPower: 'Şut Gücü', finishing: 'Bitiricilik', longShots: 'Uzaktan Şut', shortPass: 'Kısa Pas', longPass: 'Uzun Pas', crossing: 'Orta', dribbling: 'Dribling', ballControl: 'Top Kontrolü', agility: 'Çeviklik', balance: 'Denge', defending: 'Savunma', marking: 'Markaj', tackling: 'Top Kapma', strength: 'Güç', stamina: 'Dayanıklılık', heading: 'Kafa', positioning: 'Pozisyon Alma', penalties: 'Penaltı', freeKick: 'Serbest Vuruş', vision: 'Oyun Vizyonu', leadership: 'Liderlik', decisions: 'Karar', reflexes: 'Refleks', diving: 'Uçuş', handling: 'Top Tutma', gkPositioning: 'Kaleci Pozisyonu', aerial: 'Hava Hakimiyeti', penaltySaving: 'Penaltı Kurtarma', distribution: 'Oyun Kurma' };
  const keys = (p.position === 'GK' ? GK_ATTRS : OUTFIELD_ATTRS) as readonly string[]; const at = (k: string) => Math.round((p.attrs as any)[k] ?? 0);
  const six: [string, number][] = [[tr ? 'Hız' : 'Pace', at('pace')], [tr ? 'Şut' : 'Shot', Math.round((at('finishing') + at('shotPower')) / 2)], [tr ? 'Pas' : 'Pass', Math.round((at('shortPass') + at('longPass')) / 2)], [tr ? 'Dribling' : 'Dribble', Math.round((at('dribbling') + at('ballControl')) / 2)], [tr ? 'Defans' : 'Defence', Math.round((at('defending') + at('tackling')) / 2)], [tr ? 'Fizik' : 'Physical', Math.round((at('strength') + at('stamina')) / 2)]];
  const car = CHist.careerOf(s, p.id); const hasCareer = !!car && car.rows.length > 0; const ct = CHist.totals(s, p.id).all as any; const clubs = car ? [...new Set(car.rows.map((r) => r.clubName).filter(Boolean))] : [];
  const gearOnly = (e: React.MouseEvent) => e.stopPropagation(); void gearOnly;
  const sellIt = async () => { const price = G.salePrice(s, p); if (p.id.startsWith('AR-')) { if (!(await askConfirm(tr ? `${p.name} serbest bırakılsın mı? Karşılığında Altın veya başka bir ödül verilmez. Bu işlem geri alınamaz.` : `Release ${p.name}? No Gold or other reward is given. This cannot be undone.`))) return; const r = mut((x: G.Save) => G.sell(x, p.id)); if (r.ok) onClose(); return; } if (!(await askConfirm(tr ? `${p.name} sistemce ${money(price)} Altın karşılığında satılsın mı? Bu işlem geri alınamaz.` : `Sell ${p.name} to the system for ${money(price)} Altın? This cannot be undone.`))) return; const r = mut((x: G.Save) => G.sell(x, p.id)); if (r.ok) { useStore.getState().celebrate({ kind: 'sell', title: 'fx.sell', sub: `+${money(r.net)} Altın` }); onClose(); } else notify(t(r.err || 'common.error')); };
  const extendIt = async () => { const price = G.extendCost(s, p); if (!(await askConfirm(tr ? `Sözleşme uzatma ücreti ${money(price)} Altın. Onaylıyor musun?` : `Contract extension costs ${money(price)} Altın. Confirm?`))) return; const r = mut((x: G.Save) => G.extendContract(x, p.id)); notify(r.ok ? t('common.success') : t(r.err || 'common.error')); };
  const reason = (ok: boolean, why: string) => (ok ? null : <small className="pd2-why">{why}</small>);
  return (
    <div className="pd2-ov" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="pd2" onClick={(e) => e.stopPropagation()}>
        <div className="pd2-h"><button className="rbtn" onClick={onClose} aria-label={tr ? 'Geri' : 'Back'}><Icon name="back" size={18} /></button><h2>{tr ? 'Futbolcu Detayı' : 'Player detail'}</h2>
          <button className="btn sm sec" onClick={() => mut((x: G.Save) => G.toggleWatch(x, p.id))}><Icon name={watched ? 'heartFill' : 'heart'} size={14} /> {tr ? (watched ? 'Takibi Bırak' : 'Takip Et') : (watched ? 'Unwatch' : 'Watch')}</button>
          <button className="rbtn" onClick={onClose} aria-label={t('common.close')}>✕</button></div>
        <div className="pd2-b">
          <div className="pd2-l"><FlipBox single front={<PlayerCard p={p} variant="large" />} back={<CardBack p={p} />} />
            <div className="pd2-mini"><span className="chip" style={{ borderColor: cls.accent, color: cls.accent }}>{t(cls.nameKey)}</span><span className="chip">{t('player.foot')}: {p.foot === 'L' ? t('player.left') : t('player.right')}</span><span className="chip">{p.heightCm} cm</span></div></div>
          <div className="pd2-r"><div className="pd2-tabs" role="tablist">{([['gen', tr ? 'Genel' : 'General'], ['skill', tr ? 'Yetenekler' : 'Skills'], ['career', tr ? 'Kariyer' : 'Career'], ['act', tr ? 'İşlemler' : 'Actions']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`pd2-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
            <div className="pd2-pane">
              {p.injury && (tab === 'gen' || tab === 'act') && <div className="pd2-inj"><Icon name="injury" size={22} /><span><b>{tr ? 'Sakat' : 'Injured'} · {IRT.kindName(p, tr) || injuryText(p.injury.type, tr)}</b><small>{tr ? 'Kalan iyileşme' : 'Recovery left'}: {p.injury.endAt ? IRT.fmtLeft(p.injury.endAt - Date.now()) : `${p.injury.matchesLeft} ${tr ? 'maç' : 'match'}`}{isMine && !IRT.canTreat(p) && <><br />{IRT.noTreatMsg(tr)}</>}</small></span>{isMine && !loan && <button className="btn" onClick={() => { onClose(); go('health', { pid: p.id }); }}>{IRT.canTreat(p) ? (tr ? 'Tedavi Et' : 'Treat') : tr ? 'Sağlık Merkezi' : 'Health Center'}</button>}</div>}
              {tab === 'gen' && <><div className="grid3">{[...info.slice(0, 6), [t('player.value'), `${money(p.marketValue)} Altın`], [t('player.salary'), `${money(p.contract.salary)} Altın/${tr ? 'hf' : 'wk'}`], ...info.slice(8), ...(isMine ? [[tr ? 'Alış fiyatı' : 'Bought for', GM.buyCostOf(s, p.id) ? `${money(GM.buyCostOf(s, p.id)!)} Altın` : (tr ? 'Kayıtlı değil' : 'Not recorded')]] : [])].map(([k, v]) => <div key={k as string}><div className="sm mut">{k}</div><b>{v}</b></div>)}</div></>}
              {tab === 'skill' && <><div className="grid3 sm center">{six.map(([k, v]) => <span key={k}>{k}<br /><b>{v}</b></span>)}</div><div className="pd2-attrs">{keys.map((k) => <div key={k} className="sm"><span>{tr ? ATR_TR[k] || k : k}</span><b>{at(k)}</b></div>)}</div>
                <div className="sm" style={{ marginTop: 6 }}><b>{tr ? 'Öğrenilen yetenekler' : 'Learned skills'}:</b> {p.skills.length ? p.skills.map((k) => `${k.id} (${k.tier})`).join(', ') : (tr ? 'Henüz yok' : 'None yet')}</div></>}
              {tab === 'career' && (hasCareer || p.stats.apps > 0 ? <><div className="grid3 sm center"><span>{t('player.apps')}<br /><b>{p.stats.apps}</b></span><span>{t('player.goals')}<br /><b>{p.stats.goals}</b></span><span>{t('player.assists')}<br /><b>{p.stats.assists}</b></span><span>{t('player.avgRating')}<br /><b>{avg}</b></span><span>{t('player.yellow')}<br /><b>{p.stats.yellow}</b></span><span>{t('player.red')}<br /><b>{p.stats.red}</b></span></div>
                {hasCareer && <div className="sm" style={{ marginTop: 6 }}><b>{tr ? 'Toplam (kariyer)' : 'Career total'}:</b> {ct.apps ?? 0} {tr ? 'maç' : 'apps'} · {ct.goals ?? 0} {tr ? 'gol' : 'goals'} · {ct.assists ?? 0} {tr ? 'asist' : 'assists'}{clubs.length ? <><br /><b>{tr ? 'Kulüpler' : 'Clubs'}:</b> {clubs.join(', ')}</> : null}</div>}
                <button className="btn sm sec" style={{ marginTop: 8 }} onClick={() => { onClose(); go('careerHist', { pid: p.id }); }}>{tr ? 'Tam kariyer geçmişi' : 'Full career history'}</button></> : <div className="sm mut">{tr ? 'Henüz kariyer verisi yok (oynanmış maç kaydı bulunmuyor).' : 'No career data yet (no recorded matches).'}</div>)}
              {upgOpen && <div onClick={(e) => e.stopPropagation()}><CardUpgrade target={p} onClose={() => setUpgOpen(false)} /></div>}
              {tab === 'act' && <div className="pd2-acts">
                {isMine && !loan && <button className="btn sec" onClick={() => { onClose(); go('training', { pid: p.id }); }}><Icon name="dumbbell" size={16} /> {t('detail.train')}</button>}
                {isMine && <button className="btn sec" disabled={!star.ok} onClick={() => { const ok = mut((x: G.Save) => G.starUp(x, p.id)); if (ok) celebrate({ kind: 'star', title: 'fx.star', sub: p.name }); }}><Icon name="trend" size={16} /> {t('detail.develop')}</button>}
                {isMine && !loan && !p.id.startsWith('AR-') && <button className="btn sec" onClick={() => { onClose(); go('trainXfer', { pid: p.id }); }}><Icon name="swap" size={16} /> {tr ? 'Antrenman Aktarımı' : 'Training Transfer'}</button>}
                {isMine && !loan && <button className="btn sec" onClick={() => setUpgOpen(true)}><Icon name="trend" size={16} /> {tr ? 'Kartı Geliştir' : 'Upgrade Card'}</button>}
                {isMine && <button className="btn sec" onClick={() => { onClose(); go('skills', { pid: p.id }); }}><Icon name="skill" size={16} /> {t('detail.teachSkill')}</button>}
                {isMine && !loan && <button className="btn sec" onClick={extendIt}><Icon name="clipboard" size={16} /> {t('detail.extend')} · {money(p.contract.salary * 10)} Altın</button>}
                {isMine && !inXI && <button className="btn sec" onClick={() => { mut((x: G.Save) => G.addToXI(x, p.id)); onClose(); }}><Icon name="kadro" size={16} /> {t('detail.addXI')}</button>}
                <button className="btn sec" onClick={() => mut((x: G.Save) => G.toggleWatch(x, p.id))}><Icon name={watched ? 'heartFill' : 'heart'} size={16} /> {t(watched ? 'detail.unwatch' : 'detail.watch')}</button>
                {isMine && p.id.startsWith('AR-') && <small className="pd2-why gold">{tr ? 'Reklam ödülü • Hesaba bağlı: satılamaz, pazara konamaz, devredilemez.' : 'Ad reward • Account-bound: cannot be sold, listed or transferred.'}</small>}
                {isMine && !loan && !p.id.startsWith('AR-') && <OnlineSellBtn p={p} onClose={onClose} />}
                {isMine && !loan && (p.id.startsWith('AR-') ? <button className="btn danger" onClick={sellIt}><Icon name="coin" size={16} /> {tr ? 'Serbest Bırak (ödül yok)' : 'Release (no reward)'}</button> : <button className="btn danger" onClick={sellIt}><Icon name="coin" size={16} /> {t('transfer.sell')} · {money(G.salePrice(s, p))} Altın</button>)}
                {isMine && loan && <small className="pd2-why">{tr ? 'Kiralık oyuncu satılamaz, uzatılamaz veya pazara konamaz.' : 'Rental players cannot be sold, extended or listed.'}</small>}
                {!isMine && <small className="pd2-why">{tr ? 'Bu oyuncu kadronda değil; yalnızca inceleme ve takip işlemleri yapılabilir.' : 'Not in your squad; only viewing and watching are available.'}</small>}
                {isMine && reason(star.ok, `${t('detail.starReq')}: ${star.missing.map((m) => t(`req.${m}`)).join(', ')}`)}
                {extra}</div>}
            </div></div></div></div></div>
  );
}


// ---- Taktik ----
const OPTS: [keyof Tactics, string, string[], string][] = [
  ['mentality', 'tactic.mentality', ['veryDefensive', 'defensive', 'balanced', 'attacking', 'veryAttacking'], 'mentality.'], ['passing', 'tactic.passing', ['short', 'mixed', 'long', 'direct'], 'passing.'],
  ['attackSide', 'tactic.side', ['left', 'right', 'center', 'both', 'free'], 'side.'], ['press', 'tactic.press', ['low', 'normal', 'high', 'full'], 'press.'], ['defLine', 'tactic.line', ['deep', 'balanced', 'high'], 'line.'],
  ['tempo', 'tactic.tempo', ['slow', 'normal', 'fast'], 'tempo.'], ['possession', 'tactic.possession', ['low', 'normal', 'high'], 'poss.'], ['marking', 'tactic.marking', ['zonal', 'man'], 'marking.'],
  ['tackling', 'tactic.tackling', ['careful', 'aggressive'], 'tackling.'], ['gkDistribution', 'tactic.gk', ['short', 'long'], 'gk.'],
];
const TOGGLES: [keyof Tactics, string][] = [['counter', 'tactic.counter'], ['offsideTrap', 'tactic.offside'], ['timeWasting', 'tactic.timeWasting'], ['wingBacksForward', 'tactic.wbForward'], ['forwardDrops', 'tactic.fwDrop'], ['midfieldSupport', 'tactic.midSupport']];
export function TacticsPanel({ tactics, onChange }: { tactics: Tactics; onChange: (p: Partial<Tactics>) => void }) {
  return <>
    {OPTS.map(([k, label, vals, pre]) => <div key={k}><label>{t(label)}</label><div className="seg">{vals.map((v) => <button key={v} className={(tactics as any)[k] === v ? 'on' : ''} onClick={() => onChange({ [k]: v } as any)}>{t(pre + v)}</button>)}</div></div>)}
    <div className="grid2" style={{ marginTop: 10 }}>{TOGGLES.map(([k, label]) => <button key={k} className={`btn sm ${tactics[k] ? '' : 'sec'}`} onClick={() => onChange({ [k]: !tactics[k] } as any)}>{tactics[k] ? '✓ ' : ''}{t(label)}</button>)}</div>
  </>;
}
export function Tactics_() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const tr = getLang() !== 'en'; const L = (a: string, b: string) => (tr ? a : b);
  const [pv, setPv] = useState<string>(s.formationId); const [tab, setTab] = useState<'form' | 'pitch' | 'tact'>('form'); useSubPage('tactics', tab); const { ref: wref, wide } = useWide(720);
  useEffect(() => { setPv(s.formationId); }, [s.formationId]);
  const dirty = pv !== s.formationId;
  const preview = useMemo(() => ({ ...s, formationId: pv, lineupIds: TX.slotOrder(s, pv) }) as G.Save, [s, pv]);
  const sug = useMemo(() => TX.suggestFormation(s), [s.lineupIds.join(), s.formationId, s.managerLevel, s.round]);
  const xi = preview.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as Player[];
  const reasons: Record<string, [string, string]> = { wings: ['Kanat oyuncularımızın gücünü daha iyi kullanabiliriz.', 'We can make better use of our wide players.'], mid: ['Orta sahadaki kalabalık topa sahip olmamızı sağlar.', 'A crowded midfield gives us more possession.'], twoST: ['İki forvet kadromuzdaki golcü gücünü daha iyi kullanır.', 'Two strikers make better use of our scorers.'], defense: ['Üç stoperli yapı savunma derinliğimizi değerlendirir.', 'A back three suits our defensive depth.'], balanced: ['Bu diziliş kadromuzun dengesine en uygun olanı.', 'This shape best fits the balance of our squad.'] };
  const apply = () => { const r = mut((x: G.Save) => TX.applyFormation(x, pv)); notify(r.ok ? L(`Diziliş uygulandı: ${pv}`, `Formation applied: ${pv}`) : L('Bu diziliş henüz açık değil.', 'This formation is locked.')); };
  const F = <div className="fgrid">{FORMATIONS.map((f) => { const lock = !TX.isUnlocked(s, f.id), act = f.id === s.formationId; return (
    <button key={f.id} className={`fcard${pv === f.id ? ' sel' : ''}${act ? ' act' : ''}${lock ? ' lock' : ''}`} disabled={lock} onClick={() => setPv(f.id)}>
      <FormationMini id={f.id} w={50} active={act} /><b>{f.id}</b>{act ? <span className="fact"><Icon name="check" size={11} /> {L('Aktif', 'Active')}</span> : lock ? <span className="flk"><Icon name="lock" size={11} /> {L('Sv', 'Lv')} {f.unlockLevel}</span> : <span className="fsp" />}
    </button>); })}</div>;
  const Pitch = <div className="tpit"><div className="row2" style={{ marginBottom: 6 }}><b className="sp">{preview.formationId}{dirty ? <small className="mut"> · {L('önizleme', 'preview')}</small> : ''}</b><span className="sm mut">{L('Önizleme: oyuncular yeni yerlerine geçer', 'Players move to their new spots')}</span></div>
    <PitchLineup s={preview} selected={null} onTap={() => undefined} />
    <div className="sm mut" style={{ marginTop: 6 }}>{xi.some((p, i) => wrongPos(p, getFormation(pv).slots[i].pos)) ? L('Sarı, turuncu ve kırmızı mevki etiketli oyuncular kendi mevkisi dışında oynar; kartta etkin GEN görünür.', 'Yellow, orange and red position tags mark players out of position; cards show their effective rating.') : L('Tüm oyuncular uygun mevkide.', 'All players are in position.')}</div></div>;
  const Right = <div className="tright">
    {sug && <div className="card tsug"><div className="kick"><Icon name="profile" size={13} /> {L('TEKNİK DİREKTÖR ÖNERİSİ', 'COACH SUGGESTION')}</div><div className="row" style={{ gap: 10, alignItems: 'center' }}><FormationMini id={sug.id} w={34} /><div className="sp"><b>{L('ÖNERİLEN DİZİLİŞ', 'SUGGESTED')}: {sug.id}</b><div className="sm mut">{L(...reasons[sug.reason])}</div></div></div>
      <button className="btn sm sec" disabled={pv === sug.id} onClick={() => setPv(sug.id)}>{L('Önizle', 'Preview')}</button></div>}
    <div className="card"><TacticsPanel tactics={s.tactics} onChange={(patch) => mut((x: G.Save) => { x.tactics = { ...x.tactics, ...patch }; Guide.mark(x, 'tactics'); })} /><p className="sm mut">{t('tactic.fx.hint')}</p></div>
    <div className="card"><h3>{t('tactic.roles')}</h3>{xi.map((p) => <div className="row" key={p.id} style={{ marginBottom: 6 }}><span className="sm sp">{p.name} ({t(`pos.${p.position}`)})</span>
      <Select style={{ width: 150 }} value={s.roles[p.id] || 'none'} onChange={(e) => mut((x: G.Save) => { x.roles[p.id] = e.target.value as any; })}>{ROLES.map((r) => <option key={r.id} value={r.id}>{t(`role.${r.id}`)}</option>)}</Select></div>)}</div></div>;
  const Bar2 = <div className="tapply"><button className="btn sec sm" disabled={!dirty} onClick={() => setPv(s.formationId)}>{L('İptal', 'Cancel')}</button><button className="btn sm" disabled={!dirty} onClick={apply}><Icon name="check" size={14} /> {L('Dizilişi Uygula', 'Apply Formation')}</button></div>;
  return (
    <Page title={t('tactic.title')} back>
      <div ref={wref} className="span2">{wide ? <div className="tgrid"><div className="tleft"><div className="kick2">{L('Diziliş', 'Formation')}</div>{F}</div><div className="tmid">{Pitch}</div><div className="tcol">{Right}</div></div>
        : <><div className="seg" style={{ marginBottom: 8 }}>{(['form', 'pitch', 'tact'] as const).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{k === 'form' ? L('Dizilişler', 'Formations') : k === 'pitch' ? L('Saha', 'Pitch') : L('Taktik', 'Tactics')}</button>)}</div>
          {tab === 'form' && F}{tab === 'pitch' && Pitch}{tab === 'tact' && Right}</>}</div>
      <div className="tdock span2">{Bar2}</div>
    </Page>
  );
}

// ---- Lig ----
export function League() {
  const s = useSave(); const rows = G.standings(s); const lg = G.leagueOf(s.leagueId);
  const top = [...s.players].sort((a, b) => b.stats.goals - a.stats.goals)[0];
  const [comp, setComp] = useState<'league' | CupKind>('league'); const [tab, setTab] = useState<'table' | 'fx'>('table'); useSubPage('league', comp === 'league' ? tab : 'cup'); const [fr, setFr] = useState(Math.min(s.round, G.totalRounds(s)));
  const when = (r: number) => s.seasonStarted === true && s.nextMatchAt ? new Date(s.nextMatchAt + (r - s.round) * G.MATCH_INTERVAL_MS).toLocaleString(getLang(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const fxs = s.fixtures.filter((x) => x.round === fr);
  return (
    <Page title={leagueName(lg, getLang())} nav>
      <div className="st-bar"><CompPicker comp={comp} setComp={setComp} />
      {comp === 'league' && <div className="seg"><button className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>{t('league.tabTable')}</button><button className={tab === 'fx' ? 'on' : ''} onClick={() => setTab('fx')}>{t('league.tabFixtures')}</button></div>}</div>
      {comp !== 'league' ? <CupStandings kind={comp} /> : <>
      {tab === 'fx' && <div className="card span2"><div className="row2"><button className="btn sec sm" disabled={fr <= 1} onClick={() => setFr(fr - 1)}>‹</button><b className="sp center">{t('season.day', { n: fr })}{fr === s.round ? ' · ' + t('league.current') : ''}</b><button className="btn sec sm" disabled={fr >= G.totalRounds(s)} onClick={() => setFr(fr + 1)}>›</button></div>
        {when(fr) && !fxs.every((x) => x.played) && <p className="sm mut center">{when(fr)}</p>}
        {fxs.map((x) => { const h = G.clubDef(s, x.home), a = G.clubDef(s, x.away), mine = x.home === G.MY_ID || x.away === G.MY_ID; return <div key={x.id} className="row" style={{ padding: '8px 4px', gap: 8, background: mine ? '#f3c14b18' : undefined, borderRadius: 10 }}><span className="sp" style={{ textAlign: 'end' }}>{h.short}</span><Emblem club={h} size={22} /><b style={{ minWidth: 54, textAlign: 'center' }}>{x.played ? `${x.hg} - ${x.ag}` : 'vs'}</b><Emblem club={a} size={22} /><span className="sp">{a.short}</span></div>; })}</div>}
      {tab === 'table' && <div className="st-g">
      <div className="card lt-card"><h3>{t('league.title')} · {t('league.season')} {s.season}</h3>
        <div className="lt-scroll"><table className="lt lt-f"><thead><tr><th>#</th><th className="l">{t('league.club')}</th><th>O</th><th>G</th><th>B</th><th>M</th><th>AG</th><th>YG</th><th>AV</th><th>P</th><th>{t('league.form')}</th></tr></thead>
          <tbody>{rows.map((r, i) => { const c = G.clubDef(s, r.id); const up = lg.upSpots && i < lg.upSpots, dn = lg.downSpots && i >= rows.length - lg.downSpots; const pw = r.id === G.MY_ID ? G.setupPower(G.mySetup(s)).effective : Math.round(c.baseOvr);
            return <tr key={r.id} className={`${r.id === G.MY_ID ? 'me' : ''} ${up ? 'up' : ''} ${dn ? 'dn' : ''} ${up && i === lg.upSpots - 1 ? 'upend' : ''} ${dn && i === rows.length - lg.downSpots ? 'dnstart' : ''}`}><td>{i + 1}</td><td className="l"><div className="row"><Emblem club={c} size={22} /><span className="sm">{c.short}</span></div></td><td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td><td>{r.gf}</td><td>{r.ga}</td><td>{r.gd}</td><td><b>{r.points}</b></td>
              <td><FormBadges res={r.form as any} /></td></tr>; })}</tbody></table></div>
        <p className="sm mut">{t('league.promotionNote', { n: lg.upSpots, m: lg.downSpots })}</p>{(lg.upSpots > 0 || lg.downSpots > 0) && <div className="lt-leg">{lg.upSpots > 0 && <span className="lg-up"><i />{getLang() === 'tr' ? `İlk ${lg.upSpots}: Üst lige yükselir` : `Top ${lg.upSpots}: promoted`}</span>}{lg.downSpots > 0 && <span className="lg-dn"><i />{getLang() === 'tr' ? `Son ${lg.downSpots}: Düşme hattı` : `Bottom ${lg.downSpots}: relegation zone`}</span>}</div>}</div>
      <div className="st-r">{top && <div className="card"><h3>{t('league.topScorer')} ({t('league.myClub')})</h3><div className="row"><PlayerCard p={top} variant="mini" /><b>{top.name}</b><span className="sp" /><span className="big gold">{top.stats.goals}</span></div></div>}
      <div className="card"><h3>{t('league.fixtures')}</h3>{s.fixtures.filter((f) => f.round >= s.round && f.round < s.round + 2 && (f.home === G.MY_ID || f.away === G.MY_ID)).map((f) => <div key={f.id} className="row sm"><span>{t('league.round')} {f.round}</span><span className="sp" /><span>{G.clubDef(s, f.home).short} - {G.clubDef(s, f.away).short}</span></div>)}</div>
      <PrizeTable kind="league" /></div></div>}
    </>}
    </Page>
  );
}


// ---- Transfer ----
type TTab = 'market' | 'mine' | 'watch' | 'offers' | 'loans';
interface Flt { minOvr: number; maxAge: number; minPot: number; minStars: number; maxPrice: number; country: string; type: 'all' | 'sale' | 'loan' }
const FLT0: Flt = { minOvr: 0, maxAge: 99, minPot: 0, minStars: 0, maxPrice: 1e12, country: '', type: 'all' };
function TransferRow({ p, s, mode, onOpen, onBuy, onLoan, onSell }: { p: Player; s: G.Save; mode: TTab; onOpen: () => void; onBuy?: () => void; onLoan?: () => void; onSell?: () => void }) {
  const own0 = (p as any)._seller !== undefined ? (p as any)._seller : WM.ownerOf(s, p.id); const gk = mode === 'mine' ? 'sell' : own0 === null ? 'free' : 'buy'; const gt = TW.gate(s, gk as TW.GateKind, p.id); const closed = !gt.ok; const why = getLang() === 'tr' ? 'Transfer dönemi kapalı: bu işlem şimdi yapılamaz.' : 'Transfer window is closed: this action is unavailable now.';
  const mut = useStore((x) => x.mutate), watched = (s.watchlist || []).includes(p.id), loanL = G.isLoanListing(p);
  const price = mode === 'mine' ? G.salePrice(s, p) : p.marketValue;
  return (
    <div className="trow" onClick={onOpen}>
      <PlayerCard p={p} variant="medium" warnPos={false} hideStatus={mode !== 'mine'} />
      <div className="mid">
        <div className="nm"><Flag cc={p.nationality} /><span>{p.name}</span></div>
        <Stars n={p.stars} />
        <div className="meta"><span className="mi">{t('player.age')} {p.age}</span><span className="mut">|</span><span className="mi">{t('player.potential')} {p.potential}</span></div>
        <div className="skrow">{p.skills.slice(0, 3).map((k) => <SkillBadge key={k.id} id={k.id} tier={k.tier} size={24} />)}{!p.skills.length && <span className="sm mut">{t(cardClass(p.ovr, p.gender).nameKey)}</span>}</div>
      </div>
      <div className="rt" onClick={(e) => e.stopPropagation()}>
        <button className={`heart ${watched ? 'on' : ''}`} onClick={() => mut((x: G.Save) => G.toggleWatch(x, p.id))} aria-label="watch"><Icon name={watched ? 'heartFill' : 'heart'} size={22} /></button>
        <div className="price">{money(price)} Altın</div>
        {mode === 'mine' ? <button className="btn danger sm" disabled={closed} title={why} onClick={onSell}>{closed && <Icon name="lock" size={13} />} {t('transfer.sell')}</button>
          : loanL ? <div className="col" style={{ gap: 4, alignItems: 'flex-end' }}><button className="btn green sm" disabled={closed} title={why} onClick={onLoan}>{closed && <Icon name="lock" size={13} />} {t('transfer.loan')}</button><span className="sm mut">{LOAN_MATCHES['5']} {t('common.matches')} · {fmt(loanFee(p.marketValue, 5))}</span></div>
            : closed ? <button className="btn sm" onClick={onOpen}>{getLang() === 'tr' ? 'Ön Anlaşma Yap' : 'Verbal Deal'}</button> : <button className="btn green sm" onClick={onBuy}><Icon name="cart" size={14} /> {getLang() === 'tr' ? 'Satın Al' : t('common.buy')}</button>}
</div>
      {closed && (mode === 'mine' || loanL) && <span className="sm mut tr-why" role="status">{why}</span>}
    </div>
  );
}
export function Transfer() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), celebrate = useStore((x) => x.celebrate);
  const [tab, setTab] = useState<TTab>('market'), [pos, setPos] = useState('ALL'), [det, setDet] = useState<{ p: Player; ctx: 'market' | 'squad' } | null>(null); useSubPage('transfer', tab);
  const [q, setQ] = useState(''), [sort, setSort] = useState('ovr'), [flt, setFlt] = useState<Flt>(FLT0), [showF, setShowF] = useState(false), [confirm, setConfirm] = useState<{ p: Player; kind: 'buy' | 'loan' | 'sell'; term?: LoanTerm } | null>(null), [limit, setLimit] = useState(30);
  const watch = s.watchlist || [];
  const base = tab === 'mine' ? s.players : tab === 'watch' ? Watch.rows(s).map((r) => r.p).filter(Boolean) as Player[] : tab === 'loans' ? s.players.filter((p) => (p as any)._loanLeft != null) : s.market;
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const f = base.filter((p) => (pos === 'ALL' || posGroup(p.position) === pos) && (!ql || p.name.toLowerCase().includes(ql)) && p.ovr >= flt.minOvr && p.age <= flt.maxAge && p.potential >= flt.minPot && p.stars >= flt.minStars && p.marketValue <= flt.maxPrice
      && (!flt.country || p.nationality === flt.country) && (flt.type === 'all' || (flt.type === 'loan') === G.isLoanListing(p)));
    const key: Record<string, (p: Player) => number> = { ovr: (p) => -p.ovr, age: (p) => p.age, pot: (p) => -p.potential, stars: (p) => -p.stars, price: (p) => p.marketValue };
    return [...f].sort((a, b) => key[sort](a) - key[sort](b));
  }, [base, pos, q, flt, sort]);
  const countries = useMemo(() => [...new Set(s.market.concat(s.players).map((p) => p.nationality))].sort(), [s.market.length]);
  const doBuy = (p: Player) => { const r = mut((x: G.Save) => G.buy(x, p.id)); setConfirm(null); setDet(null); if (r.ok) celebrate({ kind: p.ovr >= 90 ? 'legend' : 'buy', title: p.ovr >= 90 ? 'fx.legend' : 'fx.buy', player: p }); else notify(t(r.err || 'common.error')); };
  const doLoan = (p: Player, term: LoanTerm) => { const r = mut((x: G.Save) => G.loanIn(x, p.id, term)); setConfirm(null); setDet(null); if (r.ok) celebrate({ kind: 'transfer', title: 'fx.transfer', player: p }); else notify(t(r.err || 'common.error')); };
  const doSell = (p: Player) => { const r = mut((x: G.Save) => G.sell(x, p.id)); setConfirm(null); setDet(null); if (r.ok) celebrate({ kind: 'sell', title: 'fx.sell', sub: `+${money(r.net)}` }); else notify(t(r.err || 'common.error')); };
  const tabs: [TTab, string, number?][] = [['market', 'transfer.market'], ['mine', 'transfer.mySquad'], ['offers', 'transfer.offers', s.offers?.length], ['watch', 'transfer.watchlist', watch.length]];
  const nFlt = (['minOvr', 'maxAge', 'minPot', 'minStars', 'maxPrice', 'country', 'type'] as const).filter((k) => (flt as any)[k] !== (FLT0 as any)[k]).length;
  const go = useStore((x) => x.go); const trL = getLang() === 'tr';
  const POSL: Record<string, [string, string]> = { ALL: ['Tümü', 'All'], GK: ['KL', 'Kaleci'], DEF: ['DEF', 'Defans'], MID: ['OS', 'Orta saha'], ATT: ['FV', 'Forvet'] };
  const inList = tab === 'market' || tab === 'mine' || tab === 'loans' || tab === 'watch';
  return (
    <Page title={t('transfer.title')} sub={t('transfer.subtitle')} nav>
      <TransferStatusCard scope="career" />
      <div className="tp-tabs" role="tablist">{tabs.map(([id, k, n]) => <button key={id} role="tab" aria-selected={tab === id || (id === 'mine' && tab === 'loans')} className={tab === id || (id === 'mine' && tab === 'loans') ? 'on' : ''} onClick={() => { setTab(id); setLimit(30); }}>{t(k)}{n ? <i className="tp-n">{n > 99 ? '99+' : n}</i> : null}</button>)}</div>
      {tab === 'market' && <div className="tp-sub"><button className={flt.type === 'all' ? 'on' : ''} onClick={() => setFlt({ ...flt, type: 'all' })}>{t('team.all')}</button><button className={flt.type === 'sale' ? 'on' : ''} onClick={() => setFlt({ ...flt, type: 'sale' })}>{t('transfer.forSale')}</button><button className={flt.type === 'loan' ? 'on' : ''} onClick={() => setFlt({ ...flt, type: 'loan' })}>{t('transfer.forLoan')}</button><span className="tp-sp" /><button onClick={() => go('worldMarket')}>{trL ? 'Kulüp kadroları' : 'Club squads'} ›</button><button onClick={() => go('loans')}>{trL ? 'Kiralama pazarı' : 'Loan market'} ›</button><button onClick={() => go('scout')}>{trL ? 'Gözlemci' : 'Scout'} ›</button></div>}
      {(tab === 'mine' || tab === 'loans') && <div className="tp-sub"><button className={tab === 'mine' ? 'on' : ''} onClick={() => { setTab('mine'); setLimit(30); }}>{trL ? 'Tüm kadro' : 'Whole squad'}</button><button className={tab === 'loans' ? 'on' : ''} onClick={() => { setTab('loans'); setLimit(30); }}>{trL ? 'Kiralık oyuncular' : 'Loaned players'}</button></div>}
      {tab === 'watch' && <div className="tp-sub"><span className="mut sm">{trL ? 'Karşılaştırma takip listesinden açılır.' : 'Compare opens from the watchlist.'}</span><span className="tp-sp" /><button onClick={() => go('watchlist')}>{trL ? 'Takip ve karşılaştırma' : 'Watch & compare'} ›</button></div>}
      {inList && <div className="tp-ctl">
        <div className="tp-pos" role="group" aria-label={trL ? 'Mevki' : 'Position'}>{['ALL', 'GK', 'DEF', 'MID', 'ATT'].map((g) => <button key={g} className={pos === g ? 'on' : ''} onClick={() => setPos(g)}><span className="lbl-s">{POSL[g][0]}</span><span className="lbl-l">{g === 'ALL' ? POSL[g][0] : POSL[g][1]}</span></button>)}</div>
        <button className={`tp-fb${nFlt ? ' act' : ''}`} onClick={() => setShowF(true)} aria-label={trL ? 'Filtre' : 'Filter'}><Icon name="filter" size={18} />{nFlt > 0 && <i>{nFlt}</i>}</button>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} className="tp-sort" aria-label={trL ? 'Sırala' : 'Sort'}>{[['ovr', 'player.ovr'], ['age', 'player.age'], ['pot', 'player.potential'], ['stars', 'filter.stars'], ['price', 'transfer.price']].map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}</Select>
        <label className="tp-search"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('transfer.searchPlayer')} aria-label={t('transfer.searchPlayer')} /></label>
      </div>}
      {tab !== 'offers' && <>
        {tab === 'market' && <p className="sm mut tp-note">{t('transfer.category', { cat: t(s.club.gender === 'M' ? 'club.male' : 'club.female') })}</p>}
        {list.length === 0 && <div className="card center mut tp-empty">{nFlt || q || pos !== 'ALL' ? <>{t('transfer.noResults')}<br /><button className="btn sec sm" style={{ marginTop: 8 }} onClick={() => { setFlt(FLT0); setQ(''); setPos('ALL'); }}>{trL ? 'Filtreleri temizle' : 'Clear filters'}</button></> : (tab === 'watch' ? (trL ? 'Takip listen boş. Kalp simgesiyle oyuncu ekle.' : 'Your watchlist is empty. Tap the heart to add players.') : tab === 'loans' ? (trL ? 'Kiralık oyuncun yok.' : 'No loaned players.') : t('transfer.noResults'))}</div>}
        <div className="tgrid">{list.slice(0, limit).map((p) => <TransferRow key={p.id} p={p} s={s} mode={tab} onOpen={() => setDet({ p, ctx: tab === 'mine' || tab === 'loans' || s.players.some((x) => x.id === p.id) ? 'squad' : 'market' })}
          onBuy={() => setConfirm({ p, kind: 'buy' })} onLoan={() => setConfirm({ p, kind: 'loan', term: 5 })} onSell={() => setConfirm({ p, kind: 'sell' })} />)}</div>
        {list.length > 0 && <div className="tp-foot"><span className="mut sm">{trL ? 'Toplam' : 'Total'} <b>{list.length}</b> {trL ? 'oyuncu' : 'players'}</span>{list.length > limit && <button className="btn sec sm" onClick={() => setLimit(limit + 30)}>{t('common.more')}</button>}</div>}
      </>}
      {tab === 'offers' && <div className="card span2"><CareerOffers empty={t('transfer.noOffers')} lock={TW.gate(s, 'offer').ok ? undefined : trL ? 'Transfer dönemi kapalı: teklif şimdi kabul edilemez.' : 'Transfer window is closed.'} /></div>}
      {showF && <Modal onClose={() => setShowF(false)}><h3 className="gold">{t('transfer.filter')}</h3>
        {([['minOvr', 'player.ovr', 0, 99], ['maxAge', 'player.age', 16, 45], ['minPot', 'player.potential', 0, 99], ['minStars', 'filter.stars', 0, 7]] as const).map(([k, l, lo, hi]) => <div key={k}><label>{t(l)}: {(flt as any)[k] === 99 && k === 'maxAge' ? '—' : (flt as any)[k]}</label><input type="range" min={lo} max={hi} value={(flt as any)[k] > hi ? hi : (flt as any)[k]} onChange={(e) => setFlt({ ...flt, [k]: +e.target.value })} /></div>)}
        <label>{t('transfer.maxPrice')}: {flt.maxPrice >= 1e12 ? '—' : money(flt.maxPrice)}</label><Select value={String(flt.maxPrice)} onChange={(e) => setFlt({ ...flt, maxPrice: +e.target.value })}>{[1e12, 5e6, 1e6, 250000, 50000, 10000].map((v) => <option key={v} value={v}>{v >= 1e12 ? '—' : money(v)}</option>)}</Select>
        <label>{t('filter.country')}</label><Select value={flt.country} onChange={(e) => setFlt({ ...flt, country: e.target.value })}><option value="">—</option>{countries.map((c) => <option key={c} value={c}>{flag(c)} {countryName(c, getLang())}</option>)}</Select>
        <div className="seg" style={{ marginTop: 10 }}>{(['all', 'sale', 'loan'] as const).map((k) => <button key={k} className={flt.type === k ? 'on' : ''} onClick={() => setFlt({ ...flt, type: k })}>{t(k === 'all' ? 'team.all' : k === 'sale' ? 'transfer.forSale' : 'transfer.forLoan')}</button>)}</div>
        <div className="grid2" style={{ marginTop: 12 }}><button className="btn sec" onClick={() => setFlt(FLT0)}>{t('common.reset')}</button><button className="btn" onClick={() => setShowF(false)}>{t('common.ok')}</button></div></Modal>}
      {confirm && <Modal onClose={() => setConfirm(null)}><h3 className="gold center">{t(confirm.kind === 'buy' ? 'transfer.confirmBuy' : confirm.kind === 'loan' ? 'transfer.confirmLoan' : 'transfer.confirmSell')}</h3>
        <div className="row" style={{ justifyContent: 'center' }}><PlayerCard p={confirm.p} variant="medium" /><div><b>{confirm.p.name}</b><div className="price"><Icon name="coin" size={16} />{money(confirm.kind === 'sell' ? G.salePrice(s, confirm.p) : confirm.kind === 'loan' ? loanFee(confirm.p.marketValue, confirm.term as LoanTerm) : confirm.p.marketValue)}</div>
          <div className="sm mut">{t('finance.balance')}: {money(s.money)} Altın</div>{confirm.kind === 'sell' && <div className="sm mut">{t('transfer.tax')}: {money(transferTax(G.salePrice(s, confirm.p)))}</div>}</div></div>
        {confirm.kind === 'loan' && <><label>{t('transfer.loanTerm')}</label><div className="seg">{([1, 3, 5, 10, 'halfSeason'] as LoanTerm[]).map((term) => <button key={String(term)} className={confirm.term === term ? 'on' : ''} onClick={() => setConfirm({ ...confirm, term })}>{LOAN_MATCHES[String(term)]} {t('common.matches')}<br />{fmt(loanFee(confirm.p.marketValue, term))}</button>)}</div></>}
        {confirm.kind !== 'sell' && s.money < (confirm.kind === 'buy' ? confirm.p.marketValue : loanFee(confirm.p.marketValue, confirm.term as LoanTerm)) && <p style={{ color: 'var(--red)' }} className="center"><Icon name="warn" size={14} /> {t('transfer.noMoney')} ({t('transfer.missing')}: {money((confirm.kind === 'buy' ? confirm.p.marketValue : loanFee(confirm.p.marketValue, confirm.term as LoanTerm)) - s.money)})</p>}
        <div className="grid2" style={{ marginTop: 12 }}><button className="btn sec" onClick={() => setConfirm(null)}>{t('common.cancel')}</button>
          <button className={`btn ${confirm.kind === 'sell' ? 'danger' : 'green'}`} onClick={() => (confirm.kind === 'buy' ? doBuy(confirm.p) : confirm.kind === 'loan' ? doLoan(confirm.p, confirm.term as LoanTerm) : doSell(confirm.p))}>{t('common.confirm')}</button></div></Modal>}
      {det && <PlayerDetail p={det.p} ctx={det.ctx} onClose={() => setDet(null)} extra={det.ctx === 'market' ? <div className="grid2" style={{ marginTop: 8 }}><button className="btn green" onClick={() => setConfirm({ p: det.p, kind: 'buy' })}><Icon name="cart" size={16} /> {t('common.buy')} · {money(det.p.marketValue)}</button><button className="btn sec" onClick={() => setConfirm({ p: det.p, kind: 'loan', term: 5 })}>{t('transfer.loan')}</button></div> : undefined} />}
    </Page>
  );
}

// ---- Antrenman ----
export function Training() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), celebrate = useStore((x) => x.celebrate), params = useStore((x) => x.params);
  const [pid, setPid] = useState(params?.pid || s.players[0]?.id || '');
  const p = s.players.find((x) => x.id === pid) || s.players[0];
  const run = (id: TrainingId) => {
    const beforeCls = cardClass(p.ovr, p.gender).index, beforeOvr = p.ovr;
    const r = mut((x: G.Save) => G.trainPlayer(x, pid, id));
    if (!r.ok) return notify(t(r.err || 'common.error'));
    const np = (useStore.getState().save as G.Save).players.find((x) => x.id === pid);
    if (np && cardClass(np.ovr, np.gender).index > beforeCls) celebrate({ kind: 'upgrade', title: 'fx.upgrade', player: np });
    else if (np && np.ovr > beforeOvr) celebrate({ kind: 'ovrUp', title: 'fx.ovrUp', sub: `${beforeOvr} → ${np.ovr}` });
    else notify(`${t('training.done')}${r.gained?.length ? ' · +1 ' + t(`attr.${r.gained[0]}`) : ''}${r.injured ? ' !' : ''}`);
  };
  return (
    <Page title={t('training.title')} back>
      <div className="card"><label>{t('training.pickPlayer')}</label><PlayerPicker players={s.players} value={p.id} onChange={setPid} />
        <div className="row" style={{ marginTop: 10 }}><PlayerCard p={p} variant="medium" /><div className="sp sm"><div>{t('player.fitness')}</div><Bar v={p.fitness} kind={p.fitness < 40 ? 'r' : 'g'} /><div className="mut" style={{ marginTop: 4 }}>{t('player.potential')}: {p.potential} · {t('player.level')} {p.level} · {t('player.devPoints')} {p.devPoints}</div>{p.fitness < 35 && <div style={{ color: 'var(--red)' }}><Icon name="warn" size={13} /> {t('training.overtrain')}</div>}</div></div></div>
      <div className="card"><h3>{t('training.squad')}</h3><p className="sm mut">{t('training.squadInfo')}</p>
        <div className="col">{TRAININGS.filter((tr) => !tr.team && tr.id !== 'gkReflex').map((tr) => { const n = G.squadTrainTargets(s, tr.id).length, cost = G.squadTrainCost(s, tr.id), unit = G.squadUnitCost(s, tr.id), disc = Math.round(G.bulkDiscount(n) * 100); return <button key={tr.id} className="trow2" disabled={!n || s.money < cost} onClick={() => { const r = mut((x: G.Save) => G.trainSquad(x, tr.id)); notify(r.ok ? t('training.squadDone', { n: r.n || 0, paid: (r.paid || 0).toLocaleString(), inj: r.injured || 0 }) : t(r.err || 'common.error')); }}><div className="sp"><b>{t(`training.${tr.id === 'recovery' ? 'recoveryName' : tr.id}`)}</b><small>{n} × {unit.toLocaleString()}{disc ? ` (−%${disc} ${t('training.bulk') === 'training.bulk' ? 'toplu indirim' : t('training.bulk')})` : ''}</small></div><b className="gold">{cost.toLocaleString()}</b></button>; })}</div></div>
      <div className="card"><h3>{t('training.boost')}</h3>{Object.entries(s.boosts).filter(([, v]) => v > 0).map(([k, v]) => <Tag key={k} c="g">{t(`boost.${k}`)} · {v}</Tag>)}<p className="sm mut">{t('boost.noStack')}</p></div>
      <div className="grid2">{TRAININGS.filter((tr) => (p.position === 'GK' ? true : tr.id !== 'gkReflex')).map((tr) => <div className="card" key={tr.id} style={{ margin: 0 }}><div className="bold sm">{t(`training.${tr.id === 'recovery' ? 'recoveryName' : tr.id}`)}</div><div className="sm mut">{t('training.cost')}: {tr.cost} · −{tr.fitnessCost}%</div>{tr.team ? <Tag>{t('training.team')}</Tag> : tr.temp ? <Tag c="y">{t('training.temp')}</Tag> : <Tag>{t('training.permanent')}</Tag>}<button className="btn sm full" style={{ marginTop: 6 }} disabled={s.money < tr.cost} onClick={() => run(tr.id)}>{t('training.start')}</button></div>)}</div>
    </Page>
  );
}

function TodayList({ all = true }: { all?: boolean }) {
  const s = useSave(), go = useStore((x) => x.go), e = C.ensureEco(s); C.ensureSales(s);
  const nh = C.nextHome(s), fc = nh ? C.ticketForecast(s, nh) : null, lv = satLevel(e.sat), hurt = s.players.filter((p) => p.injury || p.suspension > 0).length;
  const row = (icon: string, title: string, sub: string, val: React.ReactNode, to: string, col?: string) => <button key={to + title} className="trow2" onClick={() => go(to)}><Icon name={icon} size={20} style={col ? { color: col } : undefined} /><div className="sp"><b>{title}</b><small>{sub}</small></div><span style={col ? { color: col } : undefined}>{val}</span><Icon name="chev" size={16} /></button>;
  const rows = [
    row('crowd', t('fans.title'), `${e.fans.toLocaleString()} ${t('home.fansUnit')}`, `%${Math.round(e.sat)}`, 'fans', SAT_COLORS[lv]),
    row('ticket', t('home.tickets'), t('home.occSub'), fc ? `%${Math.round(fc.occ * 100)}` : '-', 'tickets'),
    row('heartFill', t('home.squadStatus'), hurt ? t('assistant.injured', { n: hurt }) : t('home.noInjury'), hurt ? hurt : '✓', 'team', hurt ? '#ff7a3d' : '#34d27a'),
    row('badge', t('menu.rep'), t(`rep.${repClass(e.rep)}`), Math.round(e.rep), 'reputation'),
    row('handshake', t('home.sponsors'), t('home.sponsorSub'), e.sponsors.active.filter((a) => a.seasonsLeft > 0).length, 'sponsors'),
    row('skx', 'SkorX', t('home.skxSub'), `${C.skxLeft(s)}/${clubCfg().skorx.daily}`, 'skorx', '#ffcb2f'),
  ];
  /* V3.4 A1.6: öncelikli satırlar — kritik durumlar (sakat/cezalı, sözleşme bitişi) önce; hepsi gerçek kayıtlardan */
  const exp = s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft <= 1).length; const procN = V34.activeCount(s); const sc = V34.v34(s).scout; const gl = Gl.view(s).filter((g) => g.done && !g.claimed).length; const offN = s.offers?.length || 0; const pr = G.myFixture(s) ? V34.prepList(s) : null; const trl = getLang() === 'tr';
  const crit = [hurt ? row('heartFill', t('home.squadStatus'), t('assistant.injured', { n: hurt }), hurt, 'team', '#ff7a3d') : null, exp ? row('handshake', trl ? 'Sözleşmeler' : 'Contracts', trl ? `${exp} sözleşme bitiyor` : `${exp} expiring`, exp, 'contracts', '#ffb13d') : null];
  const pri = [pr ? row('ball', trl ? 'Maç hazırlığı' : 'Match prep', `${pr.done}/${pr.applicable}`, `%${pr.pct}`, 'prematch', pr.pct >= 80 ? '#34d27a' : '#ffd166') : null, procN ? row('clock', trl ? 'İşlemler' : 'Processes', trl ? 'süren işlemler' : 'timed jobs', procN, 'processes') : null, offN ? row('swap', trl ? 'Transfer' : 'Transfer', trl ? 'teklif' : 'offers', offN, 'transfer') : null, gl ? row('badge', trl ? 'Görevler' : 'Tasks', trl ? 'ödül hazır' : 'reward ready', gl, 'goals', '#ffcb2f') : null, sc ? row('search', trl ? 'Gözlemci' : 'Scout', sc.state === 'done' ? (trl ? 'rapor hazır' : 'report ready') : (trl ? 'araştırıyor' : 'searching'), sc.state === 'done' ? sc.found.length : '…', 'scout') : null];
  const merged = [...crit, ...pri, ...rows].filter(Boolean).filter((r: any, i, a) => a.findIndex((q: any) => q.key === r.key) === i) as React.ReactElement[];
  return <div className="tl">{all ? merged.slice(0, 6) : merged.slice(0, 4)}</div>;
}

/** V3.2/9: ana sayfa sağ alt paneli — sekmeler: Bugün · Maçlar · Görevler · Haberler · Asistan. Hepsi gerçek veriden; uzun sütun yok. */
function PosWarnNote({ s }: { s: G.Save }) {
  const f = getFormation(s.formationId), tr = getLang() === 'tr'; const byId = new Map(s.players.map((p) => [p.id, p]));
  const bad = f.slots.map((sl, i) => { const p = byId.get(s.lineupIds[i]); return p && wrongPos(p, sl.pos) ? { p, pos: sl.pos } : null; }).filter(Boolean) as { p: any; pos: any }[];
  if (!bad.length) return null;
  return <div className="sm" style={{ margin: '2px 2px 8px', padding: '8px 10px', borderRadius: 10, background: '#f0b32314', border: '1px solid #f0b32355' }}>
    <b style={{ color: '#f0b323', display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="warn" size={14} />{tr ? 'Mevki dışında oynayan futbolcular' : 'Players out of position'}</b>
    {bad.map(({ p, pos }) => <div key={p.id} className="mut" style={{ marginTop: 3 }}><i className={`fit-t ft-${fitBand(p, pos)}`}>{BAND_TXT[fitBand(p, pos)][tr ? 0 : 1]}</i> {p.name}: {posWarnText(p, pos)}</div>)}
  </div>;
}
function HomePanels() {
  const s = useSave(), go = useStore((x) => x.go), mut = useStore((x) => x.mutate); const tr = getLang() === 'tr';
  const [tab, setTab] = useState<'today' | 'table' | 'matches' | 'tasks' | 'news' | 'asst'>('table'); useSubPage('home', tab); const [more, setMore] = useState(false);
  const e = C.ensureEco(s); const hist = (s.history || []).slice(0, more ? 8 : 3);
  const done = MISSIONS.filter((m) => m.f(s) >= m.goal), claimable = MISSIONS.filter((m) => m.f(s) >= m.goal && !s.claimed.includes(m.id));
  const asst = assistantMsgs(s);
  const ordered = [...MISSIONS].sort((a, b) => (Number(s.claimed.includes(a.id)) - Number(s.claimed.includes(b.id))) || (Number(b.f(s) >= b.goal) - Number(a.f(s) >= a.goal)) || (b.f(s) / b.goal - a.f(s) / a.goal));
  const myFx = s.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID); const leftW = myFx.filter((f) => !f.played).length; const rows = G.standings(s); const myRank = rows.findIndex((r) => r.id === G.MY_ID) + 1; const tabs: [typeof tab, string, string?][] = [['table', tr ? 'Lig' : 'League', myRank ? `${myRank}.` : undefined], ['today', tr ? 'Bugün' : 'Today'], ['matches', tr ? 'Maçlar' : 'Matches'], ['tasks', tr ? 'Görevler' : 'Tasks', `${done.length}/${MISSIONS.length}`], ['news', tr ? 'Haberler' : 'News'], ['asst', tr ? 'Asistan' : 'Assistant', asst.length ? String(asst.length) : undefined]];
  return <div className="hpan card">
    <div className="hpan-t" role="tablist">{tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setMore(false); }}>{l}{n ? <i>{n}</i> : null}{k === 'tasks' && claimable.length > 0 ? <b className="hpan-dot" aria-label="claim" /> : null}</button>)}</div>
    <div className="hpan-b">
      {tab === 'today' && <><div className="hpan-h"><b>{tr ? 'Kulübünde bugün' : 'Your club today'}</b><button className="lnk" onClick={() => setMore(!more)}>{more ? (tr ? 'Daha az' : 'Less') : (tr ? 'Tümünü gör' : 'See all')} ›</button></div><TodayList all={more} /></>}
      {tab === 'table' && <><div className="hpan-h"><b>{G.leagueOf(s.leagueId) ? leagueName(G.leagueOf(s.leagueId), getLang()) : (tr ? 'Lig sıralaması' : 'League table')}</b><button className="lnk" onClick={() => go('league')}>{tr ? 'Lig ekranı' : 'League'} ›</button></div>
        <div className="sm mut lt-head" style={{ display: 'grid', gridTemplateColumns: '28px 1fr 34px 40px 40px', gap: 6, padding: '0 4px 2px' }}><span>#</span><span>{tr ? 'Takım' : 'Team'}</span><span style={{ textAlign: 'end' }}>{tr ? 'O' : 'P'}</span><span style={{ textAlign: 'end' }}>{tr ? 'AV' : 'GD'}</span><span style={{ textAlign: 'end' }}>{tr ? 'Puan' : 'Pts'}</span></div>
        {rows.map((r, i) => ({ r, i })).map(({ r, i }, k, arr) => { const mine = r.id === G.MY_ID, cd = G.clubDef(s, r.id), gap = k > 0 && i - arr[k - 1].i > 1;
          return <React.Fragment key={r.id}>{gap && <div className="sm mut" style={{ textAlign: 'center', lineHeight: '8px' }}>⋯</div>}<button className="trow2 lt-r" onClick={() => go('league')} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 34px 40px 40px', gap: 6, alignItems: 'center', width: '100%', padding: '2px 4px', minHeight: 0, fontSize: 12.5, lineHeight: 1.2, background: mine ? '#f3c14b22' : undefined, borderRadius: 10, border: mine ? '1px solid #f3c14b66' : '1px solid transparent' }}><b>{i + 1}</b><span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}><Emblem club={cd} size={16} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: mine ? 700 : 500 }}>{cd.short}</span></span><span style={{ textAlign: 'end' }}>{r.played}</span><span style={{ textAlign: 'end' }}>{r.gd > 0 ? `+${r.gd}` : r.gd}</span><b style={{ textAlign: 'end' }}>{r.points}</b></button></React.Fragment>; })}
        <div className="sm" style={{ padding: '2px 4px 0', color: '#cfe0ff' }} data-testid="weeks-left">{leftW === 0 ? (tr ? 'Lig tamamlandı: kalan maç yok' : 'League complete: no matches left') : leftW === 1 ? (tr ? 'Lig bitimine son hafta kaldı' : 'Last week of the league') : (tr ? `Lig bitimine ${leftW} hafta kaldı` : `${leftW} weeks left in the league`)} <b style={{ color: 'var(--gold)' }}>· {tr ? 'Oynanan maç' : 'Played'}: {myFx.length - leftW}/{myFx.length}</b></div>
        <div className="hpan-h"><b style={{ color: 'var(--gold)', fontSize: 15 }}>{myRank ? (tr ? `Sıran: ${myRank}. / ${rows.length}` : `Your rank: ${myRank} / ${rows.length}`) : ''}</b><button className="lnk" onClick={() => go('league')}>{tr ? 'Lig ekranı' : 'League'} ›</button></div></>}
      {tab === 'matches' && <>{hist.length === 0 && <p className="sm mut">{tr ? 'Henüz oynanmış maç yok.' : 'No matches played yet.'}</p>}{hist.map((h, i) => <button key={i} className="trow2" onClick={() => go('matches')}><b className="sp">{G.clubDef(s, h.opp).short}</b><span className="big">{h.gf} - {h.ga}</span><Tag c={h.gf > h.ga ? 'g' : h.gf < h.ga ? 'r' : 'y'}>{t(h.gf > h.ga ? 'result.win' : h.gf < h.ga ? 'result.loss' : 'result.draw')}</Tag></button>)}<div className="hpan-h"><span className="mut sm">{tr ? 'Yaklaşan maç ana kartta.' : 'Next match is on the main card.'}</span><button className="lnk" onClick={() => go('fixtures')}>{tr ? 'Fikstür' : 'Fixtures'} ›</button></div></>}
      {tab === 'tasks' && <>{(more ? ordered : ordered.slice(0, 3)).map((m) => { const v = Math.min(m.f(s), m.goal), ok = v >= m.goal, got = s.claimed.includes(m.id);
        return <div key={m.id} className="plist"><div className="sp"><div className="sm">{t(m.k)}</div><Bar v={v} max={m.goal} kind="g" /></div><span className="sm mut">{v}/{m.goal}</span><button className="btn sm" disabled={!ok || got} onClick={() => mut((x: G.Save) => { if (x.claimed.includes(m.id)) return; x.claimed.push(m.id); G.addXp(x, m.xp); C.book(x, { cat: 'other', amt: m.xp * 100, key: `mis:${m.id}`, note: 'mission' }); })}>{got ? t('mission.claimed') : ok ? `+${m.xp}XP` : `${m.xp}XP`}</button></div>; })}
        <div className="hpan-h"><span className="mut sm">{done.length}/{MISSIONS.length} {tr ? 'tamamlandı' : 'done'}</span><button className="lnk" onClick={() => setMore(!more)}>{more ? (tr ? 'Daha az' : 'Less') : (tr ? 'Tüm görevler' : 'All tasks')} ›</button></div></>}
      {tab === 'news' && <>{e.news.length === 0 ? <><ModAnnounce /><p className="sm mut">{t('news.none')}</p></> : <NewsList limit={more ? 8 : 3} />}<div className="hpan-h"><span /><button className="lnk" onClick={() => (e.news.length > 3 && !more ? setMore(true) : go('news'))}>{e.news.length > 3 && !more ? (tr ? 'Daha fazla' : 'More') : (tr ? 'Haber merkezi' : 'News center')} ›</button></div></>}
      {tab === 'asst' && (asst.length ? asst.slice(0, 4).map((m, i) => <button key={i} className="trow2 asst-row" onClick={() => go(m.to)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, padding: '8px 6px', textAlign: 'start', background: 'transparent', border: 0, borderBottom: '1px solid #ffffff14', color: 'inherit', cursor: 'pointer' }}><span className="sp" style={{ minWidth: 0 }}><span className="sm">• {m.text}</span><small className="gold" style={{ display: 'block' }}>{m.hint} ›</small></span></button>) : <p className="sm mut">{tr ? 'Şu an öneri yok.' : 'No suggestions right now.'}</p>)}
    </div></div>;
}

/** Takım ekranında aktif teknik direktör: küçük kart, yıldız/GEN/seviye, dokununca Teknik Direktör merkezi. */
function TeamCoachStrip() {
  const s = useSave(), go = useStore((x) => x.go); const cur = KC.coachSt(s).cur;
  return cur ? <CoachPanel c={cur} gender={s.club.gender} onOpen={() => go('coachHub')} formation={s.formationId} onFormation={() => go('tactics')} /> : <button className="btn sec full" style={{ minHeight: 44, marginBottom: 8 }} onClick={() => go('coachHub')}>{getLang() === 'tr' ? 'Teknik direktör ata / ara' : 'Assign / find a head coach'}</button>;
}
