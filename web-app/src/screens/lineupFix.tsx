import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { Modal, PlayerCard } from '../ui/common';
import { useAdWatch } from './adFlow';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const TREAT = ['treatBasic', 'treatAdv', 'treatPro'] as const; const NAMES: Record<string, [string, string]> = { treatBasic: ['Temel Tedavi', 'Basic'], treatAdv: ['Gelişmiş Tedavi', 'Advanced'], treatPro: ['Profesyonel Sağlık', 'Pro'] };
/** İlk 11'deki sakat/cezalı oyuncular. */
export const problemsOf = (s: G.Save) => { const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as G.Save['players']; return { injured: xi.filter((p) => p.injury), banned: xi.filter((p) => p.suspension > 0) }; };
/** Maç başlatırken / kadro uyarısında: sakat için reklamla tedavi veya sahip olunan tedavi ürünü, cezalı için Disiplin Merkezi, ya da otomatik en iyi kadro. */
export function LineupFix({ onClose, onStart }: { onClose: () => void; onStart?: () => void }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const adw = useAdWatch();
  const { injured, banned } = problemsOf(s); const d = D.disc(s);
  const fixAuto = () => { mut((x: G.Save) => G.autoPick(x)); notify(L('En iyi uygun kadro seçildi', 'Best available XI selected')); onClose(); onStart?.(); };
  return <Modal onClose={onClose}>
    <h3 style={{ marginTop: 0 }}>{L('Kadroda sorunlu oyuncu var', 'Problem players in your XI')}</h3>
    {injured.length === 0 && banned.length === 0 && <p className="sm">{L('Sorun kalmadı.', 'All clear.')}</p>}
    <div className="lf-grid">{injured.map((p) => <div key={p.id} className="card lf-it"><PlayerCard p={p} variant="mini" /><div className="lf-b"><b>{p.name}</b> <span className="sm mut">{p.position} • {L('sakat', 'injured')}: {p.injury!.matchesLeft} {L('maç', 'match')}</span>
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}><button className="btn sm" style={{ minHeight: 44 }} onClick={() => void adw({ cat: 'health', pid: p.id }, (r) => `${r.info.before} → ${r.info.after}`)}>{L('Reklamla iyileştir', 'Heal with ad')}</button>
        {TREAT.filter((k) => (d.inv[k] || 0) > 0).map((k) => <button key={k} className="btn sm sec" style={{ minHeight: 44 }} onClick={() => { const r = mut((x: G.Save) => D.applyProduct(x, k, p.id)) as D.R; notify(r.ok ? `${r.info.before} → ${r.info.after}` : String(r.err)); }}>{L(...NAMES[k])} ×{d.inv[k]}</button>)}
        <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => { onClose(); go('health'); }}>{L('Sağlık merkezi', 'Health center')}</button></div></div></div>)}
    {banned.map((p) => <div key={p.id} className="card lf-it"><PlayerCard p={p} variant="mini" /><div className="lf-b"><b>{p.name}</b> <span className="sm mut">{L('cezalı', 'suspended')}: {p.suspension} {L('maç', 'match')}</span><div className="sm mut">{L('Cezalı oyuncu oynayamaz.', 'A suspended player cannot play.')}</div><button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { onClose(); go('discipline'); }}>{L('Disiplin Merkezi (kart/reklam)', 'Discipline center (cards/ad)')}</button></div></div>)}</div>
    <button className="btn full" style={{ minHeight: 48, marginTop: 8 }} onClick={fixAuto}>{L('Otomatik en iyi kadro ile devam et', 'Continue with the best available XI')}</button>
    {banned.length === 0 && injured.length > 0 && onStart && <button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} onClick={() => { onClose(); onStart(); }}>{L('Yine de bu kadroyla başlat', 'Start anyway')}</button>}
    <button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} onClick={onClose}>{L('Kapat', 'Close')}</button>
  </Modal>;
}
