import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as V36 from '../game/v36';
import * as MD from '../game/matchday';
import { nextUserMatch } from '../game/fixtureHub';
import { Page } from './main';
import { PlayerCard } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** V3.8: Açıklanan ilk 11'ler — iki takım, normal oyuncu kartlarıyla (yatay yerleşim). Yalnız okur; kadro değiştirmez. */
export function Lineups() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const m = nextUserMatch(s); const a = m ? V36.annOf(s, m.fixtureId) : undefined; const v = MD.view(s);
  if (!m || !a) return <Page title={L('İlk 11\'ler', 'Starting XIs')} back><div className="card"><b>{L('Kadrolar henüz açıklanmadı', 'Lineups not announced yet')}</b><p className="sm mut">{L('İlk 11\'ler maça 5 dakika kala açıklanır.', 'Starting XIs are announced 5 minutes before kickoff.')}</p>{v.status !== 'NONE' && <p className="sm">{L('Açıklamaya', 'Announcement in')} {Math.max(0, Math.ceil((v.waitMs - 5 * 60000) / 60000))} {L('dk', 'min')}</p>}<button className="btn sec full" onClick={() => go('prematch')}>{L('Maç hazırlığı', 'Match prep')} ›</button></div></Page>;
  const side = (sd: V36.Side) => {
    const mine = sd.clubId === G.MY_ID; let pool: any[] = s.players;
    if (!mine) { try { const st = G.botSetup(s, sd.clubId); pool = [...st.lineup.map((l: any) => l.player), ...st.bench]; } catch { pool = []; } }
    const by = new Map(pool.map((p: any) => [p.id, p]));
    return <div className="card" style={{ flex: 1, minWidth: 0 }}><div className="row" style={{ gap: 6 }}><b className="sp">{sd.name}</b><small className="mut">{sd.formation}</small></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>{sd.xi.map((id) => { const p = by.get(id); return p ? <PlayerCard key={id} p={p} small={false} hideStatus /> : <span key={id} className="sm" style={{ padding: 6, border: '1px solid #ffffff22', borderRadius: 8 }}>{sd.names[id] || id}</span>; })}</div>
      {sd.captain && <div className="sm mut" style={{ marginTop: 6 }}>© {sd.names[sd.captain] || ''}</div>}</div>;
  };
  return <Page title={L('İlk 11\'ler açıklandı', 'Starting XIs announced')} back>
    <div className="sm mut" style={{ marginBottom: 6 }}>{a.home.name} – {a.away.name}{a.locked ? ' · 🔒 ' + L('kilitli', 'locked') : ''}</div>
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>{side(a.home)}{side(a.away)}</div>
    <button className="btn full" style={{ marginTop: 8 }} onClick={() => go('prematch')}>{L('Maç hazırlığına dön', 'Back to match prep')} ›</button>
  </Page>;
}
