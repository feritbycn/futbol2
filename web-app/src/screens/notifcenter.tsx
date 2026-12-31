import { useSubPage } from '../game/friendsLive';
import { splitRoute } from '../game/arena';
import React, { useEffect, useMemo, useState } from 'react';
import { PressEffects } from './press';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as NL from '../game/notifLog';
import * as P from '../game/push';
import { Icon, Modal } from '../ui/common';
import { Page } from './main';
import { EventsCard } from './events';
import { NotifPrefs } from '../ui/NotifPrefs';
import { askConfirm } from '../ui/confirmBox';
import { useWide } from '../ui/useWide';
import { AnnIcon } from '../ui/AnnIcon';
import { useCv } from '../ui/CommunityVote';
import { useAnn, forNotif, annKey, isAnnEntry, loadAnn, voteOver, AnnItem } from '../game/announce';

const useSave = () => useStore((s) => s.save as G.Save);
const PAGE = 30;
const TABS: ('all' | NL.NCat)[] = ['all', 'match', 'transfer', 'team', 'training', 'finance', 'clan', 'system'];
const TAB_TR: Record<string, string> = { all: 'Tümü', match: 'Maç', transfer: 'Transfer', team: 'Takım', training: 'Antrenman', finance: 'Finans', clan: 'Klan', system: 'Sistem' };
const TAB_EN: Record<string, string> = { all: 'All', match: 'Match', transfer: 'Transfer', team: 'Team', training: 'Training', finance: 'Finance', clan: 'Clan', system: 'System' };
const SUB_TR: Record<string, [string, string]> = { 'news.bigWin': ['Farklı galibiyet', 'Big win'], 'news.heavyLoss': ['Farklı mağlubiyet', 'Heavy defeat'], 'news.winStreak': ['Galibiyet serisi', 'Winning streak'], 'news.lossStreak': ['Mağlubiyet serisi', 'Losing streak'], 'news.derbyWin': ['Derbi zaferi', 'Derby win'], 'news.derbyLoss': ['Derbi yenilgisi', 'Derby defeat'], 'news.derbyDraw': ['Derbi beraberliği', 'Derby draw'], 'news.hatTrick': ['Hat-trick', 'Hat-trick'], 'news.sellout': ['Kapalı gişe', 'Sold out'], 'news.emptyStands': ['Boş tribünler', 'Empty stands'] };
export const cnt = (n: number) => (n > 99 ? '99+' : String(n));
const GREEN = '#2fbf71', RED = '#ef4444', BLUE = '#5aa9ff';
/** Simge olayın türünü, renk durumunu anlatır: başarı yeşil, olumsuz kırmızı, bilgi mavi. */
export function iconOf(e: NL.NEntry): { name: string; col: string } {
  const k = e.key || ''; const heal = /heal|returned|disc\.ended/.test(k) || /^(inj|tr|gen):/.test(e.id);
  const bad = e.tone === 'neg' || (!heal && (/injur|suspend|crisis|maint$/.test(k) || e.icon === 'injury' || e.icon === 'redcard')); const good = !bad && (e.tone === 'pos' || heal);
  const nm = e.cat === 'match' ? (e.icon === 'trophy' || e.icon === 'clock' ? e.icon : 'ball') : heal && e.cat === 'team' ? 'heart' : /injur/.test(k) ? 'injury' : e.icon === 'redcard' ? 'redcard' : e.cat === 'training' ? (e.icon === 'star' ? 'trend' : e.icon === 'heart' ? 'battery' : 'dumbbell') : e.cat === 'transfer' ? 'swap' : e.cat === 'finance' ? 'coin' : e.cat === 'clan' ? 'shield' : e.cat === 'system' ? 'bell' : e.icon || 'bell';
  return { name: nm, col: bad ? RED : good ? GREEN : BLUE };
}
/** Maç sonucu satırı skoru başlıkta gösterir; takımlar alt satırdadır. */
const titleOf = (e: NL.NEntry, tr: boolean) => { const sc = e.id.startsWith('m:') ? /\d+–\d+/.exec(e.body || '')?.[0] : undefined; return sc ? `${tr ? 'Maç sonucu' : 'Result'}: ${sc}` : NL.title(e); };
type Show = 'all' | 'unread' | 'pend';

