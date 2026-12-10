import React, { useSyncExternalStore } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as MS from '../game/matchservice';
import * as AB from '../game/autoBanner';

/** Global mini canlı maç kartı: tüm ekranlarda (Transfer/Finans/Klan dahil) görünür; ekran 'live' iken gizlenir. */
export function MiniMatch() {
  useSyncExternalStore(MS.subscribe, MS.version); useSyncExternalStore(AB.subscribe, AB.version); const ban = AB.get();
  const screen = useStore((s) => s.screen), go = useStore((s) => s.go); const sv = MS.get(); const tr = getLang() === 'tr';
  if (ban && (!sv || sv.finished) && !['live', 'report', 'splash', 'lang', 'auth'].includes(screen)) return (<button className="minimatch" onClick={() => go('matchsummary', { i: 0 })} aria-label={tr ? 'Otomatik maç' : 'Auto match'} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top,0px) + 56px)', left: '50%', transform: 'translateX(-50%)', zIndex: 60, minHeight: 20, lineHeight: 1.1, maxWidth: 'calc(100% - 16px)', display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 8px', borderRadius: 12, opacity: 0.95, border: `1px solid ${ban.flash ? '#22c55e' : '#d4af37'}`, background: ban.flash ? 'linear-gradient(90deg,#14532d,#166534)' : 'linear-gradient(90deg,#0b1636,#13234d)', color: '#fff', font: 'inherit', fontSize: 10.5, boxShadow: ban.flash ? '0 0 14px #22c55e99' : '0 2px 8px #0008', transition: 'background .3s,box-shadow .3s' }}>
    <style>{'@keyframes mmpop{0%{transform:scale(.5);opacity:.2}60%{transform:scale(1.5)}100%{transform:scale(1);opacity:1}}@keyframes mmblink{50%{opacity:.3}}'}</style>
    <span style={{ color: ban.phase === 'final' ? '#fbbf24' : '#ef4444', fontWeight: 700, fontSize: 8.5, animation: ban.phase === 'live' ? 'mmblink 1.2s infinite' : undefined }}>{ban.phase === 'final' ? (tr ? 'BİTTİ' : 'FT') : (tr ? 'CANLI' : 'LIVE')}</span>
    <b style={{ whiteSpace: 'nowrap' }}>{ban.home} <span key={ban.pop} style={{ display: 'inline-block', animation: 'mmpop .6s ease-out', color: ban.flash ? '#bbf7d0' : undefined }}>{ban.sc[0]} – {ban.sc[1]}</span> {ban.away}</b>
    <span style={{ opacity: 0.8, fontSize: 8.5 }}>{ban.phase === 'live' && ban.min != null ? `${ban.min}'` : (tr ? `${ban.round}. hf` : `R${ban.round}`)}</span></button>);
  if (!sv || screen === 'live' || screen === 'report' || screen === 'splash' || screen === 'lang' || screen === 'auth') return null;
  const snap = sv.engine.snapshot(); const h = sv.cfg.home.short || sv.cfg.home.name, a = sv.cfg.away.short || sv.cfg.away.name; const min = sv.engine.displayMinute;
  const open = () => { if (sv.finished && sv.result) { const r = { result: sv.result, cfg: sv.cfg, mySide: sv.side }; MS.dismiss(); go('report', r); } else go('live', { fixtureId: sv.fixtureId }); };
  return (<button className="minimatch" onClick={open} aria-label={tr ? 'Canlı maç' : 'Live match'} style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top,0px) + 56px)', left: '50%', transform: 'translateX(-50%)', zIndex: 60, minHeight: 20, maxWidth: 'calc(100% - 16px)', display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 8px', fontSize: 10.5, borderRadius: 12, border: '1px solid #d4af37', background: 'linear-gradient(90deg,#0b1636,#13234d)', color: '#fff', font: 'inherit', cursor: 'pointer' }}>
    <span style={{ color: sv.finished ? '#fbbf24' : '#ef4444', fontWeight: 700, fontSize: 11 }}>{sv.finished ? (tr ? 'BİTTİ' : 'FT') : (tr ? 'CANLI' : 'LIVE')}</span>
    <b style={{ flex: 1, textAlign: 'center' }}>{h} {snap.score[0]} – {snap.score[1]} {a}</b>
    <span className="sm" style={{ opacity: 0.85 }}>{sv.finished ? (tr ? 'Raporu aç' : 'Open report') : `${min}'${sv.paused ? ' ⏸' : ''}`}</span></button>);
}
