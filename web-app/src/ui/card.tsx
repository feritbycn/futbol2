// Futbolcu kartı: ayrı katmanlar (vektör çerçeve + arka plan deseni, portre, dinamik metin). Metinler resme gömülü değildir.
import { preload } from './imgCache';
import React from 'react';
import { Player, cardClass, CARD_CLASSES, flag, faceStats, isAvailable, positionFit, ovrAt, fitBand, CardClass, ELITE_TIERS, eliteTier, EliteTier } from '@fi/shared';
import { useStore } from '../game/store';
import { t, getLang } from '../i18n';
import { Icon, SkillBadge } from './icons';

const OUTER = 'M30 6H170L194 32V178Q194 208 168 226L100 256 32 226Q6 208 6 178V32Z';
const INNER = 'M34 15H166L184 36V176Q184 200 164 214L100 243 36 214Q16 200 16 176V36Z';
const PLATE = 'M16 176Q16 200 36 214L100 243 164 214Q184 200 184 176V196H16Z';
export const asset = (p: string) => `./assets/${p}`;

/** Bir kez render edilir: tüm kalite sınıflarının gradient ve desenleri. */
export function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {(['M', 'F'] as const).flatMap((g) => CARD_CLASSES[g].map((c) => (
          <React.Fragment key={g + c.id}>
            <linearGradient id={`fr-${g}-${c.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={c.frame[0]} /><stop offset=".35" stopColor={c.frame[1]} /><stop offset=".6" stopColor={c.frame[0]} /><stop offset="1" stopColor={c.frame[2]} />
            </linearGradient>
            <linearGradient id={`bg-${g}-${c.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.bg[0]} /><stop offset="1" stopColor={c.bg[1]} /></linearGradient>
            <radialGradient id={`gl-${g}-${c.id}`} cx=".5" cy=".38" r=".6"><stop offset="0" stopColor={c.glow} stopOpacity=".55" /><stop offset="1" stopColor={c.glow} stopOpacity="0" /></radialGradient>
          </React.Fragment>
        )))}
        {ELITE_TIERS.map((e) => <React.Fragment key={e.lvl}>
          <linearGradient id={`elf-${e.lvl}`} x1="0" y1="0" x2="1" y2="1">{e.frame.map((c, i) => <stop key={i} offset={i / (e.frame.length - 1)} stopColor={c} />)}</linearGradient>
          <linearGradient id={`elbg-${e.lvl}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={e.bg[0]} /><stop offset="1" stopColor={e.bg[1]} /></linearGradient>
          <radialGradient id={`elgl-${e.lvl}`} cx=".5" cy=".36" r=".62"><stop offset="0" stopColor={e.aura} stopOpacity={0.18 + (e.lvl - 90) * 0.035} /><stop offset="1" stopColor={e.aura2} stopOpacity="0" /></radialGradient>
        </React.Fragment>)}
        <linearGradient id="np" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity="0" /><stop offset=".45" stopColor="#000" stopOpacity=".62" /><stop offset="1" stopColor="#000" stopOpacity=".9" /></linearGradient>
        <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".45" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id="holo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff6ec7" stopOpacity=".45" /><stop offset=".25" stopColor="#ffe27a" stopOpacity=".35" /><stop offset=".5" stopColor="#6effd0" stopOpacity=".4" /><stop offset=".75" stopColor="#6ec8ff" stopOpacity=".4" /><stop offset="1" stopColor="#c58bff" stopOpacity=".45" /></linearGradient>
        <pattern id="pt-bronze" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="8" height="8" fill="none" /><path d="M0 0V8" stroke="#f0b27a" strokeOpacity=".16" strokeWidth="2" /></pattern>
        <pattern id="pt-silver" width="200" height="5" patternUnits="userSpaceOnUse"><path d="M0 2.5H200" stroke="#fff" strokeOpacity=".1" strokeWidth="1" /></pattern>
        <pattern id="pt-diamond" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M15 0 30 15 15 30 0 15Z M0 0 15 15 30 0 M0 30 15 15 30 30" fill="none" stroke="#bfefff" strokeOpacity=".22" strokeWidth="1" /></pattern>
        <pattern id="pt-elite" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 26 26 0M-6 6 6-6M20 32 32 20" stroke="#22d3ff" strokeOpacity=".22" strokeWidth="1.3" /><circle cx="13" cy="13" r="1.6" fill="#d9b0ff" fillOpacity=".5" /></pattern>
        <pattern id="pt-icon" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth=".8" /></pattern>
        <radialGradient id="rays" cx=".5" cy=".62" r=".75"><stop offset="0" stopColor="#ffe27a" stopOpacity=".5" /><stop offset="1" stopColor="#ffe27a" stopOpacity="0" /></radialGradient>
      </defs>
    </svg>
  );
}

function Pattern({ cls, g }: { cls: CardClass; g: 'M' | 'F' }) {
  const p = cls.pattern;
  return (
    <g clipPath="url(#ic)" style={{ pointerEvents: 'none' }}>
      <rect x="0" y="0" width="200" height="260" fill={`url(#bg-${g}-${cls.id})`} />
      <rect x="0" y="0" width="200" height="260" fill={`url(#gl-${g}-${cls.id})`} />
      {(p === 'bronze' || p === 'silver' || p === 'diamond' || p === 'elite' || p === 'icon') && <rect x="0" y="0" width="200" height="260" fill={`url(#pt-${p})`} />}
      {(p === 'gold' || p === 'legend') && (
        <g opacity={p === 'legend' ? 0.75 : 0.45}>
          {Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI - Math.PI; const x2 = 100 + Math.cos(a) * 190, y2 = 160 + Math.sin(a) * 190; return <path key={i} d={`M100 160 L${x2 - 12} ${y2} L${x2 + 12} ${y2}Z`} fill={cls.accent} fillOpacity={i % 2 ? 0.1 : 0.2} />; })}
          <rect width="200" height="260" fill="url(#rays)" />
        </g>
      )}
      {p === 'diamond' && <path d="M100 30 150 90 100 150 50 90Z" fill="#fff" fillOpacity=".07" stroke="#dff7ff" strokeOpacity=".45" />}
      {p === 'elite' && <><circle cx="100" cy="110" r="76" fill="none" stroke="#22d3ff" strokeOpacity=".4" strokeWidth="2" /><circle cx="100" cy="110" r="94" fill="none" stroke="#c58bff" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="6 8" /></>}
      {p === 'legend' && Array.from({ length: 7 }, (_, i) => <circle key={i} cx={30 + ((i * 53) % 150)} cy={40 + ((i * 37) % 120)} r={1.6 + (i % 3) * 0.6} fill="#fff6c0" fillOpacity=".8" />)}
      {p === 'icon' && <rect width="200" height="260" fill="url(#holo)" className="holo-layer" />}
    </g>
  );
}

const FACETS = 'M100 20 150 76 100 132 50 76Z M16 120 60 90 100 150 40 200Z M184 120 140 90 100 150 160 200Z';
/** Premium arka plan: seviyeye göre ton + ışık + (94+) kristal/enerji dokusu. INNER içinde kırpılır. */
function EliteBg({ e }: { e: EliteTier }) {
  return <g clipPath="url(#ic)" style={{ pointerEvents: 'none' }}>
    <rect width="200" height="260" fill={`url(#elbg-${e.lvl})`} opacity=".86" /><rect width="200" height="260" fill={`url(#elgl-${e.lvl})`} />
    {e.facets && <path className="el-fine" d={FACETS} fill="none" stroke={e.aura2} strokeOpacity={0.12 + (e.lvl - 90) * 0.02} strokeWidth="1" />}
    {e.lvl >= 96 && <path className="el-fine" d="M100 150 L20 20 M100 150 L180 20 M100 150 L100 0" stroke={e.aura} strokeOpacity=".12" strokeWidth="6" />}
  </g>;
}
/** Çerçeve işçiliği (portre ÜSTÜNDE, yalnız kenar halkasında): ana halka, çift çerçeve, köşe süsü, ışık şeridi, defne/kanat/taç, alt bant, rating plakası. Okunabilirlik: içerik alanına girmez. */
function EliteArt({ e }: { e: EliteTier }) {
  const col = e.aura, c2 = e.aura2; const corner = (x: number, y: number, sx: number, sy: number, k: number) => <g key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
    {k >= 1 && <circle r="2.6" fill={c2} />}
    {k >= 2 && <path d="M0 0H16M0 0L-14 18" fill="none" stroke={c2} strokeWidth="1.6" strokeLinecap="round" />}
    {k >= 3 && <path d="M4 5H22M-6 9L-17 24" fill="none" stroke={col} strokeOpacity=".8" strokeWidth="1" strokeLinecap="round" />}</g>;
  return <g style={{ pointerEvents: 'none' }}>
    <g clipPath="url(#ic)"><rect width="200" height="260" fill={`url(#elgl-${e.lvl})`} style={{ mixBlendMode: 'screen' }} opacity=".7" /></g>
    <path d={OUTER} fill="none" stroke={`url(#elf-${e.lvl})`} strokeWidth={e.lvl >= 98 ? 3.6 : e.lvl >= 94 ? 3.1 : 2.6} />
    {e.doubleFrame && <path d={INNER} fill="none" stroke={col} strokeOpacity={e.lvl >= 96 ? 0.9 : 0.6} strokeWidth=".9" transform="translate(100 130) scale(.972) translate(-100 -130)" />}
    {e.lvl >= 98 && <path d={OUTER} fill="none" stroke={c2} strokeOpacity=".55" strokeWidth=".8" transform="translate(100 130) scale(1.025) translate(-100 -130)" className="el-fine" />}
    {e.corners > 0 && <>{corner(30, 6, 1, 1, e.corners)}{corner(170, 6, -1, 1, e.corners)}{corner(6, 32, 1, 1, Math.min(1, e.corners))}{corner(194, 32, -1, 1, Math.min(1, e.corners))}</>}
    {e.strip && <path className="el-strip" d={OUTER} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="1.5" strokeDasharray="26 520" strokeLinecap="round" />}
    {e.laurel && <g className="el-fine" fill={c2} fillOpacity=".75">{[0, 1, 2, 3, 4, 5].flatMap((i) => [[-1, 12 + i * 4], [1, 188 - i * 4]].map(([s, x], j) => <ellipse key={`${i}${j}`} cx={x} cy={120 + i * 17} rx="2.4" ry="5.5" transform={`rotate(${s * 26} ${x} ${120 + i * 17})`} />))}</g>}
    {e.wings && <g className="el-fine" fill="none" stroke={c2} strokeWidth="1.6" strokeLinecap="round" strokeOpacity=".9">{[0, 1, 2, 3].map((i) => <React.Fragment key={i}><path d={`M6 ${60 + i * 14} Q-${8 + i * 3} ${52 + i * 12} -${12 + i * 2} ${44 + i * 10}`} /><path d={`M194 ${60 + i * 14} Q${208 + i * 3} ${52 + i * 12} ${212 + i * 2} ${44 + i * 10}`} /></React.Fragment>)}</g>}
    {e.crown && <g transform="translate(100 3) scale(1.7)"><path d="M-17 6 L-17 -5 L-9 1 L0 -9 L9 1 L17 -5 L17 6Z" fill="url(#elf-99)" stroke="#fff6c0" strokeWidth=".8" /><circle cx="0" cy="-9" r="1.8" fill="#fff" /></g>}
    <path d="M26 207 Q100 226 174 207" fill="none" stroke={e.band2} strokeOpacity={0.4 + (e.lvl - 90) * 0.04} strokeWidth={e.lvl >= 96 ? 1.6 : 1} />
    {e.plate !== 'none' && <path d="M17 17 H60 L52 50 H17Z" fill="#000" fillOpacity=".42" stroke={e.plate === 'neon' ? '#5ce1ff' : e.plate === 'crimson' ? '#ffd24a' : col} strokeOpacity=".8" strokeWidth=".9" />}
  </g>;
}
const FX_OF = (q?: string) => (q === 'medium' ? 'normal' : q === 'low' ? 'low' : 'high');

const SZ = { mini: 64, medium: 92, large: 220 } as const;
export interface CardProps {
  p: Player; variant?: 'mini' | 'medium' | 'large'; small?: boolean; selected?: boolean; bad?: boolean; pos?: string; warnPos?: boolean; boost?: number; onClick?: () => void; upgrade?: boolean; width?: number; hideStatus?: boolean;
}
export function Stars({ n, max = 7, small }: { n: number; max?: number; small?: boolean }) {
  return <span className={`stars ${small ? 's' : ''}`}>{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'on' : ''}>★</i>)}</span>;
}
export const Flag = ({ cc }: { cc: string }) => <span className="flag" title={cc}>{flag(cc)}</span>;
function TrainTick({ end }: { end: number }) { const [n, setN] = React.useState(Date.now()); React.useEffect(() => { const id = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(id); }, []); const q = Math.max(0, Math.ceil((end - n) / 1000)); const f = (x: number) => String(x).padStart(2, '0'); return <b className="trtick">{f(Math.floor(q / 3600))}:{f(Math.floor((q % 3600) / 60))}:{f(q % 60)}</b>; }
export function StatusIcons({ p, warnPos, warnTip }: { p: Player; warnPos?: boolean; warnTip?: string }) {
  const tr = getLang() === 'tr';
  return (
    <span className="sti">
      {(p as any).trainBusy > 1 && <span className="st trn" title={tr ? 'Antrenmanda' : 'In training'} style={{ color: '#f59e0b' }}><Icon name="dumbbell" size={12} /><TrainTick end={(p as any).trainBusy} /></span>}
      {p.injury && <span className="st inj" title={tr ? 'Sakat' : 'Injured'}><Icon name="injury" size={12} /></span>}
      {p.suspension > 0 && <span className="st red" title={tr ? 'Cezalı (kırmızı kart)' : 'Suspended'}><Icon name="redcard" size={12} /></span>}
      {p.fitness < 60 && !p.injury && <span className="st fit" title={tr ? 'Kondisyon düşük (%60 altı)' : 'Low fitness (<60)'}><Icon name="battery" size={12} /></span>}
      {warnPos && <span className="st wp" title={warnTip || (tr ? 'Mevki dışı oynuyor' : 'Out of position')}><Icon name="warn" size={12} /></span>}
    </span>
  );
}

