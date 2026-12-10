import { nextMatchEta } from '../game/state';
import { dateStr, calRead } from '../game/calendar';
import React, { useEffect, useRef } from 'react';
import { emblemSvg, jerseySvg, xpForNextLevel, effectForRank, ANIMATED } from '@fi/shared';
import { t, fmt, getLang } from '../i18n';
import { useStore } from '../game/store';
import { Icon } from './icons';
import { asset, PlayerCard, Stars, Flag, StatusIcons, LargeCard, CardDefs, wrongPos } from './card';
export { asset, PlayerCard, Stars, Flag, StatusIcons, LargeCard, CardDefs, wrongPos, Icon };

export const TEAM_LOGOS: [string, string][] = [['01', 'Altın Aslan'], ['02', 'Gümüş Kartal'], ['03', 'Spartalı'], ['04', 'Zümrüt Kurt'], ['05', 'Deniz Feneri'], ['06', 'Altın Kale'], ['07', 'Mavi Ejderha'], ['08', 'Ateş Ankası'], ['09', 'Kraliyet Tacı'], ['10', 'Kırmızı Boğa'], ['11', 'Kaplan'], ['12', 'Buz Ankası'], ['13', 'Yelkenli'], ['14', 'Gölge Şövalye'], ['15', 'Hayat Ağacı'], ['16', 'Kobra'], ['17', 'Deniz Çapası'], ['18', 'Pegasus'], ['19', 'Deniz Zirkini'], ['20', 'Ay Kurdu']];
export const TEAM_LOGO_COST = 25000;
export const Emblem = ({ club, size = 40 }: { club: { colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; logo?: string }; size?: number }) => club.logo ? (
  <img src={asset(`team-logos/${club.logo}.png`)} width={size} height={size} alt="" style={{ objectFit: 'contain', flex: 'none', filter: 'drop-shadow(0 2px 4px #0008)' }} />
) : (
  <span style={{ display: 'inline-block', width: size, height: size, flex: 'none' }} dangerouslySetInnerHTML={{ __html: emblemSvg({ ...club.emblem, c1: club.colors[0], c2: club.colors[1], size }) }} />
);
export const Jersey = ({ c1, c2, pattern = 0, num, size = 56 }: { c1: string; c2: string; pattern?: number; num?: number; size?: number }) => (
  <span style={{ display: 'inline-block', width: size, height: size }} dangerouslySetInnerHTML={{ __html: jerseySvg({ c1, c2, pattern, number: num, size }) }} />
);
export function Bar({ v, max = 100, kind = '' }: { v: number; max?: number; kind?: string }) {
  return <div className={`bar ${kind}`}><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} /></div>;
}
export const Tag = ({ c, children }: { c?: 'r' | 'g' | 'y'; children: React.ReactNode }) => <span className={`tag ${c || ''}`}>{children}</span>;
export function Modal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return <div className="modal" onClick={onClose}><div className="sheet" onClick={(e) => e.stopPropagation()}>{children}</div></div>;
}
export const money = (n: number) => (Math.abs(n) >= 10_000_000 ? fmt(n) : Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined));

