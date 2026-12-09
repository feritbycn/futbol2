import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MatchEngine, MatchConfig, MatchEvent, MatchResult, Side, Frame, HEAT_COLS, HEAT_ROWS } from '@fi/match-engine';
import { Tactics, getFormation } from '@fi/shared';
import { t, tv, tCount, getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as C from '../game/club';
import { setCrowdEnabled, playEvent, setSfxEnabled, unlockSfx } from '../ui/sfx';
import { Bar, Emblem, HeatMap, Modal, Nav, Tag, TopBar, Icon, FormBadges } from '../ui/common';
const EvIcon = ({ t }: { t: string }) => {
  if (t === 'yellow') return <span className="cardi"><i className="cd y" /></span>;
  if (t === 'red') return <span className="cardi"><i className="cd r" /></span>;
  if (t === 'secondYellow') return <span className="cardi two"><i className="cd y" /><i className="cd r" /></span>;
  const m: Record<string, string> = { goal: 'ball', penaltyScored: 'ball', injury: 'injury', sub: 'swap' };
  return m[t] ? <Icon name={m[t]} size={13} style={{ marginInlineEnd: 5, color: t === 'goal' ? '#fff' : undefined }} /> : null;
};
import { Page, TacticsPanel } from './main';
import { LIVE } from '../game/live';

const SPEED: Record<string, number> = { summary: 14, normal: 4, detailed: 2 }; // tick/sn → ~75 sn / 4 dk / 8 dk

export function PreMatch() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate);
  const f = G.myFixture(s)!; const opp = G.clubDef(s, f.home === G.MY_ID ? f.away : f.home);
  const warn = s.lineupIds.some((id) => { const p = s.players.find((x) => x.id === id); return p && (p.injury || p.suspension > 0); });
  return (
    <Page title={t('match.start')} back>
      <div className="card center"><div className="row" style={{ justifyContent: 'space-around' }}><Emblem club={f.home === G.MY_ID ? s.club : opp} size={60} /><b className="big">VS</b><Emblem club={f.home === G.MY_ID ? opp : s.club} size={60} /></div><p>{G.clubDef(s, f.home).name} – {G.clubDef(s, f.away).name}</p></div>
      {warn && <div className="card" style={{ borderColor: 'var(--red)' }}><Icon name="warn" size={14} /> {t('team.warnInjured')} <button className="btn sm" onClick={() => mut((x: G.Save) => G.autoPick(x))}>{t('team.autoLineup')}</button></div>}
      <div className="card"><h3>{t('match.mode')}</h3>
        <div className="seg">{(['auto', 'mixed', 'manual'] as const).map((m) => <button key={m} className={s.mode === m ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.mode = m; })}>{t(`match.${m}`)}</button>)}</div><p className="sm mut">{t(`match.${s.mode}Desc`)}</p>
        <h3>{t('match.watch.summary').split('(')[0] && t('league.speed') && t('match.speed')}</h3>
        <div className="seg" style={{ flexDirection: 'column' }}>{(['fast', 'summary', 'normal', 'detailed'] as const).map((m) => <button key={m} className={s.watch === m ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.watch = m; })}>{t(`match.watch.${m}`)}</button>)}</div></div>
      <button className="btn full" onClick={() => { unlockSfx(); mut((x: G.Save) => { const ff = x.fixtures.find((q) => q.id === f.id); if (ff) C.beginMatch(x, ff); }); go('live', { fixtureId: f.id }); }}><Icon name="ball" size={16} /> {t('match.start')}</button>
      <button className="btn sec full" style={{ marginTop: 8 }} onClick={() => go('team')}>{t('nav.team')}</button>
    </Page>
  );
}

function commentary(ev: MatchEvent, home: string, away: string): string | null {
  const key = ev.type === 'goal' && ev.assistName ? 'comm.goalAssist' : `comm.${ev.type}`;
  if (!tCount(key)) return null;
  const team = ev.side === 'home' ? home : away, oth = ev.side === 'home' ? away : home;
  return tv(key, ev.variant, { player: ev.playerName || team, assist: ev.assistName || '', team, other: ev.otherName || oth, score: `${ev.score[0]}-${ev.score[1]}`, lane: '' });
}
const BIG = new Set(['goal', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'red', 'secondYellow', 'yellow', 'injury', 'sub', 'halftime', 'fulltime', 'kickoff', 'save', 'post', 'bigChance', 'penaltyAwarded', 'corner', 'offside', 'miss']);

