import React, { useSyncExternalStore } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as MS from '../game/matchservice';
import * as AB from '../game/autoBanner';

/** Global mini canlı maç kartı: tüm ekranlarda (Transfer/Finans/Klan dahil) görünür; ekran 'live' iken gizlenir. */
/** Kırmızı canlı yayın simgesi (yazı yok): nokta + yayılan halkalar. */
const LiveDot = () => <svg width="14" height="14" viewBox="0 0 24 24" role="img" aria-label="live" style={{ flex: 'none', animation: 'mmblink 1.4s infinite' }}><circle cx="12" cy="12" r="4" fill="#ef4444" /><path d="M6.5 6.5a8 8 0 0 0 0 11M17.5 6.5a8 8 0 0 1 0 11" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" /></svg>;
export function MiniMatch() {
  useSyncExternalStore(MS.subscribe, MS.version); useSyncExternalStore(AB.subscribe, AB.version); const ban = AB.get();
  const screen = useStore((s) => s.screen), go = useStore((s) => s.go); const sv = MS.get(); const tr = getLang() === 'tr';
  if (ban && (!sv || sv.finished) && !['live', 'report', 'splash', 'lang', 'auth'].includes(screen)) return (<button className="minimatch" onClick={() => go('matchsummary', { i: 0 })} aria-label={tr ? 'Otomatik maç' : 'Auto match'} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top,0px) + 44px)', right: 'calc(50% - min(50%, 280px) + 10px)', zIndex: 60, minHeight: 0, lineHeight: 1.2, display: 'inline-flex', alignItems: 'center', gap: 5, padding: '1px 2px', border: 'none', background: 'transparent', color: ban.flash ? '#86efac' : 'var(--txt, #fff)', font: 'inherit', fontSize: 12, textShadow: '0 1px 3px #000a', transition: 'color .3s' }}>
    <style>{'@keyframes mmpop{0%{transform:scale(.5);opacity:.2}60%{transform:scale(1.5)}100%{transform:scale(1);opacity:1}}@keyframes mmblink{50%{opacity:.3}}'}</style>
    {ban.phase === 'final' ? <span style={{ color: '#fbbf24', fontWeight: 700, fontSize: 10 }}>{tr ? 'BİTTİ' : 'FT'}</span> : <span aria-label={tr ? 'Canlı yayın' : 'Live'} style={{ width: 8, height: 8, borderRadius: 8, background: '#ef4444', boxShadow: '0 0 6px #ef4444', animation: 'mmblink 1.2s infinite', display: 'inline-block' }} />}
    <span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{ban.home} <span key={ban.pop} style={{ display: 'inline-block', animation: 'mmpop .6s ease-out', color: ban.flash ? '#bbf7d0' : undefined }}>{ban.sc[0]} – {ban.sc[1]}</span> {ban.away}</span>
    <span style={{ opacity: 0.8, fontSize: 10 }}>{ban.phase === 'live' && ban.min != null ? `${ban.min}'` : (tr ? `${ban.round}. hf` : `R${ban.round}`)}</span></button>);
  if (!sv || screen === 'live' || screen === 'report' || screen === 'splash' || screen === 'lang' || screen === 'auth') return null;
  const snap = sv.engine.snapshot(); const h = sv.cfg.home.short || sv.cfg.home.name, a = sv.cfg.away.short || sv.cfg.away.name; const min = sv.engine.displayMinute;
  const open = () => { if (sv.finished && sv.result) { const r = { result: sv.result, cfg: sv.cfg, mySide: sv.side }; MS.dismiss(); go('report', r); } else go('live', { fixtureId: sv.fixtureId }); };
  return (<button className="minimatch" onClick={open} aria-label={tr ? 'Canlı maç' : 'Live match'} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top,0px) + 44px)', right: 'calc(50% - min(50%, 280px) + 10px)', zIndex: 60, minHeight: 0, display: 'inline-flex', alignItems: 'center', gap: 5, padding: '1px 2px', border: 'none', background: 'transparent', color: 'var(--txt, #fff)', font: 'inherit', fontSize: 12, textShadow: '0 1px 3px #000a' }}>
    {sv.finished ? <span style={{ color: '#fbbf24', fontWeight: 700, fontSize: 10 }}>{tr ? 'BİTTİ' : 'FT'}</span> : <span aria-label={tr ? 'Canlı yayın' : 'Live'} style={{ width: 8, height: 8, borderRadius: 8, background: '#ef4444', boxShadow: '0 0 6px #ef4444', animation: 'mmblink 1.2s infinite', display: 'inline-block' }} />}<style>{'@keyframes mmblink{50%{opacity:.3}}'}</style>
    <span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{h} {snap.score[0]} – {snap.score[1]} {a}</span>
    <span style={{ opacity: 0.85, fontSize: 10 }}>{sv.finished ? (tr ? 'Raporu aç' : 'Open report') : `${min}'${sv.paused ? ' ⏸' : ''}`}</span></button>);
}
