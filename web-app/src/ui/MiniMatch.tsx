import React, { useSyncExternalStore } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as MS from '../game/matchservice';
import * as AB from '../game/autoBanner';

/** Global mini canlı maç kartı: tüm ekranlarda (Transfer/Finans/Klan dahil) görünür; ekran 'live' iken gizlenir. */
export function MiniMatch() {
  useSyncExternalStore(MS.subscribe, MS.version); useSyncExternalStore(AB.subscribe, AB.version); const ban = AB.get();
  const screen = useStore((s) => s.screen), go = useStore((s) => s.go); const sv = MS.get(); const tr = getLang() === 'tr';
  if (ban && (!sv || sv.finished) && !['live', 'report', 'splash', 'lang', 'auth'].includes(screen)) return (<button className="minimatch" onClick={() => go('matchsummary', { i: 0 })} aria-label={tr ? 'Otomatik maç' : 'Auto match'} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top,0px) + 6px)', left: 8, right: 8, zIndex: 60, minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 12, background: 'rgba(15,23,42,.94)', color: '#fff', border: '1px solid rgba(255,255,255,.15)' }}>
    <style>{'@keyframes mmpop{0%{transform:scale(.5);opacity:.2}60%{transform:scale(1.35)}100%{transform:scale(1);opacity:1}}'}</style>
    <span style={{ color: ban.phase === 'final' ? '#fbbf24' : '#ef4444', fontWeight: 700, fontSize: 11 }}>{ban.phase === 'final' ? (tr ? 'BİTTİ' : 'FT') : (tr ? 'CANLI' : 'LIVE')}</span>
    <b style={{ flex: 1, textAlign: 'center' }}>{ban.home} <span key={ban.pop} style={{ display: 'inline-block', animation: 'mmpop .5s ease-out' }}>{ban.sc[0]} – {ban.sc[1]}</span> {ban.away}</b>
    <span className="sm" style={{ opacity: 0.85 }}>{tr ? `${ban.round}. hafta` : `Round ${ban.round}`}</span></button>);
  if (!sv || screen === 'live' || screen === 'report' || screen === 'splash' || screen === 'lang' || screen === 'auth') return null;
  const snap = sv.engine.snapshot(); const h = sv.cfg.home.short || sv.cfg.home.name, a = sv.cfg.away.short || sv.cfg.away.name; const min = sv.engine.displayMinute;
  const open = () => { if (sv.finished && sv.result) { const r = { result: sv.result, cfg: sv.cfg, mySide: sv.side }; MS.dismiss(); go('report', r); } else go('live', { fixtureId: sv.fixtureId }); };
  return (<button className="minimatch" onClick={open} aria-label={tr ? 'Canlı maç' : 'Live match'} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top,0px) + 6px)', left: 8, right: 8, zIndex: 60, minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 12, border: '1px solid #d4af37', background: 'linear-gradient(90deg,#0b1636,#13234d)', color: '#fff', font: 'inherit', cursor: 'pointer' }}>
    <span style={{ color: sv.finished ? '#fbbf24' : '#ef4444', fontWeight: 700, fontSize: 11 }}>{sv.finished ? (tr ? 'BİTTİ' : 'FT') : (tr ? 'CANLI' : 'LIVE')}</span>
    <b style={{ flex: 1, textAlign: 'center' }}>{h} {snap.score[0]} – {snap.score[1]} {a}</b>
    <span className="sm" style={{ opacity: 0.85 }}>{sv.finished ? (tr ? 'Raporu aç' : 'Open report') : `${min}'${sv.paused ? ' ⏸' : ''}`}</span></button>);
}
