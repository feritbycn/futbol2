// V3.9 Premium Klan Merkezi: keşfet/arama, klan kurma penceresi, kimlik bandı, görselli kartlar, üyeler tablosu, sohbet, haberler, finans, sekme çubuğu.
// Tüm veri gerçek sunucu API'lerinden gelir (örnek PNG'ler yalnızca yerleşim referansıdır). Yeni çeviri anahtarı eklemez: L(tr, en).
import { FxName, FxTag, LastWeekBadge } from '../ui/FxName';
import { RoleBadge, PrioIcon, usePriority, roleTitle, roleKey, ROLE_DESC } from '../ui/ClanBadges';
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
import { ApplyModal, MyApps, InviteBox } from './clanApplyUi';
import { WarPerf, Nums } from '../ui/WarPerf';
import { StatLine, StatCard, ActBar, successTxt } from '../ui/ClanStatChips';
import { AiHireButton, AiMembers, AiLogo } from './clanAiHire';
import { TLogo } from './clanWars';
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
/** Ortak klan menüsü: tek satır, dar ekranda yatay kayar; Yönetim en sağda dişli simgesiyle. */
export function TabRow({ tab, set, tabs, badge }: { tab: CTab; set: (t: CTab) => void; tabs: [CTab, string][]; badge?: Partial<Record<CTab, number>> }) {
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const el = box.current, on = el?.querySelector('.on') as HTMLElement | null; if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2); }, [tab]);
  return <div className="cl3-tabs ko-tabs" role="tablist" ref={box}>{tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={`${tab === k ? 'on' : ''}${k === 'manage' ? ' ko-mg' : ''}`} onClick={() => set(k)}>{k === 'manage' && <Icon name="gear" size={15} />}{n}{badge?.[k] ? <i>{badge[k]}</i> : null}</button>)}</div>;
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
    {items.map((c, i) => <div key={c.id} className={`cl3-row top${i + 1}`} style={{ flexWrap: 'nowrap' }}><b className="cl3-rk" style={{ color: RANK_COL[i] }}>{['🥇', '🥈', '🥉'][i]}</b><Crest id={c.crest} size={40} /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm" style={{ color: RANK_COL[i] }}>[{c.tag}] {c.name}</b><small className="mut">{c.calculating ? L('Puanlar hesaplanıyor', 'Calculating') : `${N(c.points)} ${L('puan', 'pts')}`} • {c.wins} {L('galibiyet', 'wins')}</small></div></div>)}</div>
    {mw && mw.wins > 0 && <div className="sm mut" style={{ marginTop: 6 }}>{L('En çok galibiyet', 'Most wins')}: <b>[{mw.tag}] {mw.name}</b> ({mw.wins})</div>}</div>;
}

// Geri dönüşte arama/filtre korunur (modül düzeyinde).
const DF = { filter: 'all', free: false, lv: '', pts: 0, mem: 0, joinable: false, active: false, sort: 'points' };
const DS = { view: 'discover' as 'discover' | 'mine', q: '', f: { ...DF } };
const LVS: [string, string][] = [['', 'Tüm seviyeler'], ['1-4', '1–4'], ['5-9', '5–9'], ['10-14', '10–14'], ['15-', '15+']];
const DSIZE = 20;
/** Sunucu arama adresi (tek kaynak: /api/clans/search). Tek harfle arama yapılmaz. */
export function discoverPath(q: string, f: typeof DF, page: number): string {
  const [a, b] = f.lv.split('-'); const p: string[] = [`q=${encodeURIComponent(q.length === 1 ? '' : q)}`, `filter=${f.filter}`, `sort=${f.sort}`, `page=${page}`, `limit=${DSIZE}`];
  if (f.free) p.push('free=1'); if (f.joinable) p.push('joinable=1'); if (f.active) p.push('active=1'); if (a) p.push(`minLevel=${a}`); if (b) p.push(`maxLevel=${b}`); if (f.pts) p.push(`minPoints=${f.pts}`); if (f.mem) p.push(`minMembers=${f.mem}`); return `/api/clans/search?${p.join('&')}`;
}
/** Katılım durumu: buton/rozet yazısı ve basılabilir mi. Kurallar sunucuda ayrıca denetlenir. */
export function joinState(c: any, o: { inClan: boolean; level: number; invited?: boolean }): { t: string; can: boolean; c: 'g' | 'y' | 'r' | 'b' } {
  if (c.mine) return { t: L('Klanın', 'Your clan'), can: false, c: 'y' }; if (c.full) return { t: L('Klan Dolu', 'Clan Full'), can: false, c: 'r' }; if (c.joinMode === 'invite' && !o.invited) return { t: L('Davet Gerekli', 'Invite Required'), can: false, c: 'b' };
  if (c.applied) return { t: L('Başvuruldu', 'Applied'), can: false, c: 'y' }; if (c.minLevel > o.level) return { t: L(`Seviye ${c.minLevel} gerekir`, `Level ${c.minLevel} needed`), can: false, c: 'r' };
  return c.joinMode === 'approval' ? { t: o.inClan ? L('Başvurulu', 'By application') : L('Başvuru Yap', 'Apply'), can: !o.inClan, c: 'b' } : { t: o.inClan ? L('Açık', 'Open') : L('Klana Katıl', 'Join Clan'), can: !o.inClan, c: 'g' };
}
export function Discover({ hasClan, onJoined }: { hasClan: boolean; onJoined: () => void }) {
  const cd = useClanCd(); const save = useStore((x) => x.save), goTo = useStore((x) => x.go), pr: any = useStore((x) => x.params) || {}; const lvl = save?.managerLevel ?? 1;
  const [view, setView] = useState<'discover' | 'mine'>(DS.view), [q, setQ] = useState(() => (typeof pr.q === 'string' ? pr.q : DS.q)), [dq, setDq] = useState(() => (typeof pr.q === 'string' ? pr.q : DS.q).trim()), [f, setF] = useState(DS.f), [page, setPage] = useState(1), [create, setCreate] = useState(false), [fOpen, setFOpen] = useState(!!pr.filter), [simV, setSimV] = useState<any>(null), [applyTo, setApplyTo] = useState<any>(null), [tick, setTick] = useState(0);
  const [acc, setAcc] = useState<{ key: string; items: any[] }>({ key: '', items: [] });
  useEffect(() => { Object.assign(DS, { view, q, f }); }, [view, q, f]);
  useEffect(() => { const i = setTimeout(() => { const v = q.trim(); if (v !== dq) { setDq(v); setPage(1); } }, 400); return () => clearTimeout(i); }, [q]); // eslint-disable-line
  const up = (x: Partial<typeof DF>) => { setF({ ...f, ...x }); setPage(1); }; const key = discoverPath(dq, f, 0) + tick; const path = view === 'mine' ? '' : discoverPath(dq, f, page);
  const list = useApi<any>(path, [tick]); const pend = useApi<any[]>('/api/clan/applications/mine', [tick]); const pendN = (pend.d || []).filter((x) => x.status === 'pending').length; const d = list.d;
  /* kademeli yükleme: sayfalar eklenir, aynı klan ikinci kez listelenmez */
  useEffect(() => { if (!d?.items || list.loading) return; setAcc((o) => { const base = d.page > 1 && o.key === key ? o.items : []; const m = new Map(base.map((c) => [String(c.id), c])); for (const c of d.items) m.set(String(c.id), c); return { key, items: [...m.values()] }; }); }, [d, list.loading]); // eslint-disable-line
  const items = acc.items; const n = [f.filter !== 'all', f.free, !!f.lv, !!f.pts, !!f.mem, f.joinable, f.active, f.sort !== 'points'].filter(Boolean).length; const inClan = hasClan || items.some((c) => c.mine);
  const st = (c: any) => joinState(c, { inClan, level: lvl, invited: !!d?.invite }); const look = (c: any) => (c.sim ? setSimV(c) : goTo('clanView', { id: c.id, code: d?.invite?.code }));
  const chip = (on: boolean, t: string, fn: () => void) => <button type="button" className={`kd-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={fn}>{t}</button>;
  const sel = (lb: string, v: string, o: [string, string][], fn: (v: string) => void) => <label>{lb}<Select value={v} onChange={(e) => fn(e.target.value)}>{o.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select></label>;
  return <div className="cl3 kd">
    <div className="kd-top">
      <label className="kd-q"><Icon name="search" size={18} /><input type="search" enterKeyHint="search" value={q} maxLength={40} onChange={(e) => { setQ(e.target.value); if (view === 'mine') setView('discover'); }} placeholder={L('Klan adı, TAG veya klan kodu', 'Clan name, TAG or code')} aria-label={L('Klan ara', 'Search clans')} />{q && <button type="button" onClick={() => setQ('')} aria-label={L('Temizle', 'Clear')}><Icon name="close" size={14} /></button>}</label>
      <button type="button" className={`btn sec sm${fOpen ? ' on' : ''}`} aria-expanded={fOpen} onClick={() => setFOpen(!fOpen)}><FIcon /> {L('Filtrele', 'Filter')}{n > 0 && <em>{n}</em>}</button>
      <button type="button" className={`btn sec sm${view === 'mine' ? ' on' : ''}`} onClick={() => setView(view === 'mine' ? 'discover' : 'mine')}>{view === 'mine' ? L('Klanlar', 'Clans') : L('Başvurularım', 'My applications')}{pendN > 0 && <em>{pendN}</em>}</button>
      {inClan ? <button type="button" className="btn sec sm" onClick={() => goTo('clan')}>{L('Klanıma dön', 'My clan')}</button> : <button type="button" className="btn sm" onClick={() => setCreate(true)}>+ {L('Klan Kur', 'Create clan')}</button>}
    </div>
    {view === 'mine' ? <MyApps onGo={(id) => goTo('clanView', { id })} /> : <>
      <div className="kd-chips">{chip(!f.joinable && !f.active, L('Tümü', 'All'), () => up({ joinable: false, active: false }))}{chip(f.joinable, L('Katılınabilir', 'Joinable'), () => up({ joinable: !f.joinable }))}{chip(f.active, L('Aktif klanlar', 'Active clans'), () => up({ active: !f.active }))}{sel(L('Seviye', 'Level'), f.lv, LVS, (v) => up({ lv: v }))}<span className="sp" />{d && <small className="mut">{L(`${d.total} klan`, `${d.total} clans`)}</small>}</div>
      {fOpen && <div className="kd-f">{sel(L('Katılım türü', 'Join type'), f.filter, [['all', L('Hepsi', 'Any')], ['open', L('Açık', 'Open')], ['approval', L('Başvurulu', 'By application')], ['invite', L('Davetli', 'Invite only')]], (v) => up({ filter: v }))}
        {sel(L('En az haftalık puan', 'Min weekly points'), String(f.pts), [['0', L('Hepsi', 'Any')], ['100', '100+'], ['1000', '1.000+'], ['10000', '10.000+'], ['50000', '50.000+']], (v) => up({ pts: Number(v) }))}{sel(L('En az üye', 'Min members'), String(f.mem), [['0', L('Hepsi', 'Any')], ['5', '5+'], ['10', '10+'], ['20', '20+'], ['30', '30+']], (v) => up({ mem: Number(v) }))}
        {sel(L('Sırala', 'Sort'), f.sort, [['points', L('Haftalık puan', 'Weekly points')], ['level', L('Klan seviyesi', 'Clan level')], ['members', L('Üye sayısı', 'Members')], ['wins', L('Galibiyet', 'Wins')], ['name', L('Ad (A–Z)', 'Name')]], (v) => up({ sort: v }))}{chip(f.free, L('Boş kontenjanı var', 'Has free slots'), () => up({ free: !f.free }))}{n > 0 && <button type="button" className="lnk" onClick={() => { setF({ ...DF }); setPage(1); }}>{L('Filtreleri temizle', 'Clear filters')}</button>}</div>}
      {d?.calculating && <p className="sm gold" style={{ margin: 0 }}>{L('Puanlar hesaplanıyor; haftalık sıra ve puanlar hesaplama bitince görünecek.', 'Points are being calculated; weekly ranks appear when finished.')}</p>}
      {list.err && <div className="card row" style={{ gap: 8 }}><span className="sm sp">{list.err}</span><button className="btn sec sm" onClick={() => list.reload()}>{L('Tekrar dene', 'Retry')}</button></div>}
      {!items.length && list.loading && <p className="sm mut" role="status">{L('Klanlar yükleniyor…', 'Loading clans…')}</p>}
      {d && !list.loading && !list.err && d.total === 0 && <p className="card center mut" role="status">{L('Aramana uygun klan bulunamadı.', 'No clan matches your search.')}</p>}
      <div className="kd-g">{d?.total !== 0 && items.map((c) => { const s = st(c); return <article key={c.id} className={`kd-c${c.mine ? ' mine' : ''}`}>
        <button type="button" className="kd-m" onClick={() => look(c)} aria-label={L(`${c.name} klanını incele`, `View ${c.name}`)}>{c.sim ? <SimCrest logo={c.logo} size={46} /> : <Crest id={c.crest} size={46} />}<span className="kd-n"><b>{c.name}</b><small><i>[{c.tag}]</i> {L('Seviye', 'Level')} {c.level}{c.mine && <em>{L('Klanın', 'Your clan')}</em>}</small></span></button>
        <dl><div><dt>{L('Toplam üye', 'Total members')}</dt><dd>{c.memberCount}/{c.cap}</dd></div><div><dt>{L('Bu haftaki sıra', 'Rank this week')}</dt><dd><WeekRank rank={c.rank} calc={c.calculating} /></dd></div><div><dt>{L('Haftalık puan', 'Weekly pts')}</dt><dd className="gold">{c.calculating ? '—' : N(c.points)}</dd></div></dl>
        <div className="kd-a">{s.can ? <button type="button" className="btn sm" disabled={cd.active} title={cd.active ? cd.text : undefined} onClick={() => setApplyTo(c)}>{cd.active ? cd.text : s.t}</button> : <span className={`kd-s ${s.c}`}>{s.t}</span>}<button type="button" className="btn sec sm" onClick={() => look(c)}>{L('İncele', 'View')}</button></div></article>; })}</div>
      {d && d.page < d.pages && <button type="button" className="btn sec sm kd-more" disabled={list.loading} onClick={() => setPage(d.page + 1)}>{list.loading ? L('Yükleniyor…', 'Loading…') : L(`Daha fazla göster (${items.length}/${d.total})`, `Show more (${items.length}/${d.total})`)}</button>}
      {items.some((c) => c.sim) && <small className="mut">{L('Listede simülasyon klanları da yer alır; onlara yaptığın başvuru gerçek hesabınla değerlendirilir ve kabul edilirse gerçek üyelik oluşur.', 'The list also includes simulation clans; applications to them are real and create a real membership when accepted.')}</small>}</>}
    {simV && <SimClanView c={simV} why={((s) => (s.can ? (cd.active ? cd.text : '') : inClan && !simV.mine ? L('Zaten bir klandasın', 'Already in a clan') : s.t))(st(simV))} onClose={() => setSimV(null)} onApply={() => { setApplyTo(simV); setSimV(null); }} />}
    {create && <CreateClanModal onClose={() => setCreate(false)} onDone={onJoined} />}
    {applyTo && <ApplyModal clan={applyTo} invite={d?.invite ? { code: d.invite.code, inviterName: d.invite.inviterName } : null} onClose={() => setApplyTo(null)} onDone={(r) => { setApplyTo(null); setPage(1); setTick((x) => x + 1); if (r.status === 'joined') onJoined(); }} />}
  </div>;
}
export const FIcon = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z" /></svg>;
/** Klan Keşfet'e giden tek buton (Sıralamalar ve Klan Genel Bakış aynı ekranı açar). */
export function DiscoverBtn() { const go = useStore((x) => x.go); return <button type="button" className="btn sm kd-btn" onClick={() => go('clanDiscover')}><Icon name="search" size={16} /> {L('Klan Keşfet', 'Discover Clans')}</button>; }
/** Sıralamalar > Klanlar üstündeki arama: gönderilince Klan Keşfet açılır (her harfte istek yok). */
export function ClanSearchBar() {
  const go = useStore((x) => x.go); const [q, setQ] = useState(''); return <form className="kd-top kd-rk" role="search" onSubmit={(e) => { e.preventDefault(); go('clanDiscover', { q: q.trim() }); }}><label className="kd-q"><Icon name="search" size={18} /><input type="search" enterKeyHint="search" maxLength={40} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Klan adı, TAG veya klan kodu', 'Clan name, TAG or code')} aria-label={L('Klan ara', 'Search clans')} />{q.trim() && <button type="submit" className="kd-go">{L('Ara', 'Search')}</button>}</label><DiscoverBtn /><button type="button" className="btn sec sm kd-fi" aria-label={L('Filtrele', 'Filter')} title={L('Filtrele', 'Filter')} onClick={() => go('clanDiscover', { q: q.trim(), filter: true })}><FIcon /></button></form>;
}
export const MEDAL = ['#f6c647', '#cfd6e4', '#cd8b4a'];
/** "Bu haftaki sıra" değeri: sunucudaki güncel haftalık sıra; ilk üç altın/gümüş/bronz. */
export function WeekRank({ rank, calc }: { rank?: number; calc?: boolean }) {
  if (calc) return <span className="kd-nr">{L('Hesaplanıyor', 'Calculating')}</span>; if (!rank || rank < 1) return <span className="kd-nr">{L('Henüz sıralamada değil', 'Not ranked yet')}</span>;
  return <span style={rank <= 3 ? { color: MEDAL[rank - 1] } : undefined}>#{rank}</span>;
}
/** Klan detayındaki dört bilgi kutusu. Gerçek/yapay zekâ üye ayrımı burada gösterilmez; toplam üye sunucudan gelir. */
export function ClanFacts({ total, rank, calc, mode, minLevel }: { total: number; rank?: number; calc?: boolean; mode: string; minLevel?: number }) {
  const R = (k: string, v: React.ReactNode) => <div><dt>{k}</dt><dd>{v}</dd></div>;
  return <dl className="kd-facts">{R(L('Toplam üye', 'Total members'), total)}{R(L('Bu haftaki sıra', 'Rank this week'), <WeekRank rank={rank} calc={calc} />)}{R(L('Katılım', 'Joining'), modeName(mode))}{R(L('En az menajer seviyesi', 'Min manager level'), minLevel || L('Şart yok', 'None'))}</dl>;
}

// ------------------------------------------------------------------ GENEL BAKIŞ
export function IdentityBand({ clan, rank }: { clan: any; rank: string }) {
  const lv = clan.center?.level ?? clan.centerLevel ?? 1; const nx = clan.center?.nextCapAt; const fill = clan.cap ? Math.min(100, (clan.memberCount / clan.cap) * 100) : 0;
  return <section className="ko-id"><div className="ko-who"><Crest id={clan.crest} size={56} /><div><b className="ko-nm"><FxTag id={Number(clan.id) || null} tag={clan.tag} /> <FxName kind="clan" id={Number(clan.id) || null} icon={false} badge={false}>{clan.name}</FxName></b><LastWeekBadge kind="clan" id={Number(clan.id) || null} /><span>{L('Seviye', 'Level')} {lv} • {S.prestigeTier(clan.prestige).name}{nx ? <> • {L(`Kapasite artışı: seviye ${nx}`, `Next capacity: level ${nx}`)}</> : null}</span></div></div>
    <div className="ko-ids"><div><b>{clan.memberCount}/{clan.cap}</b><small>{L('Üyeler', 'Members')}</small><span className="ko-cap" role="progressbar" aria-valuemin={0} aria-valuemax={clan.cap} aria-valuenow={clan.memberCount}><i style={{ width: `${fill}%` }} /></span></div><div title={L('Tüm zamanların klan savaşı puanına göre', 'By all-time war points')}><b>{rank}</b><small>{L('Genel sıra', 'All-time rank')}</small></div><div><b>{Math.round(clan.prestige)}</b><small>{L('Prestij', 'Prestige')}</small></div><div className="w"><b>{money(clan.balance)}</b><small>{L('Klan kasası', 'Vault')}</small></div></div></section>;
}

export function OverviewV3({ clan, wallet, effect, onChange, setTab, weekly, activeWar }: { clan: any; wallet: any; effect: any; onChange: () => void; setTab: (t: CTab) => void; weekly: any; activeWar?: any }) {
  const go = useStore((x) => x.go); const ft = S.fanTitle(clan.fans); const lead = (weekly?.clans || [])[0];
  /* haftalık ve genel (tüm zamanlar) sıra ayrı uçlardan okunur; hesaplama sürerken ikisi de gösterilmez */
  const wk = useApi<any>('/api/rank/global?scope=clan&cat=sport&period=wk&filter=global&page=1&size=1', [clan.id]), al = useApi<any>('/api/rank/global?scope=clan&cat=sport&period=all&filter=global&page=1&size=1', [clan.id]); const calc = !!wk.d?.calculating || !!weekly?.calculating; const wr = wk.d?.me?.rank as number | null, ar = al.d?.me?.rank as number | null;
  const cst = useApi<any>(`/api/clan/stat?id=${clan.id}`, [clan.id]); const st = cst.d; const all = st?.success?.all; const w = all?.wins ?? 0, d = all?.draws ?? 0, l = all?.losses ?? Math.max(0, (all?.played ?? 0) - w - d);
  void effect; void wallet; void onChange;
  return <div className="ko"><IdentityBand clan={clan} rank={calc || !ar ? '—' : `#${ar}`} />
    <div className="ko-2">
      <WarPerf w={w} d={d} l={l} note={st ? <>{L('Bu hafta', 'This week')}: <b>{successTxt(st.success.week)}</b>{st.success.week.played > 0 ? ` · ${st.success.week.wins}/${st.success.week.played}` : ''}</> : null} />
      <section className="ko-c"><h4>{L('KLAN DURUMU', 'CLAN STATUS')}</h4><Nums items={[{ v: Math.round(clan.motivation), k: L('Motivasyon', 'Motivation') }, { v: Math.round(clan.prestige), k: L('Prestij', 'Prestige'), sub: <em>{S.prestigeTier(clan.prestige).name}</em> }, { v: N(clan.fans), k: L('Taraftar gücü', 'Fan power'), sub: <em>{ft.name}</em> }, { v: st ? <ActBar a={st.activity} /> : '—', k: L('Aktiflik (7 gün)', 'Activity (7d)'), sub: st ? <em>{st.activity.active}/{st.activity.total} {L('üye', 'members')}</em> : null }]} /></section>
    </div>
    <div className="ko-3">
      <section className="ko-c"><h4>{L('KLAN SAVAŞLARI', 'CLAN WARS')}</h4><div className="ko-war"><span style={{ backgroundImage: `url(${clanImg('war')})` }} aria-hidden /><div><b>{activeWar ? L(`${activeWar.size}v${activeWar.size} karşılaşma`, `${activeWar.size}v${activeWar.size} match`) : L('Aktif savaş yok', 'No active war')}</b><small>{activeWar ? (activeWar.status === 'scheduled' ? L('Kadro kilidi bekleniyor', 'Awaiting roster lock') : L('Kadrolar kilitli', 'Rosters locked')) : L('Rakip arayabilirsin', 'You can search for a rival')}</small><button className="btn sm" onClick={() => setTab('wars')}>{L('Savaş Merkezi', 'War Center')}</button></div></div></section>
      <section className="ko-c"><h4>{L('HAFTALIK SIRALAMA', 'WEEKLY RANKING')}</h4>{calc ? <p className="ko-n">{L('Puanlar hesaplanıyor. Yeni sıralama hesaplama bitince görünecek.', 'Points are being calculated. The new ranking appears when finished.')}</p> : wr ? <div className="ko-wk"><b>#{wr}</b><span><b>{N(wk.d.me.score)} {L('puan', 'pts')}</b>{lead && <small>{L('Lider', 'Leader')}: {lead.tag ? `[${lead.tag}] ` : ''}{lead.name} · {N(lead.score)}</small>}</span></div> : <p className="ko-n">{wk.loading && !wk.d ? L('Yükleniyor…', 'Loading…') : L('Klanın bu hafta henüz puan almadı; ilk savaş puanıyla sıralamaya girer.', 'No points this week yet; the first war points put the clan in the ranking.')}</p>}<button type="button" className="ko-l" onClick={() => go('globalRank', { scope: 'clan' })}>{L('Tüm sıralamayı gör', 'Full ranking')} ›</button></section>
      <InviteBox onMore={() => setTab('invite')} />
    </div>
    <div className="cl3-grid5"><ImgCard img={clanImg('stadium')} title={L('Klan stadyumu', 'Clan stadium')} onClick={() => go('clanStadium')} /><ImgCard img={clanImg('facilities')} title={L('Klan tesisleri', 'Facilities')} onClick={() => go('clanFacilities')} /><ImgCard img={clanImg('staff')} title={L('Klan personeli', 'Staff')} onClick={() => go('clanStaff')} /><ImgCard img={clanImg('sponsors')} title={L('Klan sponsorları', 'Sponsors')} onClick={() => go('clanSponsors')} /><ImgCard img={clanImg('museum')} title={L('Ödül müzesi', 'Trophy museum')} onClick={() => go('prizes')} /></div>
    <div className="cl3-grid3"><button className="cl3-card cl3-link" onClick={() => go('clanTasks')}><h4>{L('GÖREV / BAĞIŞ', 'TASKS / DONATIONS')}</h4><span className="sm mut">{L('Günlük görevler, bağış ve destek', 'Daily tasks, donations and support')} ›</span></button><button className="cl3-card cl3-link" onClick={() => go('clanContrib')}><h4>{L('KATKI SIRALAMASI', 'CONTRIBUTION')}</h4><span className="sm mut">{L('Üye katkıları ve unvanlar', 'Member contribution and titles')} ›</span></button><button className="cl3-card cl3-link" onClick={() => go('clanCalendar')}><h4>{L('KLAN TAKVİMİ', 'CLAN CALENDAR')}</h4><span className="sm mut">{L('Ortak savaş / turnuva saatleri', 'Shared war / tournament times')} ›</span></button></div></div>;
}

// ------------------------------------------------------------------ ÜYELER
type SortK = 'rank' | 'contrib' | 'level' | 'active' | 'name';
export function MembersV3({ clan, onChange, effect, aiAuto }: { clan: any; onChange: () => void; effect?: any; aiAuto?: number }) {
  const [aiN, setAiN] = useState(0), [aiTick, setAiTick] = useState(0); const prio = usePriority();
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
      {rows.map((m: any) => { const b = byId.get(m.userId); return <div className="cl3-tr" role="row" key={m.userId}><span className="cl3-nmc"><Crest id={clan.crest} size={30} /> <PlayerFx kind={m.userId === sess?.id ? fx.kind : 'none'} animated={m.userId === sess?.id && fx.animated}><b><FxTag id={Number(clan.id) || null} tag={clan.tag} /> <FxName kind="user" id={m.userId}>{m.name}</FxName></b></PlayerFx><RoleBadge role={m.role} size={22} />{prio.ids.has(m.userId) && <PrioIcon size={20} />}</span><span className={m.role === 'leader' ? 'gold' : 'mut'}>{roleName(m.role)}</span><span>{m.level}</span><span>{b ? N(b.pts) : '—'}</span><span>{b ? b.win : '—'}</span><span className={m.online ? 'cl3-on' : 'mut'} title={new Date(m.lastActive).toLocaleString()}>{m.online ? L('Çevrimiçi', 'Online') : ago(m.lastActive)}</span>
        <span style={{ position: 'relative' }}><button className="btn sec sm" aria-label={L('İşlemler', 'Actions')} onClick={() => setMenu(menu === m.userId ? 0 : m.userId)}>⋯</button>{menu === m.userId && <div className="cl3-menu" onClick={() => setMenu(0)}>
          <button onClick={() => setDet({ ...m, b })}>{L('Profil / detay', 'Profile / details')}</button>
          {can('war') && <button type="button" onClick={() => void prio.toggle(m.userId)}>{prio.label(m.userId)}</button>}
          {m.userId !== sess?.id && <ReportBtn kind="user" target={m.userId} label={L('Rapor et', 'Report')} />}
          {can('setRoles') && m.userId !== sess?.id && m.role !== 'leader' && <button onClick={() => setPm(m)}>{L('Yetkiyi düzenle', 'Edit role')}</button>}
          {can('kick') && m.userId !== sess?.id && outranks(m) && <button className="danger" onClick={async () => { if (await askConfirm(L(`${m.name} klandan çıkarılsın mı?`, `Remove ${m.name}?`))) void act('/api/clan/kick', { userId: m.userId }, L('Çıkarıldı', 'Removed')); }}>{L('Klandan çıkar', 'Remove')}</button>}</div>}</span></div>; })}
      {rows.length === 0 && <p className="sm mut">{L('Eşleşen üye yok.', 'No matching members.')}</p>}</div>
    <AiMembers prio={prio} canManage={can('war')} tick={aiTick} onChange={() => { setAiTick((x) => x + 1); onChange(); }} onCount={setAiN} />
    <div className="cl3-card" style={{ marginTop: 10 }}><b className="gold">{L('Üye işlemleri', 'Member actions')}</b><div className="sm mut">{L('Profil, rapor, terfi ve çıkarma yetkine göre üç nokta menüsünde.', 'Profile, report, promote and remove are in the ⋯ menu, per your role.')}</div>
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{can('invite') && <><input className="cl3-search" style={{ width: 130, margin: 0 }} inputMode="numeric" value={invId} onChange={(e) => setInvId(e.target.value.replace(/\D/g, ''))} placeholder={L('Oyuncu no', 'Player id')} aria-label={L('Davet edilecek oyuncu numarası', 'Player id to invite')} /><button className="btn sm" disabled={!invId || busy} onClick={async () => { if (await act('/api/clan/invite', { userId: Number(invId) }, L('Davet gönderildi', 'Invite sent'))) setInvId(''); }}>{L('Davet gönder', 'Send invite')}</button></>}<button className="btn sec sm" onClick={() => go('clanContrib')}>{L('Katkı geçmişi', 'Contribution history')}</button><span className="sp" /><button className="btn sec sm" disabled={busy} onClick={async () => { if (await askConfirm(clan.role === 'leader' && clan.members.length > 1 ? L('Başkan olarak ayrılmak liderliği devreder. Devam?', 'Leaving as leader transfers leadership. Continue?') : L('Klandan ayrılmak istiyor musun?', 'Leave the clan?'))) void act('/api/clan/leave', {}, L('Klandan ayrıldın', 'You left')); }}>{L('Klandan ayrıl', 'Leave clan')}</button></div></div>
    {pm && <PermModal m={pm} clan={clan} onClose={() => setPm(null)} onDone={() => { setPm(null); onChange?.(); }} />}
    {det && <div className="cl3-modal" role="dialog" aria-modal="true" onClick={() => setDet(null)}><div className="cl3-sheet" onClick={(e) => e.stopPropagation()}><div className="row" style={{ gap: 10 }}><Crest id={clan.crest} size={48} /><div className="sp"><b style={{ fontSize: 17 }}><FxTag id={Number(clan.id) || null} tag={clan.tag} /> <FxName kind="user" id={det.userId}>{det.name}</FxName></b><div className="sm mut">{roleName(det.role)} • {L('Menajer sv.', 'Manager lv.')} {det.level}</div></div><button className="btn sec sm" onClick={() => setDet(null)}>✕</button></div>
      <div className="cl3-kv"><span className="mut">{L('Klana katılış', 'Joined')}</span><b>{new Date(det.joinedAt).toLocaleDateString()}</b><span className="mut">{L('Son aktiflik', 'Last active')}</span><b>{det.online ? L('Çevrimiçi', 'Online') : `${ago(det.lastActive)} (${new Date(det.lastActive).toLocaleString()})`}</b><span className="mut">{L('Klan katkısı', 'Contribution')}</span><b>{det.b ? N(det.b.pts) : '—'}</b><span className="mut">{L('Klan galibiyeti', 'Clan wins')}</span><b>{det.b ? det.b.win : '—'}</b></div>
      <p className="sm mut">{L('Gizli taktik, özel finans, cihaz ve hesap bilgileri üyelere gösterilmez.', 'Private tactics, finances, device and account details are never shown.')}</p></div></div>}
  </div>;
}

// ------------------------------------------------------------------ SOHBET
/** Ardışık ve aynı metinli sistem mesajları tek satırda toplanır (kayıtlar silinmez; Ayrıntılar ile tek tek açılır). */
export function groupSys(list: any[]): ({ m: any } | { sys: any[] })[] {
  const out: ({ m: any } | { sys: any[] })[] = []; for (const x of list) { if (!(x.uid === 0 || x.system)) { out.push({ m: x }); continue; } const p = out[out.length - 1]; if (p && 'sys' in p && String(p.sys[0].body) === String(x.body)) p.sys.push(x); else out.push({ sys: [x] }); } return out;
}
function SysMsg({ l, onTab }: { l: any[]; onTab?: (t: CTab) => void }) {
  const [on, setOn] = useState(false); const el = useRef<HTMLDivElement>(null); useEffect(() => { if (on) el.current?.scrollIntoView({ block: 'nearest' }); }, [on]); const tm = (x: any) => new Date(x.ts || 0).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); const last = l[l.length - 1]; const war = /savaş/i.test(String(last.body));
  return <div className="kc-sys" ref={el}><div><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01" /></svg><span>{String(last.body)}{l.length > 1 && <b> ×{l.length}</b>}</span>{l.length > 1 || war ? <button type="button" aria-expanded={on} onClick={() => setOn(!on)}>{on ? L('Gizle', 'Hide') : L('Ayrıntılar', 'Details')} ›</button> : <small>{tm(last)}</small>}</div>
    {on && <ul>{l.slice().reverse().map((x) => <li key={`${x.ts}-${x.id}`}><span>{String(x.body)}</span><small>{tm(x)}</small></li>)}{war && onTab && <li><button type="button" className="ko-l" onClick={() => onTab('wars')}>{L('Savaş kayıtlarına git', 'Open war records')} ›</button></li>}</ul>}</div>;
}
export function ChatV3({ effect, onTab }: { effect?: any; onTab?: (t: CTab) => void }) {
  const staff = useStaff((s) => s.me); const canReq = canRequest(staff?.perms); const [cr, setCr] = useState<{ target: number; name: string; mid: string } | null>(null); useEffect(() => { if (!staff) void refreshMe(); }, [staff]);
  const notify = useStore((x) => x.notify); const sess = getSess(); const [tick, setTick] = useState(0); const c = useApi<any[]>('/api/clan/chat', [tick]); const [m, setM] = useState(''), [busy, setBusy] = useState(false), [unseen, setUnseen] = useState(0), [rep, setRep] = useState<any>(null);
  const box = useRef<HTMLDivElement>(null); const atBottom = useRef(true); const last = useRef(''); const fx = effect?.kind && effect.kind !== 'none' ? { kind: effect.kind as S.EffectKind, animated: !!effect.animated } : { kind: 'none' as S.EffectKind, animated: false };
  useEffect(() => { const i = setInterval(() => { if (!document.hidden) setTick((x) => x + 1); }, 6000); return () => clearInterval(i); }, []);
  const list = c.d || [];
  useEffect(() => { const el = box.current; if (!el || !list.length) return; const tl = list[list.length - 1]; const newest = `${tl.ts}-${tl.id}`; if (newest === last.current) return; const first = last.current === ''; last.current = newest; if (first || atBottom.current) el.scrollTop = el.scrollHeight; else setUnseen((u) => u + 1); }, [list]);
  const onScroll = () => { const el = box.current; if (!el) return; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; if (atBottom.current) setUnseen(0); };
  const send = async () => { const body = m.trim(); if (!body || busy) return; setBusy(true); const r = await api<any>('POST', '/api/clan/chat', { body }); setBusy(false); if (r.ok) { setM(''); atBottom.current = true; setTick((x) => x + 1); } else notify(errText(r.data?.error)); };
  const members = useApi<any>('/api/clan/me', [tick]); const aiM = useApi<any>('/api/clan/ai/members', [Math.floor(tick / 5)]); const mem: any[] = members.d?.clan?.members || []; const wm = useApi<any>('/api/war/me', []); const crOf = useMemo(() => new Map<number, any>((wm.d?.members || []).map((x: any) => [x.userId, x.cr])), [wm.d]); /* kulüp logoları: savaş merkezinin kullandığı gerçek armalar */ const rmap = useMemo(() => new Map<number, string>(mem.map((x: any) => [x.userId, x.role])), [mem]);
  /* V4.3.171: sağ üye listesi — botlar dahil; çevrimiçi/aktif olanlar üstte, sonra son aktifliğe göre; "X dk önce aktifti" */
  const side = useMemo(() => { const hu = mem.map((x: any) => ({ key: `u${x.userId}`, userId: x.userId, name: x.name, role: x.role, on: !!x.online, t: x.lastActive || 0, sub: x.online ? L('Çevrimiçi', 'Online') : `${L('Son aktif', 'Active')}: ${ago(x.lastActive)}`, bot: false, logo: '' })); const bots = ((aiM.d?.hires as any[]) || []).map((h: any) => { const act = !(h.status === 'passive' || h.status === 'grace' || h.status === 'ending'); return { key: `b${h.uid}`, userId: h.uid, name: h.name, role: 'member', on: act, t: 0, sub: act ? L('Yapay zekâ • Aktif', 'AI • Active') : h.status === 'ending' ? L('Yapay zekâ • Ayrılıyor', 'AI • Leaving') : L('Yapay zekâ • Pasif', 'AI • Passive'), bot: true, logo: h.logo || '' }; }); return [...hu, ...bots].sort((a, b) => (Number(b.on) - Number(a.on)) || (b.t - a.t) || (Number(a.bot) - Number(b.bot)) || String(a.name).localeCompare(String(b.name), 'tr')); }, [mem, aiM.d]);
  const human = side.filter((x: any) => !x.bot).length;
  return <div className="cl3-chat kc">{cr && <CaseRequest target={cr.target} name={cr.name} mid={cr.mid} onClose={() => setCr(null)} />}<div className="cl3-chatmain kc-m"><h4 className="kc-h"><Icon name="chat" size={17} /> {L('Klan sohbeti', 'Clan chat')}</h4><Status loading={c.loading && !c.d} err={c.err} />
    <div className="cl3-msgs" ref={box} onScroll={onScroll} role="log" aria-live="polite">{list.length === 0 && !c.loading && <p className="sm mut">{L('Henüz mesaj yok. İlk mesajı sen yaz.', 'No messages yet.')}</p>}
      {groupSys(list).map((g) => { if ('sys' in g) return <SysMsg key={`s${g.sys[0].ts}-${g.sys[0].id}`} l={g.sys} onTab={onTab} />; const x = g.m; const mine = x.uid === sess?.id; return <div key={`${x.ts}-${x.id}`} className={`kc-r${mine ? ' me' : ''}`}><TLogo cr={crOf.get(x.uid)} size={28} /><div className={`cl3-bub ${mine ? 'me' : ''}`}><div className="sm"><PlayerFx kind={mine ? fx.kind : 'none'} animated={mine && fx.animated}><FxName kind="user" id={x.uid}><b>{x.name}</b></FxName></PlayerFx>{rmap.has(x.uid) && <RoleBadge role={rmap.get(x.uid)} size={18} />}{!mine && canReq && x.mid && <button className="btn sm sec" style={{ minHeight: 24, padding: '0 6px', marginLeft: 6 }} aria-label="Ceza talebi" title="Ceza talebi oluştur" onClick={() => setCr({ target: x.uid, name: x.name, mid: x.mid })}>⚖</button>} <small className="mut">{new Date(x.ts || x.at || 0).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</small></div><div className="cl3-txt">{String(x.body)}</div>{!mine && <div className="cl3-acts"><ReportBtn kind="user" target={x.uid} label="⚑" /></div>}</div></div>; })}</div>
    {unseen > 0 && <button className="cl3-new" onClick={() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; setUnseen(0); }}>↓ {unseen} {L('yeni mesaj', 'new')}</button>}
    <div className="cl3-compose"><input value={m} maxLength={300} onChange={(e) => setM(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={L('Mesaj yaz…', 'Type a message…')} aria-label={L('Mesaj', 'Message')} /><button className="btn sm" disabled={!m.trim() || busy} onClick={send}>{busy ? '…' : L('Gönder', 'Send')}</button></div></div>
    <aside className="cl3-side kc-s"><h4 className="kc-h"><Icon name="friends" size={17} /> {L('ÜYELER', 'MEMBERS')} • {side.length}{side.length > human && <small>{L(`${human} gerçek · ${side.length - human} yapay zekâ`, `${human} real · ${side.length - human} AI`)}</small>}</h4><div className="kc-sl">{side.map((x: any) => <div key={x.key} className={`cl3-sd${x.userId === sess?.id ? ' me' : ''}${x.bot ? ' bot' : ''}`}><i className={`cl3-dot ${x.on ? 'on' : ''}`} />{x.logo ? <AiLogo logo={x.logo} size={26} /> : <TLogo cr={crOf.get(x.userId)} size={26} />}<span className="cl3-sdn"><span className="cl3-sdnm">{x.bot ? x.name : <FxName kind="user" id={x.userId}>{x.name}</FxName>}</span><small className={x.on ? 'cl3-on' : 'mut'}>{x.sub}</small></span>{x.bot ? null : <RoleBadge role={x.role} size={20} />}</div>)}</div></aside>{rep && null}</div>;
}

// ------------------------------------------------------------------ HABERLER
const NEWS_ICON: Record<string, string> = { member_join: '➕', member_leave: '➖', member_kick: '🚪', role_change: '🎖️', leader_change: '👑', task_done: '✅', big_donation: '💰', tournament_reg: '🏆', tournament_result: '🏅', war_scheduled: '⚔️', war_result: '⚔️', announcement: '📣', facility: '🏟️' };
const NEWS_GRP: [string, string, string, string[]][] = [['all', 'Tümü', 'All', []], ['members', 'Üyeler', 'Members', ['member_join', 'member_leave', 'member_kick', 'role_change', 'leader_change', 'ai_rules']], ['war', 'Savaş/Turnuva', 'War/Cup', ['war_scheduled', 'war_result', 'tournament_reg', 'tournament_result']], ['money', 'Bağış/Tesis', 'Money/Facility', ['big_donation', 'task_done', 'facility', 'center_upgrade']]];
const KI = (n: string, z = 34) => <img className="ki" src={`./assets/klan-ikon/${n}.webp`} width={z} height={z} alt="" aria-hidden loading="lazy" />;
const NIC: Record<string, string> = { war_result: '01_savas_tamamlandi', war_scheduled: '03_savas_planlandi', member_join: '02_yeni_uye_katildi', big_donation: '04_klan_bagisi', task_done: '09_gorev_odulu', center_upgrade: '05_haftalik_hedef' };
const NIC_FALL: Record<string, string> = { ai_rules: 'friends', member_leave: 'friends', member_kick: 'friends', role_change: 'crown', leader_change: 'crown', tournament_reg: 'trophy', tournament_result: 'trophy', facility: 'star', league_promotion: 'trend', league_relegation: 'trend' };
const NTITLE: Record<string, string> = { ai_rules: 'Yapay zekâ takım kadrosu güncellendi', member_join: 'Yeni üye katıldı', member_leave: 'Üye ayrıldı', member_kick: 'Üye klandan çıkarıldı', role_change: 'Rol değişti', leader_change: 'Yeni başkan', leader_changed: 'Yeni başkan', task_done: 'Görev tamamlandı', big_donation: 'Klan bağışı', tournament_reg: 'Turnuva kaydı', tournament_result: 'Turnuva sonucu', war_scheduled: 'Savaş planlandı', war_result: 'Savaş tamamlandı', center_upgrade: 'Tesis geliştirildi', league_promotion: 'Lig yükselişi', league_relegation: 'Lig düşüşü', facility: 'Tesis geliştirildi' };
const NROLE: Record<string, string> = { leader: 'Başkan', deputy: 'Başkan Yardımcısı', war: 'Savaş Sorumlusu', finance: 'Finans Sorumlusu', mod: 'Klan Moderatörü', officer: 'Klan Moderatörü', member: 'Üye' };
const nfm = (n: number) => Math.round(n).toLocaleString('tr-TR'); const fdt = (ts: number) => { if (!ts) return '—'; const x = new Date(ts); return `${x.toLocaleDateString('tr-TR')} ${x.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`; };
/** Haber açıklaması: yalnız sunucudaki gerçek alanlardan; alan yoksa uydurma yok. */
export function newsText(x: any): string[] {
  const d = x.data || {}; const who = d.memberName || d.name || ''; const out: string[] = [];
  switch (x.type) {
    case 'war_result': { const r = d.result === 'W' ? 'Galibiyet' : d.result === 'L' ? 'Mağlubiyet' : d.result === 'D' ? 'Beraberlik' : ''; out.push(`Rakip: ${d.opponent || '—'}${d.size ? ` • ${d.size}v${d.size}` : ''}`); if (r) out.push(`${r}${typeof d.mine === 'number' && typeof d.theirs === 'number' ? ` ${d.mine}-${d.theirs}` : ''}`); const rw = [d.gold > 0 ? `+${nfm(d.gold)} Altın` : '', d.pts > 0 ? `+${nfm(d.pts)} puan` : ''].filter(Boolean); if (rw.length) out.push(`Ödül: ${rw.join(', ')}`); break; }
    case 'war_scheduled': out.push(`Rakip: ${d.opponent || '—'}${d.size ? ` • ${d.size}v${d.size}` : ''}`); if (d.startAt) out.push(`Planlanan: ${fdt(d.startAt)}`); out.push(d.startAt && d.startAt > Date.now() ? 'Durum: Hazırlık bekleniyor' : 'Durum: Planlandı'); break;
    case 'member_join': out.push(`${who || 'Bir üye'} klana katıldı${x.role && x.role !== 'member' ? ` • Rol: ${NROLE[x.role] || x.role}` : ''}`); if (d.inviter) out.push(`Davet eden: ${d.inviter}`); break;
    case 'ai_rules': out.push(`Klan seviyesi ${d.level} kurallarına göre`); for (const c of (d.changes || []).slice(0, 10)) out.push(c.to ? `${c.from} (${c.fromTier}) → ${c.to} (${c.toTier})` : `${c.from} (${c.fromTier}) ayrıldı; yer boş`); break;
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
const nlink = (x: any): CTab | undefined => (x.type.startsWith('war') ? 'wars' : x.type.startsWith('tournament') ? 'tournaments' : x.type === 'member_join' || x.type === 'role_change' || x.type === 'leader_change' || x.type === 'ai_rules' ? 'members' : x.type === 'big_donation' ? 'finance' : undefined);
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
/** Haber satırı: durum etiketi (renkli) ve tekrar etmeyen açıklama satırları. Savaş sonucu yalnız kayıttaki gerçek skor/sonuçtan. */
export function newsView(x: any, list: any[] = []): { lines: string[]; badge?: { t: string; c: 'g' | 'r' | 'y' | 'b' }; date: boolean } {
  const d = x.data || {}; const opp = `Rakip: ${d.opponent || '—'}${d.size ? ` • ${d.size}v${d.size}` : ''}`;
  if (x.type === 'war_result') {
    const sc = typeof d.mine === 'number' && typeof d.theirs === 'number'; const tb = sc && d.mine === d.theirs; const rw = [d.gold > 0 ? `+${nfm(d.gold)} Altın` : '', d.pts > 0 ? `+${nfm(d.pts)} puan` : ''].filter(Boolean).join(', ');
    const badge = d.result === 'W' ? { t: tb ? 'Averajla galibiyet' : 'Galibiyet', c: 'g' as const } : d.result === 'L' ? { t: tb ? 'Averajla mağlubiyet' : 'Mağlubiyet', c: 'r' as const } : d.result === 'D' ? { t: 'Beraberlik', c: 'y' as const } : undefined;
    return { lines: [opp, [sc ? `Skor: ${d.mine}–${d.theirs}` : '', rw ? `Ödül: ${rw}` : '', fdt(x.ts)].filter(Boolean).join(' • ')], badge, date: false };
  }
  if (x.type === 'war_scheduled') {
    const done = list.some((y) => y.type === 'war_result' && y.ts > x.ts && y.data?.opponent === d.opponent); const fut = d.startAt && d.startAt > Date.now();
    return { lines: [opp, ...(d.startAt ? [`Planlanan: ${fdt(d.startAt)}`] : [])], badge: done ? { t: 'Tamamlandı', c: 'b' } : fut ? { t: 'Hazırlık bekleniyor', c: 'y' } : { t: 'Planlandı', c: 'y' }, date: !d.startAt || Math.abs(d.startAt - x.ts) > 5 * 60_000 };
  }
  return { lines: newsText(x), date: true };
}
export function NewsV3({ clan, onTab }: { clan: any; onTab: (t: CTab) => void }) {
  const n = useApi<any>('/api/clan/news', []); const [g, setG] = useState('all'), [pg, setPg] = useState(1); void clan;
  const types = NEWS_GRP.find((x) => x[0] === g)![3]; const list: any[] = Array.isArray(n.d) ? n.d : []; const all = list.filter((x) => !types.length || types.includes(x.type) || (g === 'war' && x.type.startsWith('tournament'))).sort((a, b) => b.ts - a.ts); const pages = Math.max(1, Math.ceil(all.length / 12)); const rows = all.slice((pg - 1) * 12, pg * 12);
  return <div className="nw"><section className="nw-feed" aria-label="Klan haberleri"><div className="cl3-tabs sm nw-tabs" role="tablist">{NEWS_GRP.map(([k, a, b]) => <button key={k} role="tab" aria-selected={g === k} className={g === k ? 'on' : ''} onClick={() => { setG(k); setPg(1); }}>{L(a, b)}</button>)}</div>
    <div className="nw-fl">
      {n.err && !n.d && <div className="card kx-err"><p className="sm">{n.err}</p><button className="btn sm" onClick={() => n.reload()}>Tekrar dene</button></div>}
      <Status loading={n.loading && !n.d} err="" />
      {n.d && rows.length === 0 && <p className="sm mut">Bu filtrede haber yok.</p>}
      {rows.map((x) => { const l = nlink(x); const v = newsView(x, list); return <article key={x.id} className="nw-n"><div className="nw-ni">{NIC[x.type] ? KI(NIC[x.type], 40) : <Icon name={NIC_FALL[x.type] || 'star'} size={26} />}</div>
        <div className="nw-nt"><b>{NTITLE[x.type] || x.type}</b>{v.lines.map((t, i) => <span key={i} className="sm">{t}</span>)}{v.date && <small className="mut">{fdt(x.ts)}</small>}</div>{v.badge && <em className={`nw-bd ${v.badge.c}`}>{v.badge.t}</em>}
        {l && <button className="btn sec sm nw-det" onClick={() => onTab(l)}>Detay</button>}</article>; })}
      {pages > 1 && <div className="row" style={{ justifyContent: 'center', gap: 8 }}><button className="btn sec sm" disabled={pg <= 1} onClick={() => setPg(pg - 1)} aria-label="Önceki sayfa">‹</button><span className="sm mut">{pg}/{pages}</span><button className="btn sec sm" disabled={pg >= pages} onClick={() => setPg(pg + 1)} aria-label="Sonraki sayfa">›</button></div>}
    </div></section><AnnPanel /></div>;
}

export { Icon, useCallback };

export function SimCrest({ logo, size = 40 }: { logo: string; size?: number }) { return <img src={`./assets/ai-crests/${logo}.webp`} alt="" width={size} height={size} loading="lazy" style={{ objectFit: 'contain', flex: '0 0 auto' }} onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />; }
/** Simülasyon klan ayrıntısı: gerçek sunucu verisi (aynı kaynak). */
function SimClanView({ c, why, onClose, onApply }: { c: any; why: string; onClose: () => void; onApply: () => void }) {
  return <div className="cl3-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="cl3-sheet" style={{ maxWidth: 520, maxHeight: '92vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
    <div className="row" style={{ gap: 10 }}><SimCrest logo={c.logo} size={56} /><div className="sp" style={{ minWidth: 0 }}><b className="cl3-nm gold" style={{ fontSize: 18 }}>[{c.tag}] {c.name}</b><div className="sm mut">{L('Seviye', 'Level')} {c.level}{c.rank >= 1 ? ` • #${c.rank}` : ''}</div></div><button className="btn sec sm" onClick={onClose} aria-label={L('Kapat', 'Close')}>✕</button></div>
    <p className="sm" style={{ margin: '8px 0' }}>{c.desc}</p>
    <StatCard s={c.stat} members={c.memberCount} cap={c.cap} trophies={c.trophies} points={c.calculating ? undefined : c.points} sim />
    <ClanFacts total={c.memberCount} rank={c.rank} calc={c.calculating} mode={c.joinMode} minLevel={c.minLevel} />
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 10 }}><button className="btn sec" onClick={onClose}>{L('Kapat', 'Close')}</button><button className="btn" disabled={!!why} onClick={onApply}>{why || L('Başvur', 'Apply')}</button></div></div></div>;
}
