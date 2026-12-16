import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as B from '../game/board';
import { Bar, Icon } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const NAME: Record<B.GoalId, [string, string]> = { league: ['Lig hedefi', 'League goal'], youth: ['Genç futbolcu geliştir', 'Develop young players'], budget: ['Transfer bütçesi', 'Transfer budget'], fans: ['Taraftar büyümesi', 'Fan growth'] };
const STATUS: Record<B.GStatus, [string, string, string]> = { ok: ['İlerliyor', 'On track', 'g'], risk: ['Risk altında', 'At risk', 'y'], done: ['Tamamlandı', 'Done', 'g'], failed: ['Başarısız', 'Failed', 'r'] };

/** Yönetim kurulu ve sezon hedefleri. İlerleme gerçek olaylardan (puan tablosu, akademi, defter, taraftar) okunur; prim sezon sonunda bir kez ödenir. */
export function BoardScreen() {
  const s = useStore((x) => x.save as G.Save); const b = B.boardOf(s); const trust = B.trustOf(s); const over = G.seasonOver(s);
  const lines = b.goals.map((g) => B.progress(s, g, b.settled));
  const detail = (p: B.Prog) => {
    const g = p.goal;
    if (g.id === 'league') return L(`İlk ${g.target}'te bitir — şu an ${p.cur}. sıra`, `Finish top ${g.target} — now ${p.cur}${p.cur === 1 ? 'st' : p.cur === 2 ? 'nd' : p.cur === 3 ? 'rd' : 'th'}`);
    if (g.id === 'youth') return L(`${p.cur} / ${g.target} genç profesyonele geçti`, `${p.cur} / ${g.target} youths promoted`);
    if (g.id === 'budget') return L(`Harcanan ${money(p.cur)} / limit ${money(g.target)}`, `Spent ${money(p.cur)} / limit ${money(g.target)}`);
    return L(`${Math.round(p.cur).toLocaleString('tr-TR')} / hedef ${Math.round(g.target).toLocaleString('tr-TR')} taraftar`, `${Math.round(p.cur).toLocaleString('en-GB')} / goal ${Math.round(g.target).toLocaleString('en-GB')} fans`);
  };
  const pct = (p: B.Prog) => { const g = p.goal; if (g.id === 'league') return p.cur <= g.target ? 100 : Math.max(5, 100 - (p.cur - g.target) * 12); if (g.id === 'budget') return Math.min(100, (p.cur / Math.max(1, g.target)) * 100); if (g.id === 'fans') return Math.min(100, ((p.cur - (g.base ?? 0)) / Math.max(1, g.target - (g.base ?? 0))) * 100); return Math.min(100, (p.cur / Math.max(1, g.target)) * 100); };
  const rc = b.recovery; const mid = B.midRound(s);
  return (
    <Page title={L('Yönetim Kurulu', 'Board & Season Goals')} back>
      <div className="card"><div className="row sm"><b>{L('Yönetimin güveni', 'Board confidence')}</b><span className="sp" /><b>{trust} / 100</b></div><Bar v={trust} kind={trust >= 60 ? 'g' : trust >= 40 ? 'y' : 'r'} />
        <div className="sm" style={{ marginTop: 6 }}>{b.pressure === 0 ? L('Yönetim sizi destekliyor.', 'The board backs you.') : b.pressure === 1 ? L('Yönetim baskı yapıyor; hedefler sıkılaştı. Kovulmazsınız, ama toparlanmak sizin elinizde.', 'The board is pressing; goals are tighter. You cannot be sacked — recovery is up to you.') : L('Yönetim ciddi şekilde endişeli; yeni sezon bütçesi sıkı. Kovulmazsınız.', 'The board is seriously concerned; next season’s budget is tight. You cannot be sacked.')}</div></div>
      <div className="card"><b>{L(`Sezon ${s.season} hedefleri`, `Season ${s.season} goals`)}</b>
        <div className="sm">{b.midDone ? L('Ara değerlendirme yapıldı.', 'Mid-season review done.') : L(`Ara değerlendirme ${mid}. maçtan sonra (şu an ${B.played(s)}).`, `Mid-season review after match ${mid} (now ${B.played(s)}).`)}</div>
        {lines.map((p) => { const st = STATUS[p.status]; return <div key={p.goal.id} style={{ marginTop: 10 }}>
          <div className="row" style={{ gap: 8 }}><Icon name={p.goal.id === 'league' ? 'trophy' : p.goal.id === 'youth' ? 'star' : p.goal.id === 'budget' ? 'coin' : 'team'} size={18} /><b>{L(...NAME[p.goal.id])}</b><span className="sp" /><span className={`chip ${st[2]}`}>{L(st[0], st[1])}</span></div>
          <div className="sm">{detail(p)}</div><Bar v={pct(p)} kind={st[2]} />
          <div className="sm">{L('Sezon primi', 'Season bonus')}: {money(p.goal.reward)}{p.goal.paid ? ' ✓' : b.settled && !p.goal.met ? L(' — alınamadı', ' — not earned') : ''}</div></div>; })}
      </div>
      {rc && <div className="card"><b>{L('Toparlanma fırsatı', 'Recovery chance')}</b><div className="sm">{rc.status === 'open' ? L(`Sonraki ${rc.rounds} maçta en az ${rc.wins} galibiyet alın; güven +${rc.gain}.`, `Win at least ${rc.wins} of the next ${rc.rounds} matches; confidence +${rc.gain}.`) : rc.status === 'ok' ? L('Tamamlandı — güven yükseldi.', 'Completed — confidence rose.') : L('Tutmadı — yönetim beklentisini korudu.', 'Missed — the board kept its expectations.')}</div></div>}
      {b.hist.length > 0 && <div className="card"><b>{L('Geçmiş sezonlar', 'Past seasons')}</b>{b.hist.slice().reverse().map((h) => <div key={h.season} className="row sm" style={{ marginTop: 4 }}><span>{L('Sezon', 'Season')} {h.season}</span><span className="sp" /><span>{h.met}/{h.total} • {money(h.prize)} • {L('güven', 'trust')} {h.trust}</span></div>)}</div>}
      {over && !b.settled && <div className="card sm">{L('Sezon bitti: primler sezon sonu ekranında hesaplanır.', 'Season over: bonuses are settled at season end.')}</div>}
    </Page>
  );
}