export function Capsule({ icon, value, onPlus, kind }: { icon: string; value: string; onPlus?: () => void; kind: 'gold' | 'gem' }) {
  return <div className={`cap ${kind}`}><Icon name={icon} size={18} /><b>{value}</b>{onPlus && <button aria-label="+" onClick={onPlus}><Icon name="plus" size={13} /></button>}</div>;
}
/** Oyun tarihi: profil bloğunun altında küçük satır (kutu yok). Maç gününde yalnız "Maç günü"; aksi hâlde maça kalan süre. Tarih gerçek zamanla kendiliğinden akar. */
const CalIco = () => <svg width="11" height="11" viewBox="0 0 24 24" aria-hidden style={{ flex: 'none' }}><rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
function DateLine() {
  const s = useStore((x) => x.save); const [, force] = React.useReducer((x: number) => x + 1, 0); React.useEffect(() => { const i = setInterval(force, 2000); return () => clearInterval(i); }, []);
  if (!s) return null; const tr = getLang() === 'tr'; const lg = tr ? 'tr' : 'en'; const e = nextMatchEta(s); const md = !!e && e.days === 0 && e.hours === 0 && e.md <= e.today;
  return <span className="dateline" style={{ display: 'flex', flexDirection: 'column', fontSize: 10.5, lineHeight: 1.25, opacity: 0.95, whiteSpace: 'nowrap', marginTop: 1 }}>
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><CalIco />{tr ? 'Bugün' : 'Today'}: <b>{dateStr(s, calRead(s).day, lg)}</b></span>
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: md ? 'var(--gold)' : undefined }}>{!e ? (tr ? 'Sezon bitti' : 'Season over') : <>{tr ? 'Maç' : 'Match'}: <b>{dateStr(s, e.md, lg)}</b>{md ? <b> · {tr ? 'Maç günü' : 'Match day'}</b> : <> · {tr ? `${e.days}g ${e.hours}sa` : `${e.days}d ${e.hours}h`}</>}</>}</span></span>;
}
export function ProfileBar() {
  const s = useStore((x) => x.save), go = useStore((x) => x.go);
  if (!s) return null;
  const need = xpForNextLevel(s.managerLevel);
  return (
    <div className="pbar">
      <button className="pb-club" onClick={() => go('profile')}><Emblem club={s.club} size={44} />
        <span className="pb-id"><b>{s.club.name}</b><small>{s.avatar && <Avatar id={s.avatar} size={14} />} <UserName name={s.username} tag={(s.clan as any)?.tag} crest={s.clan?.crest} size={14} /> · Lv. {s.managerLevel}</small><span className="xp"><i style={{ width: `${Math.min(100, (s.xp / need) * 100)}%` }} /></span><DateLine /></span></button>
      <Capsule kind="gold" icon="coin" value={money(s.money)} onPlus={() => go('store')} />
      <Capsule kind="gem" icon="gem" value={s.diamonds.toLocaleString()} onPlus={() => go('store')} />
    </div>
  );
}
export function TopBar({ title, back, right, sub, banner }: { title: string; back?: boolean; right?: React.ReactNode; sub?: string; banner?: string }) {
  const goBack = useStore((x) => x.back), go = useStore((x) => x.go), n = useStore((x) => x.notifCount);
  return (
    <>
      <ProfileBar />
      <div className={`thead ${banner || ''}`}>
        {back && <button className="rbtn" onClick={goBack} aria-label="back"><Icon name="back" size={18} /></button>}
        <div className="tt"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        {right}
        <button className="rbtn" onClick={() => go('notifications')} aria-label="notifications"><Icon name="bell" size={18} />{n > 0 && <i className="dot">{n > 9 ? '9+' : n}</i>}</button>
        <button className="rbtn" onClick={() => go('settings')} aria-label="settings"><Icon name="gear" size={18} /></button>
      </div>
    </>
  );
}
export const TABS: [string, string, string][] = [['home', 'home', 'nav.home'], ['team', 'team', 'nav.team'], ['matches', 'ball', 'nav.matches'], ['clan', 'shield', 'nav.clan']];
export function Nav() {
  const sc = useStore((s) => s.screen), root = useStore((s) => s.root);
  const items = [...TABS, ['center', 'grid', 'nav.center'] as [string, string, string]];
  return (
    <nav className="nav">{items.map(([id, ic, k]) => <button key={id} className={sc === id || (id === 'center' && sc === 'more') ? 'on' : ''} onClick={() => root(id)}><span className="ni"><Icon name={ic} size={22} /></span><span className="nl">{t(k)}</span></button>)}</nav>
  );
}
export const posColor = (g: string) => ({ GK: '#e0a62d', DEF: '#3b82f6', MID: '#2ecc71', ATT: '#e74c3c' }[g] || '#999');
export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 7 - n));

export function HeatMap({ data, cols = 12, rows = 8, w = 300 }: { data: number[]; cols?: number; rows?: number; w?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const g = c.getContext('2d')!; const h = w * 0.64; c.width = w; c.height = h;
    g.fillStyle = '#0d4d26'; g.fillRect(0, 0, w, h);
    const mx = Math.max(1, ...data), cw = w / cols, ch = h / rows;
    data.forEach((v, i) => { const x = i % cols, y = Math.floor(i / cols); const a = Math.pow(v / mx, 0.6); g.fillStyle = `rgba(${255},${Math.round(200 - 150 * a)},40,${0.08 + 0.7 * a})`; g.fillRect(x * cw, y * ch, cw, ch); });
    g.strokeStyle = '#fff6'; g.lineWidth = 1; g.strokeRect(1, 1, w - 2, h - 2); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, h * 0.14, 0, 7); g.stroke();
    g.strokeRect(1, h * 0.25, w * 0.15, h * 0.5); g.strokeRect(w * 0.85 - 1, h * 0.25, w * 0.15, h * 0.5);
  }, [data, cols, rows, w]);
  return <canvas ref={ref} className="pitch2d" style={{ width: '100%' }} />;
}
export { t, fmt };

