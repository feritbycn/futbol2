import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess } from '../game/online';
import { useChat, closeChat, pollChat } from '../game/chat';
import { RoleTag, ROLE_COL } from './RoleTag';
import { useStaff } from '../game/staffRoles';
import { ReportBtn } from '../screens/clanv2';
const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
const hm = (t: number) => new Date(t).toLocaleTimeString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
const ERR: Record<string, [string, string]> = { chat_off: ['Sohbet şu anda kapalı.', 'Chat is currently off.'], channel_off: ['Bu sohbet kanalı kapalı.', 'This channel is off.'], read_only: ['Sohbet şu anda yalnızca okunabilir.', 'Chat is read-only right now.'], muted: ['Sohbette susturuldun.', 'You are muted.'], empty: ['Mesaj boş.', 'Empty message.'], no_clan: ['Klan sohbeti için bir klanda olmalısın.', 'Join a clan to use clan chat.'], banned_word: ['Mesaj uygunsuz ifade içeriyor.', 'Message contains inappropriate words.'], money_offer: ['Mesaj uygun değil.', 'Message not allowed.'], external_link: ['Bağlantı paylaşımı yasak.', 'Links are not allowed.'], rate_limit: ['Çok hızlı mesaj gönderiyorsun.', 'You are sending too fast.'] };
/** Üst orta, tek örnekli uyarı: tekrar denemelerde üst üste binmez, mevcut metin güncellenir; ~3 sn sonra kaybolur; girdi alanını/yerleşimi etkilemez. */
function useWarn() {
  const [w, setW] = useState<{ txt: string; k: number } | null>(null); const tm = useRef<any>(null);
  const show = (txt: string) => { clearTimeout(tm.current); setW((c) => ({ txt, k: (c?.k || 0) + 1 })); tm.current = setTimeout(() => setW(null), 3000); };
  useEffect(() => () => clearTimeout(tm.current), []);
  return { w, show };
}
type Msg = { id: number; ts: number; uid: number; name: string; body: string; rt: any; clan: { tag?: string } | null; sim?: boolean };
function Row({ m, mine, colors, onMenu }: { m: Msg; mine: boolean; colors: boolean; onMenu: (m: Msg) => void }) {
  const col = colors && m.rt ? (m.rt.chatColor || m.rt.color || ROLE_COL[m.rt.role]) : ROLE_COL.none;
  return <div className={`cp-row${mine ? ' me' : ''}`}><span className="cp-av" aria-hidden>{(m.name || '?').slice(0, 1).toUpperCase()}</span>
    <div className="cp-bd"><div className="cp-hd">{m.clan?.tag && <em className="cp-tag">[{m.clan.tag}]</em>}<b className="cp-nm">{m.name}</b>{m.rt && <RoleTag tag={m.rt} />}{m.sim && <i className="cp-sim">SİM</i>}<small className="mut">{hm(m.ts)}</small>
      {!mine && m.uid > 0 && <button className="cp-dots" aria-label={L('Mesaj menüsü', 'Message menu')} onClick={() => onMenu(m)}>⋯</button>}</div>
      <div className="cp-tx" style={{ color: col }}>{m.body}</div></div></div>;
}
export function ChatPanel() {
  const open = useChat((s) => s.open), tab = useChat((s) => s.tab), cfg = useChat((s) => s.cfg); const go = useStore((s) => s.go); const save = useStore((s) => s.save) as any; const bc = useStaff((s) => s.badge);
  const [msgs, setMsgs] = useState<Msg[]>([]); const [txt, setTxt] = useState(''); const [busy, setBusy] = useState(false); const [menu, setMenu] = useState<Msg | null>(null); const [err, setErr] = useState(''); const { w, show } = useWarn(); const end = useRef<HTMLDivElement>(null); const me = getSess()?.id; const lock = useRef(false);
  const lvl = save?.managerLevel || 1; const min = cfg?.minLevel?.[tab] ?? 1; const low = lvl < min; const ro = !!cfg?.readOnly; const max = cfg?.maxLen?.[tab] ?? 300;
  const load = async () => { if (tab === 'dm') return; const r = await api<any>('GET', `/api/chat/feed?channel=${tab}`); if (!r.ok) { setErr(L('Bağlantı hatası.', 'Connection error.')); return; } setErr(r.data?.error === 'no_clan' ? L('Klan sohbeti için bir klanda olmalısın.', 'Join a clan to use clan chat.') : ''); const l: Msg[] = r.data?.msgs || []; setMsgs(l); const last = l[l.length - 1]; if (last) void api('POST', '/api/chat/read', { channel: tab, upTo: tab === 'clan' ? last.ts : last.id }).then(() => pollChat()); };
  useEffect(() => { if (!open) return; setMsgs([]); void load(); const i = setInterval(() => { if (!document.hidden) void load(); }, 4000); return () => clearInterval(i); }, [open, tab]); // eslint-disable-line
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, open]);
  if (!open || !cfg || !cfg.enabled) return null;
  const send = async () => {
    const body = txt.trim(); if (!body || lock.current) return; lock.current = true; setBusy(true);
    try { const path = tab === 'global' ? '/api/chat/global' : '/api/clan/chat'; const r = await api<any>('POST', path, { body });
      if (r.ok) { setTxt(''); void load(); return; }
      const e = (r.data as any)?.error; /* metin silinmez; başarısız gönderim beklemeyi yeniden başlatmaz (sunucu) */
      if (e === 'cooldown') { const sec = Math.max(1, Math.ceil(((r.data as any).retryMs || 1000) / 1000)); show(L(`Çok hızlı mesaj gönderiyorsun. ${sec} saniye sonra tekrar dene.`, `You are sending too fast. Try again in ${sec} seconds.`)); }
      else if (e === 'level_too_low') show(L(`Yazmak için ${(r.data as any).minLevel}. seviyeye ulaşmalısın.`, `Reach level ${(r.data as any).minLevel} to write.`)); else if (e === 'too_long') show(L(`Mesaj en fazla ${(r.data as any).max} karakter olabilir.`, `Max ${(r.data as any).max} characters.`));
      else show(ERR[e] ? L(...ERR[e]) : L('Mesaj gönderilemedi.', 'Message not sent.'));
    } finally { lock.current = false; setBusy(false); }
  };
  const act = async (kind: 'friend' | 'block' | 'dm') => { const m = menu!; setMenu(null); if (kind === 'dm') { closeChat(); go('friends'); return; } const r = kind === 'friend' ? await api<any>('POST', '/api/social/request', { id: m.uid }) : await api<any>('POST', '/api/social/block', { userId: m.uid }); show(r.ok ? (kind === 'friend' ? L('Arkadaşlık isteği gönderildi.', 'Friend request sent.') : L('Oyuncu engellendi.', 'Player blocked.')) : L('İşlem yapılamadı.', 'Could not complete.')); };
  const TABS: ['global' | 'clan' | 'dm', string][] = [['global', L('Global', 'Global')], ['clan', L('Klan', 'Clan')], ['dm', L('Özel Mesajlar', 'Private')]];
  return <div className="cp-ov" onClick={closeChat}><aside className="cp" role="dialog" aria-label={L('Sohbet', 'Chat')} onClick={(e) => e.stopPropagation()}>
    {w && <div key={w.k} className="cp-warn" role="status">⏱ {w.txt}</div>}
    <header className="cp-h"><b>{L('Sohbet', 'Chat')}</b><button className="btn sm sec" onClick={closeChat} aria-label={L('Kapat', 'Close')}>✕</button></header>
    <div className="cl3-tabs sm">{TABS.filter(([k]) => cfg.channels[k]).map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => useChat.setState({ tab: k })}>{n}</button>)}</div>
    {tab === 'dm' ? <div className="cp-list"><p className="sm mut">{L('Özel mesajların arkadaş listende yönetilir.', 'Private messages live in your friends list.')}</p><button className="btn" onClick={() => { closeChat(); go('friends'); }}>{L('Özel mesajları aç', 'Open private messages')}</button></div>
      : <><div className="cp-list">{err && <p className="sm mut">{err}</p>}{msgs.map((m) => <Row key={`${m.id}-${m.ts}`} m={m} mine={m.uid === me} colors={bc.chatColors !== false} onMenu={setMenu} />)}{!err && msgs.length === 0 && <p className="sm mut">{L('Henüz mesaj yok.', 'No messages yet.')}</p>}<div ref={end} /></div>
        {(low || ro) ? <div className="cp-note sm">{ro ? L('Sohbet şu anda yalnızca okunabilir.', 'Chat is read-only.') : L(`Bu kanalda yazmak için ${min}. seviye gerekir (şu an ${lvl}). Okuyabilirsin.`, `Level ${min} required to write (you are ${lvl}). You can read.`)}</div>
          : <form className="cp-in" onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={max} placeholder={L('Mesaj yaz...', 'Write a message...')} aria-label={L('Mesaj', 'Message')} /><button className="btn" type="submit" disabled={busy}>{L('Gönder', 'Send')}</button></form>}</>}
    {menu && <div className="cp-menu" role="menu" onClick={() => setMenu(null)}><div className="cp-mi" onClick={(e) => e.stopPropagation()}><b>{menu.name}</b>{menu.clan?.tag && <small className="mut"> [{menu.clan.tag}]</small>}
      <button className="btn sm sec" onClick={() => { setMenu(null); show(`${menu.name}${menu.clan?.tag ? ` [${menu.clan.tag}]` : ''}${menu.rt ? ` · ${menu.rt.label}` : ''}`); }}>{L('Oyuncuyu incele', 'Inspect player')}</button>
      <button className="btn sm sec" onClick={() => void act('friend')}>{L('Arkadaş ekle', 'Add friend')}</button><button className="btn sm sec" onClick={() => void act('dm')}>{L('Özel mesaj gönder', 'Send private message')}</button><button className="btn sm sec" onClick={() => void act('block')}>{L('Engelle', 'Block')}</button>
      <ReportBtn kind="user" target={menu.uid} ctx={{ matchId: `chat:${tab}:${menu.id}` }} label={L('Mesajı raporla', 'Report message')} /><small className="mut">{L('Rapora asıl mesaj kanıt olarak eklenir.', 'The original message is attached as evidence.')}</small></div></div>}
  </aside></div>;
}
