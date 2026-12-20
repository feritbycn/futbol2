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
import { useWide } from '../ui/useWide';
import { AnnIcon } from '../ui/AnnIcon';
import { useAnn, forNotif, annKey, isAnnEntry, loadAnn, AnnItem } from '../game/announce';

const useSave = () => useStore((s) => s.save as G.Save);
const PAGE = 30;
const TABS: ('all' | NL.NCat)[] = ['all', 'match', 'transfer', 'team', 'training', 'finance', 'clan', 'system'];
const TAB_TR: Record<string, string> = { all: 'Tümü', match: 'Maç', transfer: 'Transfer', team: 'Takım', training: 'Antrenman', finance: 'Finans', clan: 'Klan', system: 'Sistem' };
const TAB_EN: Record<string, string> = { all: 'All', match: 'Match', transfer: 'Transfer', team: 'Team', training: 'Training', finance: 'Finance', clan: 'Clan', system: 'System' };
const CAT_COL: Record<NL.NCat, string> = { match: '#2fbf71', transfer: '#f59e0b', team: '#8fb4ff', training: '#22d3ee', finance: '#e6b84a', clan: '#a78bfa', system: '#94a3b8' };
const SRV_CAT: Record<string, NL.NCat> = { match: 'match', tournament: 'match', transfer: 'transfer', health: 'team', develop: 'training', sponsor: 'finance', message: 'clan', system: 'system' };
export const cnt = (n: number) => (n > 99 ? '99+' : String(n));
function iconOf(e: NL.NEntry): { name: string; col: string } {
  if (e.cat === 'match') return { name: e.icon === 'trophy' ? 'trophy' : 'ball', col: e.tone === 'pos' ? '#2fbf71' : e.tone === 'neg' ? '#ef4444' : '#e6b84a' };
  if (/injur/.test(e.key || '') || e.icon === 'injury') return { name: 'injury', col: '#ef4444' };
  if (e.icon === 'redcard') return { name: 'redcard', col: '#ef4444' };
  if (/heal/.test(e.key || '')) return { name: 'heart', col: '#2fbf71' };
  if (e.cat === 'training') return { name: e.icon === 'star' ? 'trend' : 'dumbbell', col: e.icon === 'star' ? '#e6b84a' : CAT_COL.training };
  const nm = e.cat === 'transfer' ? 'swap' : e.cat === 'finance' ? 'coin' : e.cat === 'clan' ? 'shield' : e.cat === 'system' ? 'gear' : e.icon || 'bell';
  return { name: nm, col: CAT_COL[e.cat] };
}

