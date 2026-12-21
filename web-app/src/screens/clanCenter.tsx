// V3.9 Premium Klan Merkezi: keşfet/arama, klan kurma penceresi, kimlik bandı, görselli kartlar, üyeler tablosu, sohbet, haberler, finans, sekme çubuğu.
// Tüm veri gerçek sunucu API'lerinden gelir (örnek PNG'ler yalnızca yerleşim referansıdır). Yeni çeviri anahtarı eklemez: L(tr, en).
import { FxName, FxTag } from '../ui/FxName';
import { RoleBadge, SquadIcon, useSquad, roleTitle, roleKey, ROLE_DESC } from '../ui/ClanBadges';
import { RoleTag } from '../ui/RoleTag';
import { CaseRequest, canRequest } from '../ui/CaseRequest';
import { useStaff, refreshMe } from '../game/staffRoles';
import { askConfirm } from '../ui/confirmBox';
import { Modal } from '../ui/common';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess, money } from '../game/online';
import { Crest, CLAN_CRESTS, Icon, Tag } from '../ui/common';
import * as C from '../game/club';
import { Select } from '../ui/Select';
import { ReportBtn, PlayerFx, errText, useApi, Status } from './clanv2';
import { ApplyModal, MyApps, InviteCard } from './clanApplyUi';
import { StatLine, StatCard } from '../ui/ClanStatChips';
import { AiHireButton, AiMembers, AiLogo, AiBadge } from './clanAiHire';
import { useClanCd } from '../game/clanCooldown';

export const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const N = (n: number) => n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
export const clanImg = (k: 'stadium' | 'facilities' | 'staff' | 'sponsors' | 'museum' | 'war') => `./assets/clan/${k}.webp`;
export const ago = (ts: number, now = Date.now()) => { const m = Math.max(0, Math.floor((now - ts) / 60_000)); if (!ts) return '—'; if (m < 1) return L('az önce', 'just now'); if (m < 60) return L(`${m} dk önce`, `${m} min ago`); const h = Math.floor(m / 60); if (h < 24) return L(`${h} sa önce`, `${h} h ago`); const d = Math.floor(h / 24); return L(`${d} gün önce`, `${d} d ago`); };
export const RANK_COL = ['#e6bd5a', '#b7d6ff', '#e59a6a'];
const MODE_TR: Record<string, string> = { open: 'Katılıma açık', approval: 'Başvuru ile', invite: 'Davetle' }; const MODE_EN: Record<string, string> = { open: 'Open', approval: 'By application', invite: 'Invite only' };
const modeName = (m: string) => (getLang() === 'tr' ? MODE_TR : MODE_EN)[m] || m;
const roleName = (r: string) => roleTitle(r);

/** Görselli kompakt kart: dekoratif WebP + gerçek ad/durum (metin resme gömülü değil). */
export function ImgCard({ img, title, sub, onClick, badge }: { img: string; title: string; sub?: string; onClick: () => void; badge?: string }) {
  return <button className="cl3-imgcard" onClick={onClick} aria-label={title}><span className="cl3-img" style={{ backgroundImage: `url(${img})` }} role="img" aria-hidden />{badge && <em>{badge}</em>}<b>{title}</b><small>{sub || L('İncele', 'Open')} ›</small></button>;
}

