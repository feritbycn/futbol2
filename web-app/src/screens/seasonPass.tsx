import { useState } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as SP from '../game/seasonPass';
import { getLang } from '../i18n';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ERR: Record<string, [string, string]> = { locked: ['Seviye henüz açılmadı', 'Level locked'], premium_required: ['Premium gerekir', 'Premium required'], claimed: ['Zaten alındı', 'Already claimed'], expired: ['Süre doldu', 'Expired'], no_gold: ['Altın yetersiz', 'Not enough gold'], owned: ['Zaten premium', 'Already premium'] };
export function SeasonPassScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const p = SP.passOf(s); const lv = SP.levelOf(p.xp); const left = Math.max(0, Math.ceil((p.end - Date.now()) / SP.DAY_MS)); const [from, setFrom] = useState(1);
  const err = (e?: string) => (e && ERR[e] ? L(ERR[e][0], ERR[e][1]) : L('Alınamadı', 'Failed'));
  const claim = (l: number, t: 'free' | 'premium') => { const r = mut((x: G.Save) => SP.claim(x, l, t)) as any; notify(r.ok ? `+ ${r.reward.label}` : err(r.err)); };
  return <Page title={L('Sezon Bileti', 'Season Pass')} back>
    <div className="card"><b>{p.id} · {L('Seviye', 'Level')} {lv}/{SP.PASS_LEVELS}</b><div className="sm mut">{L(`${left} gün kaldı (gerçek zaman; kariyer takviminden bağımsız). Günlük XP sınırı ${SP.DAILY_XP_CAP}.`, `${left} days left (real time; independent of the career calendar). Daily XP cap ${SP.DAILY_XP_CAP}.`)}</div>
      <div className="bar" style={{ height: 8, margin: '6px 0' }}><i style={{ width: `${(p.xp % SP.XP_PER_LEVEL)}%`, display: 'block', height: '100%', background: 'var(--gold)' }} /></div>
      <div className="sm mut">{L('XP kaynakları: maç, görev, antrenman, transfer yönetimi, taraftar, başarı. Premium resmi klan üstünlüğü vermez.', 'XP: matches, tasks, training, transfers, fans, achievements. Premium gives no official clan advantage.')}</div>
      <button className="btn full" style={{ marginTop: 6 }} disabled={p.premium} onClick={() => { const r = mut((x: G.Save) => SP.buyPremium(x)) as any; notify(r.ok ? L('Premium açıldı', 'Premium unlocked') : err(r.err)); }}>{p.premium ? L('Premium aktif', 'Premium active') : L(`Premium aç · ${SP.PREMIUM_GOLD} altın (oyun içi)`, `Unlock premium · ${SP.PREMIUM_GOLD} gold (in-game)`)}</button></div>
    <div className="row2" style={{ gap: 6 }}>{[1, 11, 21, 31, 41].map((f) => <button key={f} className={`btn sm ${from === f ? '' : 'sec'}`} onClick={() => setFrom(f)}>{f}–{f + 9}</button>)}</div>
    {Array.from({ length: 10 }, (_, i) => from + i).map((l) => <div key={l} className="card" style={{ opacity: lv >= l ? 1 : 0.6 }}><b>{L('Seviye', 'Level')} {l}</b>
      {(['free', 'premium'] as const).map((t) => { const r = SP.rewardAt(l, t === 'premium'); const done = !!p.claimed[`${t}:${l}`]; return <div key={t} className="row plist"><span className="sp sm">{t === 'free' ? L('Ücretsiz', 'Free') : 'Premium'}: {r.label}</span><button className="btn sm" disabled={done || lv < l || (t === 'premium' && !p.premium)} onClick={() => claim(l, t)}>{done ? '✓' : L('Al', 'Claim')}</button></div>; })}</div>)}
  </Page>;
}
