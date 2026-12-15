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
/** Tam ekran sinematik açılış. Oyuncu animasyondan ÖNCE belirlenmiştir; bu bileşen yalnız gösterir (sonuç/olasılık değiştirmez). */
export function PackCinematic(props: CineProps) { const [ok, setOk] = useState(!!props.preview); if (!ok) return <SponsorIntro onDone={() => setOk(true)} />; return <PackCinematicInner {...props} />; }
function PackCinematicInner({ player, packType, onDone, preview, env }: CineProps) {
  const settings = useStore((x) => x.save?.settings) as any;
  const e0: FX.FxEnv = env || { reduceMotion: !!settings?.reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches), lowQuality: settings?.quality === 'low', soundOn: settings?.sound !== false, lowPerf: false };
  const plan = useMemo(() => FX.planFor(player.ovr, e0), [player.ovr, e0.reduceMotion, e0.lowQuality, e0.soundOn]);
  const tl = useMemo(() => FX.timeline(plan), [plan]); const cls = cardClass(player.ovr, player.gender);
  const [ph, setPh] = useState(0); const done = useRef(false); const timers = useRef<number[]>([]);
  const finish = () => { if (done.current) return; done.current = true; timers.current.forEach((t) => clearTimeout(t)); timers.current = []; SFX.stopAll(); onDone(); };
  useEffect(() => {
    if (plan.mode === 'none') { finish(); return; }
    const vol = plan.sound ? SFX.volumeOf(settings) : 0; const T = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms) as unknown as number); };
    T(30, () => setPh(1)); T(tl.rise, () => setPh(2)); T(tl.tear, () => setPh(3)); T(tl.cardUp, () => setPh(4)); T(tl.reveal, () => setPh(5)); T(tl.flip, () => setPh(6)); T(tl.end, finish);
    for (const x of SFX.scheduleFor(plan.tier, plan.stadium)) T(Math.round(x.at * tl.end), () => SFX.play(x.kind, plan.tier, vol));
    return () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; SFX.stopAll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const np = FX.particleCount(plan); const css = { ['--fxc' as any]: cls.glow, ['--fxa' as any]: cls.accent, ['--fxl' as any]: plan.light / 100, ['--fxd' as any]: `${plan.secs}s` } as React.CSSProperties;
  return <div className={`pkc pkc-t${plan.tier} pkc-ph${ph}${plan.mode === 'reduced' ? ' pkc-red' : ''}${plan.zoom ? ' pkc-zoom' : ''}`} style={css} role="dialog" aria-label={L('Paket açılışı', 'Pack opening')} data-tier={plan.tier} data-mode={plan.mode}>
    {plan.stadium && <div className="pkc-stad"><i /><i /><i /><i /></div>}
    <div className="pkc-glow" />{plan.lightning && ph >= 3 && ph < 6 && <div className="pkc-bolt" />}
    <div className="pkc-stage">
      {ph < 4 && <div className={`pkc-pack${ph >= 2 ? ' tear' : ''}`}><img src={asset(`packs/${packType === 'preview' ? 'gold' : packType}.webp`)} alt="" width={170} height={226} /><div className="pkc-shine" /></div>}
      {ph >= 3 && <div className={`pkc-card${ph >= 6 ? ' flipped' : ''}`}><div className="pkc-face pkc-bk"><CardBack p={player} /></div><div className="pkc-face pkc-fr"><PlayerCard p={player} variant="large" warnPos={false} hideStatus /></div></div>}
      {ph >= 4 && ph < 6 && <div className="pkc-info"><span className={ph >= 4 ? 'on' : ''}><Flag cc={player.nationality} /> {player.nationality}</span><span className={ph >= 5 ? 'on' : ''}>{POS_TR[player.position] || player.position} · {player.position}</span><span className={ph >= 5 ? 'on' : ''}>GEN <b>{player.ovr}</b></span></div>}
      {plan.legendText && ph >= 5 && <div className="pkc-legend">{L('EFSANEVİ FUTBOLCU', 'LEGENDARY PLAYER')}</div>}
    </div>
    {np > 0 && ph >= 3 && <div className="pkc-parts"><Parts n={np} kind="spark" /></div>}
    {plan.confetti && ph >= 5 && <div className="pkc-parts"><Parts n={Math.round(np * 0.8)} kind="confetti" /></div>}
    {plan.fireworks && ph >= 5 && <div className="pkc-parts"><Parts n={Math.round(np * 0.5)} kind="fw" /></div>}
    <button className="pkc-skip btn sm sec" style={{ minHeight: 44 }} onClick={finish}>{preview ? L('Kapat', 'Close') : L('Atla', 'Skip')}</button>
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