export const CLAN_CRESTS: [string, string][] = [['01', 'Yıldız'], ['02', 'Aslan'], ['03', 'Kartal'], ['04', 'Kale'], ['05', 'Futbol'], ['06', 'Şimşek'], ['07', 'Kurt'], ['08', 'Boğa'], ['09', 'Yelkenli'], ['10', 'Dağ'], ['11', 'Anka'], ['12', 'Çapa'], ['13', 'Ejderha'], ['14', 'Şahin'], ['15', 'Tac'], ['16', 'Zirve'], ['17', 'Hisar'], ['18', 'Pusula'], ['19', 'Geometrik'], ['20', 'Kanatlı Top']];
/** Klan simgesi: kullanıcı adının yanında küçük rozet olarak görünür. */
export function Crest({ id, size = 18 }: { id?: string; size?: number }) {
  if (!id || !CLAN_CRESTS.some(([k]) => k === id)) return null;
  return <img className="crest" src={asset(`clan-crests/${id}.png`)} width={size} height={size} alt="" loading="lazy" />;
}
/** Kullanıcının kendi şampiyonluk efekti: test modu sırası veya klanın gerçek efekti (ClanHub önbelleğe yazar). */
const myFx = (): { kind: string; animated: boolean } => {
  try {
    const tr = localStorage.getItem('fi.testEffectRank');
    if (tr) { const k = effectForRank(Number(tr)); return { kind: k, animated: !!ANIMATED[k] }; }
    const v = JSON.parse(localStorage.getItem('fi.myFx') || 'null'); if (v?.kind) return v;
  } catch { /* depolama kapalı */ }
  return { kind: 'none', animated: false };
};
export const UserName = ({ name, crest, size = 18, self = true, tag }: { name: string; crest?: string; size?: number; self?: boolean; tag?: string }) => {
  const fx = self ? myFx() : { kind: 'none', animated: false };
  const inner = <><Crest id={crest} size={size} />{tag ? <b className="ctag">[{tag}] </b> : null}{name}</>;
  return <span className="uname">{fx.kind === 'none' ? inner : <span className={`fxp ${fx.kind}`} style={fx.animated ? undefined : { animation: 'none' }}>{inner}</span>}</span>;
};

export const AVATARS: [string, string][] = [['01', 'Altın Aslan'], ['02', 'Kartal'], ['03', 'Sparta'], ['04', 'Yeşil Kurt'], ['05', 'Deniz Feneri'], ['06', 'Kale'], ['07', 'Buz Ejderhası'], ['08', 'Anka Kuşu'], ['09', 'Kraliyet Tacı'], ['10', 'Kırmızı Boğa'], ['11', 'Ejderha'], ['12', 'Şövalye'], ['13', 'Panter'], ['14', 'Yelkenli'], ['15', 'Pegasus'], ['16', 'Buz Kurdu'], ['17', 'Altın Kartal'], ['18', 'Kule'], ['19', 'Hayat Ağacı'], ['20', 'Beyaz Aslan']];
export const AVATAR_COST = 25000;
/** Kullanıcı profil logosu. */
export function Avatar({ id, size = 40 }: { id?: string; size?: number }) {
  if (!id || !AVATARS.some(([k]) => k === id)) return null;
  return <img className="avatar" src={asset(`avatars/${id}.png`)} width={size} height={size} alt="" />;
}

/** Son maç sonuçları: yuvarlak içinde G (galibiyet) / B (beraberlik) / M (mağlubiyet). Soldan sağa eskiden yeniye. */
export function FormBadges({ res, n = 5 }: { res: ('W' | 'D' | 'L')[]; n?: number }) {
  const list = res.slice(-n);
  return <span className="fbs">{Array.from({ length: n }, (_, i) => { const r = list[i - (n - list.length)]; return r ? <i key={i} className={`fb ${r}`}>{t(`form.${r}`)}</i> : <i key={i} className="fb N">·</i>; })}</span>;
}