export function Notifications() {
  const s = useSave(), go = useStore((x) => x.go), notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate);
  const tr = getLang() !== 'en'; const T = (a: string, b: string) => (tr ? a : b); const TT = tr ? TAB_TR : TAB_EN;
  const [tab, setTab] = useState<'all' | NL.NCat>('all'); const [unreadOnly, setUnreadOnly] = useState(false); const [shown, setShown] = useState(PAGE);
  const [fresh, setFresh] = useState<Set<string>>(new Set()); const [sel, setSel] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Awaited<ReturnType<typeof P.loadPrefs>>>(null); const [st, setSt] = useState<Awaited<ReturnType<typeof P.pushStatus>>>(null); const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false);
  const { ref: wref, wide } = useWide(640);
  // sunucu gelen kutusu → günlük (kimlikle tekilleştirilir; sahte kayıt yok); okunma sunucuyla eşitlenir
  useEffect(() => { void P.pushStatus().then(setSt); void P.loadPrefs().then(setPrefs); void P.loadInbox().then((inb) => {
    const add = inb.filter((n: any) => !NL.visible(s).concat([]).some((x) => x.id === `srv:${n.id}`) && !((s as any).nlog || []).some((x: NL.NEntry) => x.id === `srv:${n.id}`));
    if (add.length) mut((x: G.Save) => { for (const n of add) NL.addEntry(x, { id: `srv:${n.id}`, at: n.at || Date.now(), cat: SRV_CAT[n.cat] || 'system', icon: 'bell', title: n.title, body: n.body, go: n.go, params: n.params, ...(n.read ? { read: 1 as const } : {}) }); });
  }); }, []);
  const anns = useAnn(); useEffect(() => { void loadAnn(); }, []);
  const all = useMemo(() => NL.visible(s).filter((x) => !isAnnEntry(x.id) && (tab === 'all' || x.cat === tab)).sort((a, b) => b.at - a.at), [s, tab]);
  // V4.3.112: aktif duyurular otomatik olarak listenin en üstünde (Tümü + Sistem); süresi dolan veya kapatılan kalkar
  const pinned = useMemo(() => (tab === 'all' || tab === 'system' ? forNotif(anns).map((a) => ({ a, e: NL.visible(s).find((x) => x.id === annKey(a)) })).filter((x): x is { a: AnnItem; e: NL.NEntry } => !!x.e) : []), [anns, s, tab]);
  const [annM, setAnnM] = useState<AnnItem | null>(null);
  const openAnn = (a: AnnItem, e: NL.NEntry) => { setSel(e.id); if (!e.read) mut((x: G.Save) => NL.markRead(x, [e.id])); if (!wide) setAnnM(a); };
  const curAnn = sel && isAnnEntry(sel) ? pinned.find((x) => x.e.id === sel)?.a : undefined;
  const list = all.filter((x) => !unreadOnly || !x.read || fresh.has(x.id));
  const page = list.slice(0, shown);
  const counts = NL.unreadByCat(s);
  // kategoriye girince YALNIZ ekranda yüklü kayıtlar okundu olur (yüklenmemiş sayfalar dokunulmaz); yeni gelenler de görüntülendikçe işlenir
  useEffect(() => {
    const ids = page.filter((x) => !x.read).map((x) => x.id); if (!ids.length) return;
    setFresh((f) => { const n = new Set(f); ids.forEach((i) => n.add(i)); return n; });
    mut((x: G.Save) => NL.markRead(x, ids)); const srv = ids.filter((i) => i.startsWith('srv:')).map((i) => i.slice(4)); if (srv.length) void P.markRead(srv);
  }, [tab, shown, all.length]);
  useEffect(() => { setFresh(new Set()); setShown(PAGE); }, [tab]);
  const now = Date.now(); const pend = NL.pending(s);
  const open1 = (e: NL.NEntry) => { setSel(e.id); if (!wide || !e.go) { /* dar ekran: doğrudan git */ } if (e.go && !wide) go(String(e.go).split('/')[0], e.params); };
  const cur = sel ? NL.visible(s).find((x) => x.id === sel) : undefined;
  const AnnDetail = ({ a }: { a: AnnItem }) => <div className="ann-det"><div className="ann-dh"><AnnIcon icon={a.icon} image={a.image} size={64} /><div><b>{a.title}</b>{a.kind === 'mod' && <span className="ann-open">{T('AÇIK', 'OPEN')}</span>}</div></div><hr className="adv-hr" /><p>{a.detail || a.short}</p><button className="ann-cta" onClick={() => { setAnnM(null); go(a.route); }}>{a.labelNotif || a.label} <span aria-hidden="true">›</span></button></div>;
  const groups: [string, NL.NEntry[]][] = [['today', []], ['yesterday', []], ['older', []]]; for (const e of page) groups[['today', 'yesterday', 'older'].indexOf(NL.dayGroup(e.at, now))][1].push(e);
  const GL: Record<string, string> = { today: T('Bugün', 'Today'), yesterday: T('Dün', 'Yesterday'), older: T('Önceki Günler', 'Earlier') };
  const setCat = async (c: P.PushCat, v: boolean) => { const r = await P.savePrefs({ cats: { [c]: v } }); if (r) setPrefs(r as any); else notify(T('Tercihler için çevrimiçi hesap gerekir.', 'An online account is needed for preferences.')); };
  const CATN: Record<P.PushCat, [string, string]> = { match: ['Maç', 'Match'], tournament: ['Turnuva / kura / ödül', 'Tournament / draw / prize'], transfer: ['Transfer', 'Transfer'], health: ['Sakatlık / ceza', 'Injury / discipline'], develop: ['Geliştirme', 'Development'], sponsor: ['Sponsor', 'Sponsor'], message: ['Mesaj', 'Messages'], system: ['Sistem', 'System'] };
  const Row = ({ e }: { e: NL.NEntry }) => { const ic = iconOf(e); const unread = !e.read || fresh.has(e.id); return (
    <div className={`nrow${sel === e.id ? ' on' : ''}${e.read && !fresh.has(e.id) ? ' nread' : ''}`} role="button" tabIndex={0} onClick={() => open1(e)}>
      <span className="ni" style={{ color: ic.col, borderColor: ic.col }}><Icon name={ic.name} size={18} /></span>
      <span className="nm"><b>{NL.title(e)}</b>{e.body && <small>{e.body}</small>}{e.pend && <small className="npend">{T('İşlem bekliyor', 'Action needed')}</small>}</span>
      <span className="nr"><small>{NL.ago(e.at, now, tr)}</small>{unread && <i className="ndot" />}</span>
      {!e.pend && <button className="nx" aria-label="archive" onClick={(ev) => { ev.stopPropagation(); mut((x: G.Save) => NL.archive(x, e.id)); }}><Icon name="close" size={12} /></button>}
    </div>); };
  return <Page title={T('Bildirimler', 'Notifications')} back><EventsCard />
    <div className="ntabs span2"><div className="nscroll">{TABS.map((c) => <button key={c} className={`ntab${tab === c ? ' on' : ''}`} onClick={() => setTab(c)}>{TT[c]}{counts[c] > 0 && <em>{cnt(counts[c])}</em>}</button>)}</div>
      <div className="ntools"><button className={`nt${unreadOnly ? ' on' : ''}`} title={T('Sadece okunmamışlar', 'Unread only')} onClick={() => setUnreadOnly(!unreadOnly)}><Icon name="filter" size={15} /></button>
        <button className="nt" title={T('Tümünü okundu yap', 'Mark all read')} onClick={() => { const ids = ((s as any).nlog || []).filter((x: NL.NEntry) => !x.read && x.id.startsWith('srv:')).map((x: NL.NEntry) => x.id.slice(4)); mut((x: G.Save) => NL.markAll(x)); if (ids.length) void P.markRead('all'); }}><Icon name="check" size={15} /></button>
        <button className="nt" title={T('Daha fazla', 'More')} onClick={() => setMenu(!menu)}><Icon name="more" size={15} /></button>
        {menu && <div className="nmenu" onClick={() => setMenu(false)}>
          {tab !== 'all' && <button onClick={() => mut((x: G.Save) => NL.markAll(x, tab as NL.NCat))}>{T('Seçili kategoriyi okundu yap', 'Mark category read')}</button>}
          <button onClick={() => { const n = ((s as any).nlog || []).filter((x: NL.NEntry) => x.read && !x.pend && !x.arch).length; mut((x: G.Save) => NL.clearRead(x)); notify(T(`${n} okunmuş bildirim temizlendi (bekleyen işlemler korunur).`, `${n} read notifications cleared (pending actions kept).`)); }}>{T('Okunmuşları temizle', 'Clear read')}</button>
          <button onClick={() => setOpen(true)}>{T('Bildirim tercihleri', 'Preferences')}</button></div>}</div></div>
    {annM && <Modal onClose={() => setAnnM(null)}><AnnDetail a={annM} /></Modal>}
    {pend.length > 0 && tab === 'all' && !unreadOnly && <div className="npendbar span2"><Icon name="warn" size={13} /> {T(`${pend.length} işlem bekliyor`, `${pend.length} actions pending`)}</div>}
    <div ref={wref} className={`span2${wide ? ' nsplit' : ''}`}>
      <div className="nlist">
        {page.length === 0 && <div className="mut center" style={{ padding: 24 }}>{T('Bildirim yok.', 'No notifications.')}</div>}
        {pinned.map(({ a, e }) => <div key={e.id} className={`nrow npin${sel === e.id ? ' on' : ''}`} role="button" tabIndex={0} onClick={() => openAnn(a, e)} onKeyDown={(ev) => { if (ev.key === 'Enter') openAnn(a, e); }}><AnnIcon icon={a.icon} image={a.image} size={40} /><span className="nm"><b>{a.title}</b><small>{T('Sistem duyurusu', 'System announcement')} · {NL.ago(a.publishedAt, now, tr)}</small></span>{!e.read && <span className="nr"><i className="ndot" /></span>}</div>)}
        {groups.map(([g, es]) => es.length > 0 && <div key={g}><div className="nday">{GL[g]}</div>{es.map((e) => <Row key={e.id} e={e} />)}</div>)}
        {list.length > shown && <button className="btn sm sec" style={{ margin: '8px auto', display: 'block' }} onClick={() => setShown(shown + PAGE)}>{T('Daha fazla göster', 'Show more')}</button>}
      </div>
      {wide && <div className="ndet">{curAnn ? <AnnDetail a={curAnn} /> : cur ? <><div className="ndt"><span className="ni" style={{ color: iconOf(cur).col, borderColor: iconOf(cur).col }}><Icon name={iconOf(cur).name} size={22} /></span><div><b>{NL.title(cur)}</b><small>{new Date(cur.at).toLocaleString(tr ? 'tr-TR' : 'en-GB')}</small></div></div>
        {cur.body && <p>{cur.body}</p>}{cur.go === 'press' && <PressEffects />}{cur.pend && <p className="npend">{T('Bu işlem çözülene kadar uyarı korunur.', 'This stays until the action is resolved.')}</p>}
        <div className="row" style={{ gap: 8 }}>{cur.go && <button className="btn sm" onClick={() => go(String(cur.go).split('/')[0], cur.params)}>{T('Git', 'Open')}</button>}{!cur.pend && <button className="btn sm sec" onClick={() => { mut((x: G.Save) => NL.archive(x, cur.id)); setSel(null); }}>{T('Arşivle', 'Archive')}</button>}</div></> : <div className="mut center" style={{ padding: 24 }}>{T('Detay için bir bildirim seçin.', 'Select a notification.')}</div>}</div>}
    </div>
    {open && <Modal onClose={() => setOpen(false)}><h3 style={{ marginTop: 0 }}>{T('Bildirim tercihleri', 'Notification preferences')}</h3>
      <h4 style={{ margin: '4px 0' }}>{T('Oyun içi bildirimler', 'In-game notifications')}</h4>
      {NL.NCATS.map((c) => <label key={c} className="row" style={{ justifyContent: 'space-between', padding: '5px 0' }}><span>{TT[c]}</span><input type="checkbox" checked={!NL.catOff(s)[c]} onChange={(e) => mut((x: G.Save) => { NL.catOff(x)[c] = !e.target.checked; })} /></label>)}
      <h4 style={{ margin: '10px 0 4px' }}>{T('Telefon bildirimleri', 'Phone notifications')}</h4>
      <p className="sm mut">{st ? (st.fcm === 'configured' ? T('Telefon bildirimi (FCM) açık', 'Push (FCM) enabled') : T('Telefon bildirimi sunucuda yapılandırılmadı — yalnız uygulama içi bildirimler', 'Push is not configured on the server — in-app only')) : T('Çevrimdışı / misafir: yalnız uygulama içi bildirimler', 'Offline / guest: in-app only')}</p>
      {!prefs ? <p className="sm mut">{T('Telefon bildirim tercihleri hesaba bağlıdır; çevrimiçi giriş yap.', 'Phone notification preferences are tied to your account; sign in online.')}</p> : <>
        <label className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{T('Telefon bildirimleri (tümü)', 'Phone notifications (all)')}</span><input type="checkbox" checked={prefs.enabled} onChange={async (e) => { const r = await P.savePrefs({ enabled: e.target.checked }); if (r) setPrefs(r as any); }} /></label>
        {P.PUSH_CATS.map((c) => <label key={c} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{T(...CATN[c])}</span><input type="checkbox" checked={prefs.cats[c]} disabled={!prefs.enabled} onChange={(e) => void setCat(c, e.target.checked)} /></label>)}
        <p className="sm mut">{T('Android sistem kısıtları ve uygulamayı zorla durdurma bildirim teslimini garanti etmez.', 'Android system limits and force-stop can prevent delivery.')}</p></>}</Modal>}
  </Page>;
}