/** Sekme çubuğu: normal akışta ayrı satır, dar ekranda yatay kaydırma; içerikle çakışmaz. */
const PERM_LB: [S.Perm, string, string][] = [['war', 'Savaş başlatma / ekip yönetimi', 'Start wars / manage teams'], ['approve', 'Başvuruları değerlendirme', 'Review applications'], ['invite', 'Davet gönderme', 'Send invites'], ['kick', 'Üye çıkarma', 'Remove members'], ['settings', 'Klan ayarları', 'Clan settings'], ['spend', 'Kasa harcaması', 'Spend treasury'], ['announce', 'Duyuru', 'Announcements'], ['facility', 'Tesisler', 'Facilities'], ['tournament', 'Turnuva kaydı', 'Tournaments'], ['viewFinanceDetail', 'Kasa ayrıntıları', 'Finance details'], ['moderate', 'Sohbet moderasyonu', 'Chat moderation'], ['finance', 'Yapay zekâ takımı / maaş yöntemi', 'AI team / salary method']];
/** Lider: üyeye ayrı ayrı klan yetkisi verir/alır. Genel oyun yetkilerinden bağımsızdır; sunucu ayrıca denetler. */
/** V4.3.167: "Yetkiyi düzenle" — yalnız başkan. Tek rol seçimi (rozetli, kontenjanlı), onaylı kayıt, rol yetkisi ayarları, finans limiti ve ayrı başkanlık devri. Başarı yalnız sunucu tamamlayınca gösterilir. */
const PICK: S.Role[] = ['deputy', 'war', 'finance', 'mod', 'member'];
function PermModal({ m, clan, onClose, onDone }: { m: any; clan: any; onClose: () => void; onDone: () => void }) {
  const notify = useStore((x) => x.notify); const cur = roleKey(m.role); const [pick, setPick] = useState<S.Role>(cur); const [busy, setBusy] = useState(false); const [rp, setRp] = useState<any>(clan.rolePerms || {}); const [fl, setFl] = useState<{ perTx: number; daily: number }>(clan.finLimit || { perTx: 0, daily: 0 }); const [tr, setTr] = useState(false);
  const cnt = clan.roleCounts || {}; const full = (r: S.Role) => { const c = cnt[r]; return !!c && c.cap != null && c.n >= c.cap && r !== cur; };
  const permsOf = (r: S.Role) => S.effPerms(r, undefined, rp[r]);
  const err = (e?: string) => ({ role_full: L('Bu rolün kontenjanı dolu.', 'This role is full.'), forbidden: L('Bu işlem için yetkin yok.', 'Not allowed.'), use_transfer: L('Başkanlık ayrı devir akışıyla verilir.', 'Leadership uses the transfer flow.'), confirm_required: L('Onay gerekli.', 'Confirmation required.'), bad_target: L('Uygun üye değil.', 'Not an eligible member.') } as Record<string, string>)[e || ''] || L('İşlem yapılamadı.', 'Failed.');
  const save = async () => { if (busy || pick === cur) return; const from = roleTitle(cur), to = roleTitle(pick);
    if (!(await askConfirm(L(`${m.name} için rol "${from}" → "${to}" olarak değiştirilsin mi?`, `Change ${m.name}'s role from "${from}" to "${to}"?`)))) return;
    setBusy(true); try { const r = await api<any>('POST', '/api/clan/role', { userId: m.userId, role: pick }); if (r.ok) { notify(L(`${m.name} artık ${to}.`, `${m.name} is now ${to}.`)); onDone(); } else notify(err(r.data?.error)); } finally { setBusy(false); } };
  const flip = async (p: S.Perm) => { if (busy || pick === 'member') return; const want = !permsOf(pick).includes(p); setBusy(true); try { const r = await api<any>('POST', '/api/clan/role-perm', { role: pick, perm: p, on: want }); if (r.ok) { const n = { ...rp }; const base = S.ROLE_PERMS[pick].includes(p) === want; const o = { ...(n[pick] || {}) }; if (base) delete o[p]; else o[p] = want; if (Object.keys(o).length) n[pick] = o; else delete n[pick]; setRp(n); } else notify(err(r.data?.error)); } finally { setBusy(false); } };
  const saveLim = async () => { if (busy) return; setBusy(true); try { const r = await api<any>('POST', '/api/clan/fin-limit', fl); notify(r.ok ? L('Harcama limiti kaydedildi.', 'Spend limit saved.') : err(r.data?.error)); } finally { setBusy(false); } };
  const give = async () => { if (busy) return; if (!(await askConfirm(L(`Başkanlık ${m.name} adlı üyeye devredilsin mi? Senin yeni rolün "Üye" olacak. Bu işlem klan yönetimini devreder.`, `Transfer leadership to ${m.name}? Your new role will be "Member".`)))) return;
    setBusy(true); try { const r = await api<any>('POST', '/api/clan/transfer-leader', { userId: m.userId, confirm: true, oldRole: 'member' }); if (r.ok) { notify(L('Başkanlık devredildi.', 'Leadership transferred.')); onDone(); } else notify(err(r.data?.error)); } finally { setBusy(false); } };
  return <div className="cl3-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="cl3-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '88vh', overflowY: 'auto' }}>
    <div className="row" style={{ gap: 10, alignItems: 'center' }}><Crest id={clan.crest} size={40} /><div className="sp" style={{ minWidth: 0 }}><b>{m.name}</b><div className="sm mut">{L('Menajer seviyesi', 'Manager level')} {m.level ?? '—'} · {L('Mevcut rol', 'Current role')}: <RoleBadge role={m.role} size={18} /> {roleTitle(m.role)}</div></div></div>
    <b className="gold" style={{ display: 'block', marginTop: 8 }}>{L('Yetkiyi düzenle', 'Edit role')}</b>
    {PICK.map((r) => { const c = cnt[r]; const f = full(r); return <button key={r} type="button" className={`rl-row${pick === r ? ' on' : ''}${f ? ' dis' : ''}`} disabled={f} aria-pressed={pick === r} onClick={() => setPick(r)}>
      <RoleBadge role={r} size={28} tip={false} /><span className="sp"><b>{roleTitle(r)}</b><small>{L(ROLE_DESC[r][0], ROLE_DESC[r][1])}</small>{f && <small style={{ color: '#e08a6a' }}>{L('Kontenjan dolu; önce bir üyenin rolünü kaldır.', 'Full; free a seat first.')}</small>}</span>{c?.cap != null && <span className="rl-cnt">{c.n}/{c.cap}</span>}</button>; })}
    <button className="btn full" disabled={busy || pick === cur} onClick={save}>{busy ? '…' : L('Kaydet', 'Save')}</button>
    {pick !== 'member' && <><b className="gold" style={{ display: 'block', marginTop: 10 }}>{L('Rol yetkileri', 'Role permissions')} — {roleTitle(pick)}</b><p className="sm mut">{L('Bu ayar o roldeki tüm kişiler için geçerlidir. Rol atama, başkanlık devri ve klan kapatma yalnız başkandadır.', 'Applies to everyone in this role. Role assignment and leadership transfer stay with the leader.')}</p>
      {PERM_LB.map(([p, trl, en]) => <div key={p} className="row" style={{ alignItems: 'center', gap: 8, padding: '5px 0' }}><span className="sp">{L(trl, en)}</span><button role="switch" aria-checked={permsOf(pick).includes(p)} className={`cw-sw${permsOf(pick).includes(p) ? ' on' : ''}`} disabled={busy} onClick={() => flip(p)}><i /></button></div>)}</>}
    {pick === 'finance' && <div className="cl3-card" style={{ marginTop: 8 }}><b>{L('Finans harcama limiti', 'Spend limit')}</b><p className="sm mut">{L('0 = limit yok. Sunucu her harcamada denetler; kasadan kişisel hesaba çekim yoktur.', '0 = no limit. Enforced server-side; no withdrawal to a personal account.')}</p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><label className="sm">{L('İşlem başına', 'Per transaction')}<input className="cl3-search" inputMode="numeric" value={fl.perTx} onChange={(e) => setFl({ ...fl, perTx: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></label><label className="sm">{L('Günlük', 'Daily')}<input className="cl3-search" inputMode="numeric" value={fl.daily} onChange={(e) => setFl({ ...fl, daily: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></label><button className="btn sm" disabled={busy} onClick={saveLim}>{L('Limiti kaydet', 'Save limit')}</button></div></div>}
    <div className="cl3-card" style={{ marginTop: 8 }}><b>{L('Başkanlığı devret', 'Transfer leadership')}</b><p className="sm mut">{L('Ayrı ve açık onaylı işlemdir; eski başkan "Üye" olur.', 'Separate confirmed action; the old leader becomes Member.')}</p>{!tr ? <button className="btn sec sm" onClick={() => setTr(true)}>{L('Devir işlemini aç', 'Open transfer')}</button> : <button className="btn danger sm" disabled={busy} onClick={give}>{L(`${m.name} başkan olsun`, `Make ${m.name} leader`)}</button>}</div>
    <button className="btn sec full" style={{ marginTop: 8 }} onClick={onClose}>{L('Kapat', 'Close')}</button></div></div>;
}

export type CTab = 'overview' | 'members' | 'apps' | 'invite' | 'wars' | 'tournaments' | 'chat' | 'news' | 'finance' | 'donate' | 'manage';
export function TabRow({ tab, set, tabs, badge }: { tab: CTab; set: (t: CTab) => void; tabs: [CTab, string][]; badge?: Partial<Record<CTab, number>> }) {
  return <div className="cl3-tabs" role="tablist">{tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => set(k)}>{n}{badge?.[k] ? <i>{badge[k]}</i> : null}</button>)}</div>;
}

// ------------------------------------------------------------------ KLAN KEŞFET
export function CreateClanModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const cd = useClanCd();
  const notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate), save = useStore((x) => x.save);
  const [name, setName] = useState(''), [tag, setTag] = useState(''), [desc, setDesc] = useState(''), [crest, setCrest] = useState(CLAN_CRESTS[0][0]), [mode, setMode] = useState<'open' | 'approval' | 'invite'>('approval'), [busy, setBusy] = useState(false), [ok, setOk] = useState(false);
  const lvl = save?.managerLevel ?? 1, okLevel = !!(save as any)?.clanUnlock || lvl >= C.CLAN.minLevel, okMoney = !!save && C.canAffordClan(save as any);
  const lock = useRef(false);
  const create = async () => {
    if (lock.current || !okLevel || !okMoney || !ok) return; lock.current = true; setBusy(true);
    await api('POST', '/api/me/level', { level: lvl, xp: save?.xp ?? 0 });
    const r = await api<any>('POST', '/api/clan', { name: name.trim(), tag, crest, desc: desc.trim() || undefined, joinMode: mode });
    if (!r.ok) { notify(errText(r.data?.error)); lock.current = false; setBusy(false); return; }
    mut((x: any) => C.chargeClan(x, r.data.id)); notify(L('Klan kuruldu', 'Clan created')); setBusy(false); onDone(); onClose();
  };
  return <div className="cl3-modal" role="dialog" aria-modal="true" aria-label={L('Klan kur', 'Create clan')} onClick={onClose}><div className="cl3-sheet" onClick={(e) => e.stopPropagation()}>
    <div className="row"><b style={{ fontSize: 17 }}>{L('Klan kur', 'Create clan')}</b><span className="sp" /><button className="btn sec sm" onClick={onClose} aria-label={L('Kapat', 'Close')}>✕</button></div>
    {!okLevel ? <p className="sm mut">{L(`Klan kurmak için menajer seviyesi ${C.CLAN.minLevel} gerekir (şu an ${lvl}).`, `Manager level ${C.CLAN.minLevel} required (you: ${lvl}).`)}</p> : <>
      <div className="cl3-form">
        <label>{L('Klan adı', 'Clan name')}<input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} /></label>
        <label>TAG<input value={tag} maxLength={5} onChange={(e) => setTag(e.target.value.toUpperCase())} /></label>
        <label className="w2">{L('Açıklama', 'Description')}<textarea value={desc} maxLength={250} onChange={(e) => setDesc(e.target.value)} /></label>
        <label>{L('Katılım türü', 'Join type')}<Select value={mode} onChange={(e) => setMode(e.target.value as any)}>{['open', 'approval', 'invite'].map((m) => <option key={m} value={m}>{modeName(m)}</option>)}</Select></label>
        <div className="w2"><div className="sm mut">{L('Arma', 'Crest')}</div><div className="crestgrid">{CLAN_CRESTS.map(([k]) => <button key={k} className={crest === k ? 'on' : ''} onClick={() => setCrest(k)} style={{ padding: 2 }}><Crest id={k} size={40} /></button>)}</div></div>
      </div>
      <p className="sm mut">{L(`Kuruluş bedeli: ${C.CLAN.cost.toLocaleString('tr-TR')} Altın (kulüp kasanızdan tek seferde düşer). Ad/TAG benzersizliği ve uygunluk sunucuda denetlenir.`, `Founding cost: ${C.CLAN.cost.toLocaleString()} Altın, charged once. Name/TAG checked on the server.`)}</p>
      <label className="row sm" style={{ gap: 6 }}><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 20, height: 20 }} />{L('Bedeli ve klan kurallarını onaylıyorum', 'I confirm the cost and clan rules')}</label>
      {!okMoney && <p className="sm" style={{ color: 'var(--red,#e5484d)' }}>{L('Kulüp kasanız bu bedel için yetersiz.', 'Not enough funds.')}</p>}
      <button className="btn full" style={{ minHeight: 44 }} disabled={busy || cd.active || !ok || !okMoney || name.trim().length < 3 || tag.length < 2} onClick={create}>{busy ? '…' : cd.active ? cd.text.replace('başvurabilirsin', 'kurabilirsin') : `${L('Klanı kur', 'Create')} · ${N(C.CLAN.cost)}`}</button></>}
  </div></div>;
}

