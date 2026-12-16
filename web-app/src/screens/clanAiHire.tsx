// V4.3.15: Klan > Üyeler > "Oyuncu Al": yapay zekâ oyuncusu (sistem tarafından yönetilen takım) alma, onay, finans ve yeni klan önerisi.
// Tüm kurallar sunucuda denetlenir; bu dosya yalnız görünümdür. Onay verilmeden ücret düşülmez, oyuncu eklenmez.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api } from '../game/online';
import { Modal } from '../ui/common';
import { GIcon } from '../ui/GIcon';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const N = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const ERR: Record<string, [string, string]> = {
  insufficient_treasury: ['Klan kasasında yeterli altın yok.', 'The clan treasury does not have enough gold.'], clan_full: ['Klan dolu; yeni oyuncu alınamaz.', 'The clan is full.'], ai_limit: ['Yapay zekâ oyuncu sınırına ulaşıldı.', 'AI player limit reached.'], taken: ['Bu takım başka bir klanın kadrosunda.', 'This team is in another clan.'],
  clan_level: ['Bu sınıf için klan seviyesi yetersiz.', 'Clan level too low for this class.'], forbidden: ['Bu işlem için yetkin yok.', 'You do not have permission.'], disabled: ['Yapay zekâ oyuncusu alımı şu an kapalı.', 'AI player hiring is currently off.'], mine: ['Bu takım zaten kadronuzda.', 'Already in your roster.'], passive: ['Bu takım şu an alınamaz.', 'Not available.'], confirm_required: ['Onay gerekli.', 'Confirmation required.'],
};
const errText = (e?: string) => (e && ERR[e] ? L(ERR[e][0], ERR[e][1]) : L('İşlem yapılamadı.', 'Could not complete.'));
export const AiLogo = ({ logo, size = 40 }: { logo: string; size?: number }) => <img src={`./assets/ai-crests/${logo}.webp`} width={size} height={size} alt="" loading="lazy" style={{ objectFit: 'contain', flex: 'none' }} />;
export const AiBadge = () => <span className="ai-tag" title={L('Sistem tarafından yönetilen yapay zekâ oyuncusu', 'AI player managed by the system')}><GIcon n="robot" size={11} /> {L('Yapay Zekâ Oyuncusu', 'AI Player')}</span>;
const TIERS: [string, string, string][] = [['all', 'Tümü', 'All'], ['start', 'Başlangıç', 'Starter'], ['mid', 'Orta', 'Mid'], ['strong', 'Güçlü', 'Strong']];
const WHY: Record<string, [string, string]> = { clan_level: ['Klan seviyesi yetersiz', 'Clan level too low'], clan_full: ['Klan dolu', 'Clan full'], ai_limit: ['Sınıra ulaşıldı', 'Limit reached'], taken: ['Başka klanda', 'In another clan'], mine: ['Kadronuzda', 'In your roster'], disabled: ['Kapalı', 'Off'] };
/** Üyeler sayfasının sağ üstündeki modern "Oyuncu Al" butonu (yalnız yetkililer görür). */
export function AiHireButton({ onChange, auto }: { onChange: () => void; auto?: boolean }) {
  const [open, setOpen] = useState(!!auto); useEffect(() => { if (auto) setOpen(true); }, [auto]);
  return <>
    <button className="btn sm aih-btn" onClick={() => setOpen(true)} aria-label={L('Oyuncu Al', 'Hire player')}><GIcon n="userplus" size={16} /> {L('Oyuncu Al', 'Hire')}</button>
    {open && <AiHireList onClose={() => setOpen(false)} onChange={onChange} />}
  </>;
}
function AiHireList({ onClose, onChange }: { onClose: () => void; onChange: () => void }) {
  const [d, setD] = useState<any>(null), [tier, setTier] = useState('all'), [err, setErr] = useState(''), [info, setInfo] = useState<any>(null), [cf, setCf] = useState<any>(null), [tick, setTick] = useState(0);
  useEffect(() => { let off = false; void api<any>('GET', '/api/clan/ai/list').then((r) => { if (off) return; if (r.ok) setD(r.data); else setErr(errText(r.data?.error)); }); return () => { off = true; }; }, [tick]);
  const showInfo = async (t: any) => { const r = await api<any>('GET', `/api/clan/ai/info/${t.n}`); setInfo(r.ok ? r.data : null); };
  const teams: any[] = (d?.teams || []).filter((t: any) => tier === 'all' || t.tier === tier).sort((a: any, b: any) => (a.reason ? 1 : 0) - (b.reason ? 1 : 0) || b.power - a.power);
  return <Modal onClose={onClose}><div className="aih">
    <div className="row" style={{ gap: 8, alignItems: 'center' }}><GIcon n="robot" size={22} /><b className="sp" style={{ fontSize: 17 }}>{L('Yapay Zekâ Takımları', 'AI Teams')}</b><button className="btn sec sm" onClick={onClose} aria-label={L('Kapat', 'Close')}>✕</button></div>
    <p className="sm mut" style={{ margin: '4px 0 8px' }}>{L('Bu takımlar sistem tarafından yönetilir. Klan savaşlarına katılabilirler; galibiyet garantisi yoktur. Kazanma oranları kayıtlı simülasyon maçlarından gelir.', 'These teams are managed by the system and may fight in clan wars; wins are not guaranteed. Rates come from recorded simulated matches.')}</p>
    {err && <p className="sm" style={{ color: '#ff9b9b' }}>{err}</p>}
    {d && !d.enabled && <p className="sm" style={{ color: '#ffb066' }}>{L('Yapay zekâ oyuncusu alımı şu an kapalı.', 'AI hiring is currently off.')}</p>}
    {d && <div className="aih-sum"><span><b>{N(d.treasury)}</b><small>{L('Klan kasası (Altın)', 'Treasury (Gold)')}</small></span><span><b>{d.real + d.ai}/{d.cap}</b><small>{L('Kadro', 'Roster')}</small></span><span><b>{d.ai}/{d.maxAi}</b><small>{L('Yapay zekâ', 'AI')}</small></span></div>}
    <div className="aih-tabs" role="tablist">{TIERS.map(([k, a, b]) => <button key={k} role="tab" aria-selected={tier === k} className={tier === k ? 'on' : ''} onClick={() => setTier(k)}>{L(a, b)}</button>)}</div>
    {!d && !err && <p className="sm mut">{L('Yükleniyor…', 'Loading…')}</p>}
    <div className="aih-grid">{teams.map((t) => <div key={t.n} className={`aih-card tier-${t.tier}${t.reason ? ' off' : ''}`}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}><AiLogo logo={t.logo} size={44} /><div className="sp" style={{ minWidth: 0 }}><b className="aih-nm">{t.name}</b><div className="sm mut">{t.tierName} • {L('Menajer sv.', 'Mgr lv.')} {t.level}</div></div><AiBadge /></div>
      <div className="aih-stats"><span><b>{t.power}</b><small>{L('Takım gücü', 'Power')}</small></span><span><b>{t.winPct == null ? '—' : `%${t.winPct}`}</b><small>{L('Kazanma', 'Win rate')}</small></span><span><b>{t.played}</b><small>{L('Savaş', 'Battles')}</small></span><span><b>{t.w}-{t.d}-{t.l}</b><small>{L('G-B-M', 'W-D-L')}</small></span></div>
      <div className="row sm" style={{ gap: 8, justifyContent: 'space-between' }}><span><GIcon n="bolt" size={13} /> {t.styleName}</span><span className="gold"><GIcon n="coin" size={13} /> {N(t.cost)} {L('Altın / hafta', 'Gold / wk')}</span></div>
      <div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn sec sm" style={{ flex: 1 }} onClick={() => void showInfo(t)}>{L('İncele', 'Inspect')}</button><button className="btn sm" style={{ flex: 1 }} disabled={!!t.reason || !d?.canHire || !d?.enabled} onClick={() => setCf(t)}>{t.reason ? L(...(WHY[t.reason] || ['Alınamaz', 'Unavailable'])) : L('Klana Al', 'Hire')}</button></div>
    </div>)}</div>
    {d && !d.canHire && <p className="sm mut">{L('Oyuncu alma yetkisi yalnız klan lideri ve yetkili yardımcılardadır.', 'Only the leader and authorised deputies can hire.')}</p>}
    {info && <Modal onClose={() => setInfo(null)}><div className="aih"><div className="row" style={{ gap: 8, alignItems: 'center' }}><AiLogo logo={info.logo} size={48} /><div className="sp"><b style={{ fontSize: 16 }}>{info.name}</b><div className="sm mut">{info.tierName} • {info.styleName}</div></div><button className="btn sec sm" onClick={() => setInfo(null)}>✕</button></div>
      <div className="aih-stats"><span><b>{info.power}</b><small>{L('Takım gücü', 'Power')}</small></span><span><b>{info.winPct == null ? '—' : `%${info.winPct}`}</b><small>{L('Kazanma', 'Win rate')}</small></span><span><b>{info.w}-{info.d}-{info.l}</b><small>{L('G-B-M', 'W-D-L')}</small></span><span><b>{N(info.cost)}</b><small>{L('Haftalık', 'Weekly')}</small></span></div>
      <b className="sm gold">{L('Son klan savaşı sonuçları', 'Recent clan battles')}</b>{info.recent.length === 0 ? <p className="sm mut">{L('Henüz klan savaşı kaydı yok.', 'No clan battle yet.')}</p> : <div className="aih-rec">{info.recent.slice(0, 10).map((x: any, i: number) => <span key={i} className={`r-${x.res}`}>{x.res === 'w' ? L('G', 'W') : x.res === 'd' ? L('B', 'D') : L('M', 'L')}</span>)}</div>}
      <p className="sm mut">{info.note}</p></div></Modal>}
    {cf && <ConfirmHire team={cf} d={d} onClose={() => setCf(null)} onDone={() => { setCf(null); setTick((x) => x + 1); onChange(); }} />}
  </div></Modal>;
}
/** "Yapay Zekâ Oyuncusu Alımı" onay penceresi: onay alınmadan ücret düşülmez. */
function ConfirmHire({ team, d, onClose, onDone }: { team: any; d: any; onClose: () => void; onDone: () => void }) {
  const notify = useStore((x) => x.notify); const [busy, setBusy] = useState(false), [err, setErr] = useState(''); const short = d && d.treasury < team.cost;
  const go = async () => { if (busy) return; setBusy(true); const r = await api<any>('POST', '/api/clan/ai/hire', { n: team.n, confirm: true }); setBusy(false); if (r.ok) { notify(L(`${team.name} klana alındı`, `${team.name} joined`)); onDone(); } else setErr(errText(r.data?.error)); };
  return <Modal onClose={onClose}><div className="aih"><b style={{ fontSize: 17 }}>{L('Yapay Zekâ Oyuncusu Alımı', 'AI Player Hire')}</b>
    <div className="aih-conf"><AiLogo logo={team.logo} size={64} /><div className="sp"><b style={{ fontSize: 16 }}>{team.name}</b><div className="sm mut">{team.tierName} • {L('Menajer sv.', 'Mgr lv.')} {team.level}</div><div className="sm">{L('Takım gücü', 'Power')}: <b>{team.power}</b></div><div className="sm gold">{L('Haftalık maliyet', 'Weekly cost')}: <b>{N(team.cost)} {L('Altın', 'Gold')}</b></div></div></div>
    <p className="sm" style={{ lineHeight: 1.45 }}>{L('Bu oyuncu sistem tarafından yönetilmektedir. Klan savaşlarına otomatik olarak katılabilir ancak galibiyet garantisi yoktur. Haftalık ücreti klan kasasından karşılanacaktır.', 'This player is managed by the system. It may join clan wars automatically, but wins are not guaranteed. The weekly fee is paid from the clan treasury.')}</p>
    <p className="sm mut">{L(`İlk hafta ücreti şimdi, sonrakiler ${d?.periodDays ?? 7} günde bir kasadan düşer. Kullanılmayan süre için iade yapılmaz.`, `The first week is charged now, then every ${d?.periodDays ?? 7} days. Unused time is not refunded.`)}</p>
    {short && <p className="sm" style={{ color: '#ffb066' }}>{L('Klan kasasında yeterli altın yok.', 'Not enough gold in the treasury.')} ({N(d.treasury)} / {N(team.cost)})</p>}
    {err && <p className="sm" style={{ color: '#ff9b9b' }}>{err}</p>}
    <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="btn sec" style={{ flex: 1 }} onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ flex: 1 }} disabled={busy || short} onClick={go}>{busy ? '…' : L('Klana Al', 'Hire')}</button></div></div></Modal>;
}
/** Üyeler sayfasında yapay zekâ oyuncuları: nitelik etiketi, güç, haftalık maliyet ve (yetkililer için) işlemler menüsü. */
export function AiMembers({ canManage, tick, onChange, onCount }: { canManage: boolean; tick?: number; onChange: () => void; onCount?: (n: number) => void }) {
  const notify = useStore((x) => x.notify), go = useStore((x) => x.go); const [d, setD] = useState<any>(null), [menu, setMenu] = useState(0), [info, setInfo] = useState<any>(null), [t2, setT2] = useState(0);
  useEffect(() => { let off = false; void api<any>('GET', '/api/clan/ai/members').then((r) => { if (!off && r.ok) { setD(r.data); onCount?.(r.data.hires.length); } }); return () => { off = true; }; }, [tick, t2]);
  if (!d || !d.hires.length) return null;
  const rm = async (h: any) => { const { askConfirm } = await import('../ui/confirmBox'); if (!(await askConfirm(L(`${h.name} kadrodan çıkarılsın mı? Ödenen haftalık ücret iade edilmez.`, `Remove ${h.name}? The paid weekly fee is not refunded.`)))) return; const r = await api<any>('POST', '/api/clan/ai/dismiss', { uid: h.uid }); notify(r.ok ? (r.data.ended ? L('Kadrodan çıkarıldı', 'Removed') : L('Savaş bitince kadrodan çıkacak', 'Will leave after the battle')) : errText(r.data?.error)); if (r.ok) { setT2((x) => x + 1); onChange(); } };
  const st = (h: any) => (h.status === 'grace' ? L('Ödeme bekleniyor', 'Payment due') : h.status === 'ending' ? L('Ayrılıyor', 'Leaving') : L('Aktif', 'Active'));
  return <div className="aih-mem"><b className="gold">{L('YAPAY ZEKÂ OYUNCULARI', 'AI PLAYERS')} • {d.hires.length}</b>
    {d.hires.map((h: any) => <div key={h.uid} className="aih-row"><AiLogo logo={h.logo} size={34} /><div className="sp" style={{ minWidth: 0 }}><b className="aih-nm">{h.name}</b> <AiBadge /><div className="sm mut">{L('Güç', 'Power')} {h.power} • {h.styleName} • {h.w}-{h.d}-{h.l} • <span className="gold">{N(h.cost)} {L('Altın/hafta', 'Gold/wk')}</span> • {st(h)}</div></div>
      {d.canManage && <span style={{ position: 'relative' }}><button className="btn sec sm" aria-label={L('İşlemler', 'Actions')} onClick={() => setMenu(menu === h.uid ? 0 : h.uid)}>⋯</button>{menu === h.uid && <div className="cl3-menu" onClick={() => setMenu(0)}>
        <button onClick={() => setInfo(h)}>{L('Oyuncuyu incele', 'Inspect player')}</button><button onClick={() => setInfo({ ...h, stats: true })}>{L('Savaş istatistiklerini gör', 'View battle stats')}</button><button onClick={() => setInfo({ ...h, cost_only: true })}>{L('Haftalık maliyetini gör', 'View weekly cost')}</button>
        <button onClick={() => go('clanWars')}>{L('Savaş kadrosuna ekle', 'Add to war squad')}</button><button className="danger" onClick={() => void rm(h)}>{L('Klandan çıkar', 'Remove')}</button></div>}</span>}</div>)}
    {info && <Modal onClose={() => setInfo(null)}><div className="aih"><div className="row" style={{ gap: 8, alignItems: 'center' }}><AiLogo logo={info.logo} size={48} /><div className="sp"><b style={{ fontSize: 16 }}>{info.name}</b><div className="sm"><AiBadge /></div></div><button className="btn sec sm" onClick={() => setInfo(null)}>✕</button></div>
      <div className="aih-stats"><span><b>{info.power}</b><small>{L('Takım gücü', 'Power')}</small></span><span><b>{info.w}-{info.d}-{info.l}</b><small>{L('G-B-M', 'W-D-L')}</small></span><span><b>{N(info.cost)}</b><small>{L('Haftalık (Altın)', 'Weekly (Gold)')}</small></span><span><b>{info.nextDue ? new Date(info.nextDue).toLocaleDateString() : '—'}</b><small>{L('Sonraki ödeme', 'Next payment')}</small></span></div>
      <p className="sm mut">{L('Bu oyuncu sistem tarafından yönetilir; klan savaşlarına kadroya eklendiğinde katılır. Galibiyet garantisi yoktur.', 'Managed by the system; fights when placed in the war squad. No win guarantee.')}</p></div></Modal>}
  </div>;
}
/** Klan finans: yapay zekâ oyuncu giderleri ve ödeme geçmişi. */
export function AiFinanceCard() {
  const [d, setD] = useState<any>(null); useEffect(() => { void api<any>('GET', '/api/clan/ai/finance').then((r) => { if (r.ok) setD(r.data); }); }, []);
  if (!d || (!d.rows.length && !d.history.length)) return null; const dt = (t: number) => (t ? new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
  return <div className="cl3-card aih-fin"><b className="gold">{L('Yapay Zekâ Oyuncu Giderleri', 'AI Player Expenses')}</b>
    <div className="aih-sum"><span><b>{N(d.weekly)}</b><small>{L('Haftalık gider (Altın)', 'Weekly cost (Gold)')}</small></span><span><b>{N(d.total)}</b><small>{L('Toplam oyuncu gideri', 'Total spent')}</small></span><span><b>{N(d.treasury)}</b><small>{L('Klan kasası', 'Treasury')}</small></span></div>
    {d.rows.map((r: any, i: number) => <div key={i} className="aih-frow"><b>{r.name}</b><span>{N(r.weekly)} {L('Altın', 'Gold')}</span><span className="mut">{L('Son', 'Last')}: {dt(r.lastPaid)}</span><span className="mut">{L('Sonraki', 'Next')}: {dt(r.nextDue)}</span></div>)}
    {d.history.length > 0 && <details><summary className="sm">{L('Ödeme geçmişi', 'Payment history')}</summary>{d.history.slice(0, 30).map((h: any, i: number) => <div key={i} className={`aih-frow${h.ok ? '' : ' bad'}`}><span>{dt(h.at)}</span><b>{h.name}</b><span>{N(h.amount)}</span><span className="mut">{h.kind === 'first' ? L('İlk hafta', 'First week') : h.kind === 'weekly' ? L('Haftalık', 'Weekly') : L('Yetersiz bakiye', 'Insufficient')}</span></div>)}</details>}
    <p className="sm mut">{L(`Ücret kasada yoksa lidere bildirim gider; ${d.graceHours} saat içinde ödenmezse üyelik biter. İade oranı: %${d.refundPct}.`, `If the treasury is short the leader is notified; membership ends after ${d.graceHours}h unpaid. Refund: ${d.refundPct}%.`)}</p></div>;
}
/** Yeni/boş klanın lideri için öneri penceresi. Sunucu gösterim kurallarını (lider, <5 oyuncu, 48 saat, bir daha gösterme, sistem kapalı) uygular. */
export function AiSuggest({ onOpen }: { onOpen: () => void }) {
  const [show, setShow] = useState(false), [never, setNever] = useState(false);
  useEffect(() => { let off = false; void api<any>('GET', '/api/clan/ai/suggest').then((r) => { if (!off && r.ok && r.data?.show) { setShow(true); void api('POST', '/api/clan/ai/suggest', { action: 'shown' }); } }); return () => { off = true; }; }, []);
  if (!show) return null; const close = async (a: 'later' | 'never' | 'open') => { setShow(false); await api('POST', '/api/clan/ai/suggest', { action: never ? 'never' : a }); if (a === 'open') onOpen(); };
  return <Modal onClose={() => void close('later')}><div className="aih aih-sug"><div className="aih-hero"><GIcon n="teamshield" size={46} /></div><b style={{ fontSize: 18, textAlign: 'center' }}>{L('Klanını Güçlendirmeye Ne Dersin?', 'Want to strengthen your clan?')}</b>
    <p className="sm" style={{ lineHeight: 1.45 }}>{L('Klanına üye bulmakta zorlanıyor musun? Yapay zekâ takımlarını klanına dahil ederek eksik kadronu tamamlayabilir ve klan savaşlarına katılabilirsin!', 'Struggling to find members? Add AI teams to complete your squad and join clan wars!')}</p>
    <ul className="aih-adv">{[['Farklı güç seviyelerinde takımlar', 'Teams at different power levels'], ['Otomatik klan savaşı katılımı', 'Automatic clan war participation'], ['İhtiyacına göre oyuncu seçimi', 'Pick players as needed'], ['Klan kasasından haftalık ödeme', 'Weekly payment from the clan treasury']].map(([a, b]) => <li key={a}><GIcon n="check" size={15} /> {L(a, b)}</li>)}</ul>
    <button className="btn" onClick={() => void close('open')}>{L('Yapay Zekâ Takımlarını İncele', 'Browse AI Teams')}</button><button className="btn sec" onClick={() => void close('later')}>{L('Şimdi Değil', 'Not now')}</button>
    <label className="sm aih-nv"><input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} /> {L('Bir daha gösterme', "Don't show again")}</label></div></Modal>;
}
