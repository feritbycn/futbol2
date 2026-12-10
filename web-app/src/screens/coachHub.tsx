import { useState } from 'react';
import * as G from '../game/state';
import * as K from '../game/coach';
import * as Pr from '../game/prep';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { playAd } from '../game/ads';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ERR: Record<string, [string, string]> = { in_match: ['Aktif maçta değişiklik yapılamaz.', 'No changes during a match.'], no_money: ['Yetersiz bakiye.', 'Not enough money.'], no_gold: ['Yetersiz altın.', 'Not enough gold.'], price_changed: ['Fiyat değişti.', 'Price changed.'], already_set: ['Bu maç için prim zaten belirlendi.', 'Prime already set.'], already_used: ['Bu destek bu maç için kullanıldı.', 'Support already used.'], no_slump: ['Kötü seri yok.', 'No losing streak.'], not_eligible: ['Uygun değil.', 'Not eligible.'], min_squad: ['Kadro en az 18 oyuncu olmalı.', 'Squad needs 18+.'] };
const er = (e?: string) => { const x = e && ERR[e]; return x ? L(...x) : e || ''; };
const SPEC: Record<string, [string, string]> = { attack: ['Hücum', 'Attack'], defense: ['Savunma', 'Defense'], tactic: ['Taktik', 'Tactics'], youth: ['Genç', 'Youth'], motivation: ['Motivasyon', 'Motivation'], fitness: ['Kondisyon', 'Fitness'], tournament: ['Turnuva', 'Tournament'], crisis: ['Kriz', 'Crisis'] };
const CAUSE: Record<string, [string, string]> = { fitness: ['Düşük kondisyon', 'Low fitness'], morale: ['Düşük moral', 'Low morale'], defense: ['Savunma hatası', 'Defensive errors'], chemistry: ['Diziliş uyumu', 'Chemistry'], injury: ['Sakatlıklar', 'Injuries'], attack: ['Hücum verimsizliği', 'Attack inefficiency'], opponent: ['Rakip farkı', 'Opponent gap'] };
function Card({ c, children }: { c: K.Coach; children?: any }) {
  return <div className="card"><b>{c.name}</b> · {L('Yaş', 'Age')} {c.age} · GEN {c.gen} · {'★'.repeat(c.stars)} · L{c.level}<div className="sm mut">{L(...SPEC[c.spec])} · {L('Ücret', 'Wage')} {c.salary.toLocaleString()} TL/{L('maç', 'match')} · {L('Sözleşme', 'Contract')} {c.seasonsLeft} {L('sezon', 'seasons')} · {c.fav}</div>
    <div className="sm mut">{c.rec.m} {L('maç', 'm')} {c.rec.w}G {c.rec.d}B {c.rec.l}M · %{K.winPct(c.rec)} · {c.rec.cups} {L('kupa', 'cups')} · {K.stageTxt(c.stars)}</div>
    <div className="sm mut">{K.ATTRS.map((a) => `${a} ${c.attrs[a]}`).join(' · ')}</div>{children}</div>;
}
export function CoachHubScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [tab, setTab] = useState<'coach' | 'slump' | 'prime'>('coach'); const st = K.coachSt(s); const f = G.myFixture(s);
  const run = <T extends { ok: boolean; err?: string }>(fn: (x: G.Save) => T, okMsg: string) => { const r = mut((x: G.Save) => fn(x)) as T; notify(r.ok ? okMsg : er(r.err)); };
  const sl = Pr.slumpActive(s); const used = Pr.tempOf(s)?.used || [];
  return <Page title={L('Teknik Direktör', 'Head Coach')} back>
    <div className="seg">{(['coach', 'slump', 'prime'] as const).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{k === 'coach' ? L('Kadro', 'Coach') : k === 'slump' ? L('Analiz', 'Analysis') : L('Prim', 'Bonus')}</button>)}</div>
    {tab === 'coach' && <>
      {st.cur ? <Card c={st.cur}><button className="btn sec sm" onClick={() => run((x) => K.dismiss(x), L('Görevden alındı', 'Dismissed'))}>{L('Görevden al', 'Dismiss')} ({K.severance(st.cur).toLocaleString()} TL)</button></Card> : <div className="card muted">{L('Teknik direktör yok.', 'No head coach.')}</div>}
      <h3>{L('Paketler (altın)', 'Packs (gold)')}</h3>{(Object.keys(K.COACH_PACKS) as K.CoachPackType[]).map((t) => { const i = K.packInfo(t); return <button key={t} className="btn sec full" style={{ marginTop: 6 }} onClick={() => run((x) => K.buyPack(x, t, i.cost), L('Paket alındı', 'Pack bought'))}>{t} · {i.cost} {L('altın', 'gold')} · {i.tableTxt}</button>; })}
      {st.inv.filter((p) => !p.opened).map((p) => <button key={p.id} className="btn full" style={{ marginTop: 6 }} onClick={() => run((x) => K.openPack(x, p.id), L('Paket açıldı', 'Pack opened'))}>{L('Aç', 'Open')}: {p.type}</button>)}
      <h3>{L('Elindeki adaylar', 'Your coaches')}</h3>{st.owned.map((c) => <Card key={c.id} c={c}><button className="btn sm" onClick={() => run((x) => K.assign(x, c.id), L('Atandı: sonraki maçtan geçerli', 'Assigned: from next match'))}>{L('Ata', 'Assign')}{st.cur ? ` (${K.severance(st.cur).toLocaleString()} TL ${L('tazminat', 'severance')})` : ''}</button></Card>)}
      <h3>{L('Doğrudan işe alma', 'Direct hire')}</h3>{K.candidates(s).map((c) => <Card key={c.id} c={c}><button className="btn sm" onClick={() => run((x) => K.hireCandidate(x, c.id), L('İşe alındı', 'Hired'))}>{L('İşe al', 'Hire')} · {c.fee.toLocaleString()} TL</button></Card>)}
      {K.retiredCandidates(s).length > 0 && <><h3>{L('Emekli futbolcu adayları', 'Retiring players')}</h3>{K.retiredCandidates(s).map((p) => <button key={p.id} className="btn sec full" style={{ marginTop: 6 }} onClick={() => run((x) => K.fromPlayer(x, p.id), L('Antrenör adayı oldu', 'Became coach candidate'))}>{p.name} · {p.age} · {p.position}</button>)}</>}
      {(() => { const o = K.offerFor(s); return o ? <div className="card"><b>{L('Başka kulüpten teklif', 'Offer from another club')}</b>: {o.club} · {o.fee.toLocaleString()} TL <button className="btn sm" onClick={() => run((x) => K.acceptOffer(x, o.id), L('Teklif kabul edildi', 'Accepted'))}>{L('Kabul', 'Accept')}</button></div> : null; })()}
      {st.awards.length > 0 && <div className="card">{L('Ayın teknik direktörü ödülü', 'Coach of the month')}: {st.awards.length}</div>}
    </>}
    {tab === 'slump' && <>{!sl.active ? <div className="card muted">{L('Şu an kötü seri yok (3 üst üste yenilgi ya da son 5 maçta 4 yenilgi).', 'No losing streak right now.')}</div> : <>
      <div className="card"><b>{L('Teknik Analiz Merkezi', 'Technical Analysis')}</b> · {sl.why === 'streak3' ? L(`${sl.n} üst üste yenilgi`, `${sl.n} straight losses`) : L('Son 5 maçta 4 yenilgi', '4 losses in last 5')}
        {Pr.reasons(s).map((r) => <div key={r.kind} className="sm">• {L(...CAUSE[r.kind])}: {r.text}</div>)}{!Pr.reasons(s).length && <div className="sm mut">{L('Belirgin tek neden bulunamadı.', 'No single clear cause.')}</div>}
        <div className="sm mut">{L('Ücretsiz öneri: ', 'Free advice: ')}{Pr.advice(s).join(', ')}</div></div>
      {(['morale', 'fitness'] as const).map((k) => <button key={k} className="btn sec full" style={{ marginTop: 6 }} disabled={used.includes(`team:${k}`)} onClick={async () => { if (!f) return; const a = await playAd({ cat: 'analysis', pid: `slump-${f.id}-${k}` }); if (!a.ok) return notify(L('Reklam tamamlanmadı; destek uygulanmadı.', 'Ad not completed; nothing applied.')); run((x) => Pr.teamSupport(x, k), L('Bir maçlık destek uygulandı', 'One-match support applied')); }}>{k === 'morale' ? L(`Takım morali +${Pr.TEAM_SUPPORT.morale} (reklam, 1 maç)`, `Team morale +${Pr.TEAM_SUPPORT.morale} (ad, 1 match)`) : L(`İlk 11 kondisyon +${Pr.TEAM_SUPPORT.fitness} (reklam, 1 maç)`, `XI fitness +${Pr.TEAM_SUPPORT.fitness} (ad, 1 match)`)}</button>)}
      <p className="sm mut">{L('Reklam isteğe bağlı; galibiyet garantisi yok. Etki maç bitince kalkar. Bireysel moral/kondisyon desteği oyuncu ekranındadır.', 'Optional ad; no win guarantee. Effect ends after the match.')}</p></>}</>}
    {tab === 'prime' && <>{!f ? <div className="card muted">{L('Maç yok.', 'No match.')}</div> : <>
      <div className="card"><b>{L('Maç primi', 'Match bonus')}</b> · {Pr.ctxOf(s, f)}</div>
      {Pr.PRIME_TIERS.map((t, i) => [false, true].map((cond) => (i === 0 && cond) ? null : <button key={`${i}${cond}`} className="btn sec full" style={{ marginTop: 6 }} onClick={() => run((x) => Pr.setPrime(x, i, cond, t.amt), L('Prim belirlendi', 'Bonus set'))}>{t.amt.toLocaleString()} TL → +{t.pts} {L('motivasyon', 'motivation')}{t.amt && cond ? ` · ${L('yalnız galibiyette (rezerv, yoksa iade)', 'win-only (reserved, refunded if not)')}` : ''}</button>))}
      <p className="sm mut">{L('Maç başladıktan sonra değişmez. Etki geçicidir, moral yükseldikçe azalır, 100 üst sınır.', 'Locked once the match starts; temporary; diminishing returns.')}</p></>}</>}
  </Page>;
}
