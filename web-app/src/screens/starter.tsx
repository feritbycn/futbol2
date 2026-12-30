// V4.3.250 — Günlük Hediyeler: 7 günlük hediye takvimi ekranı. Tüm durum sunucudan gelir (game/starter.ts); burada yalnız gösterim ve açılış efekti vardır.
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PACK_NAME, PACKS, bundleItems, dailyName, type DailyReward, type ProductId } from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as ST from '../game/starter';
import { asset } from '../ui/card';
import { ProductArt } from '../ui/productArt';
import { PROD } from './discipline';
import { Page } from './main';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en); const isTr = () => getLang() === 'tr';
const ERR: Record<string, [string, string]> = { already_today: ['Bugünkü hediyeni aldın. Yeni hediye 00.00\'da açılır.', 'You already claimed today. The next gift opens at 00:00.'], disabled: ['Günlük hediyeler şu an kapalı.', 'Daily gifts are off right now.'], offline: ['Sunucuya ulaşılamadı. Hediyen kaybolmaz; tekrar dene.', 'Server unreachable. Your gift is safe; try again.'], save_failed: ['Hediye kaydedilemedi; tekrar dene.', 'Could not save the gift; try again.'], duplicate: ['Bu hediye zaten alındı.', 'Already claimed.'] };
const BIMG: Record<string, ProductId> = { health: 'treatBasic', morale: 'moraleIndiv', discipline: 'yellowPardon' };
export const packImg = (r: DailyReward) => (r.kind === 'pack' ? asset(`packs/${r.pack}.webp`) : r.kind === 'bundle' && !BIMG[r.bundle] ? asset(`gifts/${r.bundle}.webp`) : '');
function Art({ r }: { r: DailyReward }) {
  if (r.kind === 'money') return <img className="dg-coin" src={asset('gifts/gold.webp')} alt="" />; if (r.kind === 'diamonds') return <img className="dg-coin" src={asset('gifts/diamond.webp')} alt="" />;
  const i = packImg(r); return i ? <img className="dg-pack" src={i} alt="" /> : <ProductArt id={BIMG[(r as any).bundle]} size={72} />;
}
const Lock = () => <svg className="dg-lock" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>;
/** Saniyede bir yalnız sayaç yenilenir; süre dolunca durum sunucudan tekrar okunur. */
function Countdown() {
  const [, b] = useState(0); const asked = useRef(false); useEffect(() => { const i = setInterval(() => { b((n) => n + 1); if (ST.SS.loaded && ST.leftMs() <= 0) { if (!asked.current) { asked.current = true; void ST.syncStarter().finally(() => setTimeout(() => { asked.current = false; }, 4000)); } } }, 1000); return () => clearInterval(i); }, []);
  const [h, m, s] = ST.hms(ST.leftMs()); const B = (v: string, t: string) => <span className="dg-t"><b>{v}</b><small>{t}</small></span>;
  return <div className="dg-cd" role="timer" aria-label={L(`Sonraki hediyeye ${h} saat ${m} dakika`, `${h} hours ${m} minutes to the next gift`)}><span className="dg-cdl">{L('Sonraki hediyeye kalan', 'Next gift in')}</span><span className="dg-ts">{B(h, L('saat', 'hrs'))}<i>:</i>{B(m, L('dakika', 'min'))}<i>:</i>{B(s, L('saniye', 'sec'))}</span></div>;
}
/** Takviye paketi açılışı: futbolcu paketlerindeki yırtılma efektiyle aynı bileşen stilleri. İçerik sunucuda çoktan verilmiştir. */
export function BundleOpen({ r, day, onClose }: { r: Extract<DailyReward, { kind: 'bundle' }>; day: number; onClose: () => void }) {
  const set = useStore((x) => x.save?.settings) as any; const calm = !!set?.reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches); const [ph, setPh] = useState(calm ? 2 : 0); const go = useStore((x) => x.go);
  useEffect(() => { if (ph === 2) return; const t = setTimeout(() => setPh((p) => p + 1), ph === 0 ? 2600 : 1000); return () => clearTimeout(t); }, [ph]); const img = packImg(r); const vh = typeof window !== 'undefined' ? window.innerHeight : 400;
  const css = { ['--fxc' as any]: r.bundle === 'training' ? '#ff9a3d' : '#3fe08a', ['--fxl' as any]: 0.6, ['--tear' as any]: '1000ms', ['--pw' as any]: `${Math.round(Math.max(110, Math.min(190, (vh - 110) / 1.34)))}px` } as React.CSSProperties;
  return <div className={`pkc dg-open pkc-ph${ph * 3}${ph ? ' pkc-go' : ''}`} style={css} role="dialog" aria-modal="true" aria-label={dailyName(r, day, isTr())}>
    <div className="pkc-arena" aria-hidden /><div className="pkc-lights" aria-hidden><i /><i /></div><div className="pkc-glow" aria-hidden />{ph === 2 && !calm && <div className="pkc-rays" aria-hidden />}
    <div className="pkc-stage">{ph < 2 ? <div className={`pkc-pack${ph ? ' tear' : ' arm'}`} onClick={() => ph === 0 && setPh(1)} role="button" tabIndex={0} aria-label={L('Paketi aç', 'Open the pack')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setPh(1); }}><div className="pkc-slit" aria-hidden />{img ? <img className="pkc-body" src={img} alt="" draggable={false} /> : <span className="dg-bart"><Art r={r} /></span>}{ph === 0 && <div className="pkc-hint">{L('Açmak için dokun', 'Tap to open')}</div>}</div>
      : <div className="dg-got"><h3>{dailyName(r, day, isTr())}</h3><div className="dg-items">{Object.entries(bundleItems(r.bundle, r.qty)).map(([k, n]) => <div key={k}><ProductArt id={k as ProductId} size={64} /><b>{n} × {L(PROD[k as ProductId].tr, PROD[k as ProductId].en)}</b><small>{L(PROD[k as ProductId].dtr, PROD[k as ProductId].den)}</small></div>)}</div><p>{L('Takviye envanterine eklendi.', 'Added to your boosts.')}</p><div className="dg-acts"><button className="btn" onClick={onClose}>{L('Tamam', 'OK')}</button><button className="btn sec" onClick={() => { onClose(); go('market', { tab: 'takviyeler' }); }}>{L('Takviyelerim', 'My boosts')}</button></div></div>}</div>
  </div>;
}
export function StarterScreen() {
  const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const guest = !!(useStore((x) => x.save) as any)?.guest; useSyncExternalStore(ST.subSS, ST.verSS); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<{ r: any; day: number } | null>(null); const row = useRef<HTMLDivElement>(null);
  const [tried, setTried] = useState(false); useEffect(() => { void ST.syncStarter().finally(() => setTried(true)); }, []); const S = ST.SS;
  /* dar ekranda sıra yatay kayar; bugünün kartı görünür başlar */ useEffect(() => { const b = row.current, c = b?.querySelector('[data-now]') as HTMLElement | null; if (b && c && b.scrollWidth > b.clientWidth) b.scrollLeft = c.offsetLeft - (b.clientWidth - c.offsetWidth) / 2; }, [S.loaded, S.claimed]);
  const claim = async () => {
    if (busy || !ST.SS.canClaim) return; setBusy(true);
    try { const r = await ST.claimDaily(mut); if (!r.ok) { notify(L(...(ERR[r.err] || ['Hediye alınamadı; tekrar dene.', 'Could not claim; try again.']))); return; } if (r.packId) go('packs', { open: r.packId }); else if (r.reward.kind === 'bundle') setOpen({ r: r.reward, day: r.day }); /* Altın ve Elmas: mevcut toplama efekti bakiye artınca kendiliğinden oynar */ }
    catch { notify(L(...ERR.offline)); } finally { setBusy(false); }
  };
  const T = L('Günlük Hediyeler', 'Daily Gifts');
  if (guest) return <Page title={T} back><div className="card sm">{L('Günlük hediyeler için çevrimiçi hesap gerekir.', 'An online account is required for daily gifts.')}</div></Page>;
  if (!S.loaded) return <Page title={T} back><div className="card sm">{tried ? L('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.', 'Server unreachable. Check your connection and try again.') : L('Hediyeler yükleniyor…', 'Loading gifts…')}{tried && <button className="btn sm" style={{ marginInlineStart: 10 }} onClick={() => { setTried(false); void ST.syncStarter().finally(() => setTried(true)); }}>{L('Tekrar dene', 'Retry')}</button>}</div></Page>;
  if (!S.enabled) return <Page title={T} back><div className="card sm">{L(...ERR.disabled)}</div></Page>;
  return <Page title={T} back><section className="dg span2">
    <div className="dg-h"><p>{L('Her gün giriş yap, sıradaki hediyeni al. Gün kaçırsan da ilerlemen silinmez.', 'Log in every day and claim the next gift. Missing a day never resets your progress.')}</p><Countdown /></div>
    <div className="dg-row" ref={row}>{S.days.map((r, i) => {
      const n = i + 1, got = n <= S.claimed, now = !got && n === S.claimed + 1 && S.canClaim, st = got ? 'got' : now ? 'now' : 'next'; const sub = r.kind === 'pack' ? L(`${PACK_NAME[r.pack][0]} · ${PACKS[r.pack].ovr[0]}–${PACKS[r.pack].ovr[1]} GEN`, `${PACK_NAME[r.pack][1]} · ${PACKS[r.pack].ovr[0]}–${PACKS[r.pack].ovr[1]} OVR`) : '';
      const stTxt = got ? L('✓ Alındı', '✓ Claimed') : now ? (busy ? L('Alınıyor…', 'Claiming…') : L('Hediyeyi Al', 'Claim')) : n === S.claimed + 1 ? L('Yarın', 'Tomorrow') : L('Kilitli', 'Locked');
      return <button key={n} type="button" className={`dg-c ${st}${n === 7 ? ' vip' : ''}`} {...(now || (!S.canClaim && n === S.claimed) ? { 'data-now': '' } : {})} disabled={!now || busy} onClick={claim} aria-label={`${n}. ${L('gün', 'day')}: ${dailyName(r, n, isTr())} · ${stTxt}`}>
        <span className="dg-d">{L(`${n}. Gün`, `Day ${n}`)}</span><span className="dg-a"><Art r={r} />{st === 'next' && <Lock />}</span><b className="dg-n">{dailyName(r, n, isTr())}</b>{sub && <small className="dg-q">{sub}</small>}<span className="dg-s">{stTxt}</span></button>; })}</div>
    <div className="dg-p"><div className="dg-pl"><span>{L('7 günlük ilerleme', '7-day progress')}</span><b>{S.claimed}/7</b></div><div className="dg-bar" role="progressbar" aria-valuemin={0} aria-valuemax={7} aria-valuenow={S.claimed}><i style={{ width: `${(S.claimed / 7) * 100}%` }} />{S.days.map((_, i) => <em key={i} className={i < S.claimed ? 'on' : ''} style={{ left: `${((i + 1) / 7) * 100}%` }} />)}</div>
      <small>{S.claimed >= 7 ? L('Tüm hediyeleri aldın. Yeni takvim 00.00\'da başlar.', 'All gifts claimed. A new calendar starts at 00:00.') : S.canClaim ? L('Bugünün hediyesi hazır.', 'Today\'s gift is ready.') : L('Bugünkü hediyeni aldın. Hediyeler her gün 00.00\'da (Türkiye saati) yenilenir.', 'Claimed for today. Gifts renew daily at 00:00 (Türkiye time).')}</small></div>
  </section>{open && <BundleOpen r={open.r} day={open.day} onClose={() => setOpen(null)} />}</Page>;
}