/** Otomatik sığan isim: önce tek satırda küçül, olmazsa 2 satıra düş, son çare ölçekle (alt sınır var); taşma/kesilme olmaz. */
export function FitName({ text, basePct = 10.5, className = 'pc-name', style, basePx }: { text: string; basePct?: number; className?: string; style?: React.CSSProperties; basePx?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const fit = React.useCallback(() => {
    const el = ref.current; if (!el) return; const card = el.closest('.pc') as HTMLElement | null; const cw = card?.clientWidth || 220; const base = basePx ?? (cw * basePct) / 100; const avail = el.clientWidth;
    el.style.whiteSpace = 'nowrap'; el.style.lineHeight = '1.1'; el.style.overflow = 'visible';
    for (const k of [1, 0.92, 0.85, 0.78]) { el.style.fontSize = `${base * k}px`; if (el.scrollWidth <= avail + 0.5) return; }
    el.style.whiteSpace = 'normal'; el.style.lineHeight = '1.05'; el.style.wordBreak = 'break-word';
    for (const k of [0.88, 0.8, 0.74, 0.68]) { el.style.fontSize = `${base * k}px`; if (el.scrollHeight <= base * k * 1.05 * 2 + 1 && el.scrollWidth <= avail + 0.5) return; }
    for (let k = 0.62; k >= 0.42; k -= 0.04) { el.style.fontSize = `${base * k}px`; if (el.scrollHeight <= base * k * 1.05 * 2 + 1 && el.scrollWidth <= avail + 0.5) return; }
    el.style.fontSize = `${base * 0.42}px`; el.style.overflow = 'hidden';
  }, [basePct]);
  React.useLayoutEffect(() => { fit(); const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => fit()); ro.observe(el); return () => ro.disconnect(); }, [fit, text]);
  return <div ref={ref} className={className} style={style}>{text}</div>;
}

