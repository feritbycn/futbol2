import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { cardClass, countryName, type Player, type PackType } from '@fi/shared';
import { asset, PlayerCard, Flag } from '../ui/card';
import { CardBack } from '../ui/card';
import { SponsorIntro } from '../ui/SponsorIntro';
import * as FX from '../game/packFx';
import * as SFX from '../game/packSfx';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const CLASS_TR: Record<string, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], diamond: ['Elmas', 'Diamond'], elite: ['Elit', 'Elite'], legend: ['Efsane', 'Legend'], icon: ['İkon', 'Icon'] };
const POS_TR: Record<string, string> = { GK: 'Kaleci', CB: 'Stoper', LB: 'Sol bek', RB: 'Sağ bek', CDM: 'Defansif orta saha', CM: 'Orta saha', CAM: 'Ofansif orta saha', LM: 'Sol orta', RM: 'Sağ orta', LW: 'Sol kanat', RW: 'Sağ kanat', ST: 'Forvet', CF: 'Santrfor' };
/** Parçacıklar: deterministik (indekse bağlı), sayısı planla sınırlı → render başına rastgele yok, akıcı. */
function Parts({ n, kind }: { n: number; kind: 'spark' | 'confetti' | 'fw' }) {
  return <>{Array.from({ length: n }, (_, i) => { const a = (i / Math.max(1, n)) * Math.PI * 2 + (i % 3) * 0.4, r = 80 + ((i * 37) % 120); return <span key={i} className={`pkc-p pkc-${kind}`} style={{ ['--dx' as any]: `${Math.cos(a) * r}px`, ['--dy' as any]: `${Math.sin(a) * r * (kind === 'confetti' ? 1.6 : 1)}px`, ['--dl' as any]: `${(i % 7) * 0.12}s`, ['--hue' as any]: `${(i * 47) % 360}` }} />; })}</>;
}
export interface CineProps { player: Player; packType: PackType | 'preview'; onDone: () => void; preview?: boolean; env?: FX.FxEnv; /** haftanın özel paketi: açılıştan itibaren altın ışık (yalnız görsel) */ vip?: boolean }
const POS_EN: Record<string, string> = { GK: 'Goalkeeper', CB: 'Centre back', LB: 'Left back', RB: 'Right back', CDM: 'Defensive midfielder', CM: 'Midfielder', CAM: 'Attacking midfielder', LM: 'Left midfielder', RM: 'Right midfielder', LW: 'Left winger', RW: 'Right winger', ST: 'Forward', CF: 'Centre forward' };
export const posName = (p: string) => L(POS_TR[p] || p, POS_EN[p] || p);
/** Ülke adı: oyun tablosunda yoksa cihazın dil verisinden (ör. RU → Rusya). */
export function nationName(cc: string): string { const lg = getLang() === 'tr' ? 'tr' : 'en'; const n = countryName(cc, lg); if (n !== cc) return n; try { return new Intl.DisplayNames([lg], { type: 'region' }).of(cc.toUpperCase()) || cc; } catch { return cc; } }
/** Paket KAPALIYKEN ortam ışığı pakete göredir; yırtılınca ışık kartın GERÇEK kalitesine döner. */
const PACK_LIGHT: Record<string, string> = { bronze: '#c98a52', silver: '#c9d1da', gold: '#ffd24a', premium: '#7a5cff', gk: '#3fb6ff', def: '#3fb6ff', mid: '#3fd17a', fwd: '#ff6b57', wing: '#ff9f43', youth: '#4fe0a8', veteran: '#c9a24a' };
/** Düşük donanım: çekirdek/bellek bilgisi varsa parçacık ve ışık yarıya iner. */
export const isLowPerf = (n: any = typeof navigator !== 'undefined' ? navigator : {}): boolean => (typeof n.deviceMemory === 'number' && n.deviceMemory <= 3) || (typeof n.hardwareConcurrency === 'number' && n.hardwareConcurrency <= 4);
/** Yırtık kenarı: üst şerit ile gövde aynı görselden, birbirini tamamlayan iki kesim. */
const EDGE: [number, number][] = [[0, 17], [9, 15], [18, 18], [29, 15.5], [40, 18.5], [52, 15.5], [63, 18], [75, 15], [86, 18], [100, 16]];
const TOP_CLIP = `polygon(0 0,100% 0,${[...EDGE].reverse().map(([x, y]) => `${x}% ${y}%`).join(',')})`; const BODY_CLIP = `polygon(${EDGE.map(([x, y]) => `${x}% ${y}%`).join(',')},100% 100%,0 100%)`;
/** Tam ekran sinematik açılış. Oyuncu animasyondan ÖNCE belirlenmiştir; bu bileşen yalnız gösterir (sonuç/olasılık değiştirmez). */
export function PackCinematic(props: CineProps) { const [ok, setOk] = useState(!!props.preview); if (!ok) return <SponsorIntro onDone={() => setOk(true)} />; return <PackCinematicInner {...props} />; }
/* ph: 0-1 paket gelir ve bekler · 2 yırtılır · 3 bayrak+ülke · 4 mevki · 5 GEN · 6 kart ÖN yüzü · 7 bitti (Devam Et) */
function PackCinematicInner({ player, packType, onDone, preview, env, vip }: CineProps) {
  const settings = useStore((x) => x.save?.settings) as any;
  const e0: FX.FxEnv = env || { reduceMotion: !!settings?.reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches), lowQuality: settings?.quality === 'low', soundOn: settings?.sound !== false, lowPerf: isLowPerf() };
  const plan = useMemo(() => FX.planFor(player.ovr, e0), [player.ovr, e0.reduceMotion, e0.lowQuality, e0.soundOn, e0.lowPerf]);
  const c = useMemo(() => FX.cine(plan), [plan]); const cls = cardClass(player.ovr, player.gender); const qt = FX.qualityTier(cls.index); const top = cls.id === 'legend' || cls.id === 'icon';
  const ad = String(player.id).startsWith('AR-'); const [ph, setPh] = useState(0); const [go, setGo] = useState(false); const done = useRef(false); const started = useRef(false); const timers = useRef<number[]>([]); const sx0 = useRef<number | null>(null);
  const finish = () => { if (done.current) return; done.current = true; started.current = true; timers.current.forEach((t) => clearTimeout(t)); timers.current = []; SFX.stopAll(); SFX.duck(false); onDone(); };
  const vol = plan.sound ? SFX.volumeOf(settings) : 0;
  /** Dokun / kaydır (kullanıcı uzun süre dokunmazsa otomatik): üçü de AYNI animasyonu başlatır; sonuç zaten kayıtta belirlenmiştir. */
  const trigger = () => { if (started.current || done.current) return; started.current = true; setGo(true); };
  useEffect(() => {
    if (plan.mode === 'none') { finish(); return; }
    SFX.duck(true); const T = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms) as unknown as number); };
    T(30, () => setPh(1)); SFX.play('appear', 0, vol); T(6000, trigger); // 6 sn dokunulmazsa kendiliğinden açılır (ekran takılı kalmaz)
    return () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; SFX.stopAll(); SFX.duck(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!go) return; timers.current.forEach((t) => clearTimeout(t)); timers.current = []; const T = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms) as unknown as number); };
    setPh(2); SFX.vibrate(settings, 25); T(c.flag, () => setPh(3)); T(c.pos, () => setPh(4)); T(c.gen, () => setPh(5)); T(c.card, () => { setPh(6); SFX.vibrate(settings, SFX.REVEAL_VIB[qt]); }); T(c.end, () => { setPh(7); SFX.duck(false); });
    for (const x of SFX.scheduleFor(qt, plan.stadium, c)) if (x.kind !== 'appear') T(Math.round(x.at * c.end), () => SFX.play(x.kind, qt, vol));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);
  const onDown = (e: React.PointerEvent) => { sx0.current = e.clientX; }; const onMove = (e: React.PointerEvent) => { if (sx0.current != null && Math.abs(e.clientX - sx0.current) > 30) { sx0.current = null; trigger(); } }; const onUp = () => { if (sx0.current != null) { sx0.current = null; trigger(); } };
  const img = asset(ad ? 'packs/adfree.webp' : `packs/${packType === 'preview' ? 'gold' : packType}.webp`); const np = FX.particleCount(plan);
  const vh = typeof window !== 'undefined' ? window.innerHeight : 400, vw = typeof window !== 'undefined' ? window.innerWidth : 800; const cw = Math.round(Math.max(120, Math.min(250, (vh - 122) / 1.3, vw * 0.62))), pw = Math.round(Math.max(110, Math.min(190, (vh - 110) / 1.34, vw * 0.5)));
  const css = { ['--fxc' as any]: go ? cls.glow : (ad ? PACK_LIGHT.silver : PACK_LIGHT[packType] || '#6fa8ff'), ['--fxa' as any]: cls.accent, ['--fxl' as any]: Math.max(0.35, plan.light / 100), ['--tear' as any]: `${c.flag}ms`, ['--pw' as any]: `${pw}px`, ['--cw' as any]: `${cw}px` } as React.CSSProperties;
  const q = CLASS_TR[cls.id] || [cls.id, cls.id];
  return <div className={`pkc pkc-q-${cls.id} pkc-ph${ph}${go ? ' pkc-go' : ''}${plan.mode === 'reduced' ? ' pkc-red' : ''}${e0.lowPerf ? ' pkc-low' : ''}${vip ? ' pkc-vip' : ''}`} style={css} role="dialog" aria-label={L('Paket açılışı', 'Pack opening')} data-quality={cls.id} data-mode={plan.mode}>
    <div className="pkc-arena" aria-hidden />
    <div className="pkc-lights" aria-hidden><i /><i />{top && plan.stadium && ph >= 6 && <><i /><i /></>}</div>
    <div className="pkc-glow" aria-hidden />
    {vip && plan.mode === 'full' && <div className="pkc-vipw" aria-hidden><i className="pkc-viprays" /></div>}{vip && ph < 3 && plan.mode === 'full' && <div className="pkc-vipsp" aria-hidden><Parts n={e0.lowPerf ? 8 : 18} kind="spark" /></div>}{vip && ph < 3 && <div className="pkc-viptag">{L('7. GÜN · ÖZEL FUTBOLCU PAKETİ', 'DAY 7 · SPECIAL PLAYER PACK')}</div>}
    {ph >= 6 && plan.mode === 'full' && cls.index >= 2 && <div className="pkc-rays" aria-hidden />}
    {ph >= 6 && cls.id === 'silver' && plan.mode === 'full' && <div className="pkc-metal" aria-hidden />}
    <div className="pkc-stage">
      {ph < 3 && <div className={`pkc-pack${ph >= 1 && !go ? ' arm' : ''}${go ? ' tear' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onClick={trigger} role="button" tabIndex={0} aria-label={L('Paketi aç', 'Open the pack')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') trigger(); }}>
        <div className="pkc-slit" aria-hidden /><img className="pkc-body" src={img} alt="" style={{ clipPath: go ? BODY_CLIP : undefined }} draggable={false} />{go && <img className="pkc-top" src={img} alt="" style={{ clipPath: TOP_CLIP }} draggable={false} />}
        {!go && <div className="pkc-shine" style={{ ['--pimg' as any]: `url(${img})` }} />}{!go && <div className="pkc-hint">{L('Açmak için dokun veya kaydır', 'Tap or swipe to open')}</div>}</div>}
      {(ph === 3 || ph === 4) && <div className="pkc-who"><span className="pkc-flag"><Flag cc={player.nationality} /></span><b>{nationName(player.nationality)}</b><em className={ph >= 4 ? 'on' : ''}>{posName(player.position)}</em></div>}
      {ph === 5 && <div className="pkc-gen"><svg viewBox="0 0 120 120" aria-hidden><circle cx="60" cy="60" r="54" /><circle className="r" cx="60" cy="60" r="54" pathLength={100} style={{ ['--v' as any]: 100 - player.ovr }} /></svg><b>{player.ovr}</b><small>{L('GENEL GÜÇ', 'OVERALL')}</small></div>}
      {ph >= 6 && <div className="pkc-out"><div className="pkc-ql">{plan.legendText ? L('EFSANEVİ FUTBOLCU', 'LEGENDARY PLAYER') : `${L(q[0], q[1])} ${L('kart', 'card')}`}</div><div className="pkc-card"><PlayerCard p={player} variant="large" width={cw} warnPos={false} hideStatus /></div></div>}
    </div>
    {np > 0 && ph >= 6 && <div className="pkc-parts"><Parts n={np} kind="spark" /></div>}
    {plan.confetti && ph >= 6 && <div className="pkc-parts"><Parts n={Math.round(np * 0.6)} kind="confetti" /></div>}
    {plan.fireworks && ph >= 6 && <div className="pkc-parts"><Parts n={Math.round(np * 0.4)} kind="fw" /></div>}
    <button className="pkc-skip btn sm sec" onClick={finish}>{preview ? L('Kapat', 'Close') : L('Animasyonu Atla', 'Skip animation')}</button>
    <div className="pkc-foot">{ph >= 7 && <button className="pkc-cont btn" onClick={finish}>{L('Devam Et', 'Continue')}</button>}</div>
    {preview && <div className="pkc-prev">{L('ÖNİZLEME — gerçek futbolcu/ödül oluşmaz', 'PREVIEW — no real player or reward')}</div>}
  </div>;
}
/** Kart çevresindeki kalıcı efekt (altın+): metalik altın / elmas mavi / mor enerji / elit / efsanevi altın çerçeve. Fotoğrafı ve bilgileri kapatmaz (pointer-events yok, kartın ARKASINDA). */
export const auraClass = (gen: number, post = true): string => (post ? `pk-aura pk-aura-${FX.tierOf(gen)}` : '');
export function ResultCard({ p }: { p: Player }) {
  const [back, setBack] = useState(false); const post = FX.planFor(p.ovr, { reduceMotion: !!useStore.getState().save?.settings.reduceMotion }).post;
  return <div className={`pk-resc ${auraClass(p.ovr, post)}`} style={{ ['--fxc' as any]: cardClass(p.ovr, p.gender).glow }} onClick={() => setBack((b) => !b)} role="button" tabIndex={0} aria-label={L('Kartı çevir', 'Flip card')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setBack((b) => !b); }}>
    <div className={`pk-flip${back ? ' b' : ''}`}><div className="pk-ff"><PlayerCard p={p} variant="large" warnPos={false} hideStatus /></div><div className="pk-fb"><CardBack p={p} /></div></div>
    <div className="sm mut center" style={{ marginTop: 4 }}>{back ? L('Ön yüze dönmek için dokun', 'Tap for front') : L('Gerçek güç değerleri için karta dokun', 'Tap the card for real stats')}</div></div>;
}
