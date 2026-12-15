// V3.9.1: klan detay sayfası, başvuru penceresi, Başvurularım, davet kartı/ekranı, yönetici başvuru ekranı. Tüm veri sunucudan; yeni i18n anahtarı yok (L).
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess } from '../game/online';
import { Crest, Tag } from '../ui/common';
import { Page } from './main';
import { ReportBtn, errText, useApi, Status } from './clanv2';
import { L, ago, RANK_COL } from './clanCenter';
import { validCode, validToken } from '../game/deepLink';

const N = (n: number) => n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
const MODE: Record<string, [string, string]> = { open: ['Katılıma açık', 'Open'], approval: ['Başvuru ile', 'By application'], invite: ['Davetle', 'Invite only'] };
export const modeLbl = (m: string) => L(...(MODE[m] || [m, m]));
const ROLE: Record<string, [string, string]> = { leader: ['Başkan', 'Leader'], deputy: ['Yardımcı', 'Deputy'], officer: ['Yetkili', 'Officer'], member: ['Üye', 'Member'] };
const roleLbl = (r: string) => L(...(ROLE[r] || [r, r]));
const ST: Record<string, [string, string]> = { pending: ['Bekliyor', 'Pending'], accepted: ['Kabul edildi', 'Accepted'], rejected: ['Reddedildi', 'Rejected'], withdrawn: ['Geri çekildi', 'Withdrawn'], expired: ['Süresi doldu', 'Expired'], closed: ['Kapandı', 'Closed'] };
export const stLbl = (s: string) => L(...(ST[s] || [s, s]));
const CHIP: [string, string, string][] = [['daily', 'Günlük aktifim', 'Active daily'], ['tournaments', 'Turnuvalara katılırım', 'I join tournaments'], ['chat', 'Sohbet kullanırım', 'I use chat']];
const cpLen = (s: string) => [...s].length;
const ERR: Record<string, [string, string]> = { note_too_long: ['Not en fazla 300 karakter olabilir.', 'Note is limited to 300 characters.'], note_html: ['Notta kod/etiket kullanılamaz.', 'Notes cannot contain markup.'], note_spam: ['Not spam gibi görünüyor.', 'The note looks like spam.'], level_too_low: ['Menajer seviyen yetersiz.', 'Your manager level is too low.'], reapply_wait: ['Reddedilen başvurudan sonra bir süre beklemelisin.', 'Please wait before re-applying.'], clan_full: ['Klan dolu.', 'Clan is full.'], invite_invalid: ['Bu davet geçersiz, iptal edilmiş ya da süresi dolmuş.', 'This invite is invalid, revoked or expired.'], invite_only: ['Bu klana yalnız davetle girilir.', 'Invite only.'], already_in_clan: ['Zaten bir klandasın.', 'You are already in a clan.'], too_many_pending: ['En fazla 5 bekleyen başvurun olabilir.', 'Max 5 pending applications.'], rate_limit: ['Çok fazla başvuru; daha sonra dene.', 'Too many applications; try later.'] };
const eMsg = (e?: string) => (e && ERR[e] ? L(...ERR[e]) : errText(e));
const fmtT = (ts: number) => new Date(ts).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// ------------------------------------------------------------------ BAŞVURU PENCERESİ
export function ApplyModal({ clan, invite, onClose, onDone }: { clan: any; invite?: { code?: string; token?: string; inviterName?: string | null } | null; onClose: () => void; onDone: (r: any) => void }) {
  const notify = useStore((x) => x.notify); const [note, setNote] = useState(''), [chips, setChips] = useState<string[]>([]), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''); const lock = useRef(false);
  const open = clan.joinMode === 'open' || (clan.joinMode === 'invite' && !!invite); const len = cpLen(note); const bad = len > 300;
  const submit = async () => { if (lock.current || bad || !ok) return; lock.current = true; setBusy(true); setErr(''); const r = await api<any>('POST', '/api/clan/apply', { clanId: clan.id, note: note.trim() || undefined, chips, code: invite?.code, token: invite?.token }); setBusy(false); lock.current = false; if (!r.ok) { setErr(eMsg(r.data?.error)); return; } notify(r.data.status === 'joined' ? L('Klana katıldın', 'Joined the clan') : L('Başvurun gönderildi', 'Application sent')); onDone(r.data); };
  return <div className="cl3-modal" role="dialog" aria-modal="true"><div className="cl3-sheet" style={{ maxWidth: 520, maxHeight: '92vh', overflow: 'auto' }}>
    <div className="row" style={{ gap: 10 }}><Crest id={clan.crest} size={44} /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm">[{clan.tag}] {clan.name}</b><div className="sm mut">{open ? L('Katılım onayı', 'Join confirmation') : L('Klana başvur', 'Apply to clan')}</div></div><button className="btn sec sm" onClick={onClose} aria-label={L('Kapat', 'Close')}>✕</button></div>
    {invite?.inviterName && <div className="cl3-card" style={{ margin: '8px 0' }}><small className="mut">{L('Davet eden', 'Invited by')}</small> <b>{invite.inviterName}</b></div>}
    <label className="sm mut" htmlFor="ap-note">{L('Not (isteğe bağlı)', 'Note (optional)')}</label>
    <textarea id="ap-note" value={note} rows={3} onChange={(e) => setNote(e.target.value)} placeholder={L('Merhaba, aktif bir menajerim. Klan savaşlarına katılmak istiyorum.', "Hi, I'm an active manager. I'd like to join clan wars.")} style={{ width: '100%', resize: 'vertical' }} aria-describedby="ap-cnt" />
    <div className="row sm" style={{ justifyContent: 'space-between' }}><span className="mut">{L('Not yazmak zorunlu değildir. Yetkililer başvurunu bu notla birlikte görür.', 'A note is optional. Officers see your application with this note.')}</span><b id="ap-cnt" style={{ color: bad ? 'var(--red,#e5484d)' : undefined }}>{len}/300</b></div>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>{CHIP.map(([k, a, b]) => <button key={k} type="button" className={`btn sm ${chips.includes(k) ? '' : 'sec'}`} aria-pressed={chips.includes(k)} onClick={() => setChips(chips.includes(k) ? chips.filter((x) => x !== k) : [...chips, k])}>{L(a, b)}</button>)}</div>
    <small className="mut">{L('Seçimler senin beyanındır; sistem tarafından doğrulanmaz.', 'Selections are your own declarations and are not verified.')}</small>
    <div className="cl3-card" style={{ margin: '8px 0' }}><b className="sm">{L('Klan kuralları', 'Clan rules')}</b><div className="sm mut">{modeLbl(clan.joinMode)}{clan.minLevel ? ` • ${L('min. menajer seviyesi', 'min manager level')} ${clan.minLevel}` : ''} • {L('Üye', 'Members')} {clan.memberCount}/{clan.cap}</div></div>
    <label className="row sm" style={{ gap: 8, alignItems: 'center' }}><input type="checkbox" className="cl3-ck" checked={ok} onChange={(e) => setOk(e.target.checked)} /> {L('Klan kurallarını okudum, onaylıyorum.', 'I have read and accept the clan rules.')}</label>
    {err && <p role="alert" className="sm" style={{ color: 'var(--red,#e5484d)' }}>{err}</p>}
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 8, position: 'sticky', bottom: 0 }}><button className="btn sec" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn" disabled={busy || bad || !ok} onClick={submit}>{busy ? '…' : open ? L('Katıl', 'Join') : L('Başvuruyu Gönder', 'Send application')}</button></div>
  </div></div>;
}