export const PlayerCard = React.memo(function PlayerCard({ p, variant, small, selected, bad, pos, warnPos, boost, onClick, upgrade, width, hideStatus }: CardProps) {
  const v = variant || (small ? 'mini' : 'medium'); if (p.portrait) preload(asset(`player-portraits/${p.portrait}.webp`));
  const g = p.gender, cls = cardClass(p.ovr, g), w = width || SZ[v]; const et = eliteTier(p.ovr); const fx = useStore((s) => (s.save?.settings as any)?.cardFx || FX_OF(s.save?.settings.quality));
  const last = p.name.split(' ').slice(-1)[0]; const eff = pos && p.attrs ? ovrAt(p, pos as any) : p.ovr, band = pos && p.altPositions ? fitBand(p, pos as any) : undefined; // yerleştiği mevkideki etkin GEN; kart sınıfı/nadirlik orijinal GEN'den gelir
  const card = (
    <div className={`pc ${v} t-${cls.id} ${et ? `el e${et.lvl} eb-${et.band} fx-${fx}` : ''} ${selected ? 'sel' : ''} ${bad ? 'bad' : ''} ${upgrade ? 'upg' : ''}`} data-el={et?.lvl} style={{ width: w, ['--glow' as any]: et ? et.aura : cls.glow, ['--aura2' as any]: et?.aura2, ['--acc' as any]: cls.accent, ['--ptxt' as any]: cls.text }} onClick={onClick} role={onClick ? 'button' : undefined}>
      <svg className="pc-art" viewBox="0 0 200 260" preserveAspectRatio="xMidYMid meet">
        <defs><clipPath id="ic"><path d={INNER} /></clipPath></defs>
        <path d={OUTER} fill={et ? `url(#elf-${et.lvl})` : `url(#fr-${g}-${cls.id})`} />
        <path d={OUTER} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" />
        <Pattern cls={cls} g={g} />
        {et && <EliteBg e={et} />}
        <g clipPath="url(#ic)">
          <image href={asset(`player-portraits/${p.portrait}.webp`)} x="14" y="16" width="172" height="215" preserveAspectRatio="xMidYMin slice" />
          <path d={PLATE} fill="url(#np)" />
          {cls.index >= 3 && <rect className="shine-rect" x="-120" y="0" width="90" height="260" fill="url(#shine)" transform="skewX(-18)" />}
        </g>
        <path d={INNER} fill="none" stroke={cls.frame[0]} strokeOpacity=".9" strokeWidth="1.5" />
        <path d={OUTER} fill="none" stroke={cls.frame[2]} strokeOpacity=".7" strokeWidth="1" transform="translate(0 1)" />
        {et && <EliteArt e={et} />}
      </svg>
      <div className={`pc-ovr${band && eff < p.ovr ? ` ef-${band}` : ''}`} style={{ color: cls.text }}>{eff}{boost ? <b className="boost">+{boost}</b> : null}</div>
      {eff < p.ovr && <div className="pc-loss" title={posWarnText(p, pos!)}><b>{eff - p.ovr}</b><i><em>GEN </em>{p.ovr}</i></div>}
      <div className={`pc-pos${band ? ` ft-${band}` : ''}`}>{t(`pos.${pos || p.position}`)}</div>
      {v !== 'mini' && <div className="pc-flag"><Flag cc={p.nationality} /></div>}
      {!hideStatus && <StatusIcons p={p} warnPos={warnPos} warnTip={warnPos && pos ? posWarnText(p, pos) : undefined} />}
      {v === 'large' ? <FitName text={p.name} className="pc-name pc-name-fit" /> : <div className="pc-name">{last}</div>}
      {v === 'large' && <div className="pc-rar" style={{ color: et ? et.aura2 : cls.accent }}>{et ? (getLang() === 'tr' ? et.nameTr : et.nameEn) : t(cls.nameKey)}</div>}
      <div className="pc-stars" style={{ ['--n' as any]: Math.max(1, v === 'mini' ? p.stars : 7) }}><Stars n={p.stars} max={v === 'mini' ? p.stars : 7} small /></div>
      {v === 'large' && <div className="pc-lv">Lv {p.level}</div>}
    </div>
  );
  return card;
});

