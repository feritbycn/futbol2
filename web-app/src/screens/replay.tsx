import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Select } from '../ui/Select';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as RP from '../game/replay';
import * as RA from '../game/replayAnim';
import { Icon, Emblem } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'en' ? en : tr);
const IC: Record<string, string> = { goal: 'ball', penaltyScored: 'ball', yellow: 'redcard', secondYellow: 'redcard', red: 'redcard', injury: 'injury', sub: 'swap', shot: 'target', save: 'glove', post: 'target', corner: 'corner', foul: 'warn', varReview: 'shield', varDecision: 'shield' };
const TXT: Record<string, [string, string]> = { kickoff: ['Başlama vuruşu', 'Kick-off'], goal: ['GOL', 'GOAL'], shot: ['Şut', 'Shot'], save: ['Kurtarış', 'Save'], post: ['Direk', 'Post'], block: ['Bloke', 'Blocked'], miss: ['Auta', 'Off target'], bigChance: ['Büyük fırsat', 'Big chance'], corner: ['Korner', 'Corner'], offside: ['Ofsayt', 'Offside'], foul: ['Faul', 'Foul'], freeKick: ['Serbest vuruş', 'Free kick'], penaltyAwarded: ['Penaltı kararı', 'Penalty awarded'], penaltyScored: ['Penaltıdan gol', 'Penalty goal'], penaltyMissed: ['Penaltı kaçtı', 'Penalty missed'], penaltySaved: ['Penaltı kurtarıldı', 'Penalty saved'], penaltyCancelled: ['Penaltı iptal', 'Penalty cancelled'], penaltyRetake: ['Penaltı tekrarı', 'Penalty retake'], yellow: ['Sarı kart', 'Yellow card'], secondYellow: ['İkinci sarı · kırmızı', 'Second yellow · red'], red: ['Kırmızı kart', 'Red card'], injury: ['Sakatlık', 'Injury'], sub: ['Oyuncu değişikliği', 'Substitution'], halftime: ['Devre arası', 'Half-time'], fulltime: ['Maç sonu', 'Full-time'], extraTime: ['Uzatmalar', 'Extra time'], shootoutKick: ['Seri penaltı vuruşu', 'Shoot-out kick'], varReview: ['VAR incelemesi', 'VAR review'], varDecision: ['VAR kararı', 'VAR decision'], goalDisallowed: ['Gol iptal', 'Goal disallowed'], handball: ['El', 'Handball'] };
const RR: Record<string, [string, string]> = { secondYellow: ['İkinci sarı kart', 'Second yellow'], dogso: ['Net gol şansını engelleme', 'Denying a goal-scoring chance'], dangerous: ['Tehlikeli müdahale', 'Dangerous tackle'], serious: ['Ağır faul', 'Serious foul play'], violent: ['Şiddet içeren hareket', 'Violent conduct'], unsporting: ['Sportmenlik dışı davranış', 'Unsporting behaviour'], abuse: ['Hakem itirazı', 'Abusing the referee'], fight: ['Kavga', 'Fighting'] };
const tx = (k: string) => (TXT[k] || [k, k])[getLang() === 'en' ? 1 : 0];
const fmt = (sec: number) => { const s = Math.max(0, Math.floor(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Tekrar arşivi: hafif liste (olay dizisi indirilmez), filtre + sayfalama + favori + spoiler tercihi. */
/** Klan savaşı gibi oyun kulüp listesinde olmayan takımlar için güvenli yedek kulüp tanımı (logo/renk okuma hatasını önler). */
const cdOf = (s: any, t: { id: string; name: string; short: string }): any => G.clubDef(s, t.id) || { id: t.id, name: t.name, short: t.short, colors: ['#1d3f8f', '#c9a24a'], emblem: { shape: 0, icon: 0, pattern: 0 }, gender: 'M' };

export function Replays() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate);
  const [kind, setKind] = useState<'all' | 'league' | 'cup' | 'clan' | 'friendly'>('all'); const [season, setSeason] = useState<number | undefined>(undefined); const [n, setN] = useState(20); const [spoil, setSpoil] = useState(RP.spoilerOn());
  const q = RP.list(s, { kind, season, limit: n }); const seasons = [...new Set(Object.values(RP.st(s).rec).map((r) => r.season))].sort((a, b) => b - a);
  const kinds: ['all' | 'league' | 'cup' | 'clan' | 'friendly', string][] = [['all', L('Tümü', 'All')], ['league', L('Lig', 'League')], ['cup', L('Kupalar', 'Cups')]];
  return <Page title={L('Tekrar Arşivi', 'Replay archive')} back>
    <div className="row span2" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {kinds.map(([k, t]) => <button key={k} className={`btn sm${kind === k ? '' : ' sec'}`} onClick={() => { setKind(k); setN(20); }}>{t}</button>)}
      <Select value={season ?? ''} onChange={(e) => { setSeason(e.target.value ? Number(e.target.value) : undefined); setN(20); }} aria-label="season"><option value="">{L('Tüm sezonlar', 'All seasons')}</option>{seasons.map((x) => <option key={x} value={x}>{L('Sezon', 'Season')} {x}</option>)}</Select>
      <label className="sm"><input type="checkbox" checked={spoil} onChange={(e) => { RP.setSpoiler(e.target.checked); setSpoil(e.target.checked); }} /> {L('Sonucu gizle', 'Hide results')}</label></div>
    {q.rows.length === 0 && <div className="card span2 center mut sm">{L('Bu filtrede tekrar kaydı yok. Kayıt, bu güncellemeden sonra oynanan maçlar için tutulur; eski maçlarda yalnız Maç Özeti bulunur.', 'No replay records for this filter. Records are kept for matches played after this update; older matches only have a Match Summary.')}</div>}
    {q.rows.map((r) => <div key={r.key} className="card span2 row" style={{ gap: 8, alignItems: 'center' }}>
      <Emblem club={cdOf(s, r.home)} size={30} /><b className="sm">{r.home.short}</b><b className="gold" style={{ minWidth: 56, textAlign: 'center' }}>{spoil ? '? – ?' : `${r.score[0]} – ${r.score[1]}${r.pens ? ` (${r.pens[0]}-${r.pens[1]})` : ''}`}</b><b className="sm">{r.away.short}</b><Emblem club={cdOf(s, r.away)} size={30} />
      <span className="sp sm mut">{r.comp.name} · {L('Sezon', 'S')}{r.season} · {L('Tur', 'R')}{r.round}</span>
      <button className="btn sm sec" aria-label="favorite" onClick={() => mut((x: G.Save) => { RP.toggleFav(x, r.key); })}>{r.fav ? '★' : '☆'}</button>
      <button className="btn sm" onClick={() => go('replay', { key: r.key })}>▶ {L('Tekrar İzle', 'Watch replay')}</button></div>)}
    {q.total > n && <button className="btn sec span2" onClick={() => setN(n + 20)}>{L('Daha fazla', 'Load more')} ({q.total - n})</button>}
  </Page>;
}

/** Salt okunur tekrar ekranı: yalnız kayıtlı olayları oynatır; hiçbir kariyer verisini değiştirmez. Tek rAF döngüsü, çıkışta temizlenir. */
const TOAST = new Set(['goal', 'penaltyScored', 'sub', 'red', 'secondYellow', 'injury', 'varReview', 'varDecision', 'goalDisallowed', 'offside', 'penaltyAwarded', 'penaltyMissed', 'penaltySaved']);
const lsGet = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }; const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } };
export function ReplayView() {
  const s = useStore((x) => x.save as G.Save), params = (useStore((x) => x.params) || {}) as { key?: string }, back = useStore((x) => x.back), go = useStore((x) => x.go);
  const rec = RP.recOf(s, params.key); const saved = useMemo(() => (params.key ? RP.loadPos(params.key) : null), [params.key]);
  const [mode, setMode] = useState<RP.Mode | null>(null); const [pos, setPos] = useState(0); const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1); const [tab, setTab] = useState<'ev' | 'st'>('ev'); const [spoil] = useState(RP.spoilerOn()); const [mute, setMute] = useState(lsGet('fi.replay.mute', '1') === '1');
  const [trails, setTrails] = useState(lsGet('fi.replay.trails', '1') === '1'); const [ana, setAna] = useState<{ ev: number; manual: boolean } | null>(null); const [, setAnaPh] = useState('');
  const tl = useMemo(() => (rec && mode ? RP.timeline(rec, mode) : null), [rec, mode]); const ctx = useMemo(() => (rec && tl ? RA.makeCtx(rec, tl) : null), [rec, tl]);
  const posRef = useRef(0); const playRef = useRef(false); const speedRef = useRef(1); const trailsRef = useRef(trails); const anaRef = useRef<{ sp: RA.OffSpec; ta: number; manual: boolean } | null>(null);
  playRef.current = playing; speedRef.current = speed; trailsRef.current = trails;
  const cvRef = useRef<HTMLCanvasElement | null>(null); const boxRef = useRef<HTMLDivElement | null>(null); const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => { const el = boxRef.current; if (!el) return; const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; setBox({ w, h }); }); ro.observe(el); return () => ro.disconnect(); }, [mode]);
  const cw = Math.max(0, Math.floor(Math.min(box.w, box.h * 105 / 68))), ch = Math.floor(cw * 68 / 105);
  const colors = useMemo(() => { if (!rec) return { home: '#2b6cb0', away: '#c53030' }; const h = cdOf(s, rec.home) as any, a = cdOf(s, rec.away) as any; return RA.pickColors(h?.colors || [], a?.colors || []); }, [rec?.key]);
  const startAna = (evIdx: number, manual: boolean) => { if (!rec) return; const e = rec.ev.find((x) => x.i === evIdx); const sp = e && RA.offsideSpec(rec, e); if (!sp) return; anaRef.current = { sp, ta: 0, manual }; setAna({ ev: evIdx, manual }); if (manual) setPlaying(false); };
  const endAna = () => { anaRef.current = null; setAna(null); };
  useEffect(() => { if (!tl || !ctx || !cw) return; const cv = cvRef.current; if (!cv) return; const dpr0 = Math.min(2, window.devicePixelRatio || 1); let dpr = dpr0; const apply = () => { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }; apply(); const g = cv.getContext('2d')!; let raf = 0, last = performance.now(), lastUi = 0, slow = 0, nF = 0; RA.perfReset();
    const loop = (now: number) => { raf = requestAnimationFrame(loop); const raw = now - last; last = now; RA.perfNote(raw); const dt = Math.min(raw, 100) / 1000;
      if (raw > 28) slow++; if (++nF % 90 === 0) { if (slow > 60 && dpr > 1) { dpr = 1; apply(); } slow = 0; }
      const A = anaRef.current;
      if (A) { if (A.manual || playRef.current) A.ta += dt * speedRef.current; if (A.ta >= RA.OFF_TOTAL) { anaRef.current = null; setAna(null); } }
      else if (playRef.current) { const p0 = posRef.current; let np = p0 + dt * speedRef.current; let hit: RP.TL | undefined; for (const it of tl.items) { if (it.at > p0 && it.at <= np && RA.isOffsideEv(it.ev) && it.ev.d?.line != null) { hit = it; break; } } if (hit) { np = hit.at; const sp = RA.offsideSpec(rec!, hit.ev); if (sp) { anaRef.current = { sp, ta: 0, manual: false }; setAna({ ev: hit.ev.i, manual: false }); } } if (np >= tl.duration) { np = tl.duration; setPlaying(false); } posRef.current = np; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); const cur = anaRef.current; if (cur) { const ph = RA.offsideFrame(cur.sp, cur.ta).phase; setAnaPh((o) => (o === ph ? o : ph)); } const look = { home: colors.home, away: colors.away, trails: trailsRef.current, effects: dpr > 1 };
      if (cur) RA.draw(g, cw, ch, null, look, { sp: cur.sp, fr: RA.offsideFrame(cur.sp, cur.ta), look }); else RA.draw(g, cw, ch, RA.frameAt(ctx, posRef.current), look);
      if (now - lastUi > 100) { lastUi = now; setPos((p) => (Math.abs(p - posRef.current) > 0.02 ? posRef.current : p)); } };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [tl, ctx, cw, ch, colors]);
  const sref = useRef({ key: '', mode: '' as string }); sref.current = { key: rec?.key || '', mode: mode || '' };
  useEffect(() => { const keep = () => { const c = sref.current; if (c.key && c.mode && posRef.current > 0) RP.savePos(c.key, c.mode as RP.Mode, posRef.current); }; const vis = () => { if (document.visibilityState !== 'visible') { keep(); setPlaying(false); } }; const hide = () => { keep(); setPlaying(false); }; document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', hide); return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', hide); keep(); }; }, []);
  const seek = (v: number) => { endAna(); posRef.current = v; setPos(v); };
  if (!rec) return <Page title={L('Maç Tekrarı', 'Match replay')} back><div className="card center"><b>{L('Tekrar kaydı yok', 'No replay record')}</b><p className="sm mut">{L('Bu maç için kayıtlı olay verisi bulunamadı.', 'No recorded event data exists for this match.')}</p></div></Page>;
  const hd = cdOf(s, rec.home), ad = cdOf(s, rec.away);
  if (!mode || !tl) { const sup = RP.supported(rec); const est = (m: RP.Mode) => RP.timeline(rec, m).duration; const opts: [RP.Mode, string, string][] = [['full', L('Tam Maç Tekrarı', 'Full match replay'), L('Olay temelli animasyon', 'Event-based animation')], ['summary', L('Maç Özeti', 'Match summary'), ''], ['goals', L('Goller', 'Goals'), rec.ev.some(RP.isGoal) ? '' : L('Bu maçta gol yok', 'No goals in this match')]];
    return <Page title={L('Maç Tekrarı', 'Match replay')} back><div className="card span2 center"><b>{rec.home.short} – {rec.away.short}</b> <span className="sm mut">· {rec.comp.name} · {L('Sezon', 'S')}{rec.season} {L('Tur', 'R')}{rec.round}</span>
      <div className="col" style={{ gap: 8, marginTop: 10, maxWidth: 420, marginInline: 'auto' }}>{opts.map(([m, t, note]) => <button key={m} className="btn" disabled={!sup.includes(m)} onClick={() => { setMode(m); setPos(0); posRef.current = 0; setPlaying(true); }}>{t} <small>· ≈{fmt(est(m))}{note ? ` · ${note}` : ''}</small></button>)}
        {saved && <button className="btn sec" onClick={() => { setMode(saved.mode); setPos(saved.pos); posRef.current = saved.pos; setPlaying(false); }}>{L('Kaldığın yerden', 'Resume')} ({fmt(saved.pos)})</button>}</div>
      <p className="sm mut" style={{ marginTop: 8 }}>{L('Bu bir tekrardır: kariyerini, ödülleri veya istatistikleri etkilemez. Motor oyuncu hareketini kaydetmediği için saha yerleşimi temsilidir; olaylar, skor ve top konumları kayıtlıdır.', 'This is a replay: it does not affect your career. The engine does not record player movement, so player placement is representative; events, score and ball positions are recorded.')}</p></div></Page>; }
  const v = RP.viewAt(tl, pos); const ev = [...v.shown].reverse(); const nm = (id?: string) => (id && rec.names[id]) || '';
  const done = v.finished && pos >= tl.duration - 0.001; const sc = v.score;
  const last = v.shown[v.shown.length - 1]; const toast = last && TOAST.has(last.ev.ty) && pos - last.at < 3.5 && pos >= last.at ? last : null;
  const close = () => { if (rec && posRef.current > 0 && !done) RP.savePos(rec.key, mode, posRef.current); else RP.clearPos(rec.key); endAna(); back(); };
  const A = anaRef.current; const pend = (ev: RP.RepEv) => !!(A && A.sp.ev.i === ev.i && A.ta < RA.OFF_T.run + RA.OFF_T.freeze + RA.OFF_T.fly); const verdict = A ? A.ta >= RA.OFF_T.run + RA.OFF_T.freeze + RA.OFF_T.fly : false; const vt = A ? RA.offsideVerdictText(A.sp) : null;
  const playClip = (at: number) => { seek(Math.max(0, at - 3)); setPlaying(true); };
  const toggleTrails = () => { const n = !trails; setTrails(n); lsSet('fi.replay.trails', n ? '1' : '0'); };
  return <div className="rpv" style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%', minHeight: 0 }}>
    <div className="row" style={{ gap: 8, alignItems: 'center', justifyContent: 'center' }}><Emblem club={hd} size={28} /><b>{rec.home.short}</b><b className="gold big">{sc[0]} – {sc[1]}</b><b>{rec.away.short}</b><Emblem club={ad} size={28} /><span className="sm">{v.minute}'</span><span className="tag" style={{ background: '#b8860b', color: '#10182c', padding: '2px 8px', borderRadius: 8, fontWeight: 700 }}>{L('MAÇ TEKRARI', 'MATCH REPLAY')}</span><span className="sm mut">{rec.comp.name}</span></div>
    <div style={{ minHeight: 26, display: 'flex', justifyContent: 'center' }}>{toast && <div className="center sm" style={{ background: 'rgba(16,24,44,.95)', border: '1px solid #b8860b', borderRadius: 8, padding: '3px 10px', alignSelf: 'center', maxWidth: '70%' }}>{toast.ev.ty === 'sub' ? <><span style={{ color: '#ff6b6b' }}>▼ {nm(toast.ev.o)}</span> · <span style={{ color: '#6ee7a0' }}>▲ {nm(toast.ev.p)}</span>{toast.ev.d?.reason ? ` · ${String(toast.ev.d.reason)}` : ''}</> : (pend(toast.ev) ? L('Pas anında ofsayt konumu inceleniyor', 'Checking offside position at the moment of the pass') : RA.describe(rec, toast.ev))}</div>}</div>
    <div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
      <div style={{ flex: '0 0 66%', minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div ref={boxRef} style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <div style={{ position: 'relative', width: cw, height: ch, border: '1px solid #b8860b', borderRadius: 8, overflow: 'hidden' }}>
            <canvas ref={cvRef} style={{ width: cw, height: ch, display: 'block' }} aria-label="pitch" />
          </div></div>
        {A ? <div style={{ minHeight: 34, padding: '3px 8px', background: verdict ? 'rgba(60,20,32,.94)' : 'rgba(10,20,38,.9)', borderRadius: 8, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {verdict && vt ? <><b style={{ color: '#ff6b6b' }}>{vt.head}</b> <span className="sm">{vt.sub}</span></> : <span className="sm">{L('Pas anında ofsayt konumu inceleniyor', 'Checking offside position at the moment of the pass')}</span>}<span className="sm mut">· {L('Temsili 2D çizgi', 'Representative 2D line')}</span>
          <button className="btn sm sec" onClick={endAna}>{A.manual ? L('Kapat', 'Close') : L('Atla', 'Skip')}</button></div>
          : <div className="sm mut center" style={{ minHeight: 34 }}>{L('Olay temelli animasyon — oyuncu yerleşimi temsilidir', 'Event-based animation — player placement is representative')}</div>}</div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="row" style={{ gap: 6 }}><button className={`btn sm${tab === 'ev' ? '' : ' sec'}`} onClick={() => setTab('ev')}>{L('Olay akışı', 'Events')}</button><button className={`btn sm${tab === 'st' ? '' : ' sec'}`} onClick={() => setTab('st')}>{L('İstatistik', 'Stats')}</button></div>
        <div style={{ overflowY: 'auto', flex: 1, minHeight: 0 }}>{tab === 'ev' ? ev.map((x, k) => { const off = RA.isOffsideEv(x.ev); const canAna = off && x.ev.d?.line != null; return <div key={x.ev.i} className="row sm" style={{ gap: 6, padding: '2px 4px', borderRadius: 6, background: k === 0 ? 'rgba(184,134,11,.22)' : 'transparent' }}><b style={{ width: 30 }}>{x.ev.m}'</b><Icon name={(IC[x.ev.ty] || 'clock') as any} size={13} /><span className="sp">{pend(x.ev) ? L('Pas anında ofsayt konumu inceleniyor', 'Checking offside position at the moment of the pass') : RA.describe(rec, x.ev)}{x.ev.ty === 'sub' && x.ev.o ? ` ⇄ ${nm(x.ev.o)}` : ''}{x.ev.ty === 'goal' && x.ev.a ? ` · ${L('asist', 'assist')} ${nm(x.ev.a)}` : ''}{x.ev.d?.redReason ? ` · ${(RR[String(x.ev.d.redReason)] || [''])[getLang() === 'en' ? 1 : 0] || ''}` : ''}{off && !canAna ? ` · ${L('Bu pozisyonun çizgi analizi için hareket kaydı bulunmuyor', 'No movement record for a line analysis of this play')}` : ''}</span>
          {KEYSET.has(x.ev.ty) || canAna ? <button className="btn sm sec" aria-label="clip" onClick={() => (canAna ? startAna(x.ev.i, true) : playClip(x.at))}>▶</button> : null}</div>; })
          : done ? [[L('Şut', 'Shots'), rec.stats.shots], [L('İsabetli', 'On target'), rec.stats.onT], [L('Korner', 'Corners'), rec.stats.corners], [L('Faul', 'Fouls'), rec.stats.fouls]].map(([k, a]: any) => <div key={k} className="row sm"><b style={{ width: 30 }}>{a[0]}</b><span className="sp center mut">{k}</span><b style={{ width: 30, textAlign: 'end' }}>{a[1]}</b></div>) : <p className="sm mut">{L('Kesin maç sonu istatistikleri maç bitince gösterilir.', 'Final stats are shown at the end.')}</p>}
          {done && tab === 'ev' && <div className="card center"><b>{L('Final', 'Final')}: {rec.score[0]} – {rec.score[1]}{rec.pens ? ` (${rec.pens[0]}-${rec.pens[1]} pen.)` : ''}</b><div className="row" style={{ gap: 6, justifyContent: 'center', marginTop: 4 }}><button className="btn sm" onClick={() => { seek(0); setPlaying(true); }}>{L('Yeniden İzle', 'Watch again')}</button><button className="btn sm sec" onClick={() => { const i = (s.history || []).findIndex((h) => h.rk === rec.key); if (i >= 0) go('matchsummary', { i }); }}>{L('Maç Detayları', 'Match details')}</button></div></div>}</div></div></div>
    <div className="row" style={{ gap: 6, alignItems: 'center' }}>
      <button className="btn sm sec" onClick={close} aria-label="close">✕</button><button className="btn sm sec" onClick={() => { seek(0); setPlaying(true); }} aria-label="restart">⏮</button><button className="btn sm sec" onClick={() => seek(RP.prevKey(tl, pos))} aria-label="prev">◀◀</button><button className="btn sm sec" onClick={() => seek(Math.max(0, pos - 5))} aria-label="back5">−5</button>
      <button className="btn sm" onClick={() => { if (anaRef.current?.manual) endAna(); setPlaying((p) => (pos >= tl.duration ? (seek(0), true) : !p)); }} aria-label="play">{playing ? '❚❚' : '▶'}</button><button className="btn sm sec" onClick={() => seek(Math.min(tl.duration, pos + 5))} aria-label="fwd5">+5</button><button className="btn sm sec" onClick={() => seek(RP.nextKey(tl, pos))} aria-label="next">▶▶</button>
      <input type="range" min={0} max={tl.duration} step={0.1} value={pos} onChange={(e) => seek(Number(e.target.value))} style={{ flex: 1, minWidth: 40 }} aria-label="timeline" /><span className="sm" style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{fmt(pos)} / {fmt(tl.duration)}</span>
      {[1, 2, 4].map((x) => <button key={x} className={`btn sm${speed === x ? '' : ' sec'}`} onClick={() => setSpeed(x)}>{x}x</button>)}<button className={`btn sm${trails ? '' : ' sec'}`} onClick={toggleTrails} aria-label="trails">{L('İz', 'Trail')}</button><button className="btn sm sec" onClick={() => { const n = !mute; setMute(n); lsSet('fi.replay.mute', n ? '1' : '0'); }} aria-label="sound">{mute ? '🔇' : '🔊'}</button></div>
  </div>;
}
const KEYSET = new Set(['goal', 'penaltyScored', 'penaltyAwarded', 'save', 'post', 'red', 'secondYellow', 'goalDisallowed', 'bigChance', 'penaltyMissed', 'penaltySaved']);
