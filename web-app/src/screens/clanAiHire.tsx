// V4.3.15: Klan > Üyeler > "Oyuncu Al": yapay zekâ oyuncusu (sistem tarafından yönetilen takım) alma, onay, finans ve yeni klan önerisi.
// Tüm kurallar sunucuda denetlenir; bu dosya yalnız görünümdür. Onay verilmeden ücret düşülmez, oyuncu eklenmez.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api } from '../game/online';
import { Modal } from '../ui/common';
import { GIcon } from '../ui/GIcon';
import { PrioIcon, type usePriority } from '../ui/ClanBadges';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const N = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const ERR: Record<string, [string, string]> = {
  insufficient_treasury: ['Klan kasasında yeterli altın yok.', 'The clan treasury does not have enough gold.'], clan_full: ['Klan dolu; yeni oyuncu alınamaz.', 'The clan is full.'], ai_limit: ['Yapay zekâ oyuncu sınırına ulaşıldı.', 'AI player limit reached.'], taken: ['Bu takım başka bir klanın kadrosunda.', 'This team is in another clan.'],
  clan_level: ['Bu sınıf için klan seviyesi yetersiz.', 'Clan level too low for this class.'], forbidden: ['Bu işlem için yetkin yok.', 'You do not have permission.'], disabled: ['Yapay zekâ oyuncusu alımı şu an kapalı.', 'AI player hiring is currently off.'], mine: ['Bu takım zaten kadronuzda.', 'Already in your roster.'], passive: ['Bu takım şu an alınamaz.', 'Not available.'], confirm_required: ['Onay gerekli.', 'Confirmation required.'],
};
Object.assign(ERR, {
  tier_limit: ['Bu kategori için takım sınırına ulaşıldı.', 'Team limit for this category reached.'], slot_cooldown: ['Bu kadro yeri için bekleme süresi dolmadı.', 'The cooldown for this squad slot is still running.'], in_war: ['Bu takım devam eden savaşta; şimdi değiştirilemez.', 'This team is in an ongoing war and cannot be changed now.'],
  insufficient_funds: ['Seçili ödeme yönteminde yeterli altın yok.', 'Not enough gold with the selected payment method.'], same_team: ['Aynı takımı seçtin.', 'Same team selected.'], consent_required: ['Kişisel bakiyeden ödeme için açık onay gerekir.', 'Explicit consent is required to pay from your balance.'],
  personal_disabled: ['Kişisel bakiyeden ödeme şu an kapalı.', 'Paying from the personal balance is off.'], no_application: ['Başvuru bulunamadı.', 'Application not found.'],
});
const errText = (e?: string) => (e && ERR[e] ? L(ERR[e][0], ERR[e][1]) : L('İşlem yapılamadı.', 'Could not complete.'));
export const AiLogo = ({ logo, size = 40 }: { logo: string; size?: number }) => <img src={`./assets/ai-crests/${logo}.webp`} width={size} height={size} alt="" loading="lazy" style={{ objectFit: 'contain', flex: 'none' }} />;
export const AiBadge = () => <span className="ai-tag" title={L('Sistem tarafından yönetilen yapay zekâ oyuncusu', 'AI player managed by the system')}><GIcon n="robot" size={11} /> {L('Yapay Zekâ Oyuncusu', 'AI Player')}</span>;
/** Sunucu zamanına göre geri sayım (mm:ss). */
export function Cd({ until, done }: { until: number; done?: () => void }) {
  const [, f] = useState(0); useEffect(() => { const i = setInterval(() => { f((x) => x + 1); if (until <= Date.now()) done?.(); }, 1000); return () => clearInterval(i); }, [until]);
  const sec = Math.max(0, Math.ceil((until - Date.now()) / 1000)); return <>{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</>;
}
const TIERS: [string, string, string][] = [['all', 'Tümü', 'All'], ['start', 'Başlangıç', 'Starter'], ['mid', 'Orta', 'Mid'], ['strong', 'Güçlü', 'Strong']];
const WHY: Record<string, [string, string]> = { clan_level: ['Klan seviyesi yetersiz', 'Clan level too low'], clan_full: ['Klan dolu', 'Clan full'], ai_limit: ['Sınıra ulaşıldı', 'Limit reached'], taken: ['Başka klanda', 'In another clan'], mine: ['Kadronuzda', 'In your roster'], disabled: ['Kapalı', 'Off'], tier_limit: ['Kategori sınırı', 'Category limit'] };
/** Üyeler sayfasının sağ üstündeki modern "Oyuncu Al" butonu (yalnız yetkililer görür). */
export function AiHireButton({ onChange, auto }: { onChange: () => void; auto?: boolean }) {
  const [open, setOpen] = useState(!!auto); useEffect(() => { if (auto) setOpen(true); }, [auto]);
  return <>
    <button className="btn sm aih-btn" onClick={() => setOpen(true)} aria-label={L('Oyuncu Al', 'Hire player')}><GIcon n="userplus" size={16} /> {L('Oyuncu Al', 'Hire')}</button>
    {open && <AiHireList onClose={() => setOpen(false)} onChange={onChange} />}
  </>;
}
function AiHireList({ onClose, onChange, swapFrom }: { onClose: () => void; onChange: () => void; swapFrom?: any }) {
  const [d, setD] = useState<any>(null), [tier, setTier] = useState('all'), [err, setErr] = useState(''), [info, setInfo] = useState<any>(null), [cf, setCf] = useState<any>(null), [tick, setTick] = useState(0);
  useEffect(() => { let off = false; void api<any>('GET', '/api/clan/ai/list').then((r) => { if (off) return; if (r.ok) setD(r.data); else setErr(errText(r.data?.error)); }); return () => { off = true; }; }, [tick]);
  const showInfo = async (t: any) => { const r = await api<any>('GET', `/api/clan/ai/info/${t.n}`); setInfo(r.ok ? r.data : null); };
  const whyOf = (t: any) => (swapFrom && ['clan_full', 'ai_limit'].includes(t.reason) ? null : swapFrom && t.reason === 'tier_limit' && t.tier === swapFrom.tier ? null : t.reason);
  const teams: any[] = (d?.teams || []).map((t: any) => ({ ...t, reason: whyOf(t) })).filter((t: any) => tier === 'all' || t.tier === tier).sort((a: any, b: any) => (a.reason ? 1 : 0) - (b.reason ? 1 : 0) || b.power - a.power);
  return <Modal onClose={onClose}><div className="aih">
    <div className="row" style={{ gap: 8, alignItems: 'center' }}><GIcon n="robot" size={22} /><b className="sp" style={{ fontSize: 17 }}>{swapFrom ? L(`Takımı Değiştir: ${swapFrom.name}`, `Change team: ${swapFrom.name}`) : L('Yapay Zekâ Takımları', 'AI Teams')}</b><button className="btn sec sm" onClick={onClose} aria-label={L('Kapat', 'Close')}>✕</button></div>
    <p className="sm mut" style={{ margin: '4px 0 8px' }}>{L('Bu takımlar sistem tarafından yönetilir. Klan savaşlarına katılabilirler; galibiyet garantisi yoktur. Kazanma oranları kayıtlı simülasyon maçlarından gelir.', 'These teams are managed by the system and may fight in clan wars; wins are not guaranteed. Rates come from recorded simulated matches.')}</p>
    {err && <p className="sm" style={{ color: '#ff9b9b' }}>{err}</p>}
    {d && !d.enabled && <p className="sm" style={{ color: '#ffb066' }}>{L('Yapay zekâ oyuncusu alımı şu an kapalı.', 'AI hiring is currently off.')}</p>}
    {d && <div className="aih-sum"><span><b>{N(d.treasury)}</b><small>{L('Klan kasası (Altın)', 'Treasury (Gold)')}</small></span><span><b>{d.real + d.ai}/{d.cap}</b><small>{L('Kadro', 'Roster')}</small></span><span><b>{d.ai}/{d.maxAi}</b><small>{L('Yapay zekâ', 'AI')}</small></span></div>}
    {d?.tierInfo && <div className="aih-cats">{(['start', 'mid', 'strong'] as const).map((k) => { const i = d.tierInfo[k]; return <span key={k} className={`aih-cat tier-${k}`}><b>{i.name}</b> {i.power[0]}–{i.power[1]} • {i.price ? `${N(i.price)} ${L('Altın/hf', 'Gold/wk')}` : L('Ücretsiz', 'Free')} • {i.used}/{i.max}</span>; })}</div>}
    <div className="aih-tabs" role="tablist">{TIERS.map(([k, a, b]) => <button key={k} role="tab" aria-selected={tier === k} className={tier === k ? 'on' : ''} onClick={() => setTier(k)}>{L(a, b)}</button>)}</div>
    {!d && !err && <p className="sm mut">{L('Yükleniyor…', 'Loading…')}</p>}
    <div className="aih-grid">{teams.map((t) => <div key={t.n} className={`aih-card ai-card tier-${t.tier}${t.reason ? ' off' : ''}`}>
      <div className="aih-top"><AiLogo logo={t.logo} size={46} /><div className="sp" style={{ minWidth: 0 }}><b className="aih-nm">{t.name}</b><div className="sm mut">{L('Menajer seviyesi', 'Manager level')} {t.level}</div></div></div>
      <div className="aih-tags"><span className={`aih-cat tier-${t.tier}`}>{t.tierName}</span>{t.cost === 0 && <span className="aih-free">{L('ÜCRETSİZ', 'FREE')}</span>}<AiBadge /></div>
      <div className="aih-stats"><span><b>{t.power}</b><small>{L('Takım gücü', 'Power')}</small></span><span><b>{t.winPct == null ? '—' : `%${t.winPct}`}</b><small>{L('Kazanma', 'Win rate')}</small></span><span><b>{t.played}</b><small>{L('Savaş', 'Battles')}</small></span><span><b>{t.w}-{t.d}-{t.l}</b><small>{L('G-B-M', 'W-D-L')}</small></span></div>
      <div className="aih-meta"><span><GIcon n="bolt" size={13} /> {t.styleName}</span><span className="gold"><GIcon n="coin" size={13} /> {t.cost ? `${N(t.cost)} ${L('Altın / hafta', 'Gold / wk')}` : L('Ücretsiz', 'Free')}</span></div>
      <div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn sec sm" style={{ flex: 1 }} onClick={() => void showInfo(t)}>{L('İncele', 'Inspect')}</button><button className="btn sm" style={{ flex: 1 }} disabled={!!t.reason || !d?.canHire || !d?.enabled} onClick={() => setCf(t)}>{t.reason ? L(...(WHY[t.reason] || ['Alınamaz', 'Unavailable'])) : swapFrom ? L('Bu Takımı Seç', 'Choose') : L('Klana Al', 'Hire')}</button></div>
    </div>)}</div>
    {d && !d.canHire && <p className="sm mut">{L('Oyuncu alma yetkisi yalnız klan lideri ve yetkili yardımcılardadır.', 'Only the leader and authorised deputies can hire.')}</p>}
    {info && <Modal onClose={() => setInfo(null)}><div className="aih"><div className="row" style={{ gap: 8, alignItems: 'center' }}><AiLogo logo={info.logo} size={48} /><div className="sp"><b style={{ fontSize: 16 }}>{info.name}</b><div className="sm mut">{info.tierName} • {info.styleName}</div></div><button className="btn sec sm" onClick={() => setInfo(null)}>✕</button></div>
      <div className="aih-stats"><span><b>{info.power}</b><small>{L('Takım gücü', 'Power')}</small></span><span><b>{info.winPct == null ? '—' : `%${info.winPct}`}</b><small>{L('Kazanma', 'Win rate')}</small></span><span><b>{info.w}-{info.d}-{info.l}</b><small>{L('G-B-M', 'W-D-L')}</small></span><span><b>{N(info.cost)}</b><small>{L('Haftalık', 'Weekly')}</small></span></div>
      <b className="sm gold">{L('Son klan savaşı sonuçları', 'Recent clan battles')}</b>{info.recent.length === 0 ? <p className="sm mut">{L('Henüz klan savaşı kaydı yok.', 'No clan battle yet.')}</p> : <div className="aih-rec">{info.recent.slice(0, 10).map((x: any, i: number) => <span key={i} className={`r-${x.res}`}>{x.res === 'w' ? L('G', 'W') : x.res === 'd' ? L('B', 'D') : L('M', 'L')}</span>)}</div>}
      <p className="sm mut">{info.note}</p></div></Modal>}
    {cf && <ConfirmHire team={cf} d={d} swapFrom={swapFrom} onClose={() => setCf(null)} onDone={() => { setCf(null); setTick((x) => x + 1); onChange(); }} />}
  </div></Modal>;
}
/** "Yapay Zekâ Oyuncusu Alımı" onay penceresi: onay alınmadan ücret düşülmez. */
function ConfirmHire({ team, d, onClose, onDone, swapFrom }: { team: any; d: any; onClose: () => void; onDone: () => void; swapFrom?: any }) {
  const notify = useStore((x) => x.notify); const [busy, setBusy] = useState(false), [err, setErr] = useState(''); const short = d && team.cost > 0 && d.payMethod === 'treasury' && d.treasury < team.cost;
  const go = async (personal = false) => { if (busy) return; setBusy(true); setErr(''); const r = swapFrom ? await api<any>('POST', '/api/clan/ai/swap', { uid: swapFrom.uid, n: team.n, confirm: true, payPersonal: personal }) : await api<any>('POST', '/api/clan/ai/hire', { n: team.n, confirm: true, payPersonal: personal }); setBusy(false); if (r.ok) { const fb = Number(r.data?.fromBank) || 0; if (fb > 0) useStore.getState().mutate((x: any) => { x.money = Math.max(0, (x.money || 0) - fb); }); notify(swapFrom ? L(`${swapFrom.name} yerine ${team.name} geldi`, `${team.name} replaced ${swapFrom.name}`) : L(`${team.name} klana alındı`, `${team.name} joined`)); onDone(); } else setErr(errText(r.data?.error)); };
  return <Modal onClose={onClose}><div className="aih"><b style={{ fontSize: 17 }}>{swapFrom ? L('Yapay Zekâ Takımını Değiştir', 'Change AI Team') : L('Yapay Zekâ Oyuncusu Alımı', 'AI Player Hire')}</b>
    <div className="aih-conf"><AiLogo logo={team.logo} size={64} /><div className="sp"><b style={{ fontSize: 16 }}>{team.name}</b><div className="sm mut">{team.tierName} • {L('Menajer sv.', 'Mgr lv.')} {team.level}</div><div className="sm">{L('Takım gücü', 'Power')}: <b>{team.power}</b></div><div className="sm">{L('Kazanma oranı', 'Win rate')}: <b>{team.winPct == null ? '—' : `%${team.winPct}`}</b></div><div className="sm gold">{L('Haftalık ücret', 'Weekly fee')}: <b>{team.cost ? `${N(team.cost)} ${L('Altın', 'Gold')}` : L('Ücretsiz', 'Free')}</b></div></div></div>
    <p className="sm" style={{ lineHeight: 1.45 }}>{swapFrom ? L(`${swapFrom.name} kadrodan çıkar; ödenmiş maaşı iade edilmez, gelecekteki maaşları iptal olur. Yeni takım aynı kadro yerine girer ve bu yer için ${d?.cooldownMin ?? 60} dakika bekleme başlar.`, `${swapFrom.name} leaves; paid fees are not refunded and future fees are cancelled. The new team takes the same slot and a ${d?.cooldownMin ?? 60}-minute cooldown starts.`) : L('Bu oyuncu sistem tarafından yönetilmektedir. Klan savaşlarına otomatik olarak katılabilir ancak galibiyet garantisi yoktur.', 'This player is managed by the system. It may join clan wars automatically, but wins are not guaranteed.')}</p>
    <p className="sm mut">{team.cost > 0 ? L(`İlk hafta ücreti şimdi, sonrakiler ${d?.periodDays ?? 7} günde bir seçili ödeme yönteminden tahsil edilir. Ayrıca giriş ücreti yoktur.`, `The first week is charged now, then every ${d?.periodDays ?? 7} days with your payment method. No entry fee.`) : L('Bu takım ücretsizdir; hiçbir ödeme alınmaz.', 'This team is free; nothing is charged.')}</p>
    {short && <p className="sm" style={{ color: '#ffb066' }}>{L(`Klan kasasında yeterli altın yok (${N(d.treasury)} / ${N(team.cost)}). Onaylarsan ${N(team.cost)} Altın SENİN bakiyenden düşer; klan kasasından hiçbir şey alınmaz.`, `The treasury is short (${N(d.treasury)} / ${N(team.cost)}). If you approve, ${N(team.cost)} Gold is taken from YOUR balance; nothing is taken from the treasury.`)}</p>}
    {err && <p className="sm" style={{ color: '#ff9b9b' }}>{err}</p>}
    <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="btn sec" style={{ flex: 1 }} onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => void go(!!short)}>{busy ? '…' : short ? L('Kendi bakiyemden öde', 'Pay from my balance') : swapFrom ? L('Değiştir', 'Change') : L('Klana Al', 'Hire')}</button></div></div></Modal>;
}
/** Üyeler sayfasında yapay zekâ oyuncuları: nitelik etiketi, güç, haftalık maliyet ve (yetkililer için) işlemler menüsü. */
export function AiMembers({ canManage, prio, tick, onChange, onCount }: { canManage: boolean; prio: ReturnType<typeof usePriority>; tick?: number; onChange: () => void; onCount?: (n: number) => void }) {
  const notify = useStore((x) => x.notify); const [d, setD] = useState<any>(null), [menu, setMenu] = useState(0), [info, setInfo] = useState<any>(null), [t2, setT2] = useState(0), [swap, setSwap] = useState<any>(null);
  useEffect(() => { let off = false; void api<any>('GET', '/api/clan/ai/members').then((r) => { if (!off && r.ok) { setD(r.data); onCount?.(r.data.hires.length); } }); return () => { off = true; }; }, [tick, t2]);
  if (!d || !d.hires.length) return null;
  const rm = async (h: any) => { const { askConfirm } = await import('../ui/confirmBox'); if (!(await askConfirm(L(`${h.name} kadrodan çıkarılsın mı? Ödenen haftalık ücret iade edilmez.`, `Remove ${h.name}? The paid weekly fee is not refunded.`)))) return; const r = await api<any>('POST', '/api/clan/ai/dismiss', { uid: h.uid }); notify(r.ok ? (r.data.ended ? L('Kadrodan çıkarıldı', 'Removed') : L('Savaş bitince kadrodan çıkacak', 'Will leave after the battle')) : errText(r.data?.error)); if (r.ok) { setT2((x) => x + 1); onChange(); } };
  const st = (h: any) => (h.status === 'passive' || h.status === 'grace' ? L('Pasif • ödeme bekleniyor', 'Passive • payment pending') : h.status === 'ending' ? L('Ayrılıyor', 'Leaving') : L('Aktif', 'Active'));
  return <div className="aih-mem"><b className="gold">{L('YAPAY ZEKÂ OYUNCULARI', 'AI PLAYERS')} • {d.hires.length}</b>
    {d.hires.map((h: any) => <div key={h.uid} className="aih-row"><AiLogo logo={h.logo} size={34} /><div className="sp" style={{ minWidth: 0 }}><b className="aih-nm">{h.name}</b> <AiBadge />{prio.ids.has(h.uid) && <PrioIcon size={18} />}<div className="sm mut">{L('Güç', 'Power')} {h.power} • {h.styleName} • {h.w}-{h.d}-{h.l} • <span className="gold">{N(h.cost)} {L('Altın/hafta', 'Gold/wk')}</span> • {st(h)}</div></div>
      {d.canManage && <span style={{ position: 'relative' }}><button className="btn sec sm" aria-label={L('İşlemler', 'Actions')} onClick={() => setMenu(menu === h.uid ? 0 : h.uid)}>⋯</button>{menu === h.uid && <div className="cl3-menu" onClick={() => setMenu(0)}>
        <button onClick={() => setInfo({ ...h, mode: 'team' })}>{L('Takımı incele', 'Inspect team')}</button><button onClick={() => setInfo({ ...h, mode: 'stats' })}>{L('Savaş istatistikleri', 'Battle stats')}</button><button onClick={() => setInfo({ ...h, mode: 'pay' })}>{L('Maaş bilgileri', 'Salary info')}</button>
        <button disabled={h.status === 'ending'} onClick={() => setSwap(h)}>{L('Takımı değiştir', 'Change team')}{h.swapAt ? <> <small>(<Cd until={h.swapAt} done={() => setT2((x) => x + 1)} />)</small></> : null}</button>{canManage && <button type="button" onClick={() => void prio.toggle(h.uid)}>{prio.label(h.uid)}</button>}<button className="danger" onClick={() => void rm(h)}>{L('Klandan çıkar', 'Remove from clan')}</button></div>}</span>}</div>)}
    {info && <Modal onClose={() => setInfo(null)}><div className="aih"><div className="row" style={{ gap: 8, alignItems: 'center' }}><AiLogo logo={info.logo} size={48} /><div className="sp"><b style={{ fontSize: 16 }}>{info.name}</b><div className="sm"><AiBadge /></div></div><button className="btn sec sm" onClick={() => setInfo(null)}>✕</button></div>
      <div className="aih-stats"><span><b>{info.power}</b><small>{L('Takım gücü', 'Power')}</small></span><span><b>{info.w}-{info.d}-{info.l}</b><small>{L('G-B-M', 'W-D-L')}</small></span><span><b>{N(info.cost)}</b><small>{L('Haftalık (Altın)', 'Weekly (Gold)')}</small></span><span><b>{info.nextDue ? new Date(info.nextDue).toLocaleDateString() : '—'}</b><small>{L('Sonraki ödeme', 'Next payment')}</small></span></div>
      <p className="sm mut">{info.mode === 'pay' ? (info.cost > 0 ? L(`Haftalık maaş ${N(info.cost)} Altın. Durum: ${st(info)}.`, `Weekly salary ${N(info.cost)} Gold. Status: ${st(info)}.`) : L('Bu takım ücretsizdir; maaş alınmaz.', 'This team is free; no salary.')) : info.mode === 'stats' ? L(`Toplam ${info.w + info.d + info.l} savaş: ${info.w} galibiyet, ${info.d} beraberlik, ${info.l} mağlubiyet. Değerler gerçek simülasyon kayıtlarından gelir.`, `${info.w + info.d + info.l} battles: ${info.w}W ${info.d}D ${info.l}L from real simulation records.`) : L('Bu oyuncu sistem tarafından yönetilir; uygun olduğunda savaş ekiplerine seçilir; savaş kadrosuna atarsan öncelikli seçilir. Galibiyet garantisi yoktur.', 'Managed by the system; joins war teams when eligible and is picked first if added to the war squad. No win guarantee.')}</p></div></Modal>}
    {swap && <AiHireList swapFrom={swap} onClose={() => setSwap(null)} onChange={() => { setSwap(null); setT2((x) => x + 1); onChange(); }} />}
  </div>;
}
/** Klan finans: yapay zekâ oyuncu giderleri ve ödeme geçmişi. */
export function AiFinanceCard({ onLedger }: { onLedger?: () => void } = {}) {
  const notify = useStore((x) => x.notify); const [d, setD] = useState<any>(null), [k, setK] = useState(0), [ask, setAsk] = useState<string | null>(null), [hist, setHist] = useState(false); useEffect(() => { void api<any>('GET', '/api/clan/ai/finance').then((r) => { if (r.ok) setD(r.data); }); }, [k]);
  if (!d || (!d.rows.length && !d.history.length)) return null; const dt = (t: number) => (t ? new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
  const M: [string, string, string][] = [['treasury', 'Klan kasasından öde', 'Pay from clan treasury'], ['personal', 'Liderin kişisel bakiyesinden öde', "Pay from the leader's balance"], ['treasury_first', 'Önce kasadan, yetmezse liderin bakiyesinden', 'Treasury first, then leader balance']];
  const setM = async (m: string, consent: boolean) => { const r = await api<any>('POST', '/api/clan/ai/paymethod', { method: m, consent }); if (r.ok) { notify(L('Ödeme yöntemi kaydedildi', 'Payment method saved')); setAsk(null); setK((x) => x + 1); } else notify(errText(r.data?.error)); };
  const pick = async (m: string) => { if (m === 'treasury') return void setM(m, false); const { askConfirm } = await import('../ui/confirmBox'); if (await askConfirm(L('Haftalık maaşlar, kasa yetmediğinde senin kişisel bakiyenden otomatik düşebilir. Onaylıyor musun?', 'Weekly salaries may be deducted automatically from your personal balance. Do you agree?'), { ok: L('Onaylıyorum', 'I agree'), no: L('Vazgeç', 'Cancel') })) await setM(m, true); };
  const payNow = async () => { let r = await api<any>('POST', '/api/clan/ai/paynow', {}); if (r.ok && r.data.pending) { const { askConfirm } = await import('../ui/confirmBox'); if (await askConfirm(L('Klan kasası bekleyen maaşlara yetmiyor. Kalan tutar senin kişisel bakiyenden düşsün mü? (Yalnız şimdi, bu işlem için.)', 'The treasury cannot cover pending salaries. Pay the rest from your own balance, for this action only?'), { ok: L('Evet, öde', 'Yes, pay'), no: L('Vazgeç', 'Cancel') })) { r = await api<any>('POST', '/api/clan/ai/paynow', { payPersonal: true }); const fb = Number(r.data?.fromBank) || 0; if (fb > 0) useStore.getState().mutate((x: any) => { x.money = Math.max(0, (x.money || 0) - fb); }); } } notify(r.ok ? (r.data.pending ? L('Bakiye hâlâ yetersiz', 'Still not enough balance') : L('Ödemeler güncellendi', 'Payments updated')) : errText(r.data?.error)); setK((x) => x + 1); };
  const KI = (n: string, z = 34) => <img className="ki" src={`./assets/klan-ikon/${n}.webp`} width={z} height={z} alt="" aria-hidden loading="lazy" />;
  const dtf = (t: number) => (t ? new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const bal = d.balance || { enough: true, need: 0, shortfall: 0, afterNext: null }; const ST: Record<string, [string, string]> = { free: ['Ücretsiz', 'free'], paid: ['Ödendi', 'paid'], waiting: ['Ödeme bekliyor', 'wait'], insufficient: ['Bakiye yetersiz', 'bad'] };
  const KIND: Record<string, string> = { first: 'İlk hafta', weekly: 'Haftalık maaş', swap: 'Takım değişimi', failed: 'Ödenemedi' };
  return <div className="cl3-card aih-fin fz">
    <b className="gold fz-h">{L('Yapay zekâ takımları – maaş ve ödeme', 'AI teams – salary and payment')}</b>
    <div className="fz-ms">
      <div className="fz-m"><span>{KI('11_klan_kasasi', 40)}</span><div><small>Klan kasası</small><b className="gold">{N(d.treasury)}<em> Altın</em></b></div></div>
      <div className="fz-m"><span>{KI('12_haftalik_maas', 40)}</span><div><small>Haftalık maaş gideri</small><b>{N(d.weekly)}<em> Altın</em></b></div></div>
      <div className="fz-m"><span>{KI('13_sonraki_odeme', 40)}</span><div><small>Sonraki ödeme</small><b className="fz-dt">{d.nextDue ? dtf(d.nextDue) : '—'}</b>{d.nextAmount > 0 && <small>{N(d.nextAmount)} Altın</small>}</div></div>
      <div className="fz-m"><span>{KI('14_toplam_odenen', 40)}</span><div><small>Toplam ödenen</small><b>{N(d.total)}<em> Altın</em></b><small>Tüm zamanlar</small></div></div>
    </div>
    <div className={`fz-pay ${bal.enough ? 'ok' : 'low'}`}>
      <span className="fz-pi">{KI('15_odeme_yontemi', 34)}</span>
      <div className="fz-pt"><small>Ödeme yöntemi</small><b>{L(...(M.find((m) => m[0] === d.payMethod)?.slice(1) as [string, string] || ['Klan kasası', 'Clan treasury']))}</b></div>
      <div className="fz-pb"><b>{bal.enough ? 'Ödeme için bakiye yeterli' : 'Ödeme için bakiye yetersiz'}</b>
        {!bal.enough && <small>Eksik tutar: {N(bal.shortfall)} Altın</small>}
        {bal.afterNext != null && bal.enough && <small>Sonraki ödeme sonrası tahmini bakiye: {N(bal.afterNext)} Altın (diğer işlemler hariç)</small>}
        {!d.autoPay && <small>Otomatik tahsilat şu an kapalı.</small>}</div>
    </div>
    {d.isLeader && <div className="aih-pm" role="radiogroup" aria-label={L('Ödeme yöntemi', 'Payment method')}>{M.filter((m) => m[0] === 'treasury' || d.personalPay).map(([m, a, b]) => <button key={m} role="radio" aria-checked={d.payMethod === m} className={d.payMethod === m ? 'on' : ''} onClick={() => void pick(m)}>{L(a, b)}</button>)}<small className="mut">{L('Başka üyelerin bakiyesinden asla ödeme alınmaz.', "Other members' balances are never charged.")}</small></div>}
    {d.pending.length > 0 && <div className="aih-pend"><b>{L('Ödeme bekleyen takımlar (pasif)', 'Teams awaiting payment (passive)')}</b>{d.pending.map((p: any, i: number) => <div key={i} className="sm">{p.name} • {N(p.weekly)} {L('Altın', 'Gold')}</div>)}<button className="btn sm" onClick={() => void payNow()}>{L('Şimdi ödemeyi dene', 'Try payment now')}</button><small className="mut">{L('Pasif takım klandan çıkarılmaz; yeni savaşlara katılamaz. Ödeme yapılınca otomatik aktif olur.', 'Passive teams stay in the clan but cannot join new wars until paid.')}</small></div>}
    {d.rows.length > 0 && <div className="fz-tbl" role="table" aria-label="Yapay zekâ takımları">
      <div className="fz-th" role="row"><span>Takım</span><span className="r">Haftalık maaş</span><span>Son ödeme</span><span>Sonraki ödeme</span><span>Durum</span></div>
      {d.rows.map((r: any, i: number) => { const [lb, cl] = ST[r.state] || ['—', '']; return <div key={i} className="fz-r" role="row">
        <span className="fz-t"><AiLogo logo={r.logo} size={30} /><b title={r.name}>{r.name}</b></span><span className="r fz-w">{r.free ? '0 Altın' : `${N(r.weekly)} Altın`}</span>
        <span className="fz-d">{r.free ? '—' : dtf(r.lastPaid)}</span><span className="fz-d">{r.free ? '—' : dtf(r.nextDue)}</span><span><i className={`fz-b ${cl}`}>{lb}</i></span></div>; })}
    </div>}
    <div className="fz-act"><button className="btn sec sm" onClick={() => onLedger?.()}>{KI('11_klan_kasasi', 22)} Kasa hareketleri</button><button className="btn sec sm" onClick={() => setHist(true)}>{KI('16_odeme_gecmisi', 22)} Ödeme geçmişi</button></div>
    {hist && <Modal onClose={() => setHist(false)}><div className="fz-hm" role="dialog" aria-label="Ödeme geçmişi"><b className="gold">Ödeme geçmişi</b>
      {d.history.length === 0 && <p className="sm mut">Henüz ödeme kaydı yok.</p>}
      <div className="fz-hl">{d.history.map((h: any, i: number) => <div key={i} className={`fz-hr${h.ok ? '' : ' bad'}`}><span className="fz-d">{dtf(h.at)}</span><b>{h.name}</b><span>{N(h.amount)} Altın</span><span className="mut">{KIND[h.kind] || h.kind} · {h.ok ? 'Başarılı' : 'Başarısız'}{h.src === 'personal' ? ' · lider bakiyesi' : ''}</span><small className="mut">İşlem no: {h.tx || 'Bilgi mevcut değil'}</small></div>)}</div>
      <button className="btn full" onClick={() => setHist(false)}>Kapat</button></div></Modal>}
    {d.changes?.length > 0 && <details><summary className="sm">{L('Alınan / çıkarılan takımlar', 'Hired / removed teams')}</summary>{d.changes.slice(0, 20).map((h: any, i: number) => <div key={i} className="aih-frow"><span>{dt(h.at)}</span><b>{h.name}</b><span className="mut">{h.kind === 'hire' ? L('Alındı', 'Hired') : h.kind === 'swap' ? L(`Değişti (${h.from})`, `Swapped (${h.from})`) : L('Çıkarıldı', 'Removed')}</span></div>)}</details>}
    <p className="sm mut">{L(`Ücretli takımların maaşı her ${d.periodDays} günde bir tahsil edilir; ${d.noticeHours} saat önce lidere bildirim gider. Önceden ödenen maaş iade edilmez.`, `Salaries are charged every ${d.periodDays} days; the leader is notified ${d.noticeHours}h before. Paid salaries are not refunded.`)}</p></div>;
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