/** Kartın arka yüzü: aynı kalkan formu/çerçeve/nadirlik teması; GEN, ad, 6 özellik çubuğu, yetenek ikonları, nadirlik. */
export function CardBack({ p }: { p: Player }) {
  const g = p.gender, cls = cardClass(p.ovr, g), fs = faceStats(p);
  return <div className={`pc large back t-${cls.id}`} style={{ width: SZ.large, ['--glow' as any]: cls.glow, ['--acc' as any]: cls.accent, ['--ptxt' as any]: cls.text }}>
    <svg className="pc-art" viewBox="0 0 200 260" preserveAspectRatio="xMidYMid meet">
      <path d={OUTER} fill={`url(#fr-${g}-${cls.id})`} /><path d={OUTER} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" /><Pattern cls={cls} g={g} />
      <path d={INNER} fill="#050b1fe6" /><path d={INNER} fill={`url(#fr-${g}-${cls.id})`} fillOpacity=".12" /><path d={INNER} fill="none" stroke={cls.frame[0]} strokeOpacity=".9" strokeWidth="1.5" />
      <path d={OUTER} fill="none" stroke={cls.frame[2]} strokeOpacity=".7" strokeWidth="1" transform="translate(0 1)" />
    </svg>
    <div className="pcb">
      <div className="pcb-head"><span className="pcb-gen" style={{ color: cls.text }}>{p.ovr}</span><FitName text={p.name} basePct={8.8} className="pcb-name" /></div>
      <div className="pcb-stats">{fs.map((f) => <div key={f.key} className="pcb-row"><span className="pcb-l">{t(`card.${f.key}`)}</span><span className="pcb-bar"><i style={{ width: `${Math.max(4, Math.min(100, f.v))}%`, background: f.v >= 80 ? 'linear-gradient(90deg,#1fb96a,#7dffb0)' : f.v >= 60 ? 'linear-gradient(90deg,#d4af37,#ffe27a)' : 'linear-gradient(90deg,#d6593b,#ff9b6b)' }} /></span><b>{f.v}</b></div>)}</div>
      <div className="pcb-sk">{p.skills.length ? p.skills.slice(0, 5).map((k) => <SkillBadge key={k.id} id={k.id} tier={k.tier} size={20} />) : <small>—</small>}</div>
      <div className="pcb-rar" style={{ color: cls.accent }}>{t(cls.nameKey)}</div>
    </div></div>;
}
export function LargeCard({ p, boost, upgrade }: { p: Player; boost?: number; upgrade?: boolean }) {
  const cls = cardClass(p.ovr, p.gender), fs = faceStats(p);
  return (
    <div className="pc-large-wrap" style={{ ['--acc' as any]: cls.accent, ['--glow' as any]: cls.glow }}>
      <PlayerCard p={p} variant="large" boost={boost} upgrade={upgrade} />
      <div className="pc-facts">
        <div className="pc-class" style={{ color: cls.accent }}>{t(cls.nameKey)}</div>
        <div className="pc-stats">{fs.map((s) => <div key={s.key}><b>{s.v}</b><span>{t(`card.${s.key}`)}</span></div>)}</div>
        <div className="pc-skills">{p.skills.map((k) => <SkillBadge key={k.id} id={k.id} tier={k.tier} />)}</div>
      </div>
    </div>
  );
}
export function wrongPos(p: Player, slot: string) { return fitBand(p, slot as any) !== 'good'; }
/** Mevki dışı uyarısının açıklaması: doğal mevki, oynadığı mevki ve tahmini performans kaybı. */
export function posWarnText(p: Player, slot: string): string { const e = ovrAt(p, slot as any), f = Math.round(positionFit(p, slot as any) * 100), d = e - p.ovr; const n = t(`pos.${p.position}`), at = t(`pos.${slot}`); return getLang() === 'tr' ? `Mevki dışı: doğal mevkisi ${n}, ${at} oynuyor — etkin GEN ${e} (orijinal ${p.ovr}, ${d > 0 ? '+' : ''}${d}) · uyum %${f}` : `Natural ${n}, playing ${at}: effective ${e} (original ${p.ovr}, ${d > 0 ? '+' : ''}${d}) · fit ${f}%`; }
/** Kaleci kuralı uyarısı (Takımım, kadro ve canlı maç ortak metni). */
export const keeperMsg = (slot: string) => (getLang() === 'tr' ? (slot === 'GK' ? 'Bu mevkiye yalnızca kaleci yerleştirilebilir.' : 'Kaleci yalnızca kaleye yerleştirilebilir.') : slot === 'GK' ? 'Only a goalkeeper can play in this position.' : 'A goalkeeper can only play in goal.');
export const BAND_TXT: Record<string, [string, string]> = { good: ['Uyumlu', 'Good fit'], near: ['Yakın mevki', 'Close fit'], mid: ['Orta uyumsuz', 'Poor fit'], bad: ['Çok uyumsuz', 'Very poor fit'] };
export { isAvailable };
