import { useArena, isNew, LOGO as ARENA_LOGO } from '../game/arena';
import { isOff, useGatesTick } from '../game/screenGate';
import { nextUserMatch } from '../game/fixtureHub';
import { ROUTE_MAP } from '../game/routeMap';
import * as WB from '../game/warBg';
import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { useChat, openChat, pollChat, unreadLabel } from '../game/chat';
import { useFb, pollFb } from '../game/feedback';
import * as MS from '../game/matchservice';
import * as AB from '../game/autoBanner';
import { openMatch } from '../game/openMatch';
import { headerVM } from '../game/headerState';
import { clubDef, MY_ID } from '../game/state';
import { SL_CRESTS, teamLogoPath, isKnownLogo, emblemSvg, jerseySvg, xpForNextLevel, effectForRank, ANIMATED } from '@fi/shared';
import { t, fmt, getLang } from '../i18n';
import { useStore } from '../game/store';
import { Icon } from './icons';
import * as V34 from '../game/v34';
import { asset, PlayerCard, Stars, Flag, StatusIcons, LargeCard, CardDefs, wrongPos } from './card';
export { asset, PlayerCard, Stars, Flag, StatusIcons, LargeCard, CardDefs, wrongPos, Icon };

/** V4.0.7: "Takım renklerinden ilham alan armalar" kategorisi (temsili; gerçek kulüp adı gösterilmez). */
export const SL_LOGOS: [string, string][] = SL_CRESTS.map((c) => [c.id, c.motif]);
export const ALL_LOGOS: [string, string][] = [];
export const TEAM_LOGOS: [string, string][] = [['01', 'Altın Aslan'], ['02', 'Gümüş Kartal'], ['03', 'Spartalı'], ['04', 'Zümrüt Kurt'], ['05', 'Deniz Feneri'], ['06', 'Altın Kale'], ['07', 'Mavi Ejderha'], ['08', 'Ateş Ankası'], ['09', 'Kraliyet Tacı'], ['10', 'Kırmızı Boğa'], ['11', 'Kaplan'], ['12', 'Buz Ankası'], ['13', 'Yelkenli'], ['14', 'Gölge Şövalye'], ['15', 'Hayat Ağacı'], ['16', 'Kobra'], ['17', 'Deniz Çapası'], ['18', 'Pegasus'], ['19', 'Deniz Zirkini'], ['20', 'Ay Kurdu']];
ALL_LOGOS.push(...TEAM_LOGOS, ...SL_LOGOS);
export const TEAM_LOGO_COST = 25000;
export const Emblem = ({ club, size = 40 }: { club: { colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; logo?: string }; size?: number }) => club.logo && isKnownLogo(club.logo) ? (
  <img src={asset(teamLogoPath(club.logo))} width={size} height={size} alt="" style={{ objectFit: 'contain', flex: 'none', filter: 'drop-shadow(0 2px 4px #0008)' }} />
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
  React.useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="modal" role="dialog" aria-modal="true" onClick={onClose}><div className="sheet" onClick={(e) => e.stopPropagation()}>{children}</div></div>;
}
export const money = (n: number) => (Math.abs(n) >= 10_000_000 ? fmt(n) : Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined));

