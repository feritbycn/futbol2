import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as WB from '../game/warBg';
import { MatchEngine, type Frame, type MatchEvent, type MatchConfig } from '@fi/match-engine';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { CT } from '../game/careerTime';
import * as LR from '../game/liveRender';
import { Modal, Crest } from '../ui/common';
import { WarReport } from '../ui/WarReport';
import { commentary, evIcon, VarCard } from './match';

/** V4.3.105 — Klan savaşı maçı: normal canlı maç ekranının aynısı (saha, istatistik, olay akışı). Sonuç SUNUCUDA belirlenmiştir; burada sunucunun gönderdiği kadro/seed ile
 *  aynı motor yalnız görüntü için oynatılır (taktik / oyuncu değişikliği yok, kayda dokunmaz, lig maçının canlı servisine karışmaz). Başlamadan önce sonuç sunucununkiyle doğrulanır. */
export type WarLiveParams = { cfg: MatchConfig; side: 'home' | 'away'; title?: string; key?: string; at?: number; skew?: number; tags?: [string, string]; crests?: [any, any] };
/** Sunucudan gelen yapılandırma güvenli mi ve aynı motor sunucunun skorunu üretiyor mu? (yoksa çağıran tekrar ekranına döner) */
export function warCfgOk(cfg: any, score?: [number, number]): boolean {
  try { if (!cfg?.home?.lineup?.length || !cfg?.away?.lineup?.length) return false; const r = new MatchEngine(cfg).runToEnd(); return !score || (r.score[0] === score[0] && r.score[1] === score[1]); } catch { return false; }
}
export const warTps = (watch?: string) => (watch === 'normal' || !watch ? 900 / (CT.matchOpenMin * 60) : ({ summary: 14, detailed: 2 } as Record<string, number>)[watch]) || 4;
export function WarLive() {
  const params = (useStore((x) => x.params) || {}) as Partial<WarLiveParams>; const back = useStore((x) => x.back); const watch = useStore((x) => (x.save as any)?.watch); const tr = getLang() === 'tr';
  const cfg = useMemo(() => { const c: any = params.cfg ? JSON.parse(JSON.stringify(params.cfg)) : null; if (c) for (const k of ['home', 'away']) { c[k].short ||= String(c[k].name || k).slice(0, 3).toUpperCase(); if (params.tags?.[k === 'home' ? 0 : 1]) c[k].short = String(params.tags[k === 'home' ? 0 : 1]).toUpperCase(); c[k].color ||= k === 'home' ? '#2b6cb0' : '#c53030'; } return c as MatchConfig | null; }, [params.cfg]);
  const R = useRef<{ e: MatchEngine; prev: Frame; cur: Frame; acc: number; evs: MatchEvent[] } | null>(null);
  /* V4.3.172: sunucuda hâlâ süren (ilk 2 dk) klan maçı → sunucu saatine bağlı arka plan oynatıcı; ekrandan çıkınca devam eder */
  const liveBg = !!(params.cfg && params.at && Date.now() + (params.skew || 0) - params.at < WB.WAR_LIVE_MS + 2000);
  useSyncExternalStore(WB.subscribe, WB.version, WB.version);
  const bg = liveBg ? WB.startWarBg({ key: params.key || `w${params.at}`, cfg: params.cfg as MatchConfig, side: params.side || 'home', title: params.title, at: params.at, skew: params.skew, tags: params.tags, crests: params.crests }) : null;
  if (bg) R.current = bg as any;
  if (!R.current && cfg) { const e = new MatchEngine(cfg); const f = e.frame(); R.current = { e, prev: f, cur: f, acc: 0, evs: [] }; }
  const [paused, setPaused] = useState(false); const [speed, setSpeed] = useState(1); const [, ui] = useState(0); const [rtab, setRtab] = useState<'stats' | 'ev'>('stats'); const [panel, setPanel] = useState(''); const [exit, setExit] = useState(false); const [repClosed, setRepClosed] = useState(false); const [confirmSkip, setConfirmSkip] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null); const ctl = useRef({ paused: false, speed: 1 }); ctl.current = { paused: paused || exit || !!panel || confirmSkip, speed };
  const take = (n: number) => { const r = R.current!; const out: MatchEvent[] = []; for (let i = 0; i < n && !r.e.done; i++) { const st = r.e.step(); r.prev = r.cur; r.cur = st.frame; for (const ev of st.events) out.push(ev); } if (out.length) r.evs = [...out.slice().reverse(), ...r.evs].slice(0, 300); };
  useEffect(() => { if (!R.current || bg) return; const tps = warTps(watch); let last = performance.now(); const id = setInterval(() => { const r = R.current!; const now = performance.now(); const dt = Math.min(0.5, (now - last) / 1000); last = now; if (ctl.current.paused || document.hidden || r.e.done) return; r.acc += dt * tps * ctl.current.speed; const n = Math.floor(r.acc); if (n > 0) { r.acc -= n; take(Math.min(n, 400)); } ui((x) => x + 1); }, 100); return () => clearInterval(id); }, [watch]);
  useEffect(() => { if (!R.current) return; const stop = LR.startRenderLoop({ render: () => { const r = R.current, c = cv.current, w = wrap.current; if (!r || !c || !w) return; LR.drawLive(c, w, Math.min(1, r.acc), r.prev as any, r.cur as any, { home: cfg!.home.color, away: cfg!.away.color }); }, onStatus: () => undefined }); return stop; }, [cfg]);
  /* V4.3.184: normal maç gibi sahada iki klanın rozeti (düşük görünürlük) */
  useEffect(() => { let dead = false; const src = (id?: string) => { const x = String(id || '').replace(/^c(?=\d\d$)/, ''); return !x ? '' : x.startsWith('ai:') ? `./assets/ai-crests/${x.slice(3)}.webp` : `./assets/clan-crests/${x}.png`; }; const ld = (id?: string) => new Promise<HTMLImageElement | null>((ok) => { const u = src(id); if (!u) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = u; }); LR.setPitchLogos(null, null); void Promise.all([ld(params.crests?.[0]), ld(params.crests?.[1])]).then(([h, a]) => { if (!dead) LR.setPitchLogos(h, a); }); return () => { dead = true; LR.setPitchLogos(null, null); }; }, [params.crests?.[0], params.crests?.[1]]);
  const finished = !!R.current?.e.done; const fsc = R.current?.e.score as [number, number] | undefined; const noted = useRef(false);
  useEffect(() => { if (finished && fsc && !noted.current && !bg) { noted.current = true; useStore.getState().notify(tr ? `Maç bitti: ${fsc[0]}–${fsc[1]}` : `Full time: ${fsc[0]}–${fsc[1]}`); } }, [finished]);
  if (!cfg || !R.current) return <div className="app lv" style={{ height: '100%' }}><div className="card"><b>{tr ? 'Maç görüntüsü açılamadı' : 'Cannot open the match'}</b><button className="btn full" style={{ marginTop: 8 }} onClick={back}>{tr ? 'Geri dön' : 'Back'}</button></div></div>;
  const e = R.current.e, home = cfg.home, away = cfg.away, snap = e.snapshot(), st: any = snap.stats; const done = e.done; const N = (v: any) => (Number.isFinite(+v) ? +v : 0); const tot = Math.max(1, N(st.home.possessionTicks) + N(st.away.possessionTicks)), poss = Math.round((N(st.home.possessionTicks) / tot) * 100);
  const shareOf = (h: number, a: number) => (h + a > 0 ? Math.round((h / (h + a)) * 100) : 50); const hs = st.home, as2 = st.away;
  const rows: [string, string, string | number, string | number, string][] = [['poss', tr ? 'Topa sahip olma' : 'Possession', poss, 100 - poss, '%'], ['sh', tr ? 'Toplam şut' : 'Shots', N(hs.shots), N(as2.shots), ''], ['on', tr ? 'İsabetli şut' : 'On target', N(hs.onTarget), N(as2.onTarget), ''], ['co', tr ? 'Korner' : 'Corners', N(hs.corners), N(as2.corners), ''], ['fo', tr ? 'Faul' : 'Fouls', N(hs.fouls), N(as2.fouls), ''], ['of', tr ? 'Ofsayt' : 'Offsides', N(hs.offsides), N(as2.offsides), ''], ['xg', tr ? 'Beklenen gol (xG)' : 'xG', N(hs.xg).toFixed(2), N(as2.xg).toFixed(2), ''], ['pa', tr ? 'Pas' : 'Passes', N(hs.passes), N(as2.passes), ''], ['ye', tr ? 'Sarı kart' : 'Yellow', N(hs.yellow), N(as2.yellow), ''], ['re', tr ? 'Kırmızı kart' : 'Red', N(hs.red), N(as2.red), '']];
  const events = R.current.evs.filter((x) => commentary(x, home.name, away.name)).slice(0, 60); const sc = e.score as [number, number];
  const skip = () => { const r = R.current!; let g = 0; while (!r.e.done && g++ < 20000) take(200); r.acc = 0; ui((x) => x + 1); };
  return (
    <div className="app lv" style={{ height: '100%' }} data-testid="war-live">
      {done && !repClosed && !!params.key && params.key.startsWith('war:') && <WarReport k={params.key.slice(4)} onClose={() => setRepClosed(true)} />}
      {exit && <Modal onClose={() => setExit(false)}><h3 style={{ marginTop: 0 }}>{tr ? 'Maçtan çık' : 'Leave match'}</h3><p className="sm mut">{bg ? (tr ? 'Maç arka planda devam eder; goller bildirim olarak gelir ve üst çubuktan geri dönebilirsin.' : 'The match keeps playing in the background; goals arrive as notifications and you can return from the top bar.') : (tr ? 'Maçın sonucu sunucuda belirlendi; çıkınca kaybolmaz.' : 'The result is already decided on the server; leaving does not lose it.')}</p><button className="btn full" onClick={() => { setExit(false); back(); }}>{tr ? 'Çık' : 'Leave'}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setExit(false)}>{tr ? 'Maça dön' : 'Back to match'}</button></Modal>}
      <div className="lv-top"><button className="btn sm sec lv-exit" onClick={() => (done ? back() : setExit(true))} aria-label={tr ? 'Çık' : 'Exit'}>← {tr ? 'Çık' : 'Exit'}</button>
        <div className="lv-mid"><small className="lv-org">{params.title || (tr ? 'Klan Savaşı' : 'Clan War')}</small><div className="lv-score"><Crest id={params.crests?.[0]} size={26} /><b className="sm">{home.short}</b><span className="big lv-sc">{sc[0]} - {sc[1]}</span><b className="sm">{away.short}</b><Crest id={params.crests?.[1]} size={26} /></div></div>
        <div className="lv-st"><span className="chip gold lv-min">⏱ {e.displayMinute}'</span><span className="badge-demo">{done ? (tr ? 'BİTTİ' : 'FT') : paused ? 'II' : (tr ? 'CANLI' : 'LIVE')}</span></div></div>
      <div className="lv-main">
        <div className="lv-pitch"><div ref={wrap} className="lv-pitchbox"><canvas ref={cv} className="pitch2d" /></div></div>
        <div className="lv-side">
          <div className="seg lv-tabs" role="tablist"><button role="tab" aria-selected={rtab === 'stats'} className={rtab === 'stats' ? 'on' : ''} onClick={() => setRtab('stats')}>{tr ? 'İstatistikler' : 'Stats'}</button><button role="tab" aria-selected={rtab === 'ev'} className={rtab === 'ev' ? 'on' : ''} onClick={() => setRtab('ev')}>{tr ? 'Olay Akışı' : 'Events'}</button></div>
          <div className="lv-pane">{rtab === 'stats' ? <div className="lv-stats"><div className="lv-sh"><b>{home.short}</b><b>{away.short}</b></div>{rows.map(([k, label, h, a, unit]) => <div className="lv-sr" key={k}><b>{h}{unit}</b><span>{label}<div className="b"><i style={{ width: `${shareOf(+h, +a)}%`, background: home.color }} /><i style={{ width: `${100 - shareOf(+h, +a)}%`, background: away.color }} /></div></span><b>{a}{unit}</b></div>)}</div>
            : <div className="lv-ev">{events.length === 0 && <p className="sm mut">{tr ? 'Henüz olay yok.' : 'No events yet.'}</p>}{events.map((x, i) => <div className={`tl-i ${['goal', 'penaltyScored'].includes(x.type) ? 'goal' : ['red', 'yellow', 'secondYellow'].includes(x.type) ? 'card' : ''}`} key={i}><span className="tl-m">{x.minute}{x.extra ? `+${x.extra}` : ''}'</span><span className="tl-ic">{evIcon(x.type)}</span><span>{commentary(x, home.name, away.name)}</span></div>)}</div>}</div>
        </div>
      </div>
      <div className="lv-bar" role="toolbar" aria-label={tr ? 'Maç kontrolleri' : 'Match controls'}>
        {!done && !bg && <button className={`mb mb-pp${paused ? ' is-paused' : ''}`} onClick={() => setPaused((p) => !p)} aria-label={paused ? (tr ? 'Devam' : 'Resume') : (tr ? 'Duraklat' : 'Pause')} aria-pressed={paused}>{paused ? <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" /></svg> : <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" /><rect x="13.7" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" /></svg>}</button>}
        {!done && !bg && <button className="mb mb-sp" onClick={() => setSpeed((x) => (x === 1 ? 2 : x === 2 ? 4 : 1))} aria-label={tr ? 'Hız' : 'Speed'}><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m13 3-8 11h6l-1 7 8-11h-6l1-7Z" fill="currentColor" /></svg><b>x{speed}</b></button>}
        <button className="mb lv-opt" onClick={() => setPanel('var')}><span>{tr ? 'Hakem/VAR' : 'Referee/VAR'}</span></button>
        {!done && !bg && <button className="mb mb-skip lv-opt lv-skip" onClick={() => setConfirmSkip(true)}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 5.5v13l8-6.5-8-6.5Zm9 0v13l8-6.5-8-6.5Z" fill="currentColor" /></svg><span>{tr ? 'Sona atla' : 'Skip to end'}</span></button>}
        {done && !!params.key?.startsWith('war:') && <button className="mb lv-opt" onClick={() => setRepClosed(false)}><span>{tr ? 'Maç Raporu' : 'Match report'}</span></button>}
        {done && <button className="btn full" onClick={back}>{tr ? 'Savaşa dön' : 'Back to the war'}</button>}
      </div>
      {confirmSkip && <Modal onClose={() => setConfirmSkip(false)}><h3 style={{ marginTop: 0 }}>{tr ? 'Sona atla' : 'Skip to end'}</h3><p className="sm mut">{tr ? 'Maç sonuna hızla gidilir; sonuç değişmez.' : 'Jumps to the end; the result does not change.'}</p><button className="btn full" onClick={() => { setConfirmSkip(false); skip(); }}>{tr ? 'Evet, sona atla' : 'Yes, skip'}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => setConfirmSkip(false)}>{tr ? 'Vazgeç' : 'Cancel'}</button></Modal>}
      {panel === 'var' && <Modal onClose={() => setPanel('')}><VarCard events={R.current.evs} />{!R.current.evs.some((x) => ['varDecision', 'goalDisallowed', 'penaltyCancelled', 'offside'].includes(x.type)) && <p className="sm mut">{tr ? 'Henüz hakem/VAR kararı yok.' : 'No referee/VAR decision yet.'}</p>}<button className="btn full" onClick={() => setPanel('')}>{tr ? 'Kapat' : 'Close'}</button></Modal>}
    </div>
  );
}