// ------------------------------------------------------------------ TAM SAYFA KLAN DETAYI
type CV = { id?: number; token?: string; code?: string; back?: string };
export function ClanViewScreen() {
  const p: CV = useStore((x) => x.params) || {}; const go = useStore((x) => x.go); const [tab, setTab] = useState<'info' | 'members' | 'ach' | 'rec'>('info'); const [ap, setAp] = useState(false); const [tick, setTick] = useState(0);
  const inv = useApi<any>(p.token || p.code ? `/api/invite/resolve?${p.token ? 'token=' + encodeURIComponent(p.token) : 'code=' + encodeURIComponent(p.code || '')}` : '', []);
  const cid = p.id || inv.d?.clan?.id || 0; const c = useApi<any>(cid ? `/api/clans/${cid}` : '', [tick]); const d = c.d; const invite = inv.d ? { code: p.code, token: p.token, inviterName: inv.d.inviterName } : p.code ? { code: p.code } : null;
  const action = () => { if (!d) return null; const v = d.viewer; if (v.mine) return <button className="btn sm" onClick={() => go('clan')}>{L('Klanıma dön', 'My clan')}</button>; if (v.inClan) return <button className="btn sm" disabled>{L('Zaten bir klandasın', 'Already in a clan')}</button>; if (v.status === 'pending') return <button className="btn sm" disabled>{L('Başvuru bekliyor', 'Application pending')}</button>; if (d.full) return <button className="btn sm" disabled>{L('Dolu', 'Full')}</button>; if (d.joinMode === 'invite' && !invite) return <button className="btn sm" disabled>{L('Kapalı (davetle)', 'Closed (invite only)')}</button>; if (v.retryAfter > Date.now()) return <button className="btn sm" disabled>{L(`Tekrar başvuru: ${fmtT(v.retryAfter)}`, `Re-apply: ${fmtT(v.retryAfter)}`)}</button>; return <button className="btn sm" onClick={() => setAp(true)}>{d.joinMode === 'open' || (d.joinMode === 'invite' && invite) ? L('Katıl', 'Join') : L('Başvur', 'Apply')}</button>; };
  const back = () => useStore.getState().back();
  return <Page title={L('Klan detayı', 'Clan details')} back>
    {!getSess() ? <div className="card sm">{L('Klan detayı için çevrimiçi hesap gerekir.', 'An online account is required.')}</div> : <div className="cl3">
      {(p.token || p.code) && inv.err && <div className="card" role="alert"><b>{L('Davet geçersiz', 'Invalid invite')}</b><p className="sm mut">{L('Bu davet iptal edilmiş, süresi dolmuş ya da klan artık yok. Klanları Keşfet bölümünden arayabilirsin.', 'This invite was revoked, expired or the clan no longer exists. You can browse clans in Discover.')}</p><button className="btn sm" onClick={() => go('clanDiscover')}>{L('Klanları keşfet', 'Discover clans')}</button></div>}
      <Status loading={(c.loading && !d) || (inv.loading && !!(p.token || p.code))} err={cid ? c.err : ''} />
      {d && <>
        <div className="cl3-card" style={{ minWidth: 0 }}><div className="row cl3-head" style={{ gap: 10, flexWrap: 'wrap', minWidth: 0 }}><Crest id={d.crest} size={64} /><div className="sp" style={{ minWidth: 0, flex: '1 1 160px' }}><b className="cl3-nm" style={{ fontSize: 18, color: d.rank <= 3 ? RANK_COL[d.rank - 1] : undefined }}>[{d.tag}] {d.name}</b>
          <div className="sm mut">{L('Genel sıra', 'Rank')} #{d.rank} • {L('Sv', 'Lv')}. {d.level} • {L('Üye', 'Members')} {d.memberCount}/{d.cap} • {modeLbl(d.joinMode)} • {N(d.points)} {L('puan', 'pts')}{d.minLevel ? ` • ${L('min. menajer sv.', 'min mgr lv.')} ${d.minLevel}` : ''}</div></div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>{action()}<ReportBtn kind="clan" target={d.id} label={L('⚑', '⚑')} /></div></div>
          {inv.d?.inviterName && <div className="sm" style={{ marginTop: 6 }}>{L('Davet eden', 'Invited by')}: <b>{inv.d.inviterName}</b></div>}</div>
        <div className="cl3-tabs sm">{([['info', 'Genel Bakış', 'Overview'], ['members', 'Üyeler', 'Members'], ['ach', 'Başarılar', 'Achievements'], ['rec', 'Kayıtlar', 'Records']] as const).map(([k, a, b]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{L(a, b)}</button>)}</div>
        {tab === 'info' && <div className="cl3-split"><div className="cl3-card"><b className="sm gold">{L('AÇIKLAMA', 'DESCRIPTION')}</b><p className="sm" style={{ overflowWrap: 'anywhere' }}>{d.desc || L('Henüz açıklama eklenmemiş.', 'No description yet.')}</p></div>
          <div className="cl3-card"><b className="sm gold">{L('KATILIM KURALLARI', 'JOIN RULES')}</b><p className="sm">{modeLbl(d.joinMode)}{d.minLevel ? ` • ${L('En az menajer seviyesi', 'Min manager level')}: ${d.minLevel}` : ` • ${L('Seviye şartı yok', 'No level requirement')}`}{d.full ? ` • ${L('Klan dolu', 'Clan full')}` : ''}</p></div></div>}
        {tab === 'members' && <div className="cl3-list">{d.members.slice().sort((a: any, b: any) => (a.role === 'leader' ? -1 : 0) - (b.role === 'leader' ? -1 : 0) || b.lastActive - a.lastActive).map((m: any) => <div className="cl3-row" key={m.userId}><span className={m.online ? 'dot on' : 'dot'} aria-hidden /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm">{m.name} <small className="mut">[{d.tag}]</small></b><small className="mut">{roleLbl(m.role)} • {L('Sv', 'Lv')}. {m.level} • {m.online ? L('çevrimiçi', 'online') : ago(m.lastActive)}</small></div></div>)}</div>}
        {tab === 'ach' && <div className="cl3-card">{d.trophies > 0 ? <p>🏆 {d.trophies} {L('kupa', 'trophies')}</p> : <p className="sm mut">{L('Henüz kupa yok.', 'No trophies yet.')}</p>}</div>}
        {tab === 'rec' && <div className="cl3-card"><div className="cl3-grid3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))' }}>{[[L('Galibiyet', 'Wins'), d.stats?.wins], [L('Beraberlik', 'Draws'), d.stats?.draws], [L('Mağlubiyet', 'Losses'), d.stats?.losses], [L('Seri', 'Streak'), d.stats?.streak]].map(([a, v]) => <div key={String(a)}><small className="mut">{a}</small><br /><b>{v ?? 0}</b></div>)}</div></div>}
      </>}
      {c.err && cid > 0 && <button className="btn sec sm" onClick={() => c.reload()}>{L('Tekrar dene', 'Retry')}</button>}
      <button className="btn sec sm" onClick={back}>{L('Geri', 'Back')}</button>
    </div>}
    {ap && d && <ApplyModal clan={d} invite={invite} onClose={() => setAp(false)} onDone={(r) => { setAp(false); setTick((x) => x + 1); if (r.status === 'joined') go('clan'); }} />}
  </Page>;
}

// ------------------------------------------------------------------ BAŞVURULARIM
export function MyApps({ onGo }: { onGo: (id: number) => void }) {
  const notify = useStore((x) => x.notify); const m = useApi<any[]>('/api/clan/applications/mine', []); const [busy, setBusy] = useState(0);
  const wd = async (id: number) => { setBusy(id); const r = await api<any>('POST', '/api/clan/applications/withdraw', { clanId: id }); setBusy(0); notify(r.ok ? L('Başvuru geri çekildi', 'Withdrawn') : eMsg(r.data?.error)); m.reload(); };
  return <div className="cl3-list"><Status loading={m.loading && !m.d} err={m.err} />{m.d?.length === 0 && <p className="sm mut">{L('Henüz başvurun yok.', 'No applications yet.')}</p>}
    {m.d?.map((a) => <div className="cl3-row" key={`${a.clanId}-${a.at}`} style={{ alignItems: 'flex-start' }}><Crest id={a.crest} size={40} /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm">[{a.tag}] {a.name}</b><small className="mut" style={{ display: 'block' }}>{fmtT(a.at)} • {a.source?.type === 'personal' ? `${L('Davet', 'Invite')}: ${a.source.inviterName}` : a.source?.type === 'general' ? L('Davet kodu', 'Invite code') : L('Klan araması', 'Clan search')}</small>
      {a.note && <small style={{ display: 'block', overflowWrap: 'anywhere' }}>“{a.note}”</small>}{a.reason && <small className="mut" style={{ display: 'block' }}>{L('Yetkili yanıtı', 'Response')}: {a.reason}</small>}{a.status === 'rejected' && a.retryAfter > Date.now() && <small className="mut" style={{ display: 'block' }}>{L('Tekrar başvuru', 'Re-apply')}: {fmtT(a.retryAfter)}</small>}{a.status === 'pending' && a.expiresAt && <small className="mut" style={{ display: 'block' }}>{L('Son geçerlilik', 'Expires')}: {fmtT(a.expiresAt)}</small>}</div>
      <Tag c={a.status === 'accepted' ? 'g' : a.status === 'pending' ? 'y' : undefined}>{stLbl(a.status)}</Tag>{a.exists !== false && <button className="btn sec sm" onClick={() => onGo(a.clanId)}>{L('İncele', 'View')}</button>}{a.status === 'pending' && <button className="btn sec sm" disabled={busy === a.clanId} onClick={() => wd(a.clanId)}>{L('Geri çek', 'Withdraw')}</button>}</div>)}</div>;
}

// ------------------------------------------------------------------ DAVET
async function copy(text: string, notify: (m: string) => void) { try { await navigator.clipboard.writeText(text); notify(L('Kopyalandı', 'Copied')); } catch { notify(L('Kopyalanamadı', 'Copy failed')); } }
async function share(title: string, url: string, notify: (m: string) => void) { try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch (e: any) { if (e?.name === 'AbortError') return; } void copy(url, notify); }
export function InviteCard({ onMore }: { onMore?: () => void }) {
  const go = useStore((x) => x.go); const notify = useStore((x) => x.notify); const m = useApi<any>('/api/clan/invite/mine', []); const d = m.d;
  if (!d || !d.canInvite) return null;
  return <div className="cl3-card"><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><b className="gold sm">{L('DAVET ET', 'INVITE')}</b><span className="sp" /><button className="btn sec sm" onClick={() => (onMore ? onMore() : go('clanInvites'))}>{L('Detay', 'Details')}</button></div>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>{d.general && <><small className="mut">{L('Klan kodu', 'Clan code')}</small><code>{d.general.code}</code><button className="btn sec sm" onClick={() => copy(d.general.code, notify)}>{L('Kopyala', 'Copy')}</button></>}<button className="btn sm" onClick={() => share(L('Klan daveti', 'Clan invite'), d.personal.url, notify)}>{L('Bağlantını paylaş', 'Share my link')}</button></div></div>;
}
const Tile = ({ ic, label, v, tone }: { ic: string; label: string; v: React.ReactNode; tone?: string }) => <div className="ci-tile"><span className="ci-ic" style={tone ? { color: tone } : undefined}>{ic}</span><small className="mut">{label}</small><b>{v}</b></div>;
const ClanCard = ({ clan, extra }: { clan: any; extra?: React.ReactNode }) => <div className="ci-card ci-clan"><Crest id={clan.crest} size={84} /><b className="ci-name">[{clan.tag}] {clan.name}</b><small className="mut">{L('Seviye', 'Level')} {clan.centerLevel ?? clan.level ?? 1} • {L('Üye', 'Members')} {clan.memberCount ?? Object.keys(clan.members || {}).length}/{clan.cap ?? 20}</small><div className="ci-desc"><b className="sm gold">{L('Klan Açıklaması', 'Description')}</b><p className="sm">{clan.desc || L('Henüz açıklama eklenmemiş.', 'No description yet.')}</p></div>{extra}</div>;
export function InvitesPanel({ clan }: { clan?: any }) {
  const notify = useStore((x) => x.notify); const m = useApi<any>('/api/clan/invite/mine', []); const [q, setQ] = useState(''); const [dq, setDq] = useState(''); useEffect(() => { const i = setTimeout(() => setDq(q), 300); return () => clearTimeout(i); }, [q]);
  const h = useApi<any>(`/api/clan/invite/history?q=${encodeURIComponent(dq)}`, []); const d = m.d; const [busy, setBusy] = useState(false); const [mode, setMode] = useState<'mine' | 'all'>('mine');
  const act = async (path: string, body?: any) => { setBusy(true); const r = await api<any>('POST', path, body); setBusy(false); notify(r.ok ? L('Tamam', 'Done') : eMsg(r.data?.error)); m.reload(); h.reload(); };
  const st = d?.stats;
  return <div className="ci-grid"><Status loading={m.loading && !d} err={m.err} />
    {clan && <ClanCard clan={clan} />}
    <div className="ci-col">
      {d && !d.canInvite && <p className="sm mut">{L('Davet yetkin yok.', 'You cannot invite.')}</p>}
      {d?.canInvite && <div className="ci-card"><h4>🔗 {L('Klan Davet Sistemi', 'Clan Invite System')}</h4>
        <div className="ci-two">
          {d.general && <div className="ci-box"><small className="mut">{L('Klan Davet Kodu', 'Clan invite code')}</small><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><code className="ci-code">{d.general.code}</code><button className="btn sec sm" onClick={() => copy(d.general.code, notify)}>{L('Kopyala', 'Copy')}</button>{d.canRotateGeneral && <button className="btn sec sm" disabled={busy} onClick={() => act('/api/clan/invite/rotate', { kind: 'general' })}>{L('Yenile', 'Renew')}</button>}</div><small className="mut">{L('Genel kodla gelen başvurularda davet eden üye belirtilmez.', 'No inviter is recorded for the general code.')}</small></div>}
          {d.personal && <div className="ci-box"><small className="mut">{L('Kişisel Davet Bağlantın', 'Your personal link')}</small><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><span className="ci-url">{d.personal.url.replace('https://', '')}</span><button className="btn sec sm" onClick={() => copy(d.personal.url, notify)}>⧉</button><button className="btn sm" onClick={() => share(L('Klan daveti', 'Clan invite'), d.personal.url, notify)}>{L('Paylaş', 'Share')}</button></div><div className="row" style={{ gap: 6 }}><small className="mut sp">{L('Bu bağlantıyla gelen oyuncuların davet kaydı tutulur.', 'Players arriving via this link are recorded.')}</small><button className="lnk" disabled={busy} onClick={() => act('/api/clan/invite/rotate', { kind: 'personal' })}>{L('Yenile', 'Renew')}</button><button className="lnk" disabled={busy} onClick={() => act('/api/clan/invite/revoke')}>{L('İptal et', 'Revoke')}</button></div></div>}
        </div></div>}
      {st && <div className="ci-card"><h4>📊 {L('Davet İstatistiklerim', 'My invite stats')}</h4><div className="ci-tiles"><Tile ic="👥" label={L('Doğrulanmış başvuru', 'Applications')} v={st.applied} /><Tile ic="✅" label={L('Katılan', 'Joined')} v={st.joined} tone="#38d27a" /><Tile ic="🛡️" label={L('Hâlâ üye', 'Still members')} v={st.stillMember} tone="#f3cf6a" /><Tile ic="⏳" label={L('Bekleyen', 'Pending')} v={st.pending} /></div></div>}
      <div className="ci-card"><div className="row" style={{ gap: 8 }}><h4 style={{ margin: 0 }}>🧾 {L('Davet Geçmişi', 'Invite history')}</h4><span className="sp" /><input className="cl3-search" style={{ maxWidth: 200, margin: 0 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Üye veya aday ara', 'Search')} /></div>
        <Status loading={h.loading && !h.d} err={h.err} />{h.d && h.d.events.length === 0 && <p className="sm mut">{L('Henüz davet kaydı yok.', 'No invite records yet.')}</p>}
        {h.d?.members?.length > 1 && <div className="cl3-tabs sm"><button className={mode === 'mine' ? 'on' : ''} onClick={() => setMode('mine')}>{L('Kayıtlar', 'Records')}</button><button className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')}>{L('Üyeye göre', 'By member')}</button></div>}
        {mode === 'all' && h.d?.members?.map((r: any) => <div className="ci-row" key={r.inviterId}><b className="sp">{r.name}</b><small className="mut">{L('Davet', 'Apps')} {r.applied} • {L('Katılan', 'Joined')} {r.joined} • {L('Üye', 'Still')} {r.stillMember} • {L('Bekleyen', 'Pending')} {r.pending}</small></div>)}
        {mode === 'mine' && h.d?.events?.map((e: any) => <div className="ci-row" key={e.id}><small className="sp" style={{ minWidth: 0 }}><b>{e.applicantName}</b> ← {e.inviterName}</small><small className="mut">{fmtT(e.appliedAt)}</small><span className={`ci-pill ${e.joinedAt ? 'ok' : ''}`}>{e.joinedAt ? L('Katıldı', 'Joined') : L('Bekliyor', 'Pending')}</span></div>)}</div>
    </div></div>;
}
export function InvitesScreen() { const c = useApi<any>('/api/clan/me', []); return <Page title={L('Davet', 'Invite')} back><div className="cl3"><InvitesPanel clan={c.d?.clan} /></div></Page>; }

// ------------------------------------------------------------------ YÖNETİCİ BAŞVURU EKRANI
export function AppsPanel({ onChange }: { onChange?: () => void }) {
  const notify = useStore((x) => x.notify); const [st, setSt] = useState('pending'); const l = useApi<any>(`/api/clan/applications?status=${st}`, []); const [sel, setSel] = useState<number | null>(null); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState<boolean | null>(null);
  const items: any[] = l.d?.items || []; const cur = items.find((x) => x.uid === sel) || items[0];
  const decide = async (accept: boolean) => { if (!cur || busy) return; setBusy(true); const r = await api<any>('POST', '/api/clan/applications/decide', { userId: cur.uid, accept, reason: accept ? undefined : reason.trim() || undefined }); setBusy(false); setConfirm(null); setReason(''); if (!r.ok) notify(eMsg(r.data?.error)); else notify(accept ? L('Başvuru kabul edildi', 'Accepted') : L('Başvuru reddedildi', 'Rejected')); setSel(null); l.reload(); onChange?.(); };
  const cnt = l.d?.counts || {};
  return <div className="ci-apps"><div className="ci-card ci-list"><div className="row" style={{ gap: 6 }}><h4 style={{ margin: 0 }}>{L('Klan Başvuruları', 'Applications')} ({cnt.pending || 0})</h4></div>
      <div className="cl3-tabs sm">{(['pending', 'accepted', 'rejected', 'withdrawn', 'expired'] as const).map((k) => <button key={k} className={st === k ? 'on' : ''} onClick={() => { setSt(k); setSel(null); setConfirm(null); }}>{stLbl(k)}{cnt[k] ? ` ${cnt[k]}` : ''}</button>)}</div>
      <Status loading={l.loading && !l.d} err={l.err} />{l.d && items.length === 0 && <p className="sm mut">{L('Bu durumda başvuru yok.', 'No applications.')}</p>}
      {items.map((a) => <button key={a.id} className={`ci-app ${cur?.uid === a.uid ? 'on' : ''}`} onClick={() => { setSel(a.uid); setConfirm(null); }}><span className={a.online ? 'dot on' : 'dot'} aria-hidden /><span className="sp" style={{ minWidth: 0, textAlign: 'start' }}><b className="cl3-nm">{a.name}</b><small className="mut" style={{ display: 'block' }}>{L('Sv', 'Lv')}. {a.level}</small></span><small className="mut">{ago(a.createdAt)}</small></button>)}</div>
    {cur ? <div className="ci-card ci-detail"><div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><div className="ci-av">{cur.name.slice(0, 1).toUpperCase()}</div><div className="sp" style={{ minWidth: 0 }}><b style={{ fontSize: 18 }} className="cl3-nm">{cur.name}</b><div className="sm mut">{L('Menajer Seviyesi', 'Manager level')}: <b style={{ color: 'var(--gold,#f3cf6a)' }}>{cur.level}</b>{cur.team ? ` • ${cur.team}` : ''}</div></div><Tag c={cur.status === 'accepted' ? 'g' : cur.status === 'pending' ? 'y' : undefined}>{stLbl(cur.status)}</Tag></div>
      <div className="ci-tiles"><Tile ic="🕒" label={L('Son görülme', 'Last seen')} v={cur.online ? L('Çevrimiçi', 'Online') : ago(cur.lastActive)} tone={cur.online ? '#38d27a' : undefined} /><Tile ic="📅" label={L('Başvuru', 'Applied')} v={fmtT(cur.createdAt)} /><Tile ic="⏳" label={L('Son geçerlilik', 'Expires')} v={cur.status === 'pending' ? fmtT(cur.expiresAt) : '—'} /></div>
      <div className="ci-chip">👥 {L('Davet eden', 'Invited by')}: <b>{cur.source.type === 'personal' ? cur.source.inviterName : cur.source.type === 'general' ? L('Davet eden üye belirtilmedi', 'No inviter (general code)') : L('Klan araması', 'Clan search')}</b></div>
      <div className="ci-note"><b className="sm gold">{L('Başvuru Notu', 'Note')}</b><p className="sm" style={{ margin: '2px 0 0', overflowWrap: 'anywhere' }}>{cur.note ? `“${cur.note}”` : L('Not eklenmemiş', 'No note')}</p></div>
      {cur.chips?.length > 0 && <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>{cur.chips.map((k: string) => <span key={k} className="ci-pill">{L(...(CHIP.find((c) => c[0] === k)?.slice(1) as [string, string] || [k, k]))}</span>)}</div>}
      {cur.reason && <p className="sm mut">{L('Yanıt', 'Response')}: {cur.reason}{cur.decidedByName ? ` — ${cur.decidedByName}` : ''}</p>}
      {cur.status === 'pending' && (confirm === null ? <><textarea rows={2} maxLength={150} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L('Ret nedeni (isteğe bağlı, aday görür)', 'Rejection reason (optional)')} style={{ width: '100%' }} /><div className="ci-actions"><button className="ci-no" disabled={busy} onClick={() => setConfirm(false)}>✕ {L('Reddet', 'Reject')}</button><button className="ci-yes" disabled={busy || l.d.full} onClick={() => setConfirm(true)}>✓ {L('Kabul Et', 'Accept')}</button></div>{l.d.full && <small className="mut">{L('Klan dolu', 'Clan full')}</small>}</>
        : <div className="ci-actions" style={{ flexWrap: 'wrap' }}><b className="sm sp">{confirm ? L(`${cur.name} kabul edilsin mi?`, `Accept ${cur.name}?`) : L(`${cur.name} reddedilsin mi?`, `Reject ${cur.name}?`)}</b><button className="btn sec" onClick={() => setConfirm(null)}>{L('Vazgeç', 'Cancel')}</button><button className={confirm ? 'ci-yes' : 'ci-no'} disabled={busy} onClick={() => decide(confirm)}>{L('Onayla', 'Confirm')}</button></div>)}
    </div> : <div className="ci-card"><p className="sm mut">{L('Başvuru seçilmedi.', 'Nothing selected.')}</p></div>}</div>;
}
export function AppsScreen() { return <Page title={L('Klan başvuruları', 'Clan applications')} back><div className="cl3"><AppsPanel /></div></Page>; }
export { validCode, validToken };
