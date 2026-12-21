import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { cardClass, type Player, type PackType } from '@fi/shared';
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
export interface CineProps { player: Player; packType: PackType | 'preview'; onDone: () => void; preview?: boolean; env?: FX.FxEnv }
/** Reklam paketi: ışık rengi GEN bandına göre (50–59 bronz, 60–65 gümüş, 66–70 altın). Yalnız görsel; gerçek kart değişmez. */
export const adLight = (gen: number): string => (gen >= 66 ? '#f5c542' : gen >= 60 ? '#c9d3e0' : '#cd7f32');
/** V4.3.176 "Şişip Patlama": paket şişer, 8 üçgen parçaya ayrılıp dışarı saçılır (yalnız görsel; sonuç değişmez). */
const SHARD_PTS: [number, number][] = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100], [50, 100], [0, 100], [0, 50]];
const SHARDS = SHARD_PTS.map((q, k) => { const n = SHARD_PTS[(k + 1) % 8], mx = (q[0] + n[0]) / 2 - 50, my = (q[1] + n[1]) / 2 - 50, d = Math.hypot(mx, my) || 1; return { clip: `polygon(50% 50%,${q[0]}% ${q[1]}%,${n[0]}% ${n[1]}%)`, tx: Math.round((mx / d) * 150), ty: Math.round((my / d) * 150), rot: ((k * 53) % 120) - 60 }; });
/** Tam ekran sinematik açılış. Oyuncu animasyondan ÖNCE belirlenmiştir; bu bileşen yalnız gösterir (sonuç/olasılık değiştirmez). */
export function PackCinematic(props: CineProps) { const [ok, setOk] = useState(!!props.preview); if (!ok) return <SponsorIntro onDone={() => setOk(true)} />; return <PackCinematicInner {...props} />; }
function PackCinematicInner({ player, packType, onDone, preview, env }: CineProps) {
  const settings = useStore((x) => x.save?.settings) as any;
  const e0: FX.FxEnv = env || { reduceMotion: !!settings?.reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches), lowQuality: settings?.quality === 'low', soundOn: settings?.sound !== false, lowPerf: false };
  const plan = useMemo(() => FX.planFor(player.ovr, e0), [player.ovr, e0.reduceMotion, e0.lowQuality, e0.soundOn]);
  const tl = useMemo(() => FX.timeline(plan), [plan]); const cls = cardClass(player.ovr, player.gender);
  const ad = String(player.id).startsWith('AR-'); const [ph, setPh] = useState(0); const [go, setGo] = useState(false); const done = useRef(false); const started = useRef(false); const timers = useRef<number[]>([]); const sx0 = useRef<number | null>(null);
  const finish = () => { if (done.current) return; done.current = true; started.current = true; timers.current.forEach((t) => clearTimeout(t)); timers.current = []; SFX.stopAll(); SFX.duck(false); onDone(); };
  const vol = plan.sound ? SFX.volumeOf(settings) : 0;
  /** Dokun / yatay kaydır / otomatik: üçü de AYNI animasyonu başlatır; sonuç zaten sunucuda/kayıtta belirlenmiştir. */
  const trigger = () => { if (started.current || done.current) return; started.current = true; setGo(true); };
  useEffect(() => {
    if (plan.mode === 'none') { finish(); return; }
    SFX.duck(true); const T = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms) as unknown as number); };
    T(30, () => setPh(1)); SFX.play('appear', plan.tier, vol); T(1100, trigger); // 1 sn sonra otomatik aç
    return () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; SFX.stopAll(); SFX.duck(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!go) return; timers.current.forEach((t) => clearTimeout(t)); timers.current = []; const T = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms) as unknown as number); };
    const o = tl.rise, d = (x: number) => Math.max(0, x - o); setPh(2); T(d(tl.tear), () => setPh(3)); T(d(tl.cardUp), () => setPh(4)); T(d(tl.reveal), () => setPh(5)); T(d(tl.flip), () => setPh(6)); T(d(tl.end), () => { setPh(7); SFX.duck(false); });
    for (const x of SFX.scheduleFor(plan.tier, plan.stadium)) if (x.kind !== 'appear') T(d(Math.round(x.at * tl.end)), () => SFX.play(x.kind, plan.tier, vol));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);
  const onDown = (e: React.PointerEvent) => { sx0.current = e.clientX; }; const onMove = (e: React.PointerEvent) => { if (sx0.current != null && Math.abs(e.clientX - sx0.current) > 30) { sx0.current = null; trigger(); } }; const onUp = () => { if (sx0.current != null) { sx0.current = null; trigger(); } };
  const np = FX.particleCount(plan); const css = { ['--fxc' as any]: ad ? adLight(player.ovr) : cls.glow, ['--fxa' as any]: cls.accent, ['--fxl' as any]: plan.light / 100, ['--fxd' as any]: `${plan.secs}s` } as React.CSSProperties;
  return <div className={`pkc pkc-t${plan.tier} pkc-ph${ph}${go ? ' pkc-go' : ''}${plan.mode === 'reduced' ? ' pkc-red' : ''}${plan.zoom ? ' pkc-zoom' : ''}`} style={css} role="dialog" aria-label={L('Paket açılışı', 'Pack opening')} data-tier={plan.tier} data-mode={plan.mode}>
    {plan.stadium && <div className="pkc-stad"><i /><i /><i /><i /></div>}
    <div className="pkc-glow" />{plan.lightning && ph >= 3 && ph < 6 && <div className="pkc-bolt" />}
    <div className="pkc-stage">
      {ph < 3 && <div className={`pkc-pack${ph >= 1 && !go ? ' arm' : ''}${go ? ' tear' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onClick={trigger} role="button" aria-label={L('Paketi aç', 'Open the pack')}><img src={asset(ad ? 'packs/adfree.webp' : `packs/${packType === 'preview' ? 'gold' : packType}.webp`)} alt="" width={170} height={226} draggable={false} /><div className="pkc-shine" style={{ ['--pimg' as any]: `url(${asset(ad ? 'packs/adfree.webp' : `packs/${packType === 'preview' ? 'gold' : packType}.webp`)})` }} /><div className="pkc-foil" style={{ ['--pimg' as any]: `url(${asset(ad ? 'packs/adfree.webp' : `packs/${packType === 'preview' ? 'gold' : packType}.webp`)})` }} /><div className="pkc-beam" />{!go && <div className="pkc-hint">{L('Dokun veya kaydır', 'Tap or swipe')}</div>}</div>}
      {ph >= 3 && ph < 4 && <div className="pkc-pack pkc-shards" aria-hidden="true">{SHARDS.map((q, i) => <i key={i} className="pkc-sh" style={{ backgroundImage: `url(${asset(ad ? 'packs/adfree.webp' : `packs/${packType === 'preview' ? 'gold' : packType}.webp`)})`, clipPath: q.clip, ['--tx' as any]: `${q.tx}px`, ['--ty' as any]: `${q.ty}px`, ['--rot' as any]: `${q.rot}deg` }} />)}</div>}
      {ph >= 3 && <div className={`pkc-card${ph >= 6 ? ' flipped' : ''}`}><div className="pkc-face pkc-bk"><CardBack p={player} /></div><div className="pkc-face pkc-fr"><PlayerCard p={player} variant="large" warnPos={false} hideStatus /></div></div>}
      {ph >= 4 && ph < 8 && <div className="pkc-info"><span className={ph >= 4 ? 'on' : ''}><Flag cc={player.nationality} /> {player.nationality}</span><span className={ph >= 5 ? 'on' : ''}>{POS_TR[player.position] || player.position} · {player.position}</span><span className={ph >= 5 ? 'on' : ''}>GEN <b>{player.ovr}</b></span></div>}
      {plan.legendText && ph >= 5 && <div className="pkc-legend">{L('EFSANEVİ FUTBOLCU', 'LEGENDARY PLAYER')}</div>}
    </div>
    {np > 0 && ph >= 3 && <div className="pkc-parts"><Parts n={np} kind="spark" /></div>}
    {plan.confetti && ph >= 5 && <div className="pkc-parts"><Parts n={Math.round(np * 0.8)} kind="confetti" /></div>}
    {plan.fireworks && ph >= 5 && <div className="pkc-parts"><Parts n={Math.round(np * 0.5)} kind="fw" /></div>}
    <button className="pkc-skip btn sm sec" style={{ minHeight: 44 }} onClick={finish}>{preview ? L('Kapat', 'Close') : L('Animasyonu Atla', 'Skip animation')}</button>
    {ph >= 7 && <button className="pkc-cont btn" onClick={finish}>{L('Devam Et', 'Continue')}</button>}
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
