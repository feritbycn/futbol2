// V4.3.180 — Topluluk Oylaması istemcisi. Uygunluk, süre, oy hakkı ve sonuçlar sunucudan gelir; istemci yalnız gösterir.
import React, { useCallback, useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';

const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
export const VOTE_LOGO = './assets/branding/vote-logo.webp';
const ERR: Record<string, string> = { closed: 'Topluluk oylaması şu an kapalı.', daily_limit: 'Bugünlük öneri hakkın doldu.', duplicate: 'Bu önerini zaten gönderdin.', 'invalid:title': 'Başlık en az 4 karakter olmalı.', 'invalid:desc': 'Açıklama en az 10 karakter olmalı.', already_voted: 'Bu oylamada zaten oy kullandın.', level_low: 'Oy kullanmak için seviyen yetersiz.', ended: 'Oylama süresi doldu.', not_active: 'Bu oylama aktif değil.' };
export const fmtLeft = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)); const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d > 0 ? L(`${d} gün ${h} sa`, `${d}d ${h}h`) : h > 0 ? L(`${h} sa ${m % 60} dk`, `${h}h ${m % 60}m`) : L(`${m} dk`, `${m}m`); };

let cache: { at: number; data: any } | null = null; const subs = new Set<() => void>();
export async function loadCv(force = false) { if (!getSess()) return null; if (!force && cache && Date.now() - cache.at < 30_000) return cache.data; const r = await api<any>('GET', '/api/cvote/me'); if (r.ok) { cache = { at: Date.now(), data: r.data }; subs.forEach((f) => f()); } return cache?.data ?? null; }
export function useCv() { const [, t] = useState(0); useEffect(() => { const f = () => t((x) => x + 1); subs.add(f); void loadCv(); const i = setInterval(() => { if (!document.hidden) void loadCv(true); }, 60_000); return () => { subs.delete(f); clearInterval(i); }; }, []); return cache?.data as any; }
/** Oy kullanmamış uygun oyuncu için bildirim noktası (ana sayfa kartı + sekme). */
export const cvDot = (d: any) => !!(d?.active && d.active.canVote);

/** Ana sayfa kartı: aktif oylama yoksa (veya özellik kapalıysa) hiçbir şey çizilmez. */
export function CommunityVoteHome() {
  const d = useCv(); const go = useStore((s) => s.go); const a = d?.enabled ? d.active : null; if (!a) return null;
  return <div className="ann-card cv-home" role="link" tabIndex={0} onClick={() => go('communityVote')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go('communityVote'); } }}>
    <img className="cv-logo" src={VOTE_LOGO} alt="" width={56} height={56} /><span className="ann-sep" aria-hidden="true" />
    <span className="ann-tx"><b>{L('Topluluk Oylaması Başladı!', 'Community Vote Started!')}</b><small>{L('Oyunun geleceğine sen karar ver!', 'Decide the future of the game!')}</small><small className="cv-meta">{a.optionsCount} {L('öneri', 'ideas')} • {fmtLeft(a.left)} {L('kaldı', 'left')}</small></span>
    <button className="ann-btn" onClick={(e) => { e.stopPropagation(); go('communityVote'); }}>{a.voted ? L('Sonuçları Gör', 'See Results') : L('Oy Kullan', 'Vote')} {cvDot(d) && <i className="cv-dot" aria-label={L('Oy kullanmadın', 'Not voted')} />}<span aria-hidden="true">›</span></button></div>;
}