const STATUS_TR: Record<string, string> = { pending: 'Bekliyor', approved: 'Onaylandı', rejected: 'Reddedildi', withdrawn: 'Geri çekildi' }; const STATUS_EN: Record<string, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn' };

/** En popüler klanlar: gerçek klan puanına göre ilk 3 (1. altın, 2. gümüş, 3. bronz) + en çok galibiyet alan. */
function Popular() {
  const top = useApi<any>('/api/clans/search?sort=points&limit=3', []); const win = useApi<any>('/api/clans/search?sort=wins&limit=1', []); const items: any[] = top.d?.items || [];
  if (!items.length) return null; const mw = win.d?.items?.[0];
  return <div className="cl3-card"><h4>🏆 {L('EN POPÜLER KLANLAR', 'MOST POPULAR CLANS')}</h4><div className="cl3-grid3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
    {items.map((c, i) => <div key={c.id} className={`cl3-row top${i + 1}`} style={{ flexWrap: 'nowrap' }}><b className="cl3-rk" style={{ color: RANK_COL[i] }}>{['🥇', '🥈', '🥉'][i]}</b><Crest id={c.crest} size={40} /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm" style={{ color: RANK_COL[i] }}>[{c.tag}] {c.name}</b><small className="mut">{N(c.points)} {L('puan', 'pts')} • {c.wins} {L('galibiyet', 'wins')}</small></div></div>)}</div>
    {mw && mw.wins > 0 && <div className="sm mut" style={{ marginTop: 6 }}>{L('En çok galibiyet', 'Most wins')}: <b>[{mw.tag}] {mw.name}</b> ({mw.wins})</div>}</div>;
}

// Geri dönüşte arama/filtre/sayfa korunur (modül düzeyinde).
const DS = { view: 'rank' as 'discover' | 'rank' | 'mine', q: '', filter: 'all', free: false, minLv: 0, sort: 'points', page: 1 };
export function Discover({ hasClan, onJoined }: { hasClan: boolean; onJoined: () => void }) {
  const cd = useClanCd();
  const notify = useStore((x) => x.notify), save = useStore((x) => x.save), goTo = useStore((x) => x.go); const lvl = save?.managerLevel ?? 1;
  const [view, setView] = useState<'discover' | 'rank' | 'mine'>(DS.view), [q, setQ] = useState(DS.q), [dq, setDq] = useState(DS.q), [filter, setFilter] = useState(DS.filter), [free, setFree] = useState(DS.free), [minLv, setMinLv] = useState(DS.minLv), [sort, setSort] = useState(DS.sort), [page, setPage] = useState(DS.page), [create, setCreate] = useState(false), [sOpen, setSOpen] = useState(!!DS.q), [fOpen, setFOpen] = useState(false), [simV, setSimV] = useState<any>(null), [applyTo, setApplyTo] = useState<any>(null), [tick, setTick] = useState(0);
  useEffect(() => { Object.assign(DS, { view, q, filter, free, minLv, sort, page }); }, [view, q, filter, free, minLv, sort, page]);
  useEffect(() => { const i = setTimeout(() => { setDq(q.trim()); setPage(1); }, 300); return () => clearTimeout(i); }, [q]);
  const path = view === 'mine' ? '' : `/api/clans/search?q=${encodeURIComponent(dq)}&filter=${filter}&free=${free ? 1 : 0}&minLevel=${minLv}&sort=${view === 'rank' ? 'points' : sort}&page=${page}&limit=10`;
  const list = useApi<any>(path, [tick]); const pend = useApi<any[]>('/api/clan/applications/mine', [tick]); const pendN = (pend.d || []).filter((x) => x.status === 'pending').length;
  const why = (c: any, iv?: any) => (hasClan ? L('Zaten bir klandasın', 'Already in a clan') : c.mine ? L('Senin klanın', 'Your clan') : c.full ? L('Klan Dolu', 'Clan Full') : c.joinMode === 'invite' && !iv ? L('Yalnız davetle', 'Invite only') : c.minLevel > lvl ? L(`Seviye ${c.minLevel} gerekir`, `Level ${c.minLevel} needed`) : c.applied ? L('Başvuru Bekliyor', 'Application Pending') : '');
  const d = list.d; const items: any[] = d?.items || [];
  const clear = () => { setQ(''); setFilter('all'); setFree(false); setMinLv(0); setSort('points'); setPage(1); };
  return <div className="cl3">
    <div className="cl3-tabs cl3-tabs2"><button className={view === 'rank' ? 'on' : ''} onClick={() => { setView('rank'); setPage(1); }}>{L('Sıralama', 'Ranking')}</button><button className={view === 'discover' ? 'on' : ''} onClick={() => { setView('discover'); setPage(1); }}>{L('Keşfet', 'Discover')}</button><button className={view === 'mine' ? 'on' : ''} onClick={() => setView('mine')}>{L('Başvurularım', 'My applications')}{pendN > 0 && <span className="cl3-badge"> {pendN}</span>}</button><button className={`cl3-mag${sOpen ? ' on' : ''}`} aria-label={L('Klan ara', 'Search clans')} onClick={() => { setSOpen(!sOpen); if (view === 'mine') setView('rank'); }}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM21 21l-5-5" /></svg></button><span className="sp" />{hasClan && <button onClick={() => goTo('clan')}>{L('Klanıma dön', 'My clan')}</button>}{!hasClan && <button className="gold" onClick={() => setCreate(true)}>+ {L('Klan Kur', 'Create clan')}</button>}</div>
    {sOpen && view !== 'mine' && <div className="cl3-cs"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Ad, TAG veya davet kodu', 'Name, TAG or invite code')} aria-label={L('Klan ara', 'Search clans')} />{q && <button className="btn sec sm" onClick={() => setQ('')} aria-label={L('Temizle', 'Clear')}>✕</button>}</div>}
    {view !== 'mine' && <div className="cl3-fbar"><button className={`btn sec sm${filter !== 'all' || free || minLv ? ' on' : ''}`} onClick={() => setFOpen(!fOpen)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z" /></svg> {L('Filtre', 'Filter')}</button>{fOpen && <div className="cl3-fpop">{[['all', 'Tüm klanlar', 'All'], ['open', 'Katılıma açık', 'Open'], ['approval', 'Başvuru ile', 'By application']].map(([k, a, b]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => { setFilter(k); setPage(1); }}>{L(a, b)}</button>)}<button className={free ? 'on' : ''} onClick={() => { setFree(!free); setPage(1); }}>{L('Boş kontenjan', 'Free slots')}</button><label className="sm mut">{L('Min. klan seviyesi', 'Min clan level')}<Select value={String(minLv)} onChange={(e) => { setMinLv(Number(e.target.value)); setPage(1); }}>{[0, 2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>{n || L('Hepsi', 'Any')}</option>)}</Select></label><button className="lnk" onClick={clear}>{L('Temizle', 'Clear')}</button></div>}</div>}
    {view === 'mine' ? <MyApps onGo={(id) => goTo('clanView', { id })} />
    : <div className="cl3-split">

      <div className="cl3-list"><Status loading={list.loading && !d} err={list.err} />
        {d && items.length === 0 && <p className="sm mut">{L('Sonuç bulunamadı.', 'No results.')}</p>}
        <p className="sm mut" style={{ margin: 0 }}>{view === 'rank' ? L('Haftalık genel klan sıralaması', 'Weekly clan ranking') : L('Sıra numarası = genel sıra (filtre/sıralamadan bağımsız)', 'Rank = global rank (independent of filters)')}{d ? ` · ${d.total}` : ''}<br />{L('Listede simülasyon klanları da yer alır; onlara yaptığın başvuru gerçek hesabınla değerlendirilir ve kabul edilirse gerçek üyelik oluşur.', 'The list also includes simulation clans; applications to them are real and create a real membership when accepted.')}</p>
        {items.map((c) => { const col = c.rank >= 1 && c.rank <= 3 ? RANK_COL[c.rank - 1] : undefined; const w = why(c, d?.invite); return <div key={c.id} className={`cl3-row ${c.rank >= 1 && c.rank <= 3 ? 'top' + c.rank + ' rkfx rk' + c.rank : ''}`}><b className="cl3-rk" style={col ? { color: col } : undefined} title={L('Genel sıra', 'Global rank')}>{c.rank >= 1 ? `#${c.rank}` : L('Yeni', 'New')}</b>{c.sim ? <SimCrest logo={c.logo} size={44} /> : <Crest id={c.crest} size={44} />}
          <div className="sp" style={{ minWidth: 0 }}><b style={col ? { color: col } : undefined} className="cl3-nm"><FxTag id={c.sim ? -Number(String(c.sid).replace(/\D/g, '')) : c.id} tag={c.tag} /> {c.name}</b><small className="mut">{L('Sv', 'Lv')}. {c.level} • {L('Üye', 'Members')} {c.memberCount}/{c.cap} • {modeName(c.joinMode)}{c.minLevel ? ` • ${L('min. sv.', 'min lv.')} ${c.minLevel}` : ''}</small><StatLine s={c.stat} /></div>
          <div className="cl3-pts"><b className="gold">{N(c.points)}</b><small className="mut">{L('Haftalık puan', 'Weekly pts')}</small></div>
          <button className="btn sec sm" onClick={() => (c.sim ? setSimV(c) : goTo('clanView', { id: c.id, code: d?.invite?.clanId === c.id || d?.invite ? d.invite.code : undefined }))}>{L('İncele', 'View')}</button>
          <button className="btn sm" disabled={!!w || cd.active} title={w || (cd.active ? cd.text : undefined)} onClick={() => setApplyTo(c)}>{w || (cd.active ? cd.text : c.joinMode === 'open' ? L('Katıl', 'Join') : L('Başvur', 'Apply'))}</button></div>; })}
        {d && d.pages > 1 && <div className="row" style={{ justifyContent: 'center', gap: 8 }}><button className="btn sec sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm mut">{d.page}/{d.pages}</span><button className="btn sec sm" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>›</button></div>}
        {list.err && <button className="btn sec sm" onClick={() => list.reload()}>{L('Tekrar dene', 'Retry')}</button>}</div></div>}
    {simV && <SimClanView c={simV} why={why(simV)} onClose={() => setSimV(null)} onApply={() => { setApplyTo(simV); setSimV(null); }} />}
    {create && <CreateClanModal onClose={() => setCreate(false)} onDone={onJoined} />}
    {applyTo && <ApplyModal clan={applyTo} invite={d?.invite ? { code: d.invite.code, inviterName: d.invite.inviterName } : null} onClose={() => setApplyTo(null)} onDone={(r) => { setApplyTo(null); setTick((x) => x + 1); if (r.status === 'joined') onJoined(); }} />}
  </div>;
}

// ------------------------------------------------------------------ GENEL BAKIŞ
export function IdentityBand({ clan, rank }: { clan: any; rank?: number }) {
  const lv = clan.center?.level ?? clan.centerLevel ?? 1; const xpNext = clan.center?.nextCapAt;
  return <div className="cl3-band"><Crest id={clan.crest} size={64} /><div className="sp" style={{ minWidth: 0 }}><b className="gold cl3-bnm" style={{ fontSize: 20 }}><FxTag id={Number(clan.id) || null} tag={clan.tag} /> <FxName kind="clan" id={Number(clan.id) || null} icon={false}>{clan.name}</FxName></b><div className="sm mut">{L('Seviye', 'Level')} {lv}{xpNext ? ` • ${L('sonraki kapasite', 'next cap')} ${L('sv.', 'lv.')} ${xpNext}` : ''} • {S.prestigeTier(clan.prestige).name}</div></div>
    <div className="cl3-stat"><b>{clan.memberCount}/{clan.cap}</b><small>{L('Üyeler', 'Members')}</small></div><div className="cl3-stat"><b>{rank ? `#${rank}` : '—'}</b><small>{L('Genel sıra', 'Global rank')}</small></div><div className="cl3-stat"><b>{Math.round(clan.prestige)}</b><small>{L('Prestij', 'Prestige')}</small></div><div className="cl3-stat"><b>{money(clan.balance)}</b><small>{L('Klan kasası', 'Vault')}</small></div></div>;
}
const meter = (label: string, v: number, max: number, txt: string, kind: string) => <div key={label}><div className="row sm"><span>{label}</span><span className="sp" /><b>{txt}</b></div><div className="cl3-bar"><i className={kind} style={{ width: `${Math.max(2, Math.min(100, (v / max) * 100))}%` }} /></div></div>;

export function OverviewV3({ clan, wallet, effect, onChange, setTab, weekly, activeWar }: { clan: any; wallet: any; effect: any; onChange: () => void; setTab: (t: CTab) => void; weekly: any; activeWar?: any }) {
  const go = useStore((x) => x.go); const pt = S.prestigeTier(clan.prestige), ft = S.fanTitle(clan.fans); const top: any[] = (weekly?.clans || []).slice(0, 3); const gl = useApi<any>(`/api/clans/search?q=${encodeURIComponent(clan.tag)}&limit=20`, [clan.id]); const myRank = gl.d?.items?.find((r: any) => r.id === clan.id)?.rank as number | undefined; // haftalık genel klan sırası
  const cst = useApi<any>(`/api/clan/stat?id=${clan.id}`, [clan.id]);
  void effect; void wallet; void onChange;
  return <><IdentityBand clan={clan} rank={myRank} /><StatCard s={cst.d} rank={myRank} members={clan.memberCount} cap={clan.cap} /><InviteCard onMore={() => setTab('invite')} />
    <div className="cl3-grid3">
      <div className="cl3-card"><h4>{L('KLAN DURUMU', 'CLAN STATUS')}</h4>{meter(L('Motivasyon', 'Motivation'), clan.motivation, 100, `${Math.round(clan.motivation)}`, 'g')}{meter(L('Prestij', 'Prestige'), clan.prestige, 100, `${Math.round(clan.prestige)} · ${pt.name}`, 'y')}{meter(L('Taraftar gücü', 'Fan power'), clan.fans, Math.max(1000, clan.fans), `${N(clan.fans)} · ${ft.name}`, 'b')}</div>
      <div className="cl3-card cl3-war"><h4>{L('KLAN SAVAŞLARI', 'CLAN WARS')}</h4><div className="row" style={{ gap: 10 }}><span className="cl3-warimg" style={{ backgroundImage: `url(${clanImg('war')})` }} aria-hidden /><div className="sp"><b>{activeWar ? L(`${activeWar.size}v${activeWar.size} karşılaşma`, `${activeWar.size}v${activeWar.size} match`) : L('Aktif savaş yok', 'No active war')}</b><div className="sm mut">{activeWar ? (activeWar.status === 'scheduled' ? L('Kadro kilidi bekleniyor', 'Awaiting roster lock') : L('Kadrolar kilitli', 'Rosters locked')) : L('Rakipleri incele', 'Scout rivals')}</div><button className="btn sm" style={{ marginTop: 6 }} onClick={() => setTab('wars')}>{L('Savaş merkezi', 'War center')}</button></div></div></div>
      <div className="cl3-card"><h4>{L('HAFTALIK SIRALAMA', 'WEEKLY RANKING')}</h4>{top.length === 0 ? <p className="sm mut">{L('Bu hafta için sıralama henüz oluşmadı.', 'No ranking for this week yet.')}</p> : top.map((r) => <div key={r.rank} className="row sm" style={{ padding: '2px 0' }}><b style={{ width: 22, color: RANK_COL[r.rank - 1] }}>{r.rank}</b><span className="sp"><FxTag id={r.id} tag={r.tag} /> <b style={{ color: RANK_COL[r.rank - 1] }}>{r.name}</b></span><span className="mut">{r.score}</span></div>)}<button className="lnk" onClick={() => go('clanDiscover')}>{L('Tüm sıralamayı gör', 'Full ranking')} ›</button></div></div>
    <div className="cl3-grid5"><ImgCard img={clanImg('stadium')} title={L('Klan stadyumu', 'Clan stadium')} onClick={() => go('clanStadium')} /><ImgCard img={clanImg('facilities')} title={L('Klan tesisleri', 'Facilities')} onClick={() => go('clanFacilities')} /><ImgCard img={clanImg('staff')} title={L('Klan personeli', 'Staff')} onClick={() => go('clanStaff')} /><ImgCard img={clanImg('sponsors')} title={L('Klan sponsorları', 'Sponsors')} onClick={() => go('clanSponsors')} /><ImgCard img={clanImg('museum')} title={L('Ödül müzesi', 'Trophy museum')} onClick={() => go('prizes')} /></div>
    <div className="cl3-grid3"><button className="cl3-card cl3-link" onClick={() => go('clanTasks')}><h4>{L('GÖREV / BAĞIŞ', 'TASKS / DONATIONS')}</h4><span className="sm mut">{L('Günlük görevler, bağış ve destek', 'Daily tasks, donations and support')} ›</span></button><button className="cl3-card cl3-link" onClick={() => go('clanContrib')}><h4>{L('KATKI SIRALAMASI', 'CONTRIBUTION')}</h4><span className="sm mut">{L('Üye katkıları ve unvanlar', 'Member contribution and titles')} ›</span></button><button className="cl3-card cl3-link" onClick={() => go('clanCalendar')}><h4>{L('KLAN TAKVİMİ', 'CLAN CALENDAR')}</h4><span className="sm mut">{L('Ortak savaş / turnuva saatleri', 'Shared war / tournament times')} ›</span></button></div></>;
}

// ------------------------------------------------------------------ ÜYELER
type SortK = 'rank' | 'contrib' | 'level' | 'active' | 'name';
export function MembersV3({ clan, onChange, effect, aiAuto }: { clan: any; onChange: () => void; effect?: any; aiAuto?: number }) {
  const [aiN, setAiN] = useState(0), [aiTick, setAiTick] = useState(0); const squad = useSquad();
  const notify = useStore((x) => x.notify), go = useStore((x) => x.go); const sess = getSess(); const can = (p: S.Perm) => clan.perms.includes(p);
  const board = useApi<any>('/api/clan/contrib?period=all', []); const [qq, setQq] = useState(''), [sort, setSort] = useState<SortK>('rank'), [det, setDet] = useState<any>(null), [menu, setMenu] = useState(0), [busy, setBusy] = useState(false), [invId, setInvId] = useState(''), [pm, setPm] = useState<any>(null);
  const byId = useMemo(() => { const m = new Map<number, any>(); for (const r of board.d?.sport || []) m.set(r.userId, r); return m; }, [board.d]);
  const act = async (path: string, body: any, okMsg?: string) => { if (busy) return; setBusy(true); const r = await api<any>('POST', path, body); setBusy(false); notify(r.ok ? okMsg || L('Tamam', 'Done') : errText(r.data?.error)); if (r.ok) onChange(); return r.ok; };
  const rows = useMemo(() => { const n = qq.trim().toLocaleLowerCase('tr-TR'); const l = clan.members.filter((m: any) => !n || m.name.toLocaleLowerCase('tr-TR').includes(n)); const key = (m: any) => (sort === 'contrib' ? -(byId.get(m.userId)?.pts || 0) : sort === 'level' ? -m.level : sort === 'active' ? -m.lastActive : 0);
    return l.sort((a: any, b: any) => (sort === 'name' ? a.name.localeCompare(b.name, 'tr') : sort === 'rank' ? S.ROLE_RANK[b.role as S.Role] - S.ROLE_RANK[a.role as S.Role] || a.joinedAt - b.joinedAt : key(a) - key(b))); }, [clan.members, qq, sort, byId]);
  const online = clan.members.filter((m: any) => m.online).length; const fx = effect?.kind && effect.kind !== 'none' ? { kind: effect.kind as S.EffectKind, animated: !!effect.animated } : { kind: 'none' as S.EffectKind, animated: false };
  const outranks = (m: any) => S.ROLE_RANK[clan.role as S.Role] > S.ROLE_RANK[m.role as S.Role];
  return <div className="cl3-card" style={{ padding: 10 }}>
    {clan.applications.length > 0 && <div className="cl3-notice"><b>{L('Bekleyen başvurular', 'Pending applications')} ({clan.applications.length})</b><button className="btn sm" onClick={() => go('clanApps')}>{L('Başvuruları incele', 'Review applications')}</button></div>}
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><b className="gold">{L('ÜYELER', 'MEMBERS')} • {clan.members.length + aiN}/{clan.cap}</b><span className="sp" /><span className="cl3-on">{online} {L('çevrimiçi', 'online')}</span>{can('war') && <AiHireButton auto={!!aiAuto} onChange={() => { setAiTick((x) => x + 1); onChange(); }} />}</div>
    <div className="row" style={{ gap: 6, margin: '8px 0', flexWrap: 'wrap' }}><input className="cl3-search" style={{ flex: 1, minWidth: 140, margin: 0 }} value={qq} onChange={(e) => setQq(e.target.value)} placeholder={L('Üye ara…', 'Search members…')} aria-label={L('Üye ara', 'Search members')} /><Select value={sort} onChange={(e) => setSort(e.target.value as SortK)}>{[['rank', 'Rütbe', 'Rank'], ['contrib', 'Katkı', 'Contribution'], ['level', 'Seviye', 'Level'], ['active', 'Son aktiflik', 'Last active'], ['name', 'Ad', 'Name']].map(([k, a, b]) => <option key={k} value={k}>{L(a, b)}</option>)}</Select></div>
    <div className="cl3-table" role="table"><div className="cl3-th" role="row"><span>{L('Oyuncu', 'Player')}</span><span>{L('Rol', 'Role')}</span><span>{L('Seviye', 'Lv')}</span><span>{L('Katkı', 'Contrib.')}</span><span>{L('Galibiyet', 'Wins')}</span><span>{L('Son aktif', 'Last active')}</span><span /></div>
      {rows.map((m: any) => { const b = byId.get(m.userId); return <div className="cl3-tr" role="row" key={m.userId}><span className="cl3-nmc"><Crest id={clan.crest} size={30} /> <PlayerFx kind={m.userId === sess?.id ? fx.kind : 'none'} animated={m.userId === sess?.id && fx.animated}><b><FxTag id={Number(clan.id) || null} tag={clan.tag} /> <FxName kind="user" id={m.userId}>{m.name}</FxName></b></PlayerFx><RoleBadge role={m.role} size={22} />{squad.has(m.userId) && <SquadIcon size={20} />}</span><span className={m.role === 'leader' ? 'gold' : 'mut'}>{roleName(m.role)}</span><span>{m.level}</span><span>{b ? N(b.pts) : '—'}</span><span>{b ? b.win : '—'}</span><span className={m.online ? 'cl3-on' : 'mut'} title={new Date(m.lastActive).toLocaleString()}>{m.online ? L('Çevrimiçi', 'Online') : ago(m.lastActive)}</span>
        <span style={{ position: 'relative' }}><button className="btn sec sm" aria-label={L('İşlemler', 'Actions')} onClick={() => setMenu(menu === m.userId ? 0 : m.userId)}>⋯</button>{menu === m.userId && <div className="cl3-menu" onClick={() => setMenu(0)}>
          <button onClick={() => setDet({ ...m, b })}>{L('Profil / detay', 'Profile / details')}</button>
          {m.userId !== sess?.id && <ReportBtn kind="user" target={m.userId} label={L('Rapor et', 'Report')} />}
          {can('setRoles') && m.userId !== sess?.id && m.role !== 'leader' && <button onClick={() => setPm(m)}>{L('Yetkiyi düzenle', 'Edit role')}</button>}
          {can('kick') && m.userId !== sess?.id && outranks(m) && <button className="danger" onClick={async () => { if (await askConfirm(L(`${m.name} klandan çıkarılsın mı?`, `Remove ${m.name}?`))) void act('/api/clan/kick', { userId: m.userId }, L('Çıkarıldı', 'Removed')); }}>{L('Klandan çıkar', 'Remove')}</button>}</div>}</span></div>; })}
      {rows.length === 0 && <p className="sm mut">{L('Eşleşen üye yok.', 'No matching members.')}</p>}</div>
    <AiMembers canManage={can('war')} tick={aiTick} onChange={() => { setAiTick((x) => x + 1); onChange(); }} onCount={setAiN} />
    <div className="cl3-card" style={{ marginTop: 10 }}><b className="gold">{L('Üye işlemleri', 'Member actions')}</b><div className="sm mut">{L('Profil, rapor, terfi ve çıkarma yetkine göre üç nokta menüsünde.', 'Profile, report, promote and remove are in the ⋯ menu, per your role.')}</div>
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{can('invite') && <><input className="cl3-search" style={{ width: 130, margin: 0 }} inputMode="numeric" value={invId} onChange={(e) => setInvId(e.target.value.replace(/\D/g, ''))} placeholder={L('Oyuncu no', 'Player id')} aria-label={L('Davet edilecek oyuncu numarası', 'Player id to invite')} /><button className="btn sm" disabled={!invId || busy} onClick={async () => { if (await act('/api/clan/invite', { userId: Number(invId) }, L('Davet gönderildi', 'Invite sent'))) setInvId(''); }}>{L('Davet gönder', 'Send invite')}</button></>}<button className="btn sec sm" onClick={() => go('clanContrib')}>{L('Katkı geçmişi', 'Contribution history')}</button><span className="sp" /><button className="btn sec sm" disabled={busy} onClick={async () => { if (await askConfirm(clan.role === 'leader' && clan.members.length > 1 ? L('Başkan olarak ayrılmak liderliği devreder. Devam?', 'Leaving as leader transfers leadership. Continue?') : L('Klandan ayrılmak istiyor musun?', 'Leave the clan?'))) void act('/api/clan/leave', {}, L('Klandan ayrıldın', 'You left')); }}>{L('Klandan ayrıl', 'Leave clan')}</button></div></div>
    {pm && <PermModal m={pm} clan={clan} onClose={() => setPm(null)} onDone={() => { setPm(null); onChange?.(); }} />}
    {det && <div className="cl3-modal" role="dialog" aria-modal="true" onClick={() => setDet(null)}><div className="cl3-sheet" onClick={(e) => e.stopPropagation()}><div className="row" style={{ gap: 10 }}><Crest id={clan.crest} size={48} /><div className="sp"><b style={{ fontSize: 17 }}><FxTag id={Number(clan.id) || null} tag={clan.tag} /> <FxName kind="user" id={det.userId}>{det.name}</FxName></b><div className="sm mut">{roleName(det.role)} • {L('Menajer sv.', 'Manager lv.')} {det.level}</div></div><button className="btn sec sm" onClick={() => setDet(null)}>✕</button></div>
      <div className="cl3-kv"><span className="mut">{L('Klana katılış', 'Joined')}</span><b>{new Date(det.joinedAt).toLocaleDateString()}</b><span className="mut">{L('Son aktiflik', 'Last active')}</span><b>{det.online ? L('Çevrimiçi', 'Online') : `${ago(det.lastActive)} (${new Date(det.lastActive).toLocaleString()})`}</b><span className="mut">{L('Klan katkısı', 'Contribution')}</span><b>{det.b ? N(det.b.pts) : '—'}</b><span className="mut">{L('Klan galibiyeti', 'Clan wins')}</span><b>{det.b ? det.b.win : '—'}</b></div>
      <p className="sm mut">{L('Gizli taktik, özel finans, cihaz ve hesap bilgileri üyelere gösterilmez.', 'Private tactics, finances, device and account details are never shown.')}</p></div></div>}
  </div>;
}

// ------------------------------------------------------------------ SOHBET
export function ChatV3({ effect }: { effect?: any }) {
  const staff = useStaff((s) => s.me); const canReq = canRequest(staff?.perms); const [cr, setCr] = useState<{ target: number; name: string; mid: string } | null>(null); useEffect(() => { if (!staff) void refreshMe(); }, [staff]);
  const notify = useStore((x) => x.notify); const sess = getSess(); const [tick, setTick] = useState(0); const c = useApi<any[]>('/api/clan/chat', [tick]); const [m, setM] = useState(''), [busy, setBusy] = useState(false), [unseen, setUnseen] = useState(0), [rep, setRep] = useState<any>(null);
  const box = useRef<HTMLDivElement>(null); const atBottom = useRef(true); const last = useRef(''); const fx = effect?.kind && effect.kind !== 'none' ? { kind: effect.kind as S.EffectKind, animated: !!effect.animated } : { kind: 'none' as S.EffectKind, animated: false };
  useEffect(() => { const i = setInterval(() => { if (!document.hidden) setTick((x) => x + 1); }, 6000); return () => clearInterval(i); }, []);
  const list = c.d || [];
  useEffect(() => { const el = box.current; if (!el || !list.length) return; const tl = list[list.length - 1]; const newest = `${tl.ts}-${tl.id}`; if (newest === last.current) return; const first = last.current === ''; last.current = newest; if (first || atBottom.current) el.scrollTop = el.scrollHeight; else setUnseen((u) => u + 1); }, [list]);
  const onScroll = () => { const el = box.current; if (!el) return; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; if (atBottom.current) setUnseen(0); };
  const send = async () => { const body = m.trim(); if (!body || busy) return; setBusy(true); const r = await api<any>('POST', '/api/clan/chat', { body }); setBusy(false); if (r.ok) { setM(''); atBottom.current = true; setTick((x) => x + 1); } else notify(errText(r.data?.error)); };
  const block = async (uid: number) => { const r = await api('POST', '/api/block', { userId: uid }); notify(r.ok ? L('Engellendi', 'Blocked') : errText((r as any).data?.error)); setTick((x) => x + 1); };
  const members = useApi<any>('/api/clan/me', [tick]); const aiM = useApi<any>('/api/clan/ai/members', [Math.floor(tick / 5)]); const mem: any[] = members.d?.clan?.members || []; const rmap = useMemo(() => new Map<number, string>(mem.map((x: any) => [x.userId, x.role])), [mem]);
  /* V4.3.171: sağ üye listesi — botlar dahil; çevrimiçi/aktif olanlar üstte, sonra son aktifliğe göre; "X dk önce aktifti" */
  const side = useMemo(() => { const hu = mem.map((x: any) => ({ key: `u${x.userId}`, userId: x.userId, name: x.name, role: x.role, on: !!x.online, t: x.lastActive || 0, sub: x.online ? L('Çevrimiçi', 'Online') : `${L('Son aktif', 'Active')}: ${ago(x.lastActive)}`, bot: false, logo: '' })); const bots = ((aiM.d?.hires as any[]) || []).map((h: any) => { const act = !(h.status === 'passive' || h.status === 'grace' || h.status === 'ending'); return { key: `b${h.uid}`, userId: h.uid, name: h.name, role: 'member', on: act, t: 0, sub: act ? L('Yapay zekâ • Aktif', 'AI • Active') : h.status === 'ending' ? L('Yapay zekâ • Ayrılıyor', 'AI • Leaving') : L('Yapay zekâ • Pasif', 'AI • Passive'), bot: true, logo: h.logo || '' }; }); return [...hu, ...bots].sort((a, b) => (Number(b.on) - Number(a.on)) || (b.t - a.t) || (Number(a.bot) - Number(b.bot)) || String(a.name).localeCompare(String(b.name), 'tr')); }, [mem, aiM.d]);
  return <div className="cl3-chat">{cr && <CaseRequest target={cr.target} name={cr.name} mid={cr.mid} onClose={() => setCr(null)} />}<div className="cl3-chatmain"><Status loading={c.loading && !c.d} err={c.err} />
    <div className="cl3-msgs" ref={box} onScroll={onScroll} role="log" aria-live="polite">{list.length === 0 && !c.loading && <p className="sm mut">{L('Henüz mesaj yok. İlk mesajı sen yaz.', 'No messages yet.')}</p>}
      {list.map((x: any) => { const mine = x.uid === sess?.id; const sys = x.uid === 0 || x.system; return sys ? <div key={`${x.ts}-${x.id}`} className="cl3-sys">{String(x.body)}</div> : <div key={`${x.ts}-${x.id}`} className={`cl3-bub ${mine ? 'me' : ''}`}><div className="sm"><PlayerFx kind={mine ? fx.kind : 'none'} animated={mine && fx.animated}><FxName kind="user" id={x.uid}><b>{x.name}</b></FxName></PlayerFx>{rmap.has(x.uid) && <RoleBadge role={rmap.get(x.uid)} size={18} />}{!mine && canReq && x.mid && <button className="btn sm sec" style={{ minHeight: 24, padding: '0 6px', marginLeft: 6 }} aria-label="Ceza talebi" title="Ceza talebi oluştur" onClick={() => setCr({ target: x.uid, name: x.name, mid: x.mid })}>⚖</button>} <small className="mut">{new Date(x.ts || x.at || 0).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><div className="cl3-txt">{String(x.body)}</div>{!mine && <div className="cl3-acts"><ReportBtn kind="user" target={x.uid} label="⚑" /><button className="btn sec sm" onClick={() => block(x.uid)} aria-label={L('Engelle', 'Block')}>⛔</button></div>}</div>; })}</div>
    {unseen > 0 && <button className="cl3-new" onClick={() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; setUnseen(0); }}>↓ {unseen} {L('yeni mesaj', 'new')}</button>}
    <div className="cl3-compose"><input value={m} maxLength={300} onChange={(e) => setM(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={L('Mesaj yaz…', 'Type a message…')} aria-label={L('Mesaj', 'Message')} /><button className="btn sm" disabled={!m.trim() || busy} onClick={send}>{busy ? '…' : L('Gönder', 'Send')}</button></div></div>
    <aside className="cl3-side"><b className="gold">{L('ÜYELER', 'MEMBERS')} • {side.length}</b>{side.map((x: any) => <div key={x.key} className="cl3-sd"><i className={`cl3-dot ${x.on ? 'on' : ''}`} />{x.logo ? <AiLogo logo={x.logo} size={20} /> : null}<span className="cl3-sdn"><span className="cl3-sdnm">{x.bot ? x.name : <FxName kind="user" id={x.userId}>{x.name}</FxName>}</span><small className={x.on ? 'cl3-on' : 'mut'}>{x.sub}</small></span>{x.bot ? <AiBadge /> : <RoleBadge role={x.role} size={18} />}</div>)}</aside>{rep && null}</div>;
}

// ------------------------------------------------------------------ HABERLER
const NEWS_ICON: Record<string, string> = { member_join: '➕', member_leave: '➖', member_kick: '🚪', role_change: '🎖️', leader_change: '👑', task_done: '✅', big_donation: '💰', tournament_reg: '🏆', tournament_result: '🏅', war_scheduled: '⚔️', war_result: '⚔️', announcement: '📣', facility: '🏟️' };
const NEWS_GRP: [string, string, string, string[]][] = [['all', 'Tümü', 'All', []], ['members', 'Üyeler', 'Members', ['member_join', 'member_leave', 'member_kick', 'role_change', 'leader_change']], ['war', 'Savaş/Turnuva', 'War/Cup', ['war_scheduled', 'war_result', 'tournament_reg', 'tournament_result']], ['money', 'Bağış/Tesis', 'Money/Facility', ['big_donation', 'task_done', 'facility', 'center_upgrade']]];
const KI = (n: string, z = 34) => <img className="ki" src={`./assets/klan-ikon/${n}.webp`} width={z} height={z} alt="" aria-hidden loading="lazy" />;
const NIC: Record<string, string> = { war_result: '01_savas_tamamlandi', war_scheduled: '03_savas_planlandi', member_join: '02_yeni_uye_katildi', big_donation: '04_klan_bagisi', task_done: '09_gorev_odulu', center_upgrade: '05_haftalik_hedef' };
const NIC_FALL: Record<string, string> = { member_leave: 'friends', member_kick: 'friends', role_change: 'crown', leader_change: 'crown', tournament_reg: 'trophy', tournament_result: 'trophy', facility: 'star', league_promotion: 'trend', league_relegation: 'trend' };
const NTITLE: Record<string, string> = { member_join: 'Yeni üye katıldı', member_leave: 'Üye ayrıldı', member_kick: 'Üye klandan çıkarıldı', role_change: 'Rol değişti', leader_change: 'Yeni başkan', leader_changed: 'Yeni başkan', task_done: 'Görev tamamlandı', big_donation: 'Klan bağışı', tournament_reg: 'Turnuva kaydı', tournament_result: 'Turnuva sonucu', war_scheduled: 'Savaş planlandı', war_result: 'Savaş tamamlandı', center_upgrade: 'Tesis geliştirildi', league_promotion: 'Lig yükselişi', league_relegation: 'Lig düşüşü', facility: 'Tesis geliştirildi' };
const NROLE: Record<string, string> = { leader: 'Başkan', deputy: 'Başkan Yardımcısı', war: 'Savaş Sorumlusu', finance: 'Finans Sorumlusu', mod: 'Klan Moderatörü', officer: 'Klan Moderatörü', member: 'Üye' };
const nfm = (n: number) => Math.round(n).toLocaleString('tr-TR'); const fdt = (ts: number) => { if (!ts) return '—'; const x = new Date(ts); return `${x.toLocaleDateString('tr-TR')} ${x.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`; };
/** Haber açıklaması: yalnız sunucudaki gerçek alanlardan; alan yoksa uydurma yok. */
export function newsText(x: any): string[] {
  const d = x.data || {}; const who = d.memberName || d.name || ''; const out: string[] = [];
  switch (x.type) {
    case 'war_result': { const r = d.result === 'W' ? 'Galibiyet' : d.result === 'L' ? 'Mağlubiyet' : d.result === 'D' ? 'Beraberlik' : ''; out.push(`Rakip: ${d.opponent || '—'}${d.size ? ` • ${d.size}v${d.size}` : ''}`); if (r) out.push(`${r}${typeof d.mine === 'number' && typeof d.theirs === 'number' ? ` ${d.mine}-${d.theirs}` : ''}`); const rw = [d.gold > 0 ? `+${nfm(d.gold)} Altın` : '', d.pts > 0 ? `+${nfm(d.pts)} puan` : ''].filter(Boolean); if (rw.length) out.push(`Ödül: ${rw.join(', ')}`); break; }
    case 'war_scheduled': out.push(`Rakip: ${d.opponent || '—'}${d.size ? ` • ${d.size}v${d.size}` : ''}`); if (d.startAt) out.push(`Planlanan: ${fdt(d.startAt)}`); out.push(d.startAt && d.startAt > Date.now() ? 'Durum: Hazırlık bekleniyor' : 'Durum: Planlandı'); break;
    case 'member_join': out.push(`${who || 'Bir üye'} klana katıldı${x.role && x.role !== 'member' ? ` • Rol: ${NROLE[x.role] || x.role}` : ''}`); if (d.inviter) out.push(`Davet eden: ${d.inviter}`); break;
    case 'member_leave': out.push(`${who || 'Bir üye'} klandan ayrıldı`); break;
    case 'member_kick': out.push(`${who || 'Bir üye'} klandan çıkarıldı`); break;
    case 'big_donation': out.push(`${who || 'Bir üye'} klan kasasına ${nfm(d.amount || 0)} Altın bağışladı`); if (d.entry) out.push(`İşlem no: ${d.entry}`); break;
    case 'center_upgrade': out.push(`${d.facility || 'Klan merkezi'}: Seviye ${d.from ?? d.level - 1} → ${d.level}`); break;
    case 'tournament_result': out.push(`Sıralama: ${d.rank ?? '—'}${d.perPerson ? ` • Kişi başı ödül: ${nfm(d.perPerson)} Altın` : ''}`); break;
    case 'league_promotion': case 'league_relegation': if (d.tier) out.push(`Lig: ${d.tier}`); break;
    default: { const t = [d.text, d.note].filter(Boolean).join(' • '); if (t) out.push(t); }
  }
  return out;
}
const nlink = (x: any): CTab | undefined => (x.type.startsWith('war') ? 'wars' : x.type.startsWith('tournament') ? 'tournaments' : x.type === 'member_join' || x.type === 'role_change' || x.type === 'leader_change' ? 'members' : x.type === 'big_donation' ? 'finance' : undefined);
function AnnPanel() {
  const a = useApi<any>('/api/clan/announcements', []); const notify = useStore((x) => x.notify); const [ed, setEd] = useState<{ id?: string; title: string; text: string } | null>(null); const [busy, setBusy] = useState(false); const [menu, setMenu] = useState<string | null>(null); const [err, setErr] = useState('');
  const d = a.d; const can = !!d?.canManage;
  const save = async () => { if (!ed || busy) return; setBusy(true); setErr(''); const r: any = ed.id ? await api('PUT', `/api/clan/announcements/${ed.id}`, { title: ed.title, text: ed.text }) : await api('POST', '/api/clan/announcements', { title: ed.title, text: ed.text }); setBusy(false); if (r.ok) { notify(L('Duyuru kaydedildi', 'Saved')); setEd(null); a.reload(); } else setErr(r.data?.error === 'private_detail' ? 'Metin özel ayrıntı içeremez.' : errText(r.data?.error)); };
  const del = async (id: string) => { if (!(await askConfirm('Bu duyuru silinsin mi?', { ok: 'Sil', no: 'Vazgeç' }))) return; const r: any = await api('DELETE', `/api/clan/announcements/${id}`); notify(r.ok ? 'Duyuru silindi' : errText(r.data?.error)); if (r.ok) a.reload(); };
  const pin = async (x: any) => { const r: any = await api('POST', `/api/clan/announcements/${x.id}/pin`, { pinned: !x.pinned }); notify(r.ok ? (x.pinned ? 'Sabitleme kaldırıldı' : 'Duyuru sabitlendi') : errText(r.data?.error)); if (r.ok) a.reload(); };
  return <aside className="nw-ann" aria-label="Klan duyuruları"><div className="nw-ah"><b className="gold">Klan duyuruları</b>{can && <button className="btn sm" onClick={() => setEd({ title: '', text: '' })}>+ Duyuru yayınla</button>}</div>
    <div className="nw-al">
      <Status loading={a.loading && !d} err={a.err} />
      {d && d.items.length === 0 && <p className="sm mut">Henüz duyuru yok.</p>}
      {d?.items.map((x: any) => <article key={x.id} className={`nw-a${x.pinned ? ' pin' : ''}`}><div className="nw-ai">{KI(x.pinned ? '07_sabit_duyuru' : '06_duyuru', 34)}</div><div className="nw-at">{x.pinned && <small className="gold">Sabit duyuru</small>}{x.title && <b>{x.title}</b>}<p>{x.text}</p><small className="mut">{x.name || '—'}{x.role ? <> <RoleBadge role={x.role} size={16} /> {NROLE[x.role] || x.role}</> : null} • {fdt(x.ts)}{x.editedAt ? ' • düzenlendi' : ''}</small></div>
        {can && !x.legacy && <div className="nw-am"><button className="btn sec sm" aria-label="Duyuru işlemleri" aria-expanded={menu === x.id} onClick={() => setMenu(menu === x.id ? null : x.id)}>⋮</button>{menu === x.id && <div className="nw-menu" role="menu"><button role="menuitem" onClick={() => { setMenu(null); void pin(x); }}>{x.pinned ? 'Sabiti kaldır' : 'Sabitle'}</button><button role="menuitem" onClick={() => { setMenu(null); setEd({ id: x.id, title: x.title || '', text: x.text }); }}>Düzenle</button><button role="menuitem" onClick={() => { setMenu(null); void del(x.id); }}>Sil</button></div>}</div>}</article>)}
    </div>
    {!can && <p className="sm mut nw-ro">Duyuruları başkan ve yetkililer yayınlar.</p>}
    {ed && <Modal onClose={() => setEd(null)}><div className="nw-form" role="dialog" aria-label="Duyuru"><b className="gold">{ed.id ? 'Duyuruyu düzenle' : 'Duyuru yayınla'}</b>
      <label className="sm">Başlık (isteğe bağlı)<input value={ed.title} maxLength={60} onChange={(e) => setEd({ ...ed, title: e.target.value })} /></label>
      <label className="sm">Metin<textarea value={ed.text} maxLength={400} rows={5} onChange={(e) => setEd({ ...ed, text: e.target.value })} /></label><small className="mut">{ed.text.length}/400</small>
      {err && <p className="sm" style={{ color: '#ff6b6b' }} role="alert">{err}</p>}
      <div className="row" style={{ gap: 8 }}><button className="btn sec" onClick={() => setEd(null)}>Vazgeç</button><button className="btn" disabled={!ed.text.trim() || busy} onClick={() => void save()}>{ed.id ? 'Kaydet' : 'Yayınla'}</button></div></div></Modal>}
  </aside>;
}
export function NewsV3({ clan, onTab }: { clan: any; onTab: (t: CTab) => void }) {
  const n = useApi<any>('/api/clan/news', []); const [g, setG] = useState('all'), [pg, setPg] = useState(1); void clan;
  const types = NEWS_GRP.find((x) => x[0] === g)![3]; const list: any[] = Array.isArray(n.d) ? n.d : []; const all = list.filter((x) => !types.length || types.includes(x.type) || (g === 'war' && x.type.startsWith('tournament'))).sort((a, b) => b.ts - a.ts); const pages = Math.max(1, Math.ceil(all.length / 12)); const rows = all.slice((pg - 1) * 12, pg * 12);
  return <div className="nw"><section className="nw-feed" aria-label="Klan haberleri"><div className="cl3-tabs sm" role="tablist">{NEWS_GRP.map(([k, a, b]) => <button key={k} role="tab" aria-selected={g === k} className={g === k ? 'on' : ''} onClick={() => { setG(k); setPg(1); }}>{L(a, b)}</button>)}</div>
    <div className="nw-fl">
      {n.err && !n.d && <div className="card kx-err"><p className="sm">{n.err}</p><button className="btn sm" onClick={() => n.reload()}>Tekrar dene</button></div>}
      <Status loading={n.loading && !n.d} err="" />
      {n.d && rows.length === 0 && <p className="sm mut">Bu filtrede haber yok.</p>}
      {rows.map((x) => { const l = nlink(x); const tx = newsText(x); return <article key={x.id} className="nw-n"><div className="nw-ni">{NIC[x.type] ? KI(NIC[x.type], 40) : <Icon name={NIC_FALL[x.type] || 'star'} size={26} />}</div>
        <div className="nw-nt"><b>{NTITLE[x.type] || x.type}</b>{tx.map((t, i) => <span key={i} className="sm">{t}</span>)}<small className="mut">{fdt(x.ts)}</small></div>
        {l && <button className="btn sec sm nw-det" onClick={() => onTab(l)}>Detay</button>}</article>; })}
      {pages > 1 && <div className="row" style={{ justifyContent: 'center', gap: 8 }}><button className="btn sec sm" disabled={pg <= 1} onClick={() => setPg(pg - 1)} aria-label="Önceki sayfa">‹</button><span className="sm mut">{pg}/{pages}</span><button className="btn sec sm" disabled={pg >= pages} onClick={() => setPg(pg + 1)} aria-label="Sonraki sayfa">›</button></div>}
    </div></section><AnnPanel /></div>;
}

export { Icon, useCallback };

export function SimCrest({ logo, size = 40 }: { logo: string; size?: number }) { return <img src={`./assets/ai-crests/${logo}.webp`} alt="" width={size} height={size} loading="lazy" style={{ objectFit: 'contain', flex: '0 0 auto' }} onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />; }
/** Simülasyon klan ayrıntısı: gerçek sunucu verisi (aynı kaynak). */
function SimClanView({ c, why, onClose, onApply }: { c: any; why: string; onClose: () => void; onApply: () => void }) {
  return <div className="cl3-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="cl3-sheet" style={{ maxWidth: 520, maxHeight: '92vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
    <div className="row" style={{ gap: 10 }}><SimCrest logo={c.logo} size={56} /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm gold" style={{ fontSize: 18 }}>[{c.tag}] {c.name}</b><div className="sm mut">{L('Seviye', 'Level')} {c.level} • #{c.rank}</div></div><button className="btn sec sm" onClick={onClose} aria-label={L('Kapat', 'Close')}>✕</button></div>
    <p className="sm" style={{ margin: '8px 0' }}>{c.desc}</p>
    <StatCard s={c.stat} rank={c.rank} members={c.memberCount} cap={c.cap} trophies={c.trophies} sim />
    <div className="cl3-grid3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>{[[L('Üye', 'Members'), `${c.memberCount}/${c.cap}`], [L('Haftalık puan', 'Weekly points'), N(c.points)], [L('Kupa', 'Trophies'), c.trophies], [L('Klan kasası', 'Treasury'), N(c.treasury)], [L('Savaş G/M', 'War W/L'), `${c.warW}/${c.warL}`], [L('Katılım', 'Join'), `${modeName(c.joinMode)}${c.minLevel ? ` • ${L('min. sv.', 'min lv.')} ${c.minLevel}` : ''}`]].map(([a, b]) => <div key={String(a)} className="cl3-stat"><b>{b}</b><small>{a}</small></div>)}</div>
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 10 }}><button className="btn sec" onClick={onClose}>{L('Kapat', 'Close')}</button><button className="btn" disabled={!!why} onClick={onApply}>{why || L('Başvur', 'Apply')}</button></div></div></div>;
}
