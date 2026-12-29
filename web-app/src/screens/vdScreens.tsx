import { adPaused, adLbl, adFree } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import { useEffect, useState } from 'react';
import { askConfirm } from '../ui/confirmBox';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as WM from '../game/worldmkt';
import * as V from '../game/vdClient';
import { Page } from './main';
import { PlayerCard } from '../ui/card';
import { adMode, freeUse } from '../game/ads';
import * as TW from '../game/transferWindow';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const errT = (e?: string) => (e && V.ERR[e] ? L(...V.ERR[e]) : L('İşlem yapılamadı.', 'Failed.'));
const left = (t?: number) => { if (!t) return ''; const m = Math.max(0, Math.ceil((t - Date.now()) / 60000)); return L(`${m} dk`, `${m} min`); };
/** Takip Listesi: teklif/sözlü anlaşma/takip tek kaynak (sunucu). Satıra basınca DOĞRUDAN o futbolcunun anlaşma ekranı. */
export function VdWatch() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const [f, setF] = useState('all'); const [rows, setRows] = useState<any[]>([]); const [unread, setUnread] = useState(0); const [msg, setMsg] = useState(''); const [evs, setEvs] = useState<V.VdEvent[]>([]);
  const load = async () => { const r = await V.list(f); if (!r.ok) { setMsg(errT('offline')); return; } setMsg(''); setRows(r.data.rows); setUnread(r.data.unread); const e = await V.events(); if (e.ok) setEvs(e.data.events.slice(0, 5)); };
  useEffect(() => { void load(); const i = setInterval(() => { void load(); }, 15000); return () => clearInterval(i); /* eslint-disable-next-line */ }, [f]);
  return <Page title={L('Takip Listesi', 'Watchlist')} back>
    <div className="tdf-pills" style={{ flexWrap: 'wrap' }}>{V.FILTERS.map(([k, tr, en]) => <button key={k} className={`tdf-pill${f === k ? ' on' : ''}`} onClick={() => setF(k)}>{L(tr, en)}</button>)}</div>
    {msg && <div className="card sm" style={{ color: '#ffd166' }}>{msg}</div>}
    {unread > 0 && <div className="card sm"><b>{L('Okunmamış bildirim', 'Unread')}: {unread}</b>{evs.filter((e) => !e.read).map((e) => <div key={e.id} className="sm" style={{ marginTop: 4, cursor: 'pointer' }} onClick={() => go('vdDeal', { id: e.dealId, p: e.playerId, e: e.id })}>• {e.text}</div>)}</div>}
    {rows.length === 0 && !msg && <div className="card sm mut">{L('Henüz takip ettiğin futbolcu ya da sözlü anlaşman yok. Gözlemci, pazar veya futbolcu detayından ekleyebilirsin.', 'Nothing here yet.')}</div>}
    {rows.map((r) => { const d: V.VdDeal | undefined = r.deal; const p = WM.playerOf(s, r.playerId); const st = V.STATE_TXT[r.status] || V.STATE_TXT.watch; return <div key={(d?.id || 'w') + r.playerId} className="trow" style={{ cursor: 'pointer', borderLeft: `3px solid ${st[2]}` }} onClick={() => (d ? go('vdDeal', { id: d.id, p: r.playerId }) : undefined)}>
      {p ? <PlayerCard p={p} variant="mini" /> : <div style={{ width: 56 }} />}<div className="mid"><div className="nm"><span>{p?.name || d?.playerName || r.playerId}</span></div>
        {p && <div className="meta">{p.position} · GEN {p.ovr}/{p.potential} · {WM.clubName(s, WM.ownerOf(s, p.id) ?? null)} · {fmt(Math.round(p.marketValue))} Altın</div>}
        <div className="sm" style={{ color: st[2] }}><b>{L(st[0], st[1])}</b></div>
        {d && <div className="sm">{L('Teklifim', 'My offer')}: {fmt(d.offer.fee)} Altın · {L('maaş', 'wage')} {fmt(d.offer.salary)} Altın/{L('hf', 'wk')} · {L('Risk', 'Risk')} %{d.risk} · {L('Bağlılık', 'Stay')} %{V.stayProb(d.risk)} · {L('Reklam hakkı', 'Ad rights')} {d.adRights}{d.evalEndsAt ? ` · ${L('değerlendirmeye', 'eval in')} ${left(d.evalEndsAt)}` : ''}</div>}</div>
      <div className="rt">{!d && <button className="btn sm sec" onClick={(e) => { e.stopPropagation(); void V.watch(r.playerId, false).then(load); }}>{L('Takibi bırak', 'Unwatch')}</button>}</div></div>; })}
  </Page>;
}
/** Anlaşma ekranı: kart, güç, mevcut teklif, rakip durumu, GERÇEK risk, reklam hakkı, değerlendirme süresi, işlemler. */
export function VdDeal() {
  const s = useStore((x) => x.save as G.Save), params = useStore((x) => x.params) as { id?: string; deal?: string; p?: string; e?: string } | null; const notify = useStore((x) => x.notify);
  const [d, setD] = useState<V.VdDeal | null>(null); const [win, setWin] = useState<V.VdWin | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [fee, setFee] = useState(''); const [sal, setSal] = useState(''); const [yrs, setYrs] = useState('3'); const [gone, setGone] = useState('');
  const id = params?.id || params?.deal || ''; // bildirim merkezi kaydı 'deal', anlık bildirim 'id' gönderir
  const load = async () => { if (!id) return; const r = await V.deal(id); if (!r.ok) { setGone(r.status === 404 ? L('Bu anlaşma artık erişilebilir değil (kapanmış veya sana ait değil).', 'Deal not available.') : errT('offline')); return; } setGone(''); setD(r.data.deal); setWin(r.data.window); if (!fee) { setFee(String(r.data.deal.offer.fee)); setSal(String(r.data.deal.offer.salary)); setYrs(String(r.data.deal.offer.seasons)); } if (params?.e) void V.readEvent(params.e); };
  useEffect(() => { void load(); const i = setInterval(() => { void load(); }, 10000); return () => clearInterval(i); /* eslint-disable-next-line */ }, [id]);
  const pid = d?.playerId || params?.p || ''; const p = pid ? WM.playerOf(s, pid) : undefined; const live = d && !['chosen_other', 'completed', 'cancelled', 'expired'].includes(d.state);
  const upd = async () => { setBusy(true); const r = await V.updateOffer(id, { fee: Number(fee) || 0, salary: Number(sal) || 0, seasons: Math.min(6, Math.max(1, Number(yrs) || 1)), signing: d?.offer.signing || 0 }); setBusy(false); setMsg(r.ok ? L('Teklif güncellendi (risk değişmedi).', 'Offer updated.') : errT((r.data as any)?.error)); void load(); };
  const out = async () => { if (!(await askConfirm(L('Görüşmeden çekilmek istiyor musun?', 'Withdraw?')))) return; const r = await V.withdraw(id); setMsg(r.ok ? L('Görüşmeden çekildin.', 'Withdrawn.') : errT((r.data as any)?.error)); void load(); };
  const ad = async () => { if (!d) return; if (adFree('vd')) { setBusy(true); try { const f = await freeUse('vd', { pid: id }); if (!f.ok) { setMsg(f.err === 'limit' ? L('Bugünkü hakkın doldu.', 'Daily limit reached.') : (V.ERR[f.err] || [L('İşlem yapılamadı.', 'Could not complete.')])[0]); return; } const x = await V.deal(id); if (x.ok) setD(x.data.deal); notify(L('Risk düştü', 'Risk reduced')); } finally { setBusy(false); } return; } if (adMode('vd') !== 'native') { setMsg(L('Ödüllü reklam bu ortamda desteklenmiyor; ödül verilmez (yalnız Android uygulamasında doğrulanmış reklamla).', 'Rewarded ads need the Android app; no reward here.')); return; } setBusy(true); const st = await V.adStart(id); if (!st.ok) { setBusy(false); setMsg(errT((st.data as any)?.error)); return; }
    try { const { api, getSess } = await import('../game/online'); void api; const sess: any = getSess(); const plug: any = (window as any).Capacitor?.Plugins?.AdMob; if (!plug) throw new Error('no_plugin'); await plug.prepareRewardVideoAd({ ssv: { userId: String(sess?.id ?? sess?.user?.id ?? ''), customData: st.data.nonce } }); await plug.showRewardVideoAd(); } catch { setBusy(false); setMsg(L('Reklam gösterilemedi; hak harcanmadı.', 'Ad not shown; no right used.')); return; }
    const until = Date.now() + 30000; const r0 = d.risk; while (Date.now() < until) { await new Promise((r) => setTimeout(r, 1500)); const x = await V.deal(id); if (x.ok && x.data.deal.risk < r0) { setD(x.data.deal); setMsg(L(`Reklam doğrulandı: risk %${r0} → %${x.data.deal.risk}`, 'Verified.')); notify(L('Risk düştü', 'Risk down')); setBusy(false); return; } } setBusy(false); setMsg(L('Doğrulama bekleniyor; tamamlanırsa risk otomatik düşer.', 'Verification pending.')); };
  const fin = async () => { if (!d || !win?.open) return; setBusy(true); const st = await V.deal(id); if (!st.ok || st.data.deal.state !== 'ready') { setBusy(false); setMsg(errT('closed')); return; }
    const mine = s.players.some((x) => x.id === d.playerId); let ok = mine; if (!mine) { const own = WM.ownerOf(s, d.playerId); const r = useStore.getState().mutate((x: G.Save) => { if (!TW.status(x).open) return { ok: false, err: 'transfer.windowClosed' }; return WM.signFrom(x, d.playerId, d.offer.fee, own === null ? 'free' : 'buy'); }) as { ok: boolean; err?: string }; ok = !!r?.ok; if (!ok) { setBusy(false); setMsg(r?.err === 'transfer.noMoney' ? L('Yetersiz bakiye: kesinleştirilemedi, ücret alınmadı.', 'Insufficient balance.') : r?.err === 'transfer.squadFull' ? L('Kadro dolu: kesinleştirilemedi.', 'Squad full.') : r?.err === 'transfer.windowClosed' ? L('Oyun içi transfer dönemi kapalı: dönem açılınca kesinleştir.', 'Local window closed.') : L(`Kesinleştirilemedi: ${r?.err}`, 'Failed.')); return; } }
    const f = await V.finalize(id); setBusy(false); setMsg(f.ok ? L('Satın alındı: transfer tamamlandı.', 'Transfer completed.') : errT((f.data as any)?.error)); void load(); };
  if (gone) return <Page title={L('Anlaşma', 'Deal')} back><div className="card sm">{gone}</div></Page>;
  if (!d) return <Page title={L('Anlaşma', 'Deal')} back><div className="card sm mut">{L('Yükleniyor…', 'Loading…')}</div></Page>;
  const st = V.STATE_TXT[d.state] || V.STATE_TXT.verbal; const minRisk = 5; const afterAd = Math.max(minRisk, d.risk - 5);
  return <Page title={d.playerName} back>
    <div className="card" style={{ borderLeft: `3px solid ${st[2]}` }}>{p && <div style={{ display: 'flex', justifyContent: 'center' }}><PlayerCard p={p} variant="medium" warnPos={false} hideStatus /></div>}
      <div className="sm" style={{ marginTop: 6 }}><b style={{ color: st[2] }}>{L(st[0], st[1])}</b>{p && <> · {p.position} · GEN {p.ovr}/{p.potential} · {p.age} {L('yaş', 'y')}</>}<br />{L('Kulüp', 'Club')}: {d.fromClub}<br />{L('Sözlü anlaşma kesin transfer değildir, bağlayıcı garanti yoktur; futbolcu eski kulübünde oynamaya devam eder.', 'A verbal deal is not a transfer and carries no guarantee.')}</div></div>
    <div className="card sm"><b>{L('Teklifim', 'My offer')}</b><br />{L('Bedel', 'Fee')} {fmt(d.offer.fee)} Altın · {L('maaş', 'wage')} {fmt(d.offer.salary)} Altın/{L('hf', 'wk')} · {d.offer.seasons} {L('sezon', 'seasons')}{d.offer.signing ? ` · ${L('imza', 'signing')} ${fmt(d.offer.signing)} Altın` : ''}</div>
    <div className="card sm"><b>{L('Risk durumu', 'Risk')}</b><br />{L('Başlangıç riski', 'Initial risk')}: %{d.initialRisk} · {L('güncel risk', 'current risk')}: <b>%{d.risk}</b><br />{L('Bağlı kalma olasılığı', 'Stay probability')}: %{V.stayProb(d.risk)} <span className="mut">({L('yalnız sıradaki uygun değerlendirme için; tüm transfer dönemi garantisi veya kümülatif risk değildir', 'for the next evaluation only')})</span><br />{L('Rakip teklifler', 'Rival offers')}: {d.rivals.filter((r) => r.status === 'live').length}{d.rivals.filter((r) => r.status === 'live').map((r) => ` · ${r.club}`).join('')}<br />{L('Kalan reklam hakkı', 'Ad rights')}: {d.adRights}{d.evalEndsAt ? <><br />{L('Değerlendirmeye kalan', 'Evaluation in')}: <b>{left(d.evalEndsAt)}</b> ({new Date(d.evalEndsAt).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' })})</> : null}
      {win && <><br />{L('Transfer dönemi', 'Window')}: {win.open ? L('açık', 'open') : L('kapalı', 'closed')}</>}
      {d.decisions.length > 0 && <><br /><span className="mut">{L('Son karar', 'Last decision')}: {d.decisions[d.decisions.length - 1].outcome === 'stay' ? L('anlaşmaya bağlı kaldı', 'stayed') : L('başka kulüp', 'other club')} (%{d.decisions[d.decisions.length - 1].risk})</span></>}</div>
    {d.state === 'ready' && <div className="card"><b style={{ color: '#ffd24a' }}>{L('Transfer hazır', 'Ready')}</b><div className="sm">{L('Transfer dönemi açıldı. Fiyat, bakiye, kadro kapasitesi ve sözleşme yeniden doğrulanır; ücret yalnız başarıda bir kez kesilir.', 'Revalidated at finalize; charged once.')}</div><button className="btn full" style={{ minHeight: 46, marginTop: 6 }} disabled={busy || !win?.open} title={win?.open ? '' : L('Transfer dönemi kapalı', 'Window closed')} onClick={fin}>{L('Anlaşmayı kesinleştir', 'Finalize')} · {fmt(d.offer.fee)} Altın</button></div>}
    {live && d.state !== 'ready' && <div className="card"><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><label className="sm">{L('Bedel', 'Fee')}<input className="inp" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ''))} /></label><label className="sm">{L('Maaş', 'Wage')}<input className="inp" inputMode="numeric" value={sal} onChange={(e) => setSal(e.target.value.replace(/\D/g, ''))} /></label><label className="sm">{L('Sezon', 'Years')}<input className="inp" inputMode="numeric" value={yrs} onChange={(e) => setYrs(e.target.value.replace(/\D/g, ''))} /></label></div>
      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}><button className="btn" style={{ minHeight: 44 }} disabled={busy} onClick={upd}>{L('Teklifi güncelle', 'Update offer')}</button>
        <button className="btn sec" style={{ minHeight: 44 }} disabled={adPaused('vd') || busy || d.adRights < 1 || d.risk <= minRisk} title={d.adRights < 1 ? L('Reklam hakkı yok: her uygun rakip teklif 1 hak açar', 'No right') : d.risk <= minRisk ? L('Risk zaten en düşük', 'At floor') : ''} onClick={ad}>{adLbl('vd', L('Reklam izle', 'Watch ad'), L('Ücretsiz azalt', 'Reduce free'))} · %{d.risk} → %{afterAd}</button>
        <button className="btn sec" style={{ minHeight: 44 }} disabled={busy} onClick={out}>{L('Görüşmeden çekil', 'Withdraw')}</button></div><AdPauseNote k="vd" />
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Mevcut teklifi korumak için hiçbir şey yapma. Reklam isteğe bağlıdır ve transfer garantisi vermez.', 'Keep your offer by doing nothing. Ads are optional and no guarantee.')}</div></div>}
    {msg && <div className="card sm" style={{ color: '#ffd166' }}>{msg}</div>}
    <div className="card sm"><b>{L('Geçmiş', 'History')}</b>{[...d.hist].reverse().slice(0, 12).map((h, i) => <div key={i} className="mut">{new Date(h.at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} · {h.note}</div>)}</div>
  </Page>;
}