/** Bakiye kapsülü: uzun değer kompakt gösterilir (örn. 3,00B); değere dokununca TAM tutar açılır/kapanır. Değer kaybı yok. */
import { BAL_ICON, onIconErr } from './balIcons';
export function Capsule({ icon, value, onPlus, kind, full, img, onOpen, label }: { icon: string; value: string; onPlus?: () => void; kind: 'gold' | 'gem'; full?: string; img?: string; onOpen?: () => void; label?: string }) {
  const [open, setOpen] = React.useState(false); const can = !!full && full !== value;
  /* Aşama 39: tüm kapsül dokunulabilir → Market; ikon küçük görsel; tam tutar Market'te ve erişilebilir etikette */
  if (onOpen) return <button className={`cap ${kind} cap-open`} onClick={onOpen} aria-label={`${label || ''} ${full || value}`.trim()} title={full || value}><img src={img} alt="" width={18} height={18} onError={onIconErr} /><b>{value}</b><span className="cap-plus" aria-hidden>+</span></button>;
  return <div className={`cap ${kind}`}><Icon name={icon} size={18} />{can ? <button className="capv" aria-label={full} aria-expanded={open} onClick={() => setOpen((o) => !o)}><b>{open ? full : value}</b></button> : <b>{value}</b>}{onPlus && <button aria-label="+" onClick={onPlus}><Icon name="plus" size={13} /></button>}</div>;
}
const fullNum = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined);
/** Kompakt üst bilgi paneli (ekran referansına göre): normal modda tarih · sonraki maç · geri sayım; canlı maçta tek bir canlı skor şeridine dönüşür. Tek merkezi durum: game/headerState. */
const Ic = ({ d, size = 14 }: { d: React.ReactNode; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flex: 'none' }} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
const ICO = {
  cal: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  ball: <><circle cx="12" cy="12" r="9" /><path d="m12 8 3.4 2.4-1.3 4H9.9l-1.3-4L12 8ZM12 3v5M15.4 10.4l5-1.6M14.1 14.4l3 4M9.9 14.4l-3 4M8.6 10.4l-5-1.6" /></>,
  watch: <><circle cx="12" cy="13.5" r="7" /><path d="M12 10v4l2.5 1.5M9.5 3h5M12 3v3.5" /></>,
};
/** Kırmızı kart göstergesi: 10×14 hafif eğik kart + sağ üstte 11 px beyaz rozet (sayı). 0 ise hiç görünmez; şerit yüksekliğini değiştirmez. */
const Reds = ({ n }: { n: number }) => (n > 0 ? <span className="hl-red" role="img" aria-label={`${n} red`}><i />{<b>{Math.min(n, 9)}</b>}</span> : null);
const Crest18 = ({ id, size = 18 }: { id: string; size?: number }) => { const s = useStore((x) => x.save)!; const club = id === MY_ID ? s.club : id ? clubDef(s, id) : undefined; return <span className="hl-crest" style={{ display: 'inline-flex' }}>{club ? <Emblem club={club as any} size={size} /> : <span style={{ width: 20, display: 'inline-block' }} />}</span>; };
import { VarIcon, LiveIcon } from './VarIcon';
import * as NL from '../game/notifLog';
import * as EL from '../game/errlog';
import { FxName, RankCup } from './FxName';
import { RoleTag } from './RoleTag';
import { getSess } from '../game/online';
import * as ST from '../game/starter';
import { useFriendsBadge, badgeText } from '../game/friendsLive';
function HeaderCaps() {
  const s = useStore((x) => x.save)!, go = useStore((x) => x.go); useSyncExternalStore(MS.subscribe, MS.version); useSyncExternalStore(AB.subscribe, AB.version);
  const [, force] = React.useReducer((x: number) => x + 1, 0); React.useEffect(() => { const i = setInterval(force, 1000); return () => clearInterval(i); }, []);
  const fitRef = React.useRef<HTMLDivElement>(null);
  /** Canlı skor şeridi sığmazsa önce kısaltmalar (c1), sonra iç boşluklar/ok (c2) gizlenir; logo, dakika ve skor her zaman kalır. */
  React.useLayoutEffect(() => { const el = fitRef.current; if (!el) return; const fit = () => { el.classList.remove('c1', 'c2'); if (el.scrollWidth > el.clientWidth + 1) { el.classList.add('c1'); if (el.scrollWidth > el.clientWidth + 1) el.classList.add('c2'); } }; fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit); });
  const tr = s.lang !== 'en'; const vm = headerVM(s); const fx = s.fixtures.find((f) => !f.played && (f.home === MY_ID || f.away === MY_ID));
  const openLive = () => openMatch(vm.live?.id);
  const openEnd = () => { if (vm.ended?.key) go('matchsummary', { key: vm.ended.key }); else openMatch(vm.ended?.id); };
  const dateCap = <button className="hc hc-date" onClick={() => go('calendar')} aria-label={tr ? 'Kariyer takvimi' : 'Career calendar'}><Ic d={ICO.cal} /><b>{vm.date}</b></button>;
  useSyncExternalStore(WB.subscribe, WB.version, WB.version); const wb = WB.getActive();
  if (vm.mode === 'live' && vm.live) { const L = vm.live; return <div ref={fitRef} className="hlive hlive-go hlive-sm" role="button" tabIndex={0} onClick={openLive} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openLive(); }} aria-label={tr ? `Canlı maç ${L.clock}: ${L.home.short} ${L.score[0]} - ${L.score[1]} ${L.away.short}. Maç ekranını aç` : `Live match ${L.clock}: ${L.home.short} ${L.score[0]} - ${L.score[1]} ${L.away.short}. Open match`}>
    {L.st === 'play' ? <i className="hl-ldot" role="img" aria-label={tr ? 'Maç canlı' : 'Live'} /> : <LiveIcon st={L.st} tr={tr} />}<b className="hl-clock">{L.clock}</b>
    <span className="hl-main"><Crest18 id={L.home.id} size={14} /><span className="hl-short">{L.home.short}</span><Reds n={L.reds[0]} /><span key={L.score[0] + '-' + L.score[1]} className="hl-score">{L.score[0]} – {L.score[1]}</span><span className="hl-short">{L.away.short}</span><Reds n={L.reds[1]} /><Crest18 id={L.away.id} size={14} /></span>
    <span className="hl-arrow" aria-hidden>›</span></div>; }
  /* V4.3.172: devam eden KLAN maçı — normal canlı maç yoksa mevcut canlı skor şeridinin aynısı + dakikanın soluna klan maçı logosu */
  if (wb && !(vm.mode === 'live' && vm.live)) { const sc = wb.e.score as number[]; const min = wb.e.displayMinute; return <div ref={fitRef} className="hlive hlive-go hlive-sm hlive-clan" role="button" tabIndex={0} onClick={() => go('warLive', WB.openParams(wb))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') go('warLive', WB.openParams(wb)); }} aria-label={tr ? `Klan maçı ${min}. dakika: ${wb.home.short} ${sc[0]} - ${sc[1]} ${wb.away.short}. Maçı aç` : `Clan match ${min}': ${wb.home.short} ${sc[0]} - ${sc[1]} ${wb.away.short}. Open match`}>
    <i className="hl-ldot" role="img" aria-label={tr ? 'Maç canlı' : 'Live'} /><img className="hl-clanlogo" src="./assets/klan-mac/logo.webp" alt={tr ? 'Klan maçı' : 'Clan match'} width={18} height={18} draggable={false} /><b className="hl-clock">{min}'</b>
    <span className="hl-main">{wb.home.crest && <Crest id={wb.home.crest} size={14} />}<span className="hl-short">{wb.home.short}</span><span key={sc[0] + '-' + sc[1]} className="hl-score">{sc[0]} – {sc[1]}</span><span className="hl-short">{wb.away.short}</span>{wb.away.crest && <Crest id={wb.away.crest} size={14} />}</span>
    <span className="hl-arrow" aria-hidden>›</span></div>; }
  if (vm.mode === 'ended' && vm.ended) { const E = vm.ended; return <div ref={fitRef} className="hlive hlive-sm hlive-end" role="group" aria-label={tr ? 'Maç sonu' : 'Full time'}>
    <LiveIcon st="done" tr={tr} /><i className="vsep" />
    <button className="hl-main" onClick={openEnd}><Crest18 id={E.home.id} size={14} /><span className="hl-short">{E.home.short}</span><span className="hl-score">{E.score[0]} – {E.score[1]}</span><span className="hl-short">{E.away.short}</span><Crest18 id={E.away.id} size={14} /></button>
    <i className="vsep" /><button className="hl-center" onClick={openEnd}><span className="hl-ctxt">{tr ? 'Sonucu Gör' : 'See result'}</span> ›</button></div>; }
  return <div className="hcaps">{dateCap}
    {vm.mode === 'seasonOver' ? <span className="hc hc-gold"><b>{tr ? 'Sezon Tamamlandı' : 'Season Complete'}</b></span> : <>
      <button className="hc hc-match" onClick={() => go(nextUserMatch(s)?.comp === 'cup' ? 'cups' : fx ? 'prematch' : 'matches')} aria-label={tr ? 'Sonraki maç' : 'Next match'}><Ic d={ICO.ball} /><b>{vm.nextMatch} {tr ? 'Maç' : 'Match'}</b></button>
      {vm.eta && vm.eta.kind !== 'none' && vm.eta.kind !== 'matchday' && <button className="hc hc-gold" onClick={() => go('calendar')} aria-label={tr ? 'Maça kalan süre' : 'Time to match'}><Ic d={ICO.watch} /><b>{vm.eta.text}</b></button>}</>}</div>;
}
const tr0 = (s: { lang?: string }) => s.lang !== 'en';
const compactGem = (n: number) => (Math.abs(n) >= 1_000_000 ? fmt(n) : n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined));
export function ErrLogButton() {
  const [open, setOpen] = React.useState(false); const [, bump] = React.useState(0); React.useEffect(() => EL.subscribe(() => bump((x) => x + 1)), []); const tr = getLang() === 'tr'; const n = EL.unseen(); const list = EL.all().slice().reverse();
  return <>
    <button className="rbtn hdr-log" onClick={() => { setOpen(true); EL.markSeen(); }} aria-label={tr ? 'Loglar' : 'Logs'}><Icon name="clock" size={18} />{n > 0 && <i className="dot">{n > 9 ? '!' : n}</i>}<small style={{ fontSize: 9, display: 'block', lineHeight: 1 }}>{tr ? 'Loglar' : 'Logs'}</small></button>
    {open && <Modal onClose={() => setOpen(false)}><h3>{tr ? 'Hata günlüğü' : 'Error log'} ({list.length})</h3>
      <p className="sm mut">{tr ? 'Bu cihazda tutulur. Hata alırsan “Kopyala”ya basıp gönder.' : 'Stored on this device. Tap Copy and send it if you hit an error.'}</p>
      <div style={{ maxHeight: '48vh', overflow: 'auto', textAlign: 'left' }}>{list.length === 0 ? <p className="sm mut">{tr ? 'Kayıtlı hata yok.' : 'No errors recorded.'}</p> : list.map((e, i) => <div key={i} className="card" style={{ marginBottom: 6 }}><small className="mut">{new Date(e.at).toLocaleString()} · {e.src}{e.screen ? ' · ' + e.screen : ''}</small><div className="sm" style={{ wordBreak: 'break-word' }}>{e.msg}</div>{e.stack && <details><summary className="sm mut">stack</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 10 }}>{e.stack}</pre></details>}</div>)}</div>
      <button className="btn full" onClick={() => { const x = EL.asText(); try { navigator.clipboard?.writeText(x); useStore.getState().notify(tr ? 'Kopyalandı' : 'Copied'); } catch { /* */ } }}>{tr ? 'Kopyala' : 'Copy'}</button>
      <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => EL.clear()}>{tr ? 'Temizle' : 'Clear'}</button></Modal>}
  </>;
}
/** Aşama 88: "Loglar" düğmesi üst menüden tamamen kaldırıldı; Hata & Öneri düğmesi var. */
function FeedbackButton() {
  const go = useStore((x) => x.go), un = useFb((x) => x.unread), uc = useFb((x) => x.unclaimed), n = un; const tr = getLang() === 'tr';
  /** V4.3.110: ilk kez görenler için "!" işareti; dokununca kısa açıklama (hata/öneri bildir, doğrulanan katkılar altınla ödüllendirilir). Görülünce bir daha çıkmaz (cihazda, hesap başına). */
  const hk = `fi.fbHint.${getSess()?.id ?? 'guest'}`; const [seen, setSeen] = React.useState(() => { try { return localStorage.getItem(hk) === '1'; } catch { return true; } }); const [info, setInfo] = React.useState(false);
  const mark = () => { setSeen(true); try { localStorage.setItem(hk, '1'); } catch { /* */ } };
  useEffect(() => { void pollFb(true); const i = setInterval(() => void pollFb(false), 60_000); const v = () => { if (!document.hidden) void pollFb(false); }; document.addEventListener('visibilitychange', v); return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); }; }, []);
  return <><button className="rbtn hdr-fb" onClick={() => (seen ? go('feedback') : setInfo(true))} aria-label={n > 0 ? `Hata & Öneri (${n})` : 'Hata & Öneri'}><img src="./assets/icons/feedback-emblem.webp" alt="" width={24} height={24} />{n > 0 && <i className={`dot${n > 99 ? ' dot3' : n > 9 ? ' dot2' : ''}`}>{n > 99 ? '99+' : n}</i>}{n === 0 && uc > 0 && <i className="fb-gdot" aria-label="Ödül hazır" />}{!seen && n === 0 && uc === 0 && <i className="fb-hint" aria-hidden="true">!</i>}</button>
    {info && <Modal onClose={() => { setInfo(false); mark(); }}><h3 style={{ marginTop: 0 }}>{tr ? 'Hata & Öneri' : 'Bugs & Ideas'}</h3>
      <p className="sm">{tr ? 'Oyunda bir hata mı gördün ya da bir fikrin mi var? Buradan bize bildir.' : 'Found a bug or have an idea? Tell us here.'}</p>
      <p className="sm mut">{tr ? 'Gerçek, yararlı ve doğrulanan bildirimler altınla ödüllendirilir. Her başvuru ödül kazanmaz.' : 'Real, useful and verified reports are rewarded with gold. Not every report earns a reward.'}</p>
      <button className="btn full" onClick={() => { setInfo(false); mark(); go('feedback'); }}>{tr ? 'Hata / Öneri Gönder' : 'Send a report'}</button>
      <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { setInfo(false); mark(); }}>{tr ? 'Tamam' : 'Got it'}</button></Modal>}</>;
}
/** V4.3.100: Başlıktaki hediye düğmesi (eski ana ekran "Yeni Menajer Takvimi" bandının yerine). Takvim bitene kadar "n/7"; takvim bitince ilerleme kalkar, düğme günlük hediye için kalır. */
function GiftButton() {
  const go = useStore((x) => x.go), guest = !!(useStore((x) => x.save) as any)?.guest, scr = useStore((x) => x.screen);
  useSyncExternalStore(ST.subSS, ST.verSS);
  useEffect(() => { if (guest) return; void ST.syncStarter(); const i = setInterval(() => void ST.syncStarter(), 60_000); const v = () => { if (!document.hidden) void ST.syncStarter(); }; document.addEventListener('visibilitychange', v); return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); }; }, [guest]);
  useEffect(() => { if (!guest && scr !== 'starter') void ST.syncStarter(); }, [scr, guest]);
  const g = ST.giftState(); if (guest || !g.show) return null; const tr = getLang() === 'tr';
  const label = tr ? 'Günlük Hediyeler' : 'Daily Gifts';
  return <button className={`rbtn hdr-gift${g.badge > 0 ? ' has' : ''}`} onClick={() => go('starter')} aria-label={`${label}${g.progress ? ' ' + g.progress : ''}${g.badge > 0 ? (tr ? ' · bugünün hediyesi hazır' : ' · today\'s gift is ready') : ''}`}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12v8a1 1 0 01-1 1H5a1 1 0 01-1-1v-8M2 8h20v4H2zM12 8v13M12 8H8.5a2.5 2.5 0 110-5C11 3 12 8 12 8zm0 0h3.5a2.5 2.5 0 100-5C13 3 12 8 12 8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    {g.progress && <small className="hg-p">{g.progress}</small>}{g.badge > 0 && <i className="dot" aria-hidden="true">{g.badge}</i>}</button>;
}
function ChatButton() {
  const cfg = useChat((x) => x.cfg), un = useChat((x) => x.unread);
  useEffect(() => { void pollChat(); const i = setInterval(() => void pollChat(), 30_000); return () => clearInterval(i); }, []);
  if (!cfg || !cfg.enabled) return null;
  return <button className="rbtn hdr-chat chat-btn" onClick={() => openChat()} aria-label={un > 0 ? `Sohbet (${un})` : 'Sohbet'}><Icon name="chat" size={18} />{un > 0 && <i className={`dot${un > 99 ? ' dot3' : un > 9 ? ' dot2' : ''}`}>{unreadLabel(un)}</i>}</button>;
}
/** V4.3.11: ince altın XP çubuğu — gerçek kayıt değeri; tıklayınca mevcut/gereken XP; dolum yumuşak animasyonlu (CSS geçişi). */
export function HdrXp({ xp, level, tr }: { xp: number; level: number; tr: boolean }) {
  const [open, setOpen] = React.useState(false); const need = xpForNextLevel(level); const pct = need > 0 ? Math.max(0, Math.min(100, (xp / need) * 100)) : 0; const nf = (n: number) => Math.round(n).toLocaleString(tr ? 'tr-TR' : 'en-US');
  React.useEffect(() => { if (!open) return; const c = () => setOpen(false); const k = setTimeout(() => document.addEventListener('click', c), 0); const a = setTimeout(c, 4000); return () => { clearTimeout(k); clearTimeout(a); document.removeEventListener('click', c); }; }, [open]);
  return <span className="hc-xpw"><button type="button" className="hc-xp" role="progressbar" aria-valuemin={0} aria-valuemax={Math.round(need)} aria-valuenow={Math.round(xp)} aria-label={`XP ${nf(xp)} / ${nf(need)}`} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}><i style={{ width: `${pct}%` }} /></button>{open && <span className="hc-xpt" role="status">XP {nf(xp)} / {nf(need)}</span>}</span>;
}
export function ProfileBar() {
  const s = useStore((x) => x.save), go = useStore((x) => x.go), n = useStore((x) => x.notifCount);
  if (!s) return null;
  return (
    <div className="hdr">
      <div className="hdr-club"><button className="hc-team" onClick={() => go('profile')} aria-label={tr0(s) ? 'Profili aç' : 'Open profile'} title={s.club.name}><span className="hc-emb"><Emblem club={s.club} size={36} /></span><i className="hc-lv">Lv.{s.managerLevel}</i></button>
        <span className="pb-id"><button className="hc-l1" onClick={() => go('profile')} title={s.club.name}><FxName kind="user" id={getSess()?.id} badge={false}><b>{s.club.name}</b></FxName></button>
          <RoleTag uid={getSess()?.id} />
          <span className="hc-l2w"><RankCup id={Number(s.clan?.id) || null} /><button className="hc-l2" hidden={isOff('clan')} onClick={() => go('clan')} title={s.clan ? s.clan.name : (tr0(s) ? 'Klan yok' : 'No clan')}>{s.clan ? <><Crest id={s.clan.crest} size={13} /><FxName kind="clan" id={Number(s.clan.id) || null} icon={false} badge={false}>{s.clan.name}</FxName></> : <span className="mut">{tr0(s) ? 'Klan yok' : 'No clan'}</span>}</button></span><HdrXp xp={s.xp} level={s.managerLevel} tr={tr0(s)} /></span></div>
      <HeaderCaps />
      <div className="hdr-bal"><Capsule kind="gold" icon="coin" img={BAL_ICON.gold} label="Altın" value={compactGem(s.money)} full={`${fullNum(s.money)} Altın`} onOpen={() => go('market', { tab: 'altin' })} /><Capsule kind="gem" icon="gem" img={BAL_ICON.diamond} label="Elmas" value={compactGem(s.diamonds)} full={`${fullNum(s.diamonds)} Elmas`} onOpen={() => go('market', { tab: 'elmas' })} /></div>
      {(() => { const pn = V34.activeCount(s); return <button className="rbtn hdr-proc" onClick={() => go('processes')} aria-label={tr0(s) ? `İşlemler (${pn})` : `Processes (${pn})`}><Icon name="clock" size={18} />{pn > 0 && <i className="dot dot-b">{pn > 99 ? '99+' : pn}</i>}</button>; })()}
      <GiftButton />
      <FeedbackButton />
      <ChatButton />
      <button className="rbtn hdr-bell" onClick={() => go('notifications')} aria-label={tr0(s) ? 'Bildirimler' : 'Notifications'}><Icon name="bell" size={18} />{n > 0 && <i className={`dot${n > 99 ? ' dot3' : n > 9 ? ' dot2' : ''}`} aria-label={`${n}`}>{n > 99 ? '99+' : n}</i>}</button>
    </div>
  );
}
export function TopBar({ title, back, right, sub, banner }: { title: string; back?: boolean; right?: React.ReactNode; sub?: string; banner?: string }) {
  const goBack = useStore((x) => x.back), go = useStore((x) => x.go);
  return (
    <>
      <ProfileBar />
      <div className={`thead ${banner || ''}`}>
        {back && <button className="rbtn" onClick={goBack} aria-label="back"><Icon name="back" size={18} /></button>}
        <div className="tt"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        {right}
        <button className="rbtn set" onClick={() => go('settings')} aria-label="settings"><Icon name="gear" size={18} /></button>
      </div>
    </>
  );
}
export const TABS: [string, string, string][] = [['home', 'home', 'nav.home'], ['team', 'team', 'nav.team'], ['matches', 'ball', 'nav.matches'], ['globalRank', 'trophy', 'nav.rank'], ['clan', 'shield', 'nav.clan']];
/** V4.0.6: Arkadaşlarım menü öğesi (Klan ile Transfer arasında). */
const FRIENDS_ITEM: [string, string, string] = ['friends', 'friends', 'nav.friends'];
/** Sol menü sırası: Ana Sayfa, Takımım, Maçlar, Sıralamalar, Klan, Arkadaşlarım, Transfer Pazarı, Kulüp Merkezi; Ayarlar ayrı, en altta. */
export const NAV_ITEMS: [string, string, string][] = [...TABS, FRIENDS_ITEM, ['arena', 'arena', 'nav.arena'], ['transfer', 'swap', 'nav.market'], ['center', 'grid', 'nav.center']];
/** Transfer Pazarı rozeti: kayıttaki bekleyen (işlem bekleyen) transfer bildirimleri. */
export const transferBadge = (s: any): number => (s ? NL.pending(s).filter((x) => x.cat === 'transfer').length : 0);
export function Nav() {
  useGatesTick();
  const sc = useStore((s) => s.screen), root = useStore((s) => s.root), go = useStore((s) => s.go), save = useStore((s) => s.save);
  const nb = transferBadge(save); const arTags = useArena((x) => x.tags), arInv = useArena((x) => (x.st?.invites || 0) as number); const fb = useFriendsBadge((x) => x.n);
  return (
    <nav className="nav" aria-label="main"><div className="nav-main">{NAV_ITEMS.filter(([id]) => !isOff(id === 'transfer' ? 'gmarket' : id)).map(([id, ic, k]) => <button key={id} className={sc === id || (id === 'center' && sc === 'more') || ROUTE_MAP[sc]?.main === id ? 'on' : ''} onClick={() => (id === 'transfer' ? root('gmarket') : root(id))} aria-label={t(k)}><span className="ni">{id === 'arena' ? <img className="nav-arena" src={ARENA_LOGO.arena} alt="" data-logo="arena" /> : <Icon name={ic} size={22} />}{id === 'arena' && (arInv > 0 ? <i className="nbadge">{arInv}</i> : isNew(arTags) ? <em className="aro-new nav">{t('arena.new')}</em> : null)}{id === 'transfer' && nb > 0 && <i className="nbadge">{nb > 99 ? '99+' : nb}</i>}{id === 'friends' && fb > 0 && <i className="nbadge">{badgeText(fb)}</i>}</span><span className="nl">{id === 'transfer' ? t('nav.marketShort') : t(k)}</span></button>)}</div>
      <i className="nav-sep" aria-hidden /><button className={`nav-set${sc === 'settings' || ROUTE_MAP[sc]?.main === 'settings' ? ' on' : ''}`} onClick={() => go('settings')} aria-label={t('nav.settings')}><span className="ni"><Icon name="gear" size={20} /></span><span className="nl">{t('nav.settings')}</span></button>
    </nav>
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
export function Crest({ id: id0, size = 18 }: { id?: string; size?: number }) {
  const id = id0?.replace(/^c(?=\d\d$)/, '');
  if (id && id.startsWith('ai:')) return <img className="crest" src={`./assets/ai-crests/${id.slice(3)}.webp`} width={size} height={size} alt="" loading="lazy" style={{ objectFit: 'contain' }} />;
  if (!id || !CLAN_CRESTS.some(([k]) => k === id)) return null;
  return <img className="crest" src={asset(`clan-crests/${id}.png`)} width={size} height={size} alt="" loading="lazy" />;
}
/** Kullanıcının kendi şampiyonluk efekti: efekt önizleme sırası veya klanın gerçek efekti (ClanHub önbelleğe yazar). */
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
