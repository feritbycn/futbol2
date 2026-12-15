import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as ST from '../game/starter';
import { Page } from './main';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ERR: Record<string, [string, string]> = { already_today: ['Bugünkü ödülü aldın; yarın devam.', 'Already claimed today; come back tomorrow.'], completed: ['Takvim tamamlandı.', 'Calendar completed.'], disabled: ['Şu an kapalı.', 'Currently off.'], squad_full: ['Kadro dolu; yer aç.', 'Squad full; free a slot.'], offline: ['Çevrimiçi hesap gerekir.', 'Online account required.'], duplicate: ['Bu ödül zaten alındı.', 'Already claimed.'] };
const lab = (d: any) => d.kind === 'money' ? `${(d.amount || 0).toLocaleString('en-US')} Altın` : d.kind === 'diamonds' ? `${d.amount} 💎` : d.kind === 'pack' ? L(`${d.pack === 'silver' ? 'Gümüş' : d.pack === 'gold' ? 'Altın' : 'Bronz'} paket`, `${d.pack} pack`) : L(`${d.minOvr}–${d.maxOvr} GEN oyuncu`, `${d.minOvr}–${d.maxOvr} OVR player`);
function useSt() { const [, b] = useState(0); useEffect(() => { void ST.syncStarter().then(() => b((n) => n + 1)); }, []); return () => ST.syncStarter().then(() => b((n) => n + 1)); }
/** Ana ekran kartı: takvim bitene kadar küçük satır. */
export function StarterCard() {
  const go = useStore((x) => x.go); const guest = !!(useStore((x) => x.save) as any)?.guest; useSt(); if (guest || !ST.SS.loaded || !ST.SS.enabled || ST.SS.done) return null;
  return <div className="card" role="region" aria-label={L('Yeni menajer takvimi', 'New manager calendar')}><div className="row" style={{ gap: 8 }}><b className="sp">🎁 {L('Yeni Menajer Takvimi', 'New manager calendar')} · {ST.SS.claimed}/7</b><button className="btn sm" style={{ minHeight: 44 }} onClick={() => go('starter')}>{ST.SS.canClaim ? L('Ödülü al', 'Claim') : L('Aç', 'Open')}</button></div></div>;
}
export function StarterScreen() {
  const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const re = useSt(); const [busy, setBusy] = useState(false); const guest = !!(useStore((x) => x.save) as any)?.guest; const er = (k?: string) => (k && ERR[k] ? ERR[k][getLang() === 'tr' ? 0 : 1] : L('Alınamadı', 'Failed'));
  const claim = async () => { if (busy) return; setBusy(true); try { const r = await ST.claimNext(mut); notify(r.ok ? L(`Gün ${r.day} ödülü: ${r.text}`, `Day ${r.day} reward: ${r.text}`) : er(r.err)); } finally { setBusy(false); await re(); } };
  const gift = async () => { if (busy) return; setBusy(true); try { const r = await ST.claimGift(mut); notify(r.ok ? L(`Günlük hediye: ${r.text}`, `Daily gift: ${r.text}`) : er(r.err)); } finally { setBusy(false); await re(); } };
  if (guest) return <Page title={L('Yeni Menajer Takvimi', 'New manager calendar')} back><div className="card sm">{L('Takvim ve günlük hediye için çevrimiçi hesap gerekir (ödül hesap başına tektir).', 'An online account is required (rewards are once per account).')}</div></Page>;
  return <Page title={L('Yeni Menajer Takvimi', 'New manager calendar')} back>
    <div className="card sm">{L('Her İstanbul gününde bir ödül alırsın. Bir gün kaçırırsan takvim sıfırlanmaz, kaldığın günden devam eder. Ödül hesap başına bir kez verilir.', 'One reward per Istanbul day. Missing a day does not reset; you continue where you left off. Rewards are once per account.')}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(104px,1fr))', gap: 6, marginTop: 8 }}>{ST.SS.days.map((d, i) => { const n = i + 1, got = n <= ST.SS.claimed, next = n === ST.SS.nextDay; return <div key={n} className="card sm" style={{ textAlign: 'center', borderColor: next ? 'var(--gold,#e8b923)' : undefined, opacity: got ? 0.6 : 1 }}><b>{L('Gün', 'Day')} {n}</b><div>{lab(d)}</div><div className="mut">{got ? '✓' : next ? (ST.SS.canClaim ? L('Hazır', 'Ready') : L('Yarın', 'Tomorrow')) : ''}</div></div>; })}</div>
    <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} disabled={busy || !ST.SS.canClaim} onClick={claim}>{ST.SS.done ? L('Takvim tamamlandı', 'Completed') : ST.SS.canClaim ? L(`Gün ${ST.SS.nextDay} ödülünü al`, `Claim day ${ST.SS.nextDay}`) : L('Bugünkü ödül alındı; yarın gel', 'Claimed today; come back tomorrow')}</button>
    {ST.SS.missedDays > 0 && !ST.SS.done && <div className="sm mut" style={{ marginTop: 4 }}>{L(`${ST.SS.missedDays} gün kaçırdın; takvim kaldığın yerden devam ediyor.`, `You missed ${ST.SS.missedDays} day(s); continuing from where you left.`)}</div>}
    <div className="card" style={{ marginTop: 8 }}><b>🛒 {L('Günlük ücretsiz hediye', 'Free daily gift')}</b><div className="sm mut">{L('Küçük, her gün bir kez; reklam yok.', 'Small, once a day; no ads.')}</div><button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} disabled={busy || !ST.SS.giftCan} onClick={gift}>{ST.SS.giftCan ? L(`Al: ${ST.SS.giftMoney.toLocaleString('en-US')} Altın`, `Claim: ${ST.SS.giftMoney.toLocaleString('en-US')} Altın`) : L('Bugünkü hediye alındı', 'Gift claimed today')}</button></div>
    <div className="sm mut" style={{ marginTop: 8 }}>{L('Başlangıç görevleri: Ana ekrandaki "Menajer eğitimi" adımları (her adım tek seferlik ödül).', 'Starter tasks: the "Manager guide" steps on the home screen (one-time reward each).')}</div>
  </Page>;
}