interface LiveSess { fxId: string; engine: MatchEngine; cfg: ReturnType<typeof G.matchConfig>; mySide: Side; tps: number; events: MatchEvent[]; prev: Frame; cur: Frame; acc: number; ended: boolean; paused: boolean; speedMul: number; attached: boolean }
let SESS: LiveSess | null = null;
export const liveFixture = () => (SESS && !SESS.ended ? SESS.fxId : null);
function finalizeSess(S: LiveSess): MatchResult | null {
  if (S.ended) return null; S.ended = true; const res = S.engine.result();
  useStore.getState().mutate((x: G.Save) => { const f = x.fixtures.find((q) => q.id === S.fxId); return f ? G.finishMyMatch(x, f, res) : null; });
  return res;
}
// Canlı maç ekrandan çıkılınca da arka planda (uygulama açıkken) sürer; bitince bildirim verir.
let lastBg = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(1, (now - lastBg) / 1000); lastBg = now; const S = SESS; if (!S || S.ended || S.attached || S.paused) return;
  S.acc += dt * S.tps * S.speedMul; let evs: MatchEvent[] = [], n = 0;
  while (S.acc >= 1 && !S.engine.done && n < 60) { S.acc -= 1; const r = S.engine.step(); S.prev = S.cur; S.cur = r.frame; evs = evs.concat(r.events); n++; }
  if (evs.length) S.events = [...evs.filter((x) => commentary(x, S.cfg.home.name, S.cfg.away.name)), ...S.events].slice(0, 60);
  if (S.engine.done) { finalizeSess(S); useStore.getState().notify(t('match.finishedBg')); }
}, 250);
export function Live() {
  const { save: s, params, go, mutate, root } = useStore() as any;
  const save = s as G.Save;
  const fx = save.fixtures.find((f) => f.id === params.fixtureId)!;
<<<<<<< HEAD
  const sess = useMemo(() => { if (SESS && SESS.fxId === fx.id && !SESS.ended) return SESS; const cfg0 = G.matchConfig(save, fx); const en = new MatchEngine(cfg0); SESS = { fxId: fx.id, engine: en, cfg: cfg0, mySide: fx.home === G.MY_ID ? 'home' : 'away', tps: SPEED[save.watch] || 4, events: [], prev: en.frame(), cur: en.frame(), acc: 0, ended: false, paused: false, speedMul: 1, attached: true }; return SESS; }, []);
  sess.attached = true; useEffect(() => () => { sess.attached = false; }, []);
  const cfg = sess.cfg, engine = sess.engine;
  const mySide: Side = sess.mySide;
  const att = useMemo(() => C.attendanceInfo(save, fx), []);
  const cv = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null);
  const [events, setEvents] = useState<MatchEvent[]>(sess.events), [snap, setSnap] = useState(() => engine.snapshot()), [paused, setPaused] = useState(sess.paused), [panel, setPanel] = useState<string>(''), [speedMul, setSpeedMul] = useState(sess.speedMul);
  const prev = useRef<Frame>(sess.prev), cur = useRef<Frame>(sess.cur), acc = useRef(sess.acc), t0 = useRef(performance.now()), ended = useRef(false), pausedRef = useRef(false), lastTs = useRef(0);
  pausedRef.current = paused || !!panel;
  const home = cfg.home, away = cfg.away; 
  const finish = () => {
    if (ended.current) return; ended.current = true;
    const res = finalizeSess(sess) || engine.result();
=======
  const resumed = LIVE.id === fx.id && !!LIVE.engine && !LIVE.engine.done;
  const cfg = useMemo(() => (resumed ? (LIVE.cfg as MatchConfig) : G.matchConfig(save, fx)), []);
  const engine = useMemo(() => (resumed ? (LIVE.engine as MatchEngine) : new MatchEngine(cfg)), []);
  if (!resumed) { LIVE.id = fx.id; LIVE.engine = engine; LIVE.cfg = cfg; LIVE.events = []; LIVE.speed = 1; }
  const mySide: Side = fx.home === G.MY_ID ? 'home' : 'away';
  const att = useMemo(() => C.attendanceInfo(save, fx), []);
  const cv = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null);
  const [events, setEvents] = useState<MatchEvent[]>(() => (resumed ? LIVE.events || [] : [])), [snap, setSnap] = useState(() => engine.snapshot()), [paused, setPaused] = useState(false), [panel, setPanel] = useState<string>(''), [speedMul, setSpeedMul] = useState(resumed ? LIVE.speed || 1 : 1);
  LIVE.events = events; LIVE.speed = speedMul;
  const prev = useRef<Frame>(engine.frame()), cur = useRef<Frame>(engine.frame()), acc = useRef(0), t0 = useRef(performance.now()), ended = useRef(false), pausedRef = useRef(false), lastTs = useRef(0);
  pausedRef.current = paused || !!panel;
  const home = cfg.home, away = cfg.away; 
  const finish = () => {
    if (ended.current) return; ended.current = true; LIVE.id = undefined; LIVE.engine = undefined;
    const res = engine.result();
    mutate((x: G.Save) => { const f = x.fixtures.find((q) => q.id === fx.id)!; return G.finishMyMatch(x, f, res); });
>>>>>>> origin/main
    go('report', { result: res, cfg, mySide });
  };
  const pushEvents = (evs: MatchEvent[]) => { if (evs.length) { setSfxEnabled(!!save.settings.sound); setCrowdEnabled(save.settings.crowd !== false); const order = ['fulltime', 'halftime', 'red', 'secondYellow', 'goal', 'penaltyScored', 'penaltyAwarded', 'yellow', 'injury', 'offside', 'foul', 'kickoff', 'penaltySaved', 'penaltyMissed', 'post', 'bigChance']; const top = order.find((k) => evs.some((e) => e.type === k)); if (top) playEvent(top); } if (evs.length) setEvents((e) => { const nx = [...evs.filter((x) => commentary(x, home.name, away.name)), ...e].slice(0, 60); sess.events = nx; return nx; }); };
  useEffect(() => {
    if (save.watch === 'fast') { const r = engine.runToEnd(); setEvents([...r.events].reverse().filter((x) => commentary(x, home.name, away.name)).slice(0, 60)); finish(); return; }
    let raf = 0; const tps = SPEED[save.watch] || 4;
    const loop = (ts: number) => {
      const dt = Math.min(0.1, (ts - (lastTs.current || ts)) / 1000); lastTs.current = ts;
      if (!pausedRef.current && !engine.done) {
        acc.current += dt * tps * speedMulRef.current;
        let n = 0, evs: MatchEvent[] = [];
        while (acc.current >= 1 && !engine.done && n < 40) { acc.current -= 1; const r = engine.step(); prev.current = cur.current; cur.current = r.frame; evs = evs.concat(r.events); n++; }
        if (n) { pushEvents(evs); setSnap(engine.snapshot()); }
        sess.prev = prev.current; sess.cur = cur.current; sess.acc = acc.current;
        if (engine.done) { setTimeout(finish, 900); }
      }
      draw(Math.min(1, acc.current));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const speedMulRef = useRef(sess.speedMul); speedMulRef.current = speedMul; sess.speedMul = speedMul; sess.paused = paused;

  function draw(a: number) {
    const c = cv.current, w = wrap.current; if (!c || !w) return; const W = Math.min(w.clientWidth, 560), H = Math.round(W * 0.64); if (W < 50) return; if (c.width !== W * 2) { c.width = W * 2; c.height = H * 2; }
    const g = c.getContext('2d')!; g.setTransform(2, 0, 0, 2, 0, 0);
    g.fillStyle = '#0d4d26'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#0f5a2c' : '#0d4d26'; g.fillRect((i * W) / 10, 0, W / 10, H); }
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 1.5; g.strokeRect(6, 6, W - 12, H - 12); g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H - 6); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, H * 0.13, 0, 7); g.stroke();
    g.strokeRect(6, H * 0.22, W * 0.14, H * 0.56); g.strokeRect(W - 6 - W * 0.14, H * 0.22, W * 0.14, H * 0.56); g.strokeRect(6, H * 0.36, W * 0.05, H * 0.28); g.strokeRect(W - 6 - W * 0.05, H * 0.36, W * 0.05, H * 0.28);
    const px = (x: number) => 6 + x * (W - 12), py = (y: number) => 6 + y * (H - 12);
    const L = (u: number, v: number) => u + (v - u) * a;
    const pm = new Map(prev.current.players.map((p) => [p.id, p]));
    for (const p of cur.current.players) {
      const q = pm.get(p.id) || p; const x = px(L(q.x, p.x)), y = py(L(q.y, p.y));
      const col = p.side === 'home' ? home.color : away.color; g.beginPath(); g.arc(x, y, p.hasBall ? 9 : 8, 0, 7); g.fillStyle = col; g.fill();
      g.lineWidth = p.hasBall ? 3 : 1.5; g.strokeStyle = p.hasBall ? '#ffdf8a' : '#fff'; g.stroke();
      g.fillStyle = luminance(col) > 0.6 ? '#000' : '#fff'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p.num), x, y + 0.5);
    }
    const b = cur.current.ball, pb = prev.current.ball; g.beginPath(); g.arc(px(L(pb.x, b.x)), py(L(pb.y, b.y)), 4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
  }
  const st = snap.stats, tot = Math.max(1, st.home.possessionTicks + st.away.possessionTicks), poss = Math.round((st.home.possessionTicks / tot) * 100);
  const cmd = (c: any) => { const r = engine.command(mySide, c); useStore.getState().notify(r.ok ? t('match.cmd.ok') : r.error === 'cooldown' ? t('match.cmd.cooldown') : r.error || t('common.error')); setSnap(engine.snapshot()); };
  const myActive = snap.lineups.filter((l) => l.side === mySide && l.active && !l.sentOff); const bench = snap.lineups.filter((l) => l.side === mySide && !l.active && !l.sentOff);
  const byId = new Map([...home.lineup.map((l) => l.player), ...home.bench, ...away.lineup.map((l) => l.player), ...away.bench].map((p) => [p.id, p]));
  const [subOut, setSubOut] = useState('');
  const clubOf = (id: string) => (id === G.MY_ID ? save.club : G.clubDef(save, id));
  return (
    <div className="app" style={{ height: '100%' }}>
      <div className="top"><div className="row sp" style={{ justifyContent: 'center', gap: 12 }}><Emblem club={clubOf(fx.home)} size={26} /><b className="sm">{home.short}</b><span className="big" style={{ fontSize: 24 }}>{snap.score[0]} - {snap.score[1]}</span><b className="sm">{away.short}</b><Emblem club={clubOf(fx.away)} size={26} /></div><span className="chip gold">⏱ {engine.displayMinute}'</span><span className="badge-demo">{t('match.live')}</span></div>
      <div className="content">
        <div ref={wrap} style={{ position: 'relative', width: '100%', aspectRatio: '1 / 0.64', overflow: 'hidden', borderRadius: 12 }}><canvas ref={cv} className="pitch2d" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} /></div>
        <div className="mctl">
