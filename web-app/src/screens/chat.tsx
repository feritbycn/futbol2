// Aşama 89: tam sayfa Sohbet (oyunun kendi navigasyonu içinde; panel/pencere yok). Sekmeler: Global / Klan / Özel Mesajlar, ayrı okunmamış sayaçları.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess } from '../game/online';
import { useChat, pollChat, unreadLabel, type ChatTab } from '../game/chat';
import { RoleTag, ROLE_COL } from '../ui/RoleTag';
import { FxName, FxTag } from '../ui/FxName';
import { BubbleBox, useBubble } from '../ui/ChatBubble';
import { useStaff } from '../game/staffRoles';
import { Emblem } from '../ui/common';
import { MsgReport, type RMsg } from '../ui/MsgReport';
import { Page } from './main';

const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
const hm = (t: number) => new Date(t).toLocaleTimeString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
const ERR: Record<string, [string, string]> = { chat_off: ['Sohbet şu anda kapalı.', 'Chat is currently off.'], channel_off: ['Bu sohbet kanalı kapalı.', 'This channel is off.'], read_only: ['Sohbet şu anda yalnızca okunabilir.', 'Chat is read-only right now.'], muted: ['Sohbette susturuldun.', 'You are muted.'], empty: ['Mesaj boş.', 'Empty message.'], no_clan: ['Klan sohbeti için bir klanda olmalısın.', 'Join a clan to use clan chat.'], not_friends: ['Özel mesaj için arkadaş olmalısınız.', 'You must be friends to message.'], rate_limit: ['Çok hızlı gönderiyorsun.', 'Too fast.'], banned_word: ['Mesaj uygunsuz ifade içeriyor.', 'Message contains blocked words.'], blocked: ['Bu oyuncuya mesaj gönderemezsin.', 'You cannot message this player.'] };
type Msg = { id: number; ts: number; uid: number; name: string; body: string; rt: any; clan: { tag?: string; id?: number } | null; sim?: boolean; sys?: boolean; cr?: any; col?: string };
const crest = (cr: any) => (cr ? { colors: ['#294a9a', '#f2c14e'] as [string, string], emblem: { shape: 0, icon: 0, pattern: 0 }, ...cr } : null);
/** Üst orta, tek örnekli turuncu kenarlıklı toast: üst üste binmez (metin güncellenir), ~3 sn sonra kapanır, ekranı karartmaz, yerleşimi etkilemez. */
function useToast() {
  const [w, setW] = useState<{ txt: string; k: number } | null>(null); const tm = useRef<any>(null);
  const show = useCallback((txt: string) => { clearTimeout(tm.current); setW((c) => ({ txt, k: (c?.k || 0) + 1 })); tm.current = setTimeout(() => setW(null), 3000); }, []);
  useEffect(() => () => clearTimeout(tm.current), []);
  return { w, show };
}
/** Takım logosu: oyuncunun seçtiği logo → amblem → (yalnız hiçbiri yoksa) baş harf. */
function TeamLogo({ cr, name, size = 32 }: { cr: any; name: string; size?: number }) {
  const [bad, setBad] = useState(false); useEffect(() => setBad(false), [cr?.aiLogo]); const c = crest(cr);
  if (cr?.aiLogo && !bad) return <img src={`./assets/ai-crests/${cr.aiLogo}.webp`} width={size} height={size} alt="" style={{ objectFit: 'contain' }} onError={() => setBad(true)} />;
  return c && !cr?.aiLogo ? <Emblem club={c} size={size} /> : <b>{(name || '?').slice(0, 1).toUpperCase()}</b>;
}
/** Satır düzeni: Takım logosu | efektli klan TAG'i | takım adı | yetkili rozeti | saat */
function Row({ m, mine, colors, onMenu, onInspect, onClan }: { m: Msg; mine: boolean; colors: boolean; onMenu: (m: Msg) => void; onInspect: (m: Msg) => void; onClan: (id: number) => void }) {
  const bb = useBubble(m.sys ? undefined : m.uid, m.clan?.id ? Number(m.clan.id) : null, m.rt as any); const rt = m.sys ? m.rt : (bb.role as any); const bcls = m.sys ? '' : bb.cls;
  const col = bb.staff ? undefined : m.sys ? (m.col || '#60BFFF') : colors && m.rt && !bcls ? (m.rt.chatColor || m.rt.color || ROLE_COL[m.rt.role]) : ROLE_COL.none; const open = () => { if (!m.sys && m.uid > 0) onInspect(m); };
  return <div className={`ch-row${mine ? ' me' : ''}${m.sys ? ' sys' : ''}`}>
    <span className={`ch-av${!m.sys && m.uid > 0 ? ' clk' : ''}`} role={!m.sys && m.uid > 0 ? 'button' : undefined} onClick={open}>{m.sys || m.uid === 0 ? <img className="ch-sysav" src="./assets/icons/sysmod-shield-96.webp" srcSet="./assets/icons/sysmod-shield-96.webp 1x, ./assets/icons/sysmod-shield-256.webp 2x" width={30} height={30} alt="Sistem Moderatörü" draggable={false} /> : <TeamLogo cr={m.cr} name={m.name} />}</span>
    <BubbleBox cls={bcls} base="ch-bd"><div className="ch-hd">{!m.sys && m.clan?.tag && <FxTag id={m.clan.id} tag={m.clan.tag} className="ch-tag" onClick={m.clan.id ? () => onClan(Number(m.clan!.id)) : undefined} />}<b className={`ch-nm${m.sys ? ' ch-sysnm' : ''}`} role={!m.sys && m.uid > 0 ? 'button' : undefined} onClick={open}>{m.sys ? m.name : <FxName kind="user" id={m.uid} badge={false}>{m.name}</FxName>}</b>{m.sys ? <RoleTag tag={{ label: 'MODERATÖR', color: '#60BFFF', role: 'mod' }} /> : rt && <RoleTag tag={rt} />}{m.sim && <i className="ch-sim">SİM</i>}<small className="mut">{hm(m.ts)}</small>
      {!mine && !m.sys && m.uid > 0 && <button className="ch-dots" aria-label={L('Mesaj menüsü', 'Message menu')} onClick={() => onMenu(m)}>⋯</button>}</div>
      <div className="ch-tx" style={col ? { color: col } : undefined}>{m.body}</div></BubbleBox></div>;
}
export function ChatScreen() {
  const cfg = useChat((s) => s.cfg), tab = useChat((s) => s.tab), by = useChat((s) => s.by); const go = useStore((s) => s.go), back = useStore((s) => s.back); const save = useStore((s) => s.save) as any; const bc = useStaff((s) => s.badge);
  const [msgs, setMsgs] = useState<Msg[]>([]), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false), [menu, setMenu] = useState<Msg | null>(null), [rep, setRep] = useState<Msg | null>(null), [err, setErr] = useState(''), [fresh, setFresh] = useState(0), [inbox, setInbox] = useState<any[] | null>(null), [peer, setPeer] = useState<{ id: number; name: string; cr?: any; clan?: { id: number; tag: string } | null } | null>(null), [info, setInfo] = useState<any>(null), [canSend, setCanSend] = useState(true);
  const [notes, setNotes] = useState<Msg[]>([]), [mute, setMute] = useState<{ until: number; reason: string } | null>(null), [nowT, setNowT] = useState(Date.now());
  const addNote = (text: string) => setNotes((l) => [...l.filter((x) => Date.now() - x.ts < 120000).slice(-2), { id: -Date.now(), ts: Date.now(), uid: 0, name: 'SİSTEM MODERATÖRÜ', body: text, sys: true } as any]);
  useEffect(() => { let on = true; const f = async () => { const r = await api<any>('GET', '/api/chat/mute'); if (on && r.ok) setMute(r.data?.muted ? { until: r.data.until, reason: r.data.reason } : null); }; void f(); const i = setInterval(() => void f(), 20000); return () => { on = false; clearInterval(i); }; }, []);
  useEffect(() => { if (!mute) return; const i = setInterval(() => { const t = Date.now(); setNowT(t); if (t >= mute.until) setMute(null); }, 1000); return () => clearInterval(i); }, [mute]);
  const [apOpen, setApOpen] = useState(false), [apTxt, setApTxt] = useState(''), [apBusy, setApBusy] = useState(false), [apDone, setApDone] = useState<null | boolean>(null);
  const appeal = () => { setApTxt(''); setApDone(null); setApOpen(true); };
  const sendAppeal = async () => { if (apBusy || apTxt.trim().length < 5) return; setApBusy(true); const r = await api<any>('POST', '/api/chat/appeal', { text: apTxt.trim() }); setApBusy(false); setApDone(!!r.ok); if (r.ok) setApTxt(''); };
  const left = mute ? Math.max(0, mute.until - nowT) : 0; const leftTxt = `${Math.floor(left / 3600000) ? Math.floor(left / 3600000) + ' sa ' : ''}${Math.floor((left % 3600000) / 60000)} dk ${Math.floor((left % 60000) / 1000)} sn`;
  const { w, show } = useToast(); const listRef = useRef<HTMLDivElement>(null); const stick = useRef(true); const lastId = useRef(0); const lock = useRef(false); const me = getSess()?.id; const myCr = useRef<any>(null); if (save?.club) myCr.current = { colors: save.club.colors, emblem: save.club.emblem, logo: save.club.logo }; const myClan = () => { const c = (useStore.getState().save as any)?.clan; return c?.tag ? { id: Number(c.id), tag: c.tag } : null; }; const tagsNow = (uid: number) => { const st = useStaff.getState(); return uid === me ? (st.me?.role ? { label: st.me.label || st.me.role.toUpperCase(), color: st.me.color || ROLE_COL[st.me.role], role: st.me.role } : null) : st.tags[uid] || null; };
  const lvl = save?.managerLevel || 1; const min = cfg?.minLevel?.[tab] ?? 1; const ro = !!cfg?.readOnly; const max = cfg?.maxLen?.[tab] ?? 300;
  useEffect(() => { void pollChat(); }, []);
  useEffect(() => { if (cfg && !cfg.enabled) back(); }, [cfg?.enabled]); // eslint-disable-line
  const toBottom = () => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; };
  const inflight = useRef(false);
  const load = useCallback(async () => {
    if (inflight.current) return; inflight.current = true; try { await load0(); } finally { inflight.current = false; }
  }, [tab, peer, me, save?.club?.name]); // eslint-disable-line
  const load0 = async () => {
    if (tab === 'dm' && !peer) { const [a, b] = await Promise.all([api<any[]>('GET', '/api/social/inbox'), api<any>('GET', '/api/social/friends')]); if (!a.ok && !b.ok) { setErr(L('Bağlantı hatası.', 'Connection error.')); return; } setErr(''); const seen = new Set<number>(); const out: any[] = []; for (const c of (a.ok ? a.data : [])) { seen.add(c.with); out.push({ id: c.with, name: c.name, cr: c.cr, clan: c.clan, last: c.last, unread: c.unread }); } for (const f of (b.ok ? b.data?.friends || [] : [])) if (!seen.has(f.id)) out.push({ id: f.id, name: f.name, cr: f.cr, clan: f.clan, last: null, unread: f.unread || 0 }); setInbox(out); return; }
    let l: Msg[] = [];
    if (tab === 'dm' && peer) { const r = await api<any>('GET', `/api/social/dm/${peer.id}`); if (!r.ok) { setErr(ERR[r.data?.error] ? L(...ERR[r.data.error]) : L('Bağlantı hatası.', 'Connection error.')); return; } setErr(''); setCanSend(r.data?.canSend !== false); l = (r.data?.msgs || []).map((x: any) => ({ id: x.id, ts: x.at, uid: x.from, name: x.from === me ? (save?.club?.name || L('Sen', 'You')) : peer.name, body: x.body, rt: tagsNow(x.from), clan: x.from === me ? myClan() : peer.clan || null, cr: x.from === me ? myCr.current : peer.cr })); }
    else { const r = await api<any>('GET', `/api/chat/feed?channel=${tab}`); if (!r.ok) { setErr(L('Bağlantı hatası.', 'Connection error.')); return; } if (r.data?.error === 'no_clan') { setErr('no_clan'); setMsgs([]); return; } setErr(''); l = (r.data?.msgs || []).map((m: Msg) => (m.uid === me && myCr.current ? { ...m, cr: myCr.current } : m)); const last = l[l.length - 1]; if (last && stick.current) void api('POST', '/api/chat/read', { channel: tab, upTo: tab === 'clan' ? last.ts : last.id }).then(() => pollChat()); }
    const newest = l[l.length - 1]?.id || 0; if (!stick.current && lastId.current) setFresh(l.filter((m) => m.id > lastId.current).length); setMsgs(l); if (stick.current) lastId.current = newest;
  };
  useEffect(() => { if (save?.club) myCr.current = { colors: save.club.colors, emblem: save.club.emblem, logo: save.club.logo }; }, [save?.club]);
  useEffect(() => { setMsgs([]); setErr(''); setFresh(0); stick.current = true; lastId.current = 0; void load(); const i = setInterval(() => { if (!document.hidden) void load(); }, 2500); const vis = () => { if (!document.hidden) void load(); }; document.addEventListener('visibilitychange', vis); window.addEventListener('focus', vis); return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', vis); }; }, [load]);
  useEffect(() => { if (stick.current) requestAnimationFrame(toBottom); }, [msgs.length, tab, peer]);
  const onScroll = () => { const el = listRef.current; if (!el) return; const near = el.scrollHeight - el.scrollTop - el.clientHeight < 60; stick.current = near; if (near) { setFresh(0); lastId.current = msgs[msgs.length - 1]?.id || lastId.current; } };
  const send = async () => {
    const body = txt.trim(); if (!body || lock.current) return; lock.current = true; setBusy(true);
    try { const r = tab === 'dm' ? await api<any>('POST', '/api/social/dm', { to: peer!.id, body }) : await api<any>('POST', tab === 'global' ? '/api/chat/global' : '/api/clan/chat', { body });
      if (r.ok) { setTxt(''); stick.current = true; void load(); return; }
      const e = (r.data as any)?.error; if (e === 'automod') { addNote((r.data as any).notice); if ((r.data as any).muteUntil) setMute({ until: (r.data as any).muteUntil, reason: L('Tekrarlanan sohbet kuralı ihlali', 'Repeated chat rule violations') }); setTxt(''); return; } if (e === 'muted') { setMute({ until: (r.data as any).until, reason: (r.data as any).reason }); return; } /* metin silinmez; başarısız gönderim beklemeyi yeniden başlatmaz (sunucu doğrular) */
      if (e === 'cooldown') { const sec = Math.max(1, Math.ceil(((r.data as any).retryMs || 1000) / 1000)); show(L(`Çok hızlı mesaj gönderiyorsun. ${sec} saniye sonra tekrar dene.`, `You are sending too fast. Try again in ${sec} seconds.`)); }
      else if (e === 'level_too_low') show(L(`Yazmak için ${(r.data as any).minLevel}. seviyeye ulaşmalısın.`, `Reach level ${(r.data as any).minLevel} to write.`)); else if (e === 'too_long') show(L(`Mesaj en fazla ${(r.data as any).max} karakter olabilir.`, `Max ${(r.data as any).max} characters.`));
      else show(ERR[e] ? L(...ERR[e]) : L(`Mesaj gönderilemedi (${e || r.status || 'ağ'}).`, `Message not sent (${e || r.status || 'net'}).`));
    } finally { lock.current = false; setBusy(false); }
  };
  const act = async (kind: 'friend' | 'block' | 'dm' | 'inspect', mm?: Msg) => { const m = mm || menu!; setMenu(null);
    if (kind === 'dm') { useChat.setState({ tab: 'dm' }); setPeer({ id: m.uid, name: m.name, cr: m.cr, clan: m.clan?.tag && m.clan.id ? { id: Number(m.clan.id), tag: m.clan.tag } : null }); return; }
    if (kind === 'inspect') { const r = await api<any>('GET', `/api/players/${m.uid}/card`); if (r.ok) setInfo({ ...r.data, cr: r.data.cr || m.cr, name: r.data.name || m.name }); else show(L('Oyuncu bilgisi alınamadı.', 'Could not load player.')); return; }
    const r = kind === 'friend' ? await api<any>('POST', '/api/social/request', { id: m.uid }) : await api<any>('POST', '/api/social/block', { userId: m.uid }); show(r.ok ? (kind === 'friend' ? L('Arkadaşlık isteği gönderildi.', 'Friend request sent.') : L('Oyuncu engellendi.', 'Player blocked.')) : (ERR[(r.data as any)?.error] ? L(...ERR[(r.data as any).error]) : L(`İşlem yapılamadı (${(r.data as any)?.error || r.status}).`, 'Failed.'))); };
  const TABS: [ChatTab, string][] = [['global', L('Global', 'Global')], ['clan', L('Klan', 'Clan')], ['dm', L('Özel Mesajlar', 'Private')]];
  const noClan = tab === 'clan' && err === 'no_clan'; const showList = !(tab === 'dm' && !peer) && !noClan;
  return <Page title={L('Sohbet', 'Chat')} back>
    <div className="chat-page">
      {w && <div key={w.k} className="ch-toast" role="status">⏱ {w.txt}</div>}
      <div className="ch-tabs" role="tablist">{TABS.filter(([k]) => cfg?.channels?.[k] !== false).map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { useChat.setState({ tab: k }); setPeer(null); }}>{n}{by[k] > 0 && <i className="dot">{unreadLabel(by[k])}</i>}</button>)}</div>
      {tab === 'dm' && peer && <div className="ch-peer"><button className="btn sec sm" onClick={() => { setPeer(null); void pollChat(); }}>← {L('Sohbetler', 'Chats')}</button><span className="ch-av sm"><TeamLogo cr={peer.cr} name={peer.name} size={26} /></span><FxTag id={peer.clan?.id} tag={peer.clan?.tag} /><b className="ch-nm"><FxName kind="user" id={peer.id}>{peer.name}</FxName></b></div>}
      {noClan && <div className="card ch-note"><b>{L('Klan sohbeti', 'Clan chat')}</b><p className="sm">{L('Klan sohbetini kullanmak için bir klana üye olmalısın. Klan sayfasından klanlara göz atıp başvurabilir veya yeni klan kurabilirsin.', 'Join a clan to use clan chat.')}</p><button className="btn" onClick={() => go('clan')}>{L('Klan sayfasına git', 'Go to clans')}</button></div>}
      {tab === 'dm' && !peer && <div className="ch-list" ref={listRef}>{err && <p className="sm mut">{err}</p>}{inbox === null && !err && <p className="sm mut">…</p>}{inbox?.length === 0 && <p className="sm mut">{L('Henüz arkadaşın yok. Sohbetteki bir mesajın ⋯ menüsünden arkadaş ekleyebilirsin.', 'No friends yet.')}</p>}
        {inbox?.map((c) => <button key={c.id} className="ch-conv" onClick={() => setPeer({ id: c.id, name: c.name, cr: c.cr, clan: c.clan })}><span className="ch-av"><TeamLogo cr={c.cr} name={c.name} /></span><span className="ch-cb"><span className="ch-hd"><FxTag id={c.clan?.id} tag={c.clan?.tag} /><b className="ch-nm"><FxName kind="user" id={c.id}>{c.name}</FxName></b></span><small className="mut">{c.last ? `${c.last.mine ? L('Sen: ', 'You: ') : ''}${c.last.body}` : L('Sohbet başlat', 'Start a chat')}</small></span>{c.unread > 0 && <i className="dot ch-cdot">{unreadLabel(c.unread)}</i>}</button>)}</div>}
      {showList && <div className="ch-list" ref={listRef} onScroll={onScroll}>{err && <p className="sm mut">{err}</p>}{[...msgs, ...(tab === 'dm' && !peer ? [] : notes)].map((m) => <Row key={`${m.id}-${m.ts}`} m={m} mine={m.uid === me} colors={bc.chatColors !== false} onMenu={setMenu} onInspect={(x) => void act('inspect', x)} onClan={(id) => go('clanView', { id })} />)}{!err && msgs.length === 0 && <p className="sm mut">{L('Henüz mesaj yok.', 'No messages yet.')}</p>}</div>}
      {fresh > 0 && showList && <button className="ch-fresh" onClick={() => { stick.current = true; setFresh(0); toBottom(); }}>↓ {fresh} {L('yeni mesaj', 'new')}</button>}
      {showList && <div className="ch-foot">{ro && <div className="ch-hint sm">{L('Sohbet şu anda yalnızca okunabilir.', 'Chat is read-only.')}</div>}{!ro && tab !== 'dm' && lvl < min && <div className="ch-hint sm">{L(`Bu kanalda yazmak için ${min}. seviye gerekir (şu an ${lvl}). Okuyabilirsin.`, `Level ${min} required to write (you are ${lvl}).`)}</div>}{tab === 'dm' && !canSend && <div className="ch-hint sm">{L('Bu oyuncuya şu an mesaj gönderemezsin.', 'You cannot message this player now.')}</div>}
        {mute && <div className="ch-mute" role="status"><b>{L('Sohbet cezanız devam ediyor.', 'You are muted.')}</b><span className="sm">{L('Neden', 'Reason')}: {mute.reason}</span><span className="sm">{L('Kalan süre', 'Remaining')}: <b>{leftTxt}</b> · {L('Bitiş', 'Ends')}: {new Date(mute.until).toLocaleString('tr-TR')}</span><button className="ch-appeal" onClick={() => appeal()}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 4v16M5 5h11l-2 4 2 4H5" /></svg>{L('İtiraz Et', 'Appeal')}</button></div>}
        {apOpen && <div className="ch-apb" role="dialog" aria-modal="true" onClick={() => !apBusy && apDone === null && setApOpen(false)}><div className="ch-apc" onClick={(e) => e.stopPropagation()}>
          {apDone === null ? <><b className="ch-apt">{L('Ceza İtirazı', 'Appeal')}</b><p className="sm mut" style={{ margin: '4px 0 8px' }}>{L('İtiraz gerekçeni kısaca yaz. Destek birimi inceleyip sana bildirim gönderir.', 'Briefly explain your appeal. Support will review it and notify you.')}</p>
            <textarea className="ch-apx" autoFocus maxLength={500} rows={4} value={apTxt} onChange={(e) => setApTxt(e.target.value)} placeholder={L('Gerekçeni yaz (en az 5 karakter)', 'Write your reason (min 5 chars)')} /><div className="sm mut" style={{ textAlign: 'end' }}>{apTxt.trim().length}/500</div>
            <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="btn sec" style={{ flex: 1 }} onClick={() => setApOpen(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ flex: 1 }} disabled={apBusy || apTxt.trim().length < 5} onClick={() => void sendAppeal()}>{apBusy ? '…' : L('İtirazı Gönder', 'Send appeal')}</button></div></>
          : apDone ? <div className="ch-apr"><span className="ch-apok"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg></span><b className="ch-apt">{L('İtirazın İletildi', 'Appeal sent')}</b><p className="sm" style={{ margin: 0, textAlign: 'center' }}>{L('İtirazın destek birimine iletildi. Sonuç bildirim olarak gelecek.', 'Your appeal was forwarded to support. You will be notified of the result.')}</p><button className="btn" style={{ width: '100%' }} onClick={() => setApOpen(false)}>{L('Tamam', 'OK')}</button></div>
          : <div className="ch-apr"><b className="ch-apt">{L('İtiraz gönderilemedi', 'Appeal failed')}</b><p className="sm" style={{ margin: 0, textAlign: 'center' }}>{L('Daha önce itiraz ettin ya da bağlantı sorunu var. Biraz sonra tekrar dene.', 'You may have already appealed, or there is a connection problem. Try again later.')}</p><button className="btn" style={{ width: '100%' }} onClick={() => setApOpen(false)}>{L('Tamam', 'OK')}</button></div>}
        </div></div>}
        {!mute && <form className="ch-in" onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={max} placeholder={L('Mesaj yaz...', 'Write a message...')} aria-label={L('Mesaj', 'Message')} /><button className="btn" type="submit" aria-busy={busy}>{L('Gönder', 'Send')}</button></form>}</div>}
      {menu && <div className="ch-menu" role="menu" onClick={() => setMenu(null)}><div className="ch-mi" onClick={(e) => e.stopPropagation()}><div className="ch-hd"><FxTag id={menu.clan?.id} tag={menu.clan?.tag} /><b className="ch-nm"><FxName kind="user" id={menu.uid}>{menu.name}</FxName></b></div>
        <button className="btn sm sec" onClick={() => void act('inspect')}>{L('Oyuncuyu incele', 'Inspect player')}</button><button className="btn sm sec" onClick={() => void act('friend')}>{L('Arkadaş ekle', 'Add friend')}</button><button className="btn sm sec" onClick={() => void act('dm')}>{L('Özel mesaj gönder', 'Send private message')}</button><button className="btn sm sec" onClick={() => void act('block')}>{L('Engelle', 'Block')}</button>
        <button className="btn sm sec" onClick={() => { setRep(menu); setMenu(null); }}>{L('Mesajı raporla', 'Report message')}</button></div></div>}
      {rep && <MsgReport channel={tab} other={tab === 'dm' ? peer?.id : undefined} msg={rep as RMsg} onClose={() => setRep(null)} />}
      {info && <div className="ch-menu" onClick={() => setInfo(null)}><div className="ch-mi" onClick={(e) => e.stopPropagation()}><div className="mr-who"><span className="ch-av lg"><TeamLogo cr={info.cr} name={info.name} size={44} /></span><div><div className="ch-hd"><FxTag id={info.clan?.id} tag={info.clan?.tag} /><b className="ch-nm"><FxName kind="user" id={info.id} badge={false}>{info.name}</FxName></b>{info.role && <RoleTag tag={info.role} />}</div><div className="sm mut">ID {info.id}</div></div></div>
        <div className="sm">{L('Menajer seviyesi', 'Manager level')}: <b>{info.level ?? '—'}</b></div><div className="sm">{L('Takım gücü', 'Team rating')}: <b>{info.rating ?? '—'}</b></div><div className="sm">{L('Klan', 'Clan')}: <b>{info.clan ? <FxName kind="clan" id={info.clan.id}>{info.clan.name}</FxName> : L('Yok', 'None')}</b></div><button className="btn sm" onClick={() => setInfo(null)}>{L('Kapat', 'Close')}</button></div></div>}
    </div>
  </Page>;
}