export function Notifications() {
  const s = useSave(), go = useStore((x) => x.go), notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate);
  const tr = getLang() !== 'en'; const T = (a: string, b: string) => (tr ? a : b); const TT = tr ? TAB_TR : TAB_EN;
  const [tab, setTab] = useState<'all' | NL.NCat>('all'); useSubPage('notifications', tab); const [show, setShow] = useState<Show>('all'); const [shown, setShown] = useState(PAGE);
  const [keep, setKeep] = useState<Set<string>>(new Set()); const [sel, setSel] = useState<string | null>(null); const [open, setOpen] = useState(false); const [det, setDet] = useState(false);
  const { ref: wref, wide } = useWide(500);
  // sunucu gelen kutusu → günlük (kimlikle tekilleştirilir; sahte kayıt yok); bekleyen ödül/teklif gerçek sunucu durumuyla karşılaştırılır
  useEffect(() => { let off = false; void (async () => {
    const inb = await P.loadInbox().catch(() => []); if (off) return; const cur = () => useStore.getState().save as G.Save; if (inb.length && NL.missingInbox(cur(), inb).length) mut((x: G.Save) => { NL.importInbox(x, inb); });
    if (!NL.srvPending(cur())) return; const { api, getSess } = await import('../game/online'); if (!getSess()) return; const [r, d] = await Promise.all([api<any>('GET', '/api/rankings/rewards').catch(() => null), api<any>('GET', '/api/td/mine').catch(() => null)]); if (off) return;
    const o = { rewards: r?.ok ? r.data?.items : undefined, deals: d?.ok && d.data?.enabled !== false ? d.data?.deals : undefined }; if (NL.settleSrv(cur(), o, true)) mut((x: G.Save) => { NL.settleSrv(x, o); });
  })(); return () => { off = true; }; }, []);
  const cv = useCv(); /* süren oylama yoksa oylama bildirimlerinde buton çıkmaz */ const anns = useAnn(); useEffect(() => { void loadAnn(); }, []);
  const vis = useMemo(() => NL.visible(s), [s]);
  const all = useMemo(() => NL.groupsOf(vis.filter((x) => !isAnnEntry(x.id))).filter((g) => tab === 'all' || g.e.cat === tab).sort((a, b) => b.e.at - a.e.at), [vis, tab]);
  // V4.3.112: aktif duyurular otomatik olarak listenin en üstünde (Tümü + Sistem); süresi dolan veya kapatılan kalkar
  const pinned = useMemo(() => (show !== 'pend' && (tab === 'all' || tab === 'system') ? forNotif(anns).map((a) => ({ a, e: vis.find((x) => x.id === annKey(a)) })).filter((x): x is { a: AnnItem; e: NL.NEntry } => !!x.e && (show === 'all' || !x.e.read || keep.has(x.e.id))) : []), [anns, vis, tab, show, keep]);
  const [annM, setAnnM] = useState<AnnItem | null>(null);
  const seen = (e: NL.NEntry, sub: NL.NEntry[] = []) => { const ids = [e, ...sub].filter((x) => !x.read).map((x) => x.id); if (!ids.length) return; setKeep((k) => new Set(k).add(e.id)); /* süzgeç açıkken okunan satır hemen kaybolmaz */ mut((x: G.Save) => NL.markRead(x, ids)); const srv = ids.filter((i) => i.startsWith('srv:')).map((i) => i.slice(4)); if (srv.length) void P.markRead(srv); };
  const openAnn = (a: AnnItem, e: NL.NEntry) => { setSel(e.id); seen(e); if (!wide) setAnnM(a); };
  const curAnn = sel && isAnnEntry(sel) ? pinned.find((x) => x.e.id === sel)?.a : undefined;
  const list = all.filter((g) => show === 'all' || (show === 'unread' ? g.unread || keep.has(g.e.id) : !!g.e.pend)); const page = list.slice(0, shown);
  const counts = NL.unreadByCat(s); const pendN = all.filter((g) => g.e.pend).length; const unreadN = counts[tab];
  useEffect(() => { setKeep(new Set()); setShown(PAGE); setSel(null); }, [tab, show]);
  const now = Date.now();
  const open1 = (g: NL.NGroup) => { setSel(g.e.id); seen(g.e, g.sub); if (!wide) setDet(true); };
  const cur = sel ? all.find((g) => g.e.id === sel) : undefined; useEffect(() => { if (wide) setDet(false); }, [wide]);
  const AnnDetail = ({ a }: { a: AnnItem }) => <div className="ann-det"><div className="ann-dh"><AnnIcon icon={a.icon} image={a.image} size={64} /><div><b>{a.title}</b>{a.kind === 'mod' && <span className="ann-open">{T('AÇIK', 'OPEN')}</span>}</div></div><hr className="adv-hr" /><p>{a.detail || a.short}</p>{voteOver(a) ? <small className="mut">{T('Bu oylama sona erdi.', 'This vote has ended.')}</small> : <button className="ann-cta" onClick={() => { setAnnM(null); go(a.route); }}>{a.labelNotif || a.label} <span aria-hidden="true">›</span></button>}</div>;
  const groups: [string, NL.NGroup[]][] = [['today', []], ['yesterday', []], ['older', []]]; for (const g of page) groups[['today', 'yesterday', 'older'].indexOf(NL.dayGroup(g.e.at, now))][1].push(g);
  const GL: Record<string, string> = { today: T('Bugün', 'Today'), yesterday: T('Dün', 'Yesterday'), older: T('Daha Önce', 'Earlier') };
  const chips = (g: NL.NGroup) => g.sub.filter((x) => x.key?.startsWith('news.')).map((x) => SUB_TR[x.key!]?.[tr ? 0 : 1]).filter(Boolean).slice(0, 3).join(' · ');
  const clear = async () => { const c = tab === 'all' ? undefined : tab; const probe = JSON.parse(JSON.stringify({ nlog: (s as any).nlog || [], settings: s.settings })); const n = NL.clearRead(probe, c); if (!n) { notify(T('Temizlenecek okunmuş bildirim yok.', 'No read notifications to clear.')); return; }
    if (!(await askConfirm(T(`${n} okunmuş bildirim temizlensin mi? İşlem bekleyenler ve okunmamışlar kalır.`, `Clear ${n} read notifications? Pending and unread ones stay.`)))) return; mut((x: G.Save) => { NL.clearRead(x, c); }); setSel(null); notify(T(`${n} okunmuş bildirim temizlendi.`, `${n} read notifications cleared.`)); };
  const readAll = () => { const L = ((s as any).nlog || []) as NL.NEntry[]; const srv = L.filter((x) => !x.read && x.id.startsWith('srv:') && (tab === 'all' || x.cat === tab)).map((x) => x.id.slice(4)).slice(0, 100); mut((x: G.Save) => { NL.markAll(x, tab === 'all' ? undefined : tab); }); if (srv.length) void P.markRead(tab === 'all' ? 'all' : srv); };
  const Row = ({ g }: { g: NL.NGroup }) => { const e = g.e, ic = iconOf(e), c = chips(g); return (
    <div className={`nrow${sel === e.id ? ' on' : ''}${!g.unread ? ' nread' : ''}`} role="button" tabIndex={0} onClick={() => open1(g)} onKeyDown={(ev) => { if (ev.key === 'Enter') open1(g); }}>
      <i className={`ndot${g.unread ? '' : ' off'}`} aria-label={g.unread ? T('Okunmadı', 'Unread') : undefined} />
      <span className="ni" style={{ color: ic.col, borderColor: ic.col }}><Icon name={ic.name} size={17} /></span>
      <span className="nm"><b>{titleOf(e, tr)}</b>{e.body && <small>{e.body}</small>}{c && <small className="nsub">{c}</small>}</span>
      <span className="nr"><small>{NL.ago(e.at, now, tr)}</small>{e.pend && <em className="nwait"><Icon name="warn" size={11} />{T('Bekliyor', 'Pending')}</em>}</span>
    </div>); };
  const Detail = ({ g }: { g: NL.NGroup }) => { const e = g.e, ic = iconOf(e); return <div className="nd-in"><div className="ndt"><span className="ni" style={{ color: ic.col, borderColor: ic.col }}><Icon name={ic.name} size={21} /></span><div><b>{titleOf(e, tr)}</b><small>{TT[e.cat]} · {new Date(e.at).toLocaleString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small></div></div>
    {e.body && <p>{e.body}</p>}{g.sub.filter((x) => x.key !== 'notif.autoLast' && !x.k).length > 0 && <div className="nd-sub"><b>{T('Bu olayın ayrıntıları', 'Details')}</b>{g.sub.filter((x) => x.key !== 'notif.autoLast' && !x.k).map((x) => { const i = iconOf(x); return <div key={x.id}><span style={{ color: i.col }}><Icon name={x.icon || i.name} size={14} /></span>{NL.title(x)}</div>; })}</div>}
    {e.pend && <p className="nd-wait"><Icon name="warn" size={14} /> {T('İşlem bekliyor. Sonuçlanana kadar bu bildirim silinmez.', 'Action needed. This stays until it is resolved.')}</p>}
    <div className="nd-f">{e.go && e.go !== 'notifications' && !(e.go === 'communityVote' && !cv?.active) && <button className="btn sm" onClick={() => (() => { const q = splitRoute(String(e.go)); go(q.screen, e.params || q.params); })()}>{e.pend ? T('İşleme Git', 'Take action') : T('Aç', 'Open')}</button>}{!e.pend && <button className="btn sm sec" onClick={() => { mut((x: G.Save) => NL.archive(x, e.id)); setSel(null); setDet(false); }}>{T('Temizle', 'Clear')}</button>}</div>{e.go === 'press' && <PressEffects />}</div>; };
  const F = ({ k, n, l }: { k: Show; n?: number; l: string }) => <button className={`nf${show === k ? ' on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{l}{n ? <em className={k === 'pend' ? 'w' : ''}>{cnt(n)}</em> : null}</button>;
  return <Page title={T('Bildirim Merkezi', 'Notification Center')} back><EventsCard />
    <div className="nhead span2">
      <div className="ntabs"><div className="nscroll" role="tablist">{TABS.map((c) => <button key={c} role="tab" aria-selected={tab === c} className={`ntab${tab === c ? ' on' : ''}`} onClick={() => setTab(c)}>{TT[c]}{counts[c] > 0 && <em>{cnt(counts[c])}</em>}</button>)}</div>
        <button className="ngear" aria-label={T('Bildirim tercihleri', 'Notification preferences')} title={T('Bildirim tercihleri', 'Notification preferences')} onClick={() => setOpen(true)}><Icon name="gear" size={18} /></button></div>
      <div className="nfil">{F({ k: 'all', l: T('Hepsi', 'All') })}{F({ k: 'unread', n: unreadN, l: T('Okunmamış', 'Unread') })}{F({ k: 'pend', n: pendN, l: T('İşlem Bekleyen', 'Pending') })}<span className="sp" />
        <button className="nact" disabled={!unreadN} onClick={readAll}><Icon name="check" size={13} />{T('Tümünü okundu işaretle', 'Mark all read')}</button><button className="nact" onClick={() => void clear()}><Icon name="close" size={12} />{T('Okunmuşları temizle', 'Clear read')}</button></div>
    </div>
    {annM && <Modal onClose={() => setAnnM(null)}><AnnDetail a={annM} /></Modal>}
    {det && cur && !wide && <div className="npf-wrap" onClick={() => setDet(false)}><div className="npf nd-pop" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}><button className="npf-x" aria-label={T('Kapat', 'Close')} onClick={() => setDet(false)}><Icon name="close" size={16} /></button>{Detail({ g: cur })}</div></div>}
    <div ref={wref} className={`span2${wide ? ' nsplit' : ''}`}>
      <div className="nlist">
        {page.length === 0 && pinned.length === 0 && <div className="mut center" style={{ padding: 24 }}>{show === 'pend' ? T('İşlem bekleyen bildirim yok.', 'Nothing pending.') : show === 'unread' ? T('Okunmamış bildirim yok.', 'No unread notifications.') : T('Bildirim yok.', 'No notifications.')}</div>}
        {pinned.map(({ a, e }) => <div key={e.id} className={`nrow npin${sel === e.id ? ' on' : ''}`} role="button" tabIndex={0} onClick={() => openAnn(a, e)} onKeyDown={(ev) => { if (ev.key === 'Enter') openAnn(a, e); }}><i className={`ndot${e.read ? ' off' : ''}`} /><AnnIcon icon={a.icon} image={a.image} size={36} /><span className="nm"><b>{a.title}</b><small>{T('Sistem duyurusu', 'System announcement')} · {NL.ago(a.publishedAt, now, tr)}</small></span></div>)}
        {groups.map(([g, es]) => es.length > 0 && <div key={g}><div className="nday">{GL[g]}</div>{es.map((x) => <React.Fragment key={x.e.id}>{Row({ g: x })}</React.Fragment>)}</div>)}
        {list.length > shown && <button className="btn sm sec" style={{ margin: '8px auto', display: 'block' }} onClick={() => setShown(shown + PAGE)}>{T('Daha fazla göster', 'Show more')}</button>}
      </div>
      {wide && <div className="ndet">{curAnn ? <AnnDetail a={curAnn} /> : cur ? Detail({ g: cur }) : <div className="nd-em"><Icon name="bell" size={26} /><b>{unreadN ? T(`${unreadN} okunmamış bildirim`, `${unreadN} unread`) : T('Hepsi okundu', 'All read')}</b>{pendN > 0 && <span className="nwait"><Icon name="warn" size={12} />{T(`${pendN} işlem bekliyor`, `${pendN} pending`)}</span>}<small>{T('Ayrıntı için listeden bir bildirim seç.', 'Select a notification for details.')}</small></div>}</div>}
    </div>
    {open && <NotifPrefs onClose={() => setOpen(false)} />}
  </Page>;
}