<<<<<<< HEAD
          <button className="btn sm sec" onClick={() => go('matches')} aria-label={t('match.leave')}>⌂ {t('match.leave')}</button>
=======
          <button className="btn sm sec" onClick={() => { setPaused(true); root('home'); }}>← {t('match.exit')}</button>
>>>>>>> origin/main
          <button className="btn sm sec" onClick={() => setPaused(!paused)}>{paused ? '▶' : '⏸'}</button>
          <button className="btn sm sec" onClick={() => setSpeedMul(speedMul === 1 ? 2 : speedMul === 2 ? 4 : 1)}>x{speedMul}</button>
          <button className="btn sm" onClick={() => setPanel('tactics')}>{t('match.intervene')}</button><button className="btn sm sec" onClick={() => setPanel('subs')}>{t('match.subs')} ({snap.subsLeft[mySide]})</button>
          <button className="btn sm sec" onClick={() => { engine.runToEnd(); setSnap(engine.snapshot()); finish(); }}>⏭ {t('match.skip')}</button></div>
        <div className="card"><h3>{t('match.timeline')}</h3><div className="tl tlscroll">{events.map((e, i) => <div className={`tl-i ${['goal', 'penaltyScored'].includes(e.type) ? 'goal' : ['red', 'yellow', 'secondYellow'].includes(e.type) ? 'card' : ''}`} key={i}><span className="tl-m">{e.minute}{e.extra ? `+${e.extra}` : ''}'</span><span className="tl-t">{<EvIcon t={e.type} />}{commentary(e, home.name, away.name)}</span></div>)}</div></div>
        <div className="card"><h3>{home.short} – {away.short}</h3>
          {([['poss', poss, 100 - poss, '%', 'match.possession'], ['sh', st.home.shots, st.away.shots, '', 'match.shots'], ['on', st.home.onTarget, st.away.onTarget, '', 'match.shotsOn'], ['co', st.home.corners, st.away.corners, '', 'match.corners'], ['fo', st.home.fouls, st.away.fouls, '', 'match.fouls'], ['of', st.home.offsides, st.away.offsides, '', 'match.offsides']] as [string, number, number, string, string][]).map(([k, a, b2, u, l]) => <div className="stat" key={k}><b>{a}{u}</b><span>{t(l)}<div className="b"><i style={{ width: `${(a / Math.max(1, a + b2)) * 100}%`, background: home.color }} /><i style={{ width: `${(b2 / Math.max(1, a + b2)) * 100}%`, background: away.color }} /></div></span><b>{b2}{u}</b></div>)}
          <div className="stat"><b>{st.home.xg.toFixed(2)}</b><span>{t('match.xg')}<div className="b"><i style={{ width: `${(st.home.xg / Math.max(0.01, st.home.xg + st.away.xg)) * 100}%`, background: home.color }} /><i style={{ width: `${(st.away.xg / Math.max(0.01, st.home.xg + st.away.xg)) * 100}%`, background: away.color }} /></div></span><b>{st.away.xg.toFixed(2)}</b></div>
        </div>
        {att && <div className="card"><div className="row2 sm"><Icon name="crowd" size={16} /><b>{att.att.toLocaleString()}</b><span className="mut">/ {att.cap.toLocaleString()} · %{Math.round(att.fill * 100)}</span><span className="sp" /><Tag c={att.fill >= 0.95 ? 'g' : att.fill < 0.4 ? 'r' : undefined}>{t(att.fill >= 0.95 ? 'atm.full' : att.fill >= 0.7 ? 'atm.good' : att.fill >= 0.4 ? 'atm.half' : 'atm.empty')}</Tag></div></div>}
      </div>
      {panel === 'tactics' && <Modal onClose={() => setPanel('')}><h3 className="gold">{t('match.intervene')}</h3><p className="sm mut">{t('tactic.warnDisruption')}</p>
        <TacticsPanel tactics={snap.tactics[mySide] as Tactics} onChange={(patch) => cmd({ type: 'tactics', patch })} />
        <div className="grid2" style={{ marginTop: 10 }}><button className="btn sec" onClick={() => cmd({ type: 'calm' })}>{t('match.calm')}</button><button className="btn sec" onClick={() => cmd({ type: 'encourage' })}>{t('match.encourage')}</button></div>
        <button className="btn full" style={{ marginTop: 10 }} onClick={() => setPanel('')}>{t('common.close')}</button></Modal>}
      {panel === 'subs' && <Modal onClose={() => setPanel('')}><h3 className="gold">{t('match.subs')} · {t('match.subsLeft')}: {snap.subsLeft[mySide]}</h3>
        <p className="sm mut">1) {t('common.view')} →</p>{myActive.map((l) => { const p = byId.get(l.id)!; return <div key={l.id} className="plist" onClick={() => setSubOut(l.id)} style={{ background: subOut === l.id ? '#f3c14b22' : '' }}><span className="sp">{p.name} ({t(`pos.${l.pos}`)})</span><span className="sm">{l.fit}%</span></div>; })}
        <p className="sm mut">2) →</p>{bench.map((l) => { const p = byId.get(l.id)!; return <div key={l.id} className="plist"><span className="sp">{p.name} ({t(`pos.${p.position}`)}) · {p.ovr}</span><button className="btn sm" disabled={!subOut} onClick={() => { cmd({ type: 'sub', outId: subOut, inId: l.id }); setSubOut(''); }}>{t('common.confirm')}</button></div>; })}
        <button className="btn full" style={{ marginTop: 10 }} onClick={() => setPanel('')}>{t('common.close')}</button></Modal>}
    </div>
  );
}
const luminance = (hex: string) => { const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

export function Report() {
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
      <div className="card center"><div className="row" style={{ justifyContent: 'space-around' }}><b>{cfg.home.name}</b><span className="big">{r.score[0]} - {r.score[1]}</span><b>{cfg.away.name}</b></div>
        {r.penalties && <div className="sm gold">{t('match.penalties')}: {r.penalties[0]}-{r.penalties[1]}</div>}
        <Tag c={gf > ga ? 'g' : gf < ga ? 'r' : 'y'}>{t(gf > ga ? 'result.win' : gf < ga ? 'result.loss' : 'result.draw')}</Tag>
        <div className="sm mut" style={{ marginTop: 6 }}>{t('match.xpGained')}: +{last?.xp} · {t('match.moneyGained')}: {last && (last.money >= 0 ? '+' : '')}{last?.money.toLocaleString()}</div></div>
      {motm && <div className="card"><h3>{t('match.motm')}</h3><b>{motm.name}</b> · {motm.rating.toFixed(1)} · <Icon name="ball" size={13} /> {motm.goals} · <Icon name="boot" size={13} /> {motm.assists}</div>}
      {(s.lastYcSusp || []).length > 0 && <div className="card" style={{ borderColor: '#f3c14b' }}><h3><span className="cardi"><i className="cd y" /></span>{t('match.ycSusp')}</h3>{(s.lastYcSusp || []).map((n) => <div key={n} className="sm">{n}</div>)}</div>}
      <div className="card"><h3>{t('match.commentary')}</h3><div className="tl tlscroll">{[...r.events].reverse().filter((e) => commentary(e, cfg.home.name, cfg.away.name)).map((e, i) => <div className={`tl-i ${['goal', 'penaltyScored'].includes(e.type) ? 'goal' : ['red', 'yellow', 'secondYellow'].includes(e.type) ? 'card' : ''}`} key={i}><span className="tl-m">{e.minute}{e.extra ? `+${e.extra}` : ''}'</span><span className="tl-t"><EvIcon t={e.type} />{commentary(e, cfg.home.name, cfg.away.name)}</span></div>)}</div></div>
      <div className="card"><h3>{t('match.goals')}</h3>{goals.map((e, i) => <div className="ev" key={i}><b>{e.minute}'</b><span>{e.side === 'home' ? cfg.home.short : cfg.away.short} · {e.playerName}{e.assistName ? ` (${e.assistName})` : ''} · {e.score[0]}-{e.score[1]}</span></div>)}{!goals.length && <span className="mut">-</span>}</div>
      <div className="card"><h3>{t('match.commentary')}</h3><div className="tl tlscroll">{r.events.map((e) => ({ e, c: commentary(e, cfg.home.name, cfg.away.name) })).filter((x) => x.c && BIG.has(x.e.type)).map((x, i) => <div className="tl-i" key={i}><b>{x.e.minute}'</b> {x.c}</div>)}</div></div>
      <div className="card"><h3>{cfg.home.short} – {cfg.away.short}</h3>{rows.map(([k, u, a, b]) => <div className="stat" key={k}><b>{a}{u}</b><span>{t(k)}<div className="b"><i style={{ width: `${(a / Math.max(1, a + b)) * 100}%`, background: cfg.home.color }} /><i style={{ width: `${(b / Math.max(1, a + b)) * 100}%`, background: cfg.away.color }} /></div></span><b>{b}{u}</b></div>)}</div>
      <div className="card"><h3>{t('match.heatmap')}</h3><div className="seg" style={{ marginBottom: 8 }}><button className={heat === 'team' ? 'on' : ''} onClick={() => setHeat('team')}>{t('match.heat.team')}</button>{mine.slice(0, 3).map((p) => <button key={p.id} className={heat === p.id ? 'on' : ''} onClick={() => setHeat(p.id)}>{p.name.split(' ').pop()}</button>)}</div>
        <HeatMap data={heat === 'team' ? r.heat.ball[my] : r.heat.players[heat]} cols={HEAT_COLS} rows={HEAT_ROWS} /></div>
      <div className="card"><h3>{t('match.ratings')}</h3>{mine.map((p) => <div className="plist" key={p.id}><span className="sp sm">{p.name} ({t(`pos.${p.pos}`)})</span><span className="sm mut">{p.minutes}'</span><b style={{ color: p.rating >= 7.5 ? 'var(--green)' : p.rating < 6 ? 'var(--red)' : 'var(--txt)' }}>{p.rating.toFixed(1)}</b></div>)}</div>
      {(r.injuries.filter((i) => i.side === my).length > 0) && <div className="card"><h3>{t('match.newInjuries')}</h3>{r.injuries.filter((i) => i.side === my).map((i) => <div key={i.playerId} className="sm"><Icon name="injury" size={13} /> {mine.find((p) => p.id === i.playerId)?.name} – {i.matches} {t('common.matches')}</div>)}</div>}
      {(() => { const ys = mine.filter((p) => p.yellow > 0 && (s.players.find((x) => x.id === p.id)?.suspension || 0) > 0 && !r.suspensions.some((q) => q.playerId === p.id)); return ys.length > 0 && <div className="card"><h3>{t('match.yellowBan')}</h3>{ys.map((p) => <div key={p.id} className="sm"><Icon name="redcard" size={13} /> {p.name} – {t('match.yellowBanNote', { n: G.YELLOW_LIMIT })}</div>)}</div>; })()}
      {(r.suspensions.filter((i) => i.side === my).length > 0) && <div className="card"><h3>{t('match.newSuspensions')}</h3>{r.suspensions.filter((i) => i.side === my).map((i) => <div key={i.playerId} className="sm"><Icon name="redcard" size={13} /> {mine.find((p) => p.id === i.playerId)?.name} – {i.matches}</div>)}</div>}
      <button className="btn full" onClick={() => root('home')}>{t('match.continue')}</button>
      <div style={{ height: 24 }} />
    </Page>
  );
}

export function SeasonEnd() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), root = useStore((x) => x.root);
  const sum = useMemo(() => G.endSeason(structuredClone(s)), []);
  const go = () => { mut((x: G.Save) => { const r = G.endSeason(x); G.startNextSeason(x, r); }); root('home'); };
  return (
    <Page title={t('league.seasonEnd')}>
      <div className="card center"><div className="big gold">{sum.rank}.</div>{sum.champion && <h2><Icon name="trophy" size={22} /> {t('league.champion')}</h2>}{sum.promoted && <h3 style={{ color: 'var(--green)' }}>{t('league.promoted')}</h3>}{sum.relegated && <h3 style={{ color: 'var(--red)' }}>{t('league.relegated')}</h3>}
        <p>{t('transfer.price')}: <Icon name="coin" size={14} /> {sum.prize.toLocaleString()}</p></div>
      <button className="btn full" onClick={go}>{t('league.newSeason')}</button>
    </Page>
  );
}

const evBall = (ty: string) => ty === 'goal' || ty === 'penaltyScored';
export function MatchSummary() {
  const { params, save, back } = useStore() as any; const s = save as G.Save; const h = s.history[params?.i ?? 0] as G.HistoryItem | undefined;
  if (!h) return <Page title={t('match.summary')} back><div className="card center mut">-</div></Page>;
  const opp = G.clubDef(s, h.opp), hd = h.home ? s.club : opp, ad = h.home ? opp : s.club, sc = h.sc || (h.home ? [h.gf, h.ga] : [h.ga, h.gf]); const res = h.gf > h.ga ? 'W' : h.gf === h.ga ? 'D' : 'L';
  const evs = (h.ev || []).filter((e) => e.ty !== 'sub' && e.ty !== 'injury' || true);
  const nm = (side: 'home' | 'away') => (side === 'home' ? hd : ad).short;
  return (
    <Page title={t('match.summary')} back>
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

export function Matches() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go);
  return (
    <Page title={t('nav.matches')} nav>
      {liveFixture() && <button className="btn full" style={{ marginBottom: 8, background: 'linear-gradient(180deg,#34d27a,#168a4b)' }} onClick={() => go('live', { fixtureId: liveFixture() })}>● {t('match.liveResume')}</button>}
      <button className="btn full" disabled={G.seasonOver(s) || s.seasonStarted === false || !!liveFixture()} onClick={() => go('prematch')}>{<Icon name="ball" size={18} />} {t('home.playMatch')}</button>
      <div className="card" style={{ marginTop: 12 }}><h3>{t('league.results')}</h3>{s.history.length === 0 && <span className="mut">-</span>}{s.history.map((h, i) => <button key={i} className="row plist sm" style={{ width: '100%', textAlign: 'start' }} onClick={() => go('matchsummary', { i })}><span>{t('league.round')} {h.round}</span><span className="sp">{h.home ? s.club.short : G.clubDef(s, h.opp).short} - {h.home ? G.clubDef(s, h.opp).short : s.club.short}</span><b>{h.home ? `${h.gf}-${h.ga}` : `${h.ga}-${h.gf}`}</b><Tag c={h.gf > h.ga ? 'g' : h.gf < h.ga ? 'r' : 'y'}>{t(h.gf > h.ga ? 'result.W' : h.gf < h.ga ? 'result.L' : 'result.D')}</Tag><span className="mut">›</span></button>)}</div>
      <button className="btn sec full" onClick={() => go('league')}>{t('more.table')}</button>
    </Page>
  );
}
