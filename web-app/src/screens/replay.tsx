import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as RP from '../game/replay';
import { Icon, Emblem } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'en' ? en : tr);
const IC: Record<string, string> = { goal: 'ball', penaltyScored: 'ball', yellow: 'redcard', secondYellow: 'redcard', red: 'redcard', injury: 'injury', sub: 'swap', shot: 'target', save: 'glove', post: 'target', corner: 'corner', foul: 'warn', varReview: 'shield', varDecision: 'shield' };
const TXT: Record<string, [string, string]> = { kickoff: ['Başlama vuruşu', 'Kick-off'], goal: ['GOL', 'GOAL'], shot: ['Şut', 'Shot'], save: ['Kurtarış', 'Save'], post: ['Direk', 'Post'], block: ['Bloke', 'Blocked'], miss: ['Auta', 'Off target'], bigChance: ['Büyük fırsat', 'Big chance'], corner: ['Korner', 'Corner'], offside: ['Ofsayt', 'Offside'], foul: ['Faul', 'Foul'], freeKick: ['Serbest vuruş', 'Free kick'], penaltyAwarded: ['Penaltı kararı', 'Penalty awarded'], penaltyScored: ['Penaltıdan gol', 'Penalty goal'], penaltyMissed: ['Penaltı kaçtı', 'Penalty missed'], penaltySaved: ['Penaltı kurtarıldı', 'Penalty saved'], penaltyCancelled: ['Penaltı iptal', 'Penalty cancelled'], penaltyRetake: ['Penaltı tekrarı', 'Penalty retake'], yellow: ['Sarı kart', 'Yellow card'], secondYellow: ['İkinci sarı · kırmızı', 'Second yellow · red'], red: ['Kırmızı kart', 'Red card'], injury: ['Sakatlık', 'Injury'], sub: ['Oyuncu değişikliği', 'Substitution'], halftime: ['Devre arası', 'Half-time'], fulltime: ['Maç sonu', 'Full-time'], extraTime: ['Uzatmalar', 'Extra time'], shootoutKick: ['Seri penaltı vuruşu', 'Shoot-out kick'], varReview: ['VAR incelemesi', 'VAR review'], varDecision: ['VAR kararı', 'VAR decision'], goalDisallowed: ['Gol iptal', 'Goal disallowed'], handball: ['El', 'Handball'] };
const RR: Record<string, [string, string]> = { secondYellow: ['İkinci sarı kart', 'Second yellow'], dogso: ['Net gol şansını engelleme', 'Denying a goal-scoring chance'], dangerous: ['Tehlikeli müdahale', 'Dangerous tackle'], serious: ['Ağır faul', 'Serious foul play'], violent: ['Şiddet içeren hareket', 'Violent conduct'], unsporting: ['Sportmenlik dışı davranış', 'Unsporting behaviour'], abuse: ['Hakem itirazı', 'Abusing the referee'], fight: ['Kavga', 'Fighting'] };
const tx = (k: string) => (TXT[k] || [k, k])[getLang() === 'en' ? 1 : 0];
const fmt = (sec: number) => { const s = Math.max(0, Math.floor(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Tekrar arşivi: hafif liste (olay dizisi indirilmez), filtre + sayfalama + favori + spoiler tercihi. */
export function Replays() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate);
  const [kind, setKind] = useState<'all' | 'league' | 'cup' | 'clan' | 'friendly'>('all'); const [season, setSeason] = useState<number | undefined>(undefined); const [n, setN] = useState(20); const [spoil, setSpoil] = useState(RP.spoilerOn());
  const q = RP.list(s, { kind, season, limit: n }); const seasons = [...new Set(Object.values(RP.st(s).rec).map((r) => r.season))].sort((a, b) => b - a);
  const kinds: ['all' | 'league' | 'cup' | 'clan' | 'friendly', string][] = [['all', L('Tümü', 'All')], ['league', L('Lig', 'League')], ['cup', L('Kupalar', 'Cups')]];
  return <Page title={L('Tekrar Arşivi', 'Replay archive')} back>
    <div className="row span2" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {kinds.map(([k, t]) => <button key={k} className={`btn sm${kind === k ? '' : ' sec'}`} onClick={() => { setKind(k); setN(20); }}>{t}</button>)}
      <select value={season ?? ''} onChange={(e) => { setSeason(e.target.value ? Number(e.target.value) : undefined); setN(20); }} aria-label="season"><option value="">{L('Tüm sezonlar', 'All seasons')}</option>{seasons.map((x) => <option key={x} value={x}>{L('Sezon', 'Season')} {x}</option>)}</select>
      <label className="sm"><input type="checkbox" checked={spoil} onChange={(e) => { RP.setSpoiler(e.target.checked); setSpoil(e.target.checked); }} /> {L('Sonucu gizle', 'Hide results')}</label></div>
    {q.rows.length === 0 && <div className="card span2 center mut sm">{L('Bu filtrede tekrar kaydı yok. Kayıt, bu güncellemeden sonra oynanan maçlar için tutulur; eski maçlarda yalnız Maç Özeti bulunur.', 'No replay records for this filter. Records are kept for matches played after this update; older matches only have a Match Summary.')}</div>}
    {q.rows.map((r) => <div key={r.key} className="card span2 row" style={{ gap: 8, alignItems: 'center' }}>
      <Emblem club={G.clubDef(s, r.home.id)} size={30} /><b className="sm">{r.home.short}</b><b className="gold" style={{ minWidth: 56, textAlign: 'center' }}>{spoil ? '? – ?' : `${r.score[0]} – ${r.score[1]}${r.pens ? ` (${r.pens[0]}-${r.pens[1]})` : ''}`}</b><b className="sm">{r.away.short}</b><Emblem club={G.clubDef(s, r.away.id)} size={30} />
      <span className="sp sm mut">{r.comp.name} · {L('Sezon', 'S')}{r.season} · {L('Tur', 'R')}{r.round}</span>
      <button className="btn sm sec" aria-label="favorite" onClick={() => mut((x: G.Save) => { RP.toggleFav(x, r.key); })}>{r.fav ? '★' : '☆'}</button>
      <button className="btn sm" onClick={() => go('replay', { key: r.key })}>▶ {L('Tekrar İzle', 'Watch replay')}</button></div>)}
    {q.total > n && <button className="btn sec span2" onClick={() => setN(n + 20)}>{L('Daha fazla', 'Load more')} ({q.total - n})</button>}
  </Page>;
}

/** Salt okunur tekrar ekranı: yalnız kayıtlı olayları oynatır; hiçbir kariyer verisini değiştirmez. Zamanlayıcı çıkışta temizlenir. */
export function ReplayView() {
  const s = useStore((x) => x.save as G.Save), params = (useStore((x) => x.params) || {}) as { key?: string }, back = useStore((x) => x.back), go = useStore((x) => x.go);
  const rec = RP.recOf(s, params.key); const saved = useMemo(() => (params.key ? RP.loadPos(params.key) : null), [params.key]);
  const [mode, setMode] = useState<RP.Mode | null>(null); const [pos, setPos] = useState(0); const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1); const [tab, setTab] = useState<'ev' | 'st'>('ev'); const [spoil] = useState(RP.spoilerOn()); const [mute, setMute] = useState(true);
  const tl = useMemo(() => (rec && mode ? RP.timeline(rec, mode) : null), [rec, mode]); const posRef = useRef(0); posRef.current = pos;
  useEffect(() => { if (!playing || !tl) return; let last = Date.now(); const id = setInterval(() => { const now = Date.now(); const dt = (now - last) / 1000; last = now; setPos((p) => { const np = Math.min(tl.duration, p + dt * speed); if (np >= tl.duration) setPlaying(false); return np; }); }, 100); return () => clearInterval(id); }, [playing, tl, speed]);
  useEffect(() => { const save = () => { if (rec && mode && posRef.current > 0) RP.savePos(rec.key, mode, posRef.current); setPlaying(false); }; const vis = () => { if (document.visibilityState !== 'visible') save(); }; document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', save); return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', save); save(); }; }, [rec?.key, mode]);
  if (!rec) return <Page title={L('Maç Tekrarı', 'Match replay')} back><div className="card center"><b>{L('Tekrar kaydı yok', 'No replay record')}</b><p className="sm mut">{L('Bu maç için kayıtlı olay verisi bulunamadı.', 'No recorded event data exists for this match.')}</p></div></Page>;
  const hd = G.clubDef(s, rec.home.id), ad = G.clubDef(s, rec.away.id);
  if (!mode || !tl) { const sup = RP.supported(rec); const est = (m: RP.Mode) => RP.timeline(rec, m).duration; const opts: [RP.Mode, string, string][] = [['full', L('Tam Maç Tekrarı', 'Full match replay'), L('Olay temelli animasyon', 'Event-based animation')], ['summary', L('Maç Özeti', 'Match summary'), ''], ['goals', L('Goller', 'Goals'), rec.ev.some(RP.isGoal) ? '' : L('Bu maçta gol yok', 'No goals in this match')]];
    return <Page title={L('Maç Tekrarı', 'Match replay')} back><div className="card span2 center"><b>{rec.home.short} – {rec.away.short}</b> <span className="sm mut">· {rec.comp.name} · {L('Sezon', 'S')}{rec.season} {L('Tur', 'R')}{rec.round}</span>
      <div className="col" style={{ gap: 8, marginTop: 10, maxWidth: 420, marginInline: 'auto' }}>{opts.map(([m, t, note]) => <button key={m} className="btn" disabled={!sup.includes(m)} onClick={() => { setMode(m); setPos(0); setPlaying(true); }}>{t} <small>· ≈{fmt(est(m))}{note ? ` · ${note}` : ''}</small></button>)}
        {saved && <button className="btn sec" onClick={() => { setMode(saved.mode); setPos(saved.pos); setPlaying(false); }}>{L('Kaldığın yerden', 'Resume')} ({fmt(saved.pos)})</button>}</div>
      <p className="sm mut" style={{ marginTop: 8 }}>{L('Bu bir tekrardır: kariyerini, ödülleri veya istatistikleri etkilemez. Hareket kaydı tutulmadığı için animasyon olay temellidir.', 'This is a replay: it does not affect your career, rewards or stats. No movement was recorded, so the animation is event-based.')}</p></div></Page>; }
  const v = RP.viewAt(tl, pos); const ev = [...v.shown].reverse(); const nm = (id?: string) => (id && rec.names[id]) || '';
  const done = v.finished && pos >= tl.duration - 0.001; const sc = spoil && !done && false ? ['?', '?'] : v.score;
  const bx = v.ball ? (v.ball.x * 100) : 50, by = v.ball ? (v.ball.y * 100) : 50;
  const close = () => { if (rec && posRef.current > 0 && !done) RP.savePos(rec.key, mode, posRef.current); else RP.clearPos(rec.key); back(); };
  return <div className="rpv" style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%', minHeight: 0 }}>
    <div className="row" style={{ gap: 8, alignItems: 'center', justifyContent: 'center' }}><Emblem club={hd} size={28} /><b>{rec.home.short}</b><b className="gold big">{sc[0]} – {sc[1]}</b><b>{rec.away.short}</b><Emblem club={ad} size={28} /><span className="sm">{v.minute}'</span><span className="tag" style={{ background: '#b8860b', color: '#10182c', padding: '2px 8px', borderRadius: 8, fontWeight: 700 }}>{L('MAÇ TEKRARI', 'MATCH REPLAY')}</span></div>
    <div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
      <div style={{ flex: '0 0 62%', minWidth: 0 }}><svg viewBox="0 0 105 68" style={{ width: '100%', maxHeight: '100%', background: '#0b3d2e', borderRadius: 8, border: '1px solid #b8860b' }} aria-label="pitch"><rect x="1" y="1" width="103" height="66" fill="none" stroke="#ffffff55" /><line x1="52.5" y1="1" x2="52.5" y2="67" stroke="#ffffff55" /><circle cx="52.5" cy="34" r="9" fill="none" stroke="#ffffff55" /><rect x="1" y="14" width="16" height="40" fill="none" stroke="#ffffff55" /><rect x="88" y="14" width="16" height="40" fill="none" stroke="#ffffff55" />
        {v.ball && <circle cx={bx * 1.05} cy={by * 0.68} r="1.8" fill="#ffd54a" />}</svg>
        <div className="sm mut center">{L('Olay temelli animasyon — hareket kaydı yok', 'Event-based animation — no movement data')}</div></div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="row" style={{ gap: 6 }}><button className={`btn sm${tab === 'ev' ? '' : ' sec'}`} onClick={() => setTab('ev')}>{L('Olay akışı', 'Events')}</button><button className={`btn sm${tab === 'st' ? '' : ' sec'}`} onClick={() => setTab('st')}>{L('İstatistik', 'Stats')}</button></div>
        <div style={{ overflowY: 'auto', flex: 1, minHeight: 0 }}>{tab === 'ev' ? ev.map((x) => <div key={x.ev.i} className="row sm" style={{ gap: 6, padding: '2px 0' }}><b style={{ width: 30 }}>{x.ev.m}'</b><Icon name={IC[x.ev.ty] || 'dot'} size={13} /><span className="sp">{tx(x.ev.ty)} <b>{nm(x.ev.p)}</b>{x.ev.ty === 'sub' && x.ev.o ? ` ⇄ ${nm(x.ev.o)}` : ''}{x.ev.ty === 'goal' && x.ev.a ? ` · ${nm(x.ev.a)}` : ''}{x.ev.d?.redReason ? ` · ${(RR[String(x.ev.d.redReason)] || [''])[getLang() === 'en' ? 1 : 0] || ''}` : ''}</span></div>)
          : done ? [[L('Şut', 'Shots'), rec.stats.shots], [L('İsabetli', 'On target'), rec.stats.onT], [L('Korner', 'Corners'), rec.stats.corners], [L('Faul', 'Fouls'), rec.stats.fouls]].map(([k, a]: any) => <div key={k} className="row sm"><b style={{ width: 30 }}>{a[0]}</b><span className="sp center mut">{k}</span><b style={{ width: 30, textAlign: 'end' }}>{a[1]}</b></div>) : <p className="sm mut">{L('Kesin maç sonu istatistikleri maç bitince gösterilir.', 'Final stats are shown at the end.')}</p>}
          {done && tab === 'ev' && <div className="card center"><b>{L('Final', 'Final')}: {rec.score[0]} – {rec.score[1]}{rec.pens ? ` (${rec.pens[0]}-${rec.pens[1]} pen.)` : ''}</b><div className="row" style={{ gap: 6, justifyContent: 'center', marginTop: 4 }}><button className="btn sm" onClick={() => { setPos(0); setPlaying(true); }}>{L('Yeniden İzle', 'Watch again')}</button><button className="btn sm sec" onClick={() => { const i = (s.history || []).findIndex((h) => h.rk === rec.key); if (i >= 0) go('matchsummary', { i }); }}>{L('Maç Detayları', 'Match details')}</button></div></div>}</div></div></div>
    <div className="row" style={{ gap: 6, alignItems: 'center' }}>
      <button className="btn sm sec" onClick={close} aria-label="close">✕</button><button className="btn sm sec" onClick={() => { setPos(0); setPlaying(true); }} aria-label="restart">⏮</button><button className="btn sm sec" onClick={() => setPos(RP.prevKey(tl, pos))} aria-label="prev">◀◀</button>
      <button className="btn sm" onClick={() => setPlaying((p) => (pos >= tl.duration ? (setPos(0), true) : !p))} aria-label="play">{playing ? '❚❚' : '▶'}</button><button className="btn sm sec" onClick={() => setPos(RP.nextKey(tl, pos))} aria-label="next">▶▶</button>
      <input type="range" min={0} max={tl.duration} step={0.1} value={pos} onChange={(e) => setPos(Number(e.target.value))} style={{ flex: 1 }} aria-label="timeline" /><span className="sm">{fmt(pos)} / {fmt(tl.duration)}</span>
      {[1, 2, 4].map((x) => <button key={x} className={`btn sm${speed === x ? '' : ' sec'}`} onClick={() => setSpeed(x)}>{x}x</button>)}<button className="btn sm sec" onClick={() => setMute((m) => !m)} aria-label="sound">{mute ? '🔇' : '🔊'}</button></div>
  </div>;
}