function Bar({ pct }: { pct: number }) { return <div className="cv-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>; }
const STC: Record<string, string> = { reviewing: '#e6c35c', approved: '#4cc38a', voting: '#5aa9ff', won: '#ffd34e', developing: '#ff9f43', shipped: '#4cc38a', rejected: '#e0584f', merged: '#9aa7bd' };

export function VoteTab() {
  const d = useCv(); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  if (!getSess()) return <div className="card sm mut">{L('Oylama için çevrimiçi hesap gerekir.', 'An online account is required.')}</div>;
  if (!d) return <div className="card sm mut">…</div>;
  if (!d.enabled) return <div className="card sm mut">{L('Topluluk oylaması şu an kapalı.', 'Community voting is closed.')}</div>;
  const a = d.active; if (!a) return <div className="card sm mut">{L('Şu an aktif bir oylama yok. Önerilerini gönder; yönetim onaylayınca oylamaya sunulabilir.', 'No active vote right now.')}</div>;
  const vote = async (id: string) => { setBusy(id); setMsg(''); const r = await api<any>('POST', '/api/cvote/vote', { pollId: a.id, optionId: id }); setBusy(''); if (!r.ok) setMsg(ERR[(r.data as any)?.error] || L('Oy verilemedi.', 'Could not vote.')); await loadCv(true); };
  const lockAll = !a.canVote || !!busy;
  return <div className="cv-wrap">
    <div className="card cv-head"><img className="cv-logo" src={VOTE_LOGO} alt="" width={44} height={44} /><div className="cv-ht"><b>{a.title}</b><div className="sm mut">{a.desc}</div></div>
      <div className="cv-chips"><span className="cv-chip gold">{fmtLeft(a.left)} {L('kaldı', 'left')}</span><span className="cv-chip">{a.total} {L('oy', 'votes')}</span><span className="cv-chip">{L('Min. Lv.', 'Min Lv.')} {a.minLevel}</span></div></div>
    {!a.eligible && <div className="card sm" style={{ borderColor: '#ffb84d' }}>{L(`Oy kullanmak için en az ${a.minLevel}. seviye olmalısın (seviyen: ${d.level}).`, `Level ${a.minLevel} required (yours: ${d.level}).`)}</div>}
    {msg && <div className="card sm" style={{ color: '#ff9b9b' }}>{msg}</div>}
    <div className="cv-grid">{a.options.map((o: any) => { const mine = a.voted === o.id; return <div key={o.id} className={`card cv-opt${mine ? ' mine' : ''}`}>
      <b className="cv-ot">{o.title}</b><div className="sm gold cv-by">{L('Öneren', 'By')}: {o.by || L('Yönetim', 'Admin')}</div><div className="sm mut cv-od">{o.desc}</div>
      <div className="row sm cv-st"><span className="sp">{o.votes} {L('oy', 'votes')}</span><b className="gold">%{o.pct}</b></div><Bar pct={o.pct} />
      {mine ? <button className="btn cv-btn cv-done" disabled>{L('Oy Verildi', 'Voted')}</button> : <button className="btn cv-btn" disabled={lockAll} onClick={() => void vote(o.id)}>{busy === o.id ? '…' : L('Oy Ver', 'Vote')}</button>}</div>; })}</div>
    {!a.voted && <div className="sm mut">{L('Her oylamada tek oy hakkın var; oy değiştirilemez.', 'One vote per poll; it cannot be changed.')}</div>}
  </div>;
}

/** Öneri kartı: eşit genişlik; durum rengi mevcut sunucu durumundan (STC). */
function IdeaCard({ x }: { x: any }) { return <div className="card cv-idea"><div className="cv-it"><b>{x.title}</b><span className="cv-st2" style={{ ['--sc' as any]: STC[x.state] || '#9aa7bd' }}>{x.stateTr}</span></div>{x.desc && <div className="sm mut cv-ids">{x.desc}</div>}</div>; }
export function IdeasTab() {
  const [data, setData] = useState<any>(null); const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const load = useCallback(async () => { if (!getSess()) { setData({ items: [], mine: [], enabled: false }); return; } const r = await api<any>('GET', '/api/cvote/suggestions'); setData(r.ok ? r.data : { items: [], mine: [], enabled: false }); }, []);
  useEffect(() => { void load(); }, [load]);
  const send = async () => { setBusy(true); setMsg(''); const r = await api<any>('POST', '/api/cvote/suggest', { title, desc }); setBusy(false); if (r.ok) { setTitle(''); setDesc(''); setMsg(L('Önerin alındı. Yönetim onayından sonra herkese görünür.', 'Idea received.')); void load(); } else setMsg(ERR[(r.data as any)?.error] || L('Gönderilemedi.', 'Failed.')); };
  if (!data) return <div className="card sm mut">…</div>;
  return <>
    {data.enabled && <div className="card cv-form span2"><b>{L('Yeni öneri gönder', 'Send an idea')}</b>
      <input className="mda-in" value={title} maxLength={80} placeholder={L('Öneri başlığı', 'Title')} onChange={(e) => setTitle(e.target.value)} />
      <input className="mda-in" value={desc} maxLength={600} placeholder={L('Kısaca açıkla', 'Describe briefly')} onChange={(e) => setDesc(e.target.value)} />
      <button className="btn full" style={{ minHeight: 44 }} disabled={busy || title.trim().length < 4 || desc.trim().length < 10} onClick={() => void send()}>{busy ? '…' : L('Öneriyi Gönder', 'Send')}</button>{msg && <div className="sm gold">{msg}</div>}</div>}
    {data.mine?.length > 0 && <><b className="sm gold cv-sec">{L('Önerilerim', 'My ideas')}</b><div className="cv-ideas">{data.mine.map((x: any) => <IdeaCard key={x.id} x={x} />)}</div></>}
    <b className="sm gold cv-sec">{L('Topluluk önerileri', 'Community ideas')}</b>
    {data.items.length === 0 ? <div className="card sm mut">{L('Henüz onaylanmış öneri yok.', 'No approved ideas yet.')}</div> : <div className="cv-ideas">{data.items.map((x: any) => <IdeaCard key={x.id} x={x} />)}</div>}</>;
}
