import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as A from '../game/awards';
import { Icon } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const AWARD_NAME: Record<A.AwardId, [string, string]> = { assist: ['Asist Kralı', 'Assist King'], defender: ['Sezonun Savunmacısı', 'Defender of the Season'], midfielder: ['Sezonun Orta Sahası', 'Midfielder of the Season'], attacker: ['Sezonun Hücumcusu', 'Attacker of the Season'], improved: ['En Çok Gelişen', 'Most Improved'], steady: ['İstikrarlı Oyuncu', 'Consistent Player'], boot: ['Altın Ayakkabı', 'Golden Boot'], glove: ['Altın Eldiven', 'Golden Glove'], player: ['Yılın Futbolcusu', 'Player of the Year'], young: ['Yılın Genç Yeteneği', 'Young Talent of the Year'], manager: ['Yılın Menajeri', 'Manager of the Year'] };
const ICON: Record<A.AwardId, string> = { boot: 'ball', glove: 'glove', player: 'star', young: 'trend', manager: 'clipboard', assist: 'ball', defender: 'shield', midfielder: 'star', attacker: 'ball', improved: 'trend', steady: 'star' };
const SCOPE: Record<A.Scope, [string, string]> = { league: ['Lig', 'League'], all: ['Tüm yarışmalar', 'All competitions'] };
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Ödül töreni: sırayla açılır; "Atla" hepsini hemen gösterir (animasyon zorunlu değil). Veri gerçek sezon istatistiğinden hesaplanmıştır. */
export function Ceremony({ set, instant }: { set: A.AwardSet; instant?: boolean }) {
  const total = set.awards.length; const [shown, setShown] = useState(instant || reduced() ? total : 0); const [run, setRun] = useState(false); const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { if (!run || shown >= total) return; const t = setTimeout(() => setShown((n) => n + 1), 1400); return () => clearTimeout(t); }, [run, shown, total]);
  return <div>
    {shown < total && <div className="row" style={{ gap: 8, margin: '8px 0' }}>{!run && <button className="btn" onClick={() => setRun(true)}><Icon name="trophy" size={16} /> {L('Ödül törenini izle', 'Watch the ceremony')}</button>}<button className="btn sec" onClick={() => setShown(total)}>{L('Atla', 'Skip')}</button></div>}
    {set.awards.map((a, i) => i >= shown ? <div key={a.id} className="card sm mut" aria-hidden="true">{L(...AWARD_NAME[a.id])} • ?</div> : <div key={a.id} className="card" style={{ borderColor: a.winner ? 'var(--gold, #e8b923)' : undefined }}>
      <div className="row" style={{ gap: 8 }}><Icon name={ICON[a.id]} size={20} /><b>{L(...AWARD_NAME[a.id])}</b><span className="sp" /><span className="chip">{L(...SCOPE[a.scope])}</span></div>
      {a.winner ? <><div style={{ marginTop: 6 }}><b className="gold">{a.id === 'manager' ? L('Siz', 'You') : a.winner.name}</b> {a.winner.pos && <span className="sm mut">({a.winner.pos})</span>} — {L(a.winner.label.tr, a.winner.label.en)} <span className="chip">{L('Kazandı', 'Won')}</span></div><div className="sm mut">{L(a.winner.detail.tr, a.winner.detail.en)}</div>
        {a.reward > 0 && <div className="sm">{L('Ödül', 'Prize')}: {money(a.reward)} {a.paid ? '✓' : ''}</div>}</>
        : <div className="sm" style={{ marginTop: 6 }}>{a.reason === 'noCandidates' ? L('Bu sezon için kayıtlı oyuncu istatistiği yok.', 'No recorded player statistics for this season.') : L('Koşulları sağlayan kimse yok; ödül verilmedi.', 'Nobody met the conditions; not awarded.')}</div>}
      <button className="btn sec sm" style={{ marginTop: 6 }} onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id}>{L('Kriterler', 'Criteria')}</button>
      {open === a.id && <div className="sm" style={{ marginTop: 4 }}>{L(a.criteria.tr, a.criteria.en)}{a.id === 'manager' && set.manager && <div>{L('Sıra', 'Rank')}: {set.manager.rankScore} • {L('kurul', 'board')}: {set.manager.goalsScore} • {L('puan', 'points')}: {set.manager.ppmScore} • {L('toplam', 'total')} {set.manager.total} / {set.manager.need}</div>}</div>}
    </div>)}
    <div className="sm mut">{L('Ödüller ücretle alınamaz; yalnızca sezon istatistiğiyle verilir.', 'Awards cannot be bought; they are given from season statistics only.')}</div>
  </div>;
}
/** Ödüller ve müze: geçmiş sezonların ödülleri ve oyuncu rozetleri kalıcıdır. */
export function AwardsScreen() {
  const s = useStore((x) => x.save as G.Save), params = (useStore((x) => x.params) || {}) as { season?: number }; const sets = Object.values(A.store(s)).sort((a, b) => b.season - a.season); const [sel, setSel] = useState<number | null>(params.season ?? sets[0]?.season ?? null);
  const cur = sel != null ? A.setOf(s, sel) : undefined; const mgr = A.managerBadges(s);
  const tally = new Map<string, { name: string; n: number }>(); for (const set of sets) for (const a of set.awards) if (a.winner && a.id !== 'manager') { const t = tally.get(a.winner.id) || { name: a.winner.name, n: 0 }; t.n++; tally.set(a.winner.id, t); }
  return <Page title={L('Sezon Ödülleri', 'Season Awards')} back>
    {sets.length === 0 ? <div className="card"><b>{L('Henüz ödül yok', 'No awards yet')}</b><div className="sm">{L('Ödüller sezon bittiğinde gerçek istatistiklerden verilir.', 'Awards are given at season end from real statistics.')}</div></div> : <>
      <div className="card"><div className="seg">{sets.map((x) => <button key={x.season} className={sel === x.season ? 'on' : ''} onClick={() => setSel(x.season)}>{L('Sezon', 'S')} {x.season}</button>)}</div></div>
      {cur && <Ceremony key={cur.season} set={cur} instant />}
      {(((s as any).achv || []) as any[]).length > 0 && <div className="card"><b>{L('Takım başarıları (kalıcı kayıt)', 'Team achievements (permanent record)')}</b>{[...((s as any).achv as any[])].sort((a, b) => b.season - a.season).map((a) => <div key={a.id} className="row sm" style={{ marginTop: 3 }}><span>{L('Sezon', 'Season')} {a.season} • {L(({ champion: 'Şampiyonluk', second: 'İkincilik', third: 'Üçüncülük', promoted: 'Yükselme', mid: 'Sezon tamamlandı', relegated: 'Düşme' } as any)[a.kind], a.kind)}</span><span className="sp" /><b>{a.rank}.</b></div>)}</div>}
      <div className="card"><b>{L('Müze: rozetler', 'Museum: badges')}</b>
        {[...tally.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((t) => <div key={t.name} className="row sm" style={{ marginTop: 3 }}><span>{t.name}</span><span className="sp" /><b>{t.n} {L('ödül', 'awards')}</b></div>)}
        <div className="row sm" style={{ marginTop: 6 }}><span>{L('Yılın Menajeri', 'Manager of the Year')}</span><span className="sp" /><b>{mgr.length ? mgr.join(', ') : '—'}</b></div></div></>}
  </Page>;
}
