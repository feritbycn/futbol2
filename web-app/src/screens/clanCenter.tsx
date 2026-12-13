// V3.9 Premium Klan Merkezi: keşfet/arama, klan kurma penceresi, kimlik bandı, görselli kartlar, üyeler tablosu, sohbet, haberler, finans, sekme çubuğu.
// Tüm veri gerçek sunucu API'lerinden gelir (örnek PNG'ler yalnızca yerleşim referansıdır). Yeni çeviri anahtarı eklemez: L(tr, en).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess, money } from '../game/online';
import { Crest, CLAN_CRESTS, Icon, Tag } from '../ui/common';
import * as C from '../game/club';
import { Select } from '../ui/Select';
import { ReportBtn, PlayerFx, errText, useApi, Status } from './clanv2';

export const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const N = (n: number) => n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
export const clanImg = (k: 'stadium' | 'facilities' | 'staff' | 'sponsors' | 'museum' | 'war') => `./assets/clan/${k}.webp`;
export const ago = (ts: number, now = Date.now()) => { const m = Math.max(0, Math.floor((now - ts) / 60_000)); if (!ts) return '—'; if (m < 1) return L('az önce', 'just now'); if (m < 60) return L(`${m} dk önce`, `${m} min ago`); const h = Math.floor(m / 60); if (h < 24) return L(`${h} sa önce`, `${h} h ago`); const d = Math.floor(h / 24); return L(`${d} gün önce`, `${d} d ago`); };
export const RANK_COL = ['#e6bd5a', '#b7d6ff', '#e59a6a'];
const MODE_TR: Record<string, string> = { open: 'Katılıma açık', approval: 'Başvuru ile', invite: 'Davetle' }; const MODE_EN: Record<string, string> = { open: 'Open', approval: 'By application', invite: 'Invite only' };
const modeName = (m: string) => (getLang() === 'tr' ? MODE_TR : MODE_EN)[m] || m;
const ROLE_TR: Record<string, string> = { leader: 'Başkan', deputy: 'Yardımcı', officer: 'Yetkili', member: 'Üye' }; const ROLE_EN: Record<string, string> = { leader: 'Leader', deputy: 'Deputy', officer: 'Officer', member: 'Member' };
const roleName = (r: string) => (getLang() === 'tr' ? ROLE_TR : ROLE_EN)[r] || r;

/** Görselli kompakt kart: dekoratif WebP + gerçek ad/durum (metin resme gömülü değil). */
export function ImgCard({ img, title, sub, onClick, badge }: { img: string; title: string; sub?: string; onClick: () => void; badge?: string }) {
  return <button className="cl3-imgcard" onClick={onClick} aria-label={title}><span className="cl3-img" style={{ backgroundImage: `url(${img})` }} role="img" aria-hidden />{badge && <em>{badge}</em>}<b>{title}</b><small>{sub || L('İncele', 'Open')} ›</small></button>;
}

/** Sekme çubuğu: normal akışta ayrı satır, dar ekranda yatay kaydırma; içerikle çakışmaz. */
export type CTab = 'overview' | 'members' | 'wars' | 'tournaments' | 'chat' | 'news' | 'finance' | 'manage';
export function TabRow({ tab, set, tabs, badge }: { tab: CTab; set: (t: CTab) => void; tabs: [CTab, string][]; badge?: Partial<Record<CTab, number>> }) {
  return <div className="cl3-tabs" role="tablist">{tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => set(k)}>{n}{badge?.[k] ? <i>{badge[k]}</i> : null}</button>)}</div>;
}

// ------------------------------------------------------------------ KLAN KEŞFET
export function CreateClanModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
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
        <label>TAG<input value={tag} maxLength={4} onChange={(e) => setTag(e.target.value.toUpperCase())} /></label>
        <label className="w2">{L('Açıklama', 'Description')}<textarea value={desc} maxLength={200} onChange={(e) => setDesc(e.target.value)} /></label>
        <label>{L('Katılım türü', 'Join type')}<Select value={mode} onChange={(e) => setMode(e.target.value as any)}>{['open', 'approval', 'invite'].map((m) => <option key={m} value={m}>{modeName(m)}</option>)}</Select></label>
        <div className="w2"><div className="sm mut">{L('Arma', 'Crest')}</div><div className="crestgrid">{CLAN_CRESTS.map(([k]) => <button key={k} className={crest === k ? 'on' : ''} onClick={() => setCrest(k)} style={{ padding: 2 }}><Crest id={k} size={40} /></button>)}</div></div>
      </div>
      <p className="sm mut">{L(`Kuruluş bedeli: ${C.CLAN.cost.toLocaleString('tr-TR')} TL (kulüp kasanızdan tek seferde düşer). Ad/TAG benzersizliği ve uygunluk sunucuda denetlenir.`, `Founding cost: ${C.CLAN.cost.toLocaleString()} TL, charged once. Name/TAG checked on the server.`)}</p>
      <label className="row sm" style={{ gap: 6 }}><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 20, height: 20 }} />{L('Bedeli ve klan kurallarını onaylıyorum', 'I confirm the cost and clan rules')}</label>
      {!okMoney && <p className="sm" style={{ color: 'var(--red,#e5484d)' }}>{L('Kulüp kasanız bu bedel için yetersiz.', 'Not enough funds.')}</p>}
      <button className="btn full" style={{ minHeight: 44 }} disabled={busy || !ok || !okMoney || name.trim().length < 3 || tag.length < 2} onClick={create}>{busy ? '…' : `${L('Klanı kur', 'Create')} · ${N(C.CLAN.cost)}`}</button></>}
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

export function Discover({ hasClan, onJoined }: { hasClan: boolean; onJoined: () => void }) {
  const notify = useStore((x) => x.notify), save = useStore((x) => x.save); const lvl = save?.managerLevel ?? 1;
  const [view, setView] = useState<'discover' | 'rank' | 'mine'>('discover'), [q, setQ] = useState(''), [dq, setDq] = useState(''), [filter, setFilter] = useState('all'), [free, setFree] = useState(false), [minLv, setMinLv] = useState(0), [sort, setSort] = useState('points'), [page, setPage] = useState(1), [create, setCreate] = useState(false), [detail, setDetail] = useState<any>(null), [tick, setTick] = useState(0), [busy, setBusy] = useState(0);
  useEffect(() => { const i = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(i); }, [q]);
  const path = view === 'mine' ? '' : `/api/clans/search?q=${encodeURIComponent(dq)}&filter=${filter}&free=${free ? 1 : 0}&minLevel=${minLv}&sort=${view === 'rank' ? 'points' : sort}&page=${page}&limit=${view === 'rank' ? 20 : 10}`;
  const list = useApi<any>(path, [tick]); const mine = useApi<any[]>(view === 'mine' ? '/api/clan/applications/mine' : '', [tick, view]);
  const act = async (c: any, kind: 'join' | 'withdraw') => { setBusy(c.id); const r = await api<any>('POST', kind === 'join' ? '/api/clan/join' : '/api/clan/applications/withdraw', { clanId: c.id }); setBusy(0); if (!r.ok) return notify(errText(r.data?.error)); notify(kind === 'withdraw' ? L('Başvuru geri çekildi', 'Application withdrawn') : r.data.status === 'applied' ? L('Başvuru gönderildi', 'Application sent') : L('Klana katıldın', 'Joined')); setTick((x) => x + 1); if (r.data?.status === 'joined') onJoined(); };
  const why = (c: any) => (hasClan ? L('Zaten bir klandasın', 'Already in a clan') : c.mine ? L('Senin klanın', 'Your clan') : c.full ? L('Klan dolu', 'Clan full') : c.joinMode === 'invite' ? L('Yalnız davetle', 'Invite only') : c.minLevel > lvl ? L(`Seviye ${c.minLevel} gerekir`, `Level ${c.minLevel} needed`) : c.applied ? L('Başvuru bekliyor', 'Application pending') : '');
  const d = list.d; const items: any[] = d?.items || [];
  const clear = () => { setQ(''); setFilter('all'); setFree(false); setMinLv(0); setSort('points'); setPage(1); };
  return <div className="cl3">
    <div className="cl3-tabs"><button className={view === 'discover' ? 'on' : ''} onClick={() => { setView('discover'); setPage(1); }}>{L('Keşfet', 'Discover')}</button><button className={view === 'rank' ? 'on' : ''} onClick={() => { setView('rank'); setPage(1); }}>{L('Sıralama', 'Ranking')}</button><button className={view === 'mine' ? 'on' : ''} onClick={() => setView('mine')}>{L('Başvurularım', 'My applications')}</button><span className="sp" />{!hasClan && <button className="gold" onClick={() => setCreate(true)}>+ {L('Klan Kur', 'Create clan')}</button>}</div>
    {view === 'discover' && !dq && filter === 'all' && !free && !minLv && <Popular />}
    {view !== 'mine' && <input className="cl3-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Klan adı veya TAG ile ara…', 'Search clan name or TAG…')} aria-label={L('Klan ara', 'Search clans')} />}
    {view === 'mine' ? <div className="cl3-list"><Status loading={mine.loading} err={mine.err} />{mine.d?.length === 0 && <p className="sm mut">{L('Henüz başvurun yok.', 'No applications yet.')}</p>}
      {mine.d?.map((a) => <div className="cl3-row" key={a.clanId}><Crest id={a.crest} size={44} /><div className="sp"><b>[{a.tag}] {a.name}</b><small className="mut">{ago(a.at)}</small></div><Tag c={a.status === 'approved' ? 'g' : a.status === 'pending' ? 'y' : undefined}>{(getLang() === 'tr' ? STATUS_TR : STATUS_EN)[a.status]}</Tag>{a.status === 'pending' && <button className="btn sec sm" disabled={busy === a.clanId} onClick={() => act({ id: a.clanId }, 'withdraw')}>{L('Geri çek', 'Withdraw')}</button>}</div>)}</div>
    : <div className="cl3-split">
      {view === 'discover' && <aside className="cl3-filters"><b className="gold">{L('FİLTRELER', 'FILTERS')}</b>
        {[['all', 'Tüm klanlar', 'All clans'], ['open', 'Katılıma açık', 'Open'], ['approval', 'Başvuru ile', 'By application']].map(([k, a, b]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => { setFilter(k); setPage(1); }}>{L(a, b)}</button>)}
        <button className={free ? 'on' : ''} onClick={() => { setFree(!free); setPage(1); }}>{L('Boş kontenjan', 'Free slots')}</button>
        <label className="sm mut">{L('Min. klan seviyesi', 'Min clan level')}<Select value={String(minLv)} onChange={(e) => { setMinLv(Number(e.target.value)); setPage(1); }}>{[0, 2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>{n || L('Hepsi', 'Any')}</option>)}</Select></label>
        <label className="sm mut">{L('Sırala', 'Sort')}<Select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>{[['points', 'Klan puanı', 'Clan points'], ['wins', 'Galibiyet', 'Wins'], ['level', 'Seviye', 'Level'], ['members', 'Üye sayısı', 'Members'], ['name', 'Ad', 'Name']].map(([k, a, b]) => <option key={k} value={k}>{L(a, b)}</option>)}</Select></label>
        <button className="lnk" onClick={clear}>{L('Filtreleri temizle', 'Clear filters')}</button></aside>}
      <div className="cl3-list"><Status loading={list.loading && !d} err={list.err} />
        {d && items.length === 0 && <p className="sm mut">{L('Sonuç bulunamadı.', 'No results.')}</p>}
        <p className="sm mut" style={{ margin: 0 }}>{view === 'rank' ? L('Genel klan sıralaması (klan puanına göre)', 'Global clan ranking (by clan points)') : L('Sıra numarası = genel sıra (filtre/sıralamadan bağımsız)', 'Rank = global rank (independent of filters)')}{d ? ` · ${d.total}` : ''}</p>
        {items.map((c) => { const col = c.rank <= 3 ? RANK_COL[c.rank - 1] : undefined; const w = why(c); return <div key={c.id} className={`cl3-row ${c.rank <= 3 ? 'top' + c.rank : ''}`}><b className="cl3-rk" style={col ? { color: col } : undefined} title={L('Genel sıra', 'Global rank')}>#{c.rank}</b><Crest id={c.crest} size={44} />
          <div className="sp" style={{ minWidth: 0 }}><b style={col ? { color: col } : undefined} className="cl3-nm">[{c.tag}] {c.name}</b><small className="mut">{L('Sv', 'Lv')}. {c.level} • {L('Üye', 'Members')} {c.memberCount}/{c.cap} • {modeName(c.joinMode)}{c.minLevel ? ` • ${L('min. sv.', 'min lv.')} ${c.minLevel}` : ''}</small></div>
          <div className="cl3-pts"><b className="gold">{N(c.points)}</b><small className="mut">{L('Klan puanı', 'Points')}</small></div>
          <button className="btn sec sm" onClick={() => setDetail(c)}>{L('İncele', 'View')}</button>
          <button className="btn sm" disabled={!!w || busy === c.id} title={w} onClick={() => act(c, 'join')}>{w || (c.joinMode === 'open' ? L('Katıl', 'Join') : L('Başvur', 'Apply'))}</button></div>; })}
        {d && d.pages > 1 && <div className="row" style={{ justifyContent: 'center', gap: 8 }}><button className="btn sec sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm mut">{d.page}/{d.pages}</span><button className="btn sec sm" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>›</button></div>}
        {list.err && <button className="btn sec sm" onClick={() => list.reload()}>{L('Tekrar dene', 'Retry')}</button>}</div></div>}
    {create && <CreateClanModal onClose={() => setCreate(false)} onDone={onJoined} />}
    {detail && <div className="cl3-modal" role="dialog" aria-modal="true" onClick={() => setDetail(null)}><div className="cl3-sheet" onClick={(e) => e.stopPropagation()}><div className="row" style={{ gap: 10 }}><Crest id={detail.crest} size={56} /><div className="sp"><b style={{ fontSize: 17 }}>[{detail.tag}] {detail.name}</b><div className="sm mut">{L('Genel sıra', 'Global rank')} #{detail.rank} • {L('Seviye', 'Level')} {detail.level}</div></div><button className="btn sec sm" onClick={() => setDetail(null)}>✕</button></div>
      <p className="sm">{detail.desc || L('Açıklama yok.', 'No description.')}</p><div className="sm mut">{L('Üye', 'Members')} {detail.memberCount}/{detail.cap} • {modeName(detail.joinMode)} • {L('Klan puanı', 'Points')} {N(detail.points)}</div>
      <div className="row" style={{ gap: 6 }}><ReportBtn kind="clan" target={detail.id} label={L('⚑ Şikâyet', '⚑ Report')} /></div></div></div>}
  </div>;
}

// ------------------------------------------------------------------ GENEL BAKIŞ
export function IdentityBand({ clan, rank }: { clan: any; rank?: number }) {
  const lv = clan.center?.level ?? clan.centerLevel ?? 1; const xpNext = clan.center?.nextCapAt;
  return <div className="cl3-band"><Crest id={clan.crest} size={64} /><div className="sp" style={{ minWidth: 0 }}><b className="gold cl3-nm" style={{ fontSize: 20 }}>[{clan.tag}] {clan.name}</b><div className="sm mut">{L('Seviye', 'Level')} {lv}{xpNext ? ` • ${L('sonraki kapasite', 'next cap')} ${L('sv.', 'lv.')} ${xpNext}` : ''} • {S.prestigeTier(clan.prestige).name}</div></div>
    <div className="cl3-stat"><b>{clan.memberCount}/{clan.cap}</b><small>{L('Üyeler', 'Members')}</small></div><div className="cl3-stat"><b>{rank ? `#${rank}` : '—'}</b><small>{L('Genel sıra', 'Global rank')}</small></div><div className="cl3-stat"><b>{Math.round(clan.prestige)}</b><small>{L('Prestij', 'Prestige')}</small></div><div className="cl3-stat"><b>{money(clan.balance)}</b><small>{L('Klan kasası', 'Vault')}</small></div></div>;
}
const meter = (label: string, v: number, max: number, txt: string, kind: string) => <div key={label}><div className="row sm"><span>{label}</span><span className="sp" /><b>{txt}</b></div><div className="cl3-bar"><i className={kind} style={{ width: `${Math.max(2, Math.min(100, (v / max) * 100))}%` }} /></div></div>;

export function OverviewV3({ clan, wallet, effect, onChange, setTab, weekly, activeWar }: { clan: any; wallet: any; effect: any; onChange: () => void; setTab: (t: CTab) => void; weekly: any; activeWar?: any }) {
  const go = useStore((x) => x.go); const pt = S.prestigeTier(clan.prestige), ft = S.fanTitle(clan.fans); const top: any[] = (weekly?.clans || []).slice(0, 3); const gl = useApi<any>(`/api/clans/search?q=${encodeURIComponent(clan.tag)}&limit=20`, [clan.id]); const myRank = gl.d?.items?.find((r: any) => r.id === clan.id)?.rank as number | undefined; // genel klan sırası (prestij)
  void effect; void wallet; void onChange;
  return <><IdentityBand clan={clan} rank={myRank} />
    <div className="cl3-grid3">
      <div className="cl3-card"><h4>{L('KLAN DURUMU', 'CLAN STATUS')}</h4>{meter(L('Motivasyon', 'Motivation'), clan.motivation, 100, `${Math.round(clan.motivation)}`, 'g')}{meter(L('Prestij', 'Prestige'), clan.prestige, 100, `${Math.round(clan.prestige)} · ${pt.name}`, 'y')}{meter(L('Taraftar gücü', 'Fan power'), clan.fans, Math.max(1000, clan.fans), `${N(clan.fans)} · ${ft.name}`, 'b')}</div>
      <div className="cl3-card cl3-war"><h4>{L('KLAN SAVAŞLARI', 'CLAN WARS')}</h4><div className="row" style={{ gap: 10 }}><span className="cl3-warimg" style={{ backgroundImage: `url(${clanImg('war')})` }} aria-hidden /><div className="sp"><b>{activeWar ? L(`${activeWar.size}v${activeWar.size} karşılaşma`, `${activeWar.size}v${activeWar.size} match`) : L('Aktif savaş yok', 'No active war')}</b><div className="sm mut">{activeWar ? (activeWar.status === 'scheduled' ? L('Kadro kilidi bekleniyor', 'Awaiting roster lock') : L('Kadrolar kilitli', 'Rosters locked')) : L('Rakipleri incele', 'Scout rivals')}</div><button className="btn sm" style={{ marginTop: 6 }} onClick={() => setTab('wars')}>{L('Savaş merkezi', 'War center')}</button></div></div></div>
      <div className="cl3-card"><h4>{L('HAFTALIK SIRALAMA', 'WEEKLY RANKING')}</h4>{top.length === 0 ? <p className="sm mut">{L('Bu hafta için sıralama henüz oluşmadı.', 'No ranking for this week yet.')}</p> : top.map((r) => <div key={r.rank} className="row sm" style={{ padding: '2px 0' }}><b style={{ width: 22, color: RANK_COL[r.rank - 1] }}>{r.rank}</b><span className="sp"><PlayerFx kind={S.effectForRank(r.rank)} animated={S.ANIMATED[S.effectForRank(r.rank)]}><b style={{ color: RANK_COL[r.rank - 1] }}>{r.name}</b></PlayerFx></span><span className="mut">{r.score}</span></div>)}<button className="lnk" onClick={() => go('clanDiscover')}>{L('Tüm sıralamayı gör', 'Full ranking')} ›</button></div></div>
    <div className="cl3-grid5"><ImgCard img={clanImg('stadium')} title={L('Klan stadyumu', 'Clan stadium')} onClick={() => go('clanStadium')} /><ImgCard img={clanImg('facilities')} title={L('Klan tesisleri', 'Facilities')} onClick={() => go('clanFacilities')} /><ImgCard img={clanImg('staff')} title={L('Klan personeli', 'Staff')} onClick={() => go('clanStaff')} /><ImgCard img={clanImg('sponsors')} title={L('Klan sponsorları', 'Sponsors')} onClick={() => go('clanSponsors')} /><ImgCard img={clanImg('museum')} title={L('Ödül müzesi', 'Trophy museum')} onClick={() => go('prizes')} /></div>
    <div className="cl3-grid3"><button className="cl3-card cl3-link" onClick={() => go('clanTasks')}><h4>{L('GÖREV / BAĞIŞ', 'TASKS / DONATIONS')}</h4><span className="sm mut">{L('Günlük görevler, bağış ve destek', 'Daily tasks, donations and support')} ›</span></button><button className="cl3-card cl3-link" onClick={() => go('clanContrib')}><h4>{L('KATKI SIRALAMASI', 'CONTRIBUTION')}</h4><span className="sm mut">{L('Üye katkıları ve unvanlar', 'Member contribution and titles')} ›</span></button><button className="cl3-card cl3-link" onClick={() => go('clanCalendar')}><h4>{L('KLAN TAKVİMİ', 'CLAN CALENDAR')}</h4><span className="sm mut">{L('Ortak savaş / turnuva saatleri', 'Shared war / tournament times')} ›</span></button></div></>;
}

// ------------------------------------------------------------------ ÜYELER
type SortK = 'rank' | 'contrib' | 'level' | 'active' | 'name';
export function MembersV3({ clan, onChange, effect }: { clan: any; onChange: () => void; effect?: any }) {
  const notify = useStore((x) => x.notify), go = useStore((x) => x.go); const sess = getSess(); const can = (p: S.Perm) => clan.perms.includes(p);
  const board = useApi<any>('/api/clan/contrib?period=all', []); const [qq, setQq] = useState(''), [sort, setSort] = useState<SortK>('rank'), [det, setDet] = useState<any>(null), [menu, setMenu] = useState(0), [busy, setBusy] = useState(false), [invId, setInvId] = useState('');
  const byId = useMemo(() => { const m = new Map<number, any>(); for (const r of board.d?.sport || []) m.set(r.userId, r); return m; }, [board.d]);
  const act = async (path: string, body: any, okMsg?: string) => { if (busy) return; setBusy(true); const r = await api<any>('POST', path, body); setBusy(false); notify(r.ok ? okMsg || L('Tamam', 'Done') : errText(r.data?.error)); if (r.ok) onChange(); return r.ok; };
  const rows = useMemo(() => { const n = qq.trim().toLocaleLowerCase('tr-TR'); const l = clan.members.filter((m: any) => !n || m.name.toLocaleLowerCase('tr-TR').includes(n)); const key = (m: any) => (sort === 'contrib' ? -(byId.get(m.userId)?.pts || 0) : sort === 'level' ? -m.level : sort === 'active' ? -m.lastActive : 0);
    return l.sort((a: any, b: any) => (sort === 'name' ? a.name.localeCompare(b.name, 'tr') : sort === 'rank' ? S.ROLE_RANK[b.role as S.Role] - S.ROLE_RANK[a.role as S.Role] || a.joinedAt - b.joinedAt : key(a) - key(b))); }, [clan.members, qq, sort, byId]);
  const online = clan.members.filter((m: any) => m.online).length; const fx = effect?.kind && effect.kind !== 'none' ? { kind: effect.kind as S.EffectKind, animated: !!effect.animated } : { kind: 'none' as S.EffectKind, animated: false };
  const outranks = (m: any) => S.ROLE_RANK[clan.role as S.Role] > S.ROLE_RANK[m.role as S.Role];
  return <div className="cl3-card" style={{ padding: 10 }}>
    {clan.applications.length > 0 && <div className="cl3-notice"><b>{L('Bekleyen başvurular', 'Pending applications')} ({clan.applications.length})</b>{clan.applications.map((id: number) => <div className="row sm" key={id} style={{ gap: 6 }}><span className="sp">#{id}</span><button className="btn sm" disabled={busy} onClick={() => act('/api/clan/approve', { userId: id, accept: true }, L('Kabul edildi', 'Accepted'))}>{L('Kabul', 'Accept')}</button><button className="btn sec sm" disabled={busy} onClick={() => act('/api/clan/approve', { userId: id, accept: false }, L('Reddedildi', 'Rejected'))}>{L('Reddet', 'Reject')}</button></div>)}</div>}
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><b className="gold">{L('ÜYELER', 'MEMBERS')} • {clan.members.length}/{clan.cap}</b><span className="sp" /><span className="cl3-on">{online} {L('çevrimiçi', 'online')}</span></div>
    <div className="row" style={{ gap: 6, margin: '8px 0', flexWrap: 'wrap' }}><input className="cl3-search" style={{ flex: 1, minWidth: 140, margin: 0 }} value={qq} onChange={(e) => setQq(e.target.value)} placeholder={L('Üye ara…', 'Search members…')} aria-label={L('Üye ara', 'Search members')} /><Select value={sort} onChange={(e) => setSort(e.target.value as SortK)}>{[['rank', 'Rütbe', 'Rank'], ['contrib', 'Katkı', 'Contribution'], ['level', 'Seviye', 'Level'], ['active', 'Son aktiflik', 'Last active'], ['name', 'Ad', 'Name']].map(([k, a, b]) => <option key={k} value={k}>{L(a, b)}</option>)}</Select></div>
    <div className="cl3-table" role="table"><div className="cl3-th" role="row"><span>{L('Oyuncu', 'Player')}</span><span>{L('Rol', 'Role')}</span><span>{L('Seviye', 'Lv')}</span><span>{L('Katkı', 'Contrib.')}</span><span>{L('Galibiyet', 'Wins')}</span><span>{L('Son aktif', 'Last active')}</span><span /></div>
      {rows.map((m: any) => { const b = byId.get(m.userId); return <div className="cl3-tr" role="row" key={m.userId}><span className="cl3-nm" style={{ minWidth: 0 }}><Crest id={clan.crest} size={30} /> <PlayerFx kind={fx.kind} animated={fx.animated}><b>[{clan.tag}] {m.name}</b></PlayerFx></span><span className={m.role === 'leader' ? 'gold' : 'mut'}>{roleName(m.role)}</span><span>{m.level}</span><span>{b ? N(b.pts) : '—'}</span><span>{b ? b.win : '—'}</span><span className={m.online ? 'cl3-on' : 'mut'} title={new Date(m.lastActive).toLocaleString()}>{m.online ? L('Çevrimiçi', 'Online') : ago(m.lastActive)}</span>
        <span style={{ position: 'relative' }}><button className="btn sec sm" aria-label={L('İşlemler', 'Actions')} onClick={() => setMenu(menu === m.userId ? 0 : m.userId)}>⋯</button>{menu === m.userId && <div className="cl3-menu" onClick={() => setMenu(0)}>
          <button onClick={() => setDet({ ...m, b })}>{L('Profil / detay', 'Profile / details')}</button>
          {m.userId !== sess?.id && <ReportBtn kind="user" target={m.userId} label={L('Rapor et', 'Report')} />}
          {can('setRoles') && m.userId !== sess?.id && outranks(m) && (m.role === 'member' || m.role === 'officer') && <button onClick={() => act('/api/clan/role', { userId: m.userId, role: m.role === 'member' ? 'officer' : 'deputy' }, L('Terfi edildi', 'Promoted'))}>{L('Terfi ettir', 'Promote')}</button>}
          {can('setRoles') && m.userId !== sess?.id && outranks(m) && (m.role === 'deputy' || m.role === 'officer') && <button onClick={() => act('/api/clan/role', { userId: m.userId, role: m.role === 'deputy' ? 'officer' : 'member' }, L('Rütbe düşürüldü', 'Demoted'))}>{L('Rütbeyi düşür', 'Demote')}</button>}
          {can('kick') && m.userId !== sess?.id && outranks(m) && <button className="danger" onClick={() => { if (window.confirm(L(`${m.name} klandan çıkarılsın mı?`, `Remove ${m.name}?`))) void act('/api/clan/kick', { userId: m.userId }, L('Çıkarıldı', 'Removed')); }}>{L('Klandan çıkar', 'Remove')}</button>}</div>}</span></div>; })}
      {rows.length === 0 && <p className="sm mut">{L('Eşleşen üye yok.', 'No matching members.')}</p>}</div>
    <div className="cl3-card" style={{ marginTop: 10 }}><b className="gold">{L('Üye işlemleri', 'Member actions')}</b><div className="sm mut">{L('Profil, rapor, terfi ve çıkarma yetkine göre üç nokta menüsünde.', 'Profile, report, promote and remove are in the ⋯ menu, per your role.')}</div>
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{can('invite') && <><input className="cl3-search" style={{ width: 130, margin: 0 }} inputMode="numeric" value={invId} onChange={(e) => setInvId(e.target.value.replace(/\D/g, ''))} placeholder={L('Oyuncu no', 'Player id')} aria-label={L('Davet edilecek oyuncu numarası', 'Player id to invite')} /><button className="btn sm" disabled={!invId || busy} onClick={async () => { if (await act('/api/clan/invite', { userId: Number(invId) }, L('Davet gönderildi', 'Invite sent'))) setInvId(''); }}>{L('Davet gönder', 'Send invite')}</button></>}<button className="btn sec sm" onClick={() => go('clanContrib')}>{L('Katkı geçmişi', 'Contribution history')}</button><span className="sp" /><button className="btn sec sm" disabled={busy} onClick={() => { if (window.confirm(clan.role === 'leader' && clan.members.length > 1 ? L('Başkan olarak ayrılmak liderliği devreder. Devam?', 'Leaving as leader transfers leadership. Continue?') : L('Klandan ayrılmak istiyor musun?', 'Leave the clan?'))) void act('/api/clan/leave', {}, L('Klandan ayrıldın', 'You left')); }}>{L('Klandan ayrıl', 'Leave clan')}</button></div></div>
    {det && <div className="cl3-modal" role="dialog" aria-modal="true" onClick={() => setDet(null)}><div className="cl3-sheet" onClick={(e) => e.stopPropagation()}><div className="row" style={{ gap: 10 }}><Crest id={clan.crest} size={48} /><div className="sp"><b style={{ fontSize: 17 }}>[{clan.tag}] {det.name}</b><div className="sm mut">{roleName(det.role)} • {L('Menajer sv.', 'Manager lv.')} {det.level}</div></div><button className="btn sec sm" onClick={() => setDet(null)}>✕</button></div>
      <div className="cl3-kv"><span className="mut">{L('Klana katılış', 'Joined')}</span><b>{new Date(det.joinedAt).toLocaleDateString()}</b><span className="mut">{L('Son aktiflik', 'Last active')}</span><b>{det.online ? L('Çevrimiçi', 'Online') : `${ago(det.lastActive)} (${new Date(det.lastActive).toLocaleString()})`}</b><span className="mut">{L('Klan katkısı', 'Contribution')}</span><b>{det.b ? N(det.b.pts) : '—'}</b><span className="mut">{L('Klan galibiyeti', 'Clan wins')}</span><b>{det.b ? det.b.win : '—'}</b></div>
      <p className="sm mut">{L('Gizli taktik, özel finans, cihaz ve hesap bilgileri üyelere gösterilmez.', 'Private tactics, finances, device and account details are never shown.')}</p></div></div>}
  </div>;
}

// ------------------------------------------------------------------ SOHBET
export function ChatV3({ effect }: { effect?: any }) {
  const notify = useStore((x) => x.notify); const sess = getSess(); const [tick, setTick] = useState(0); const c = useApi<any[]>('/api/clan/chat', [tick]); const [m, setM] = useState(''), [busy, setBusy] = useState(false), [unseen, setUnseen] = useState(0), [rep, setRep] = useState<any>(null);
  const box = useRef<HTMLDivElement>(null); const atBottom = useRef(true); const last = useRef(''); const fx = effect?.kind && effect.kind !== 'none' ? { kind: effect.kind as S.EffectKind, animated: !!effect.animated } : { kind: 'none' as S.EffectKind, animated: false };
  useEffect(() => { const i = setInterval(() => { if (!document.hidden) setTick((x) => x + 1); }, 6000); return () => clearInterval(i); }, []);
  const list = c.d || [];
  useEffect(() => { const el = box.current; if (!el || !list.length) return; const tl = list[list.length - 1]; const newest = `${tl.ts}-${tl.id}`; if (newest === last.current) return; const first = last.current === ''; last.current = newest; if (first || atBottom.current) el.scrollTop = el.scrollHeight; else setUnseen((u) => u + 1); }, [list]);
  const onScroll = () => { const el = box.current; if (!el) return; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; if (atBottom.current) setUnseen(0); };
  const send = async () => { const body = m.trim(); if (!body || busy) return; setBusy(true); const r = await api<any>('POST', '/api/clan/chat', { body }); setBusy(false); if (r.ok) { setM(''); atBottom.current = true; setTick((x) => x + 1); } else notify(errText(r.data?.error)); };
  const block = async (uid: number) => { const r = await api('POST', '/api/block', { userId: uid }); notify(r.ok ? L('Engellendi', 'Blocked') : errText((r as any).data?.error)); setTick((x) => x + 1); };
  const members = useApi<any>('/api/clan/me', []); const mem: any[] = members.d?.clan?.members || [];
  return <div className="cl3-chat"><div className="cl3-chatmain"><Status loading={c.loading && !c.d} err={c.err} />
    <div className="cl3-msgs" ref={box} onScroll={onScroll} role="log" aria-live="polite">{list.length === 0 && !c.loading && <p className="sm mut">{L('Henüz mesaj yok. İlk mesajı sen yaz.', 'No messages yet.')}</p>}
      {list.map((x: any) => { const mine = x.uid === sess?.id; const sys = x.uid === 0 || x.system; return sys ? <div key={`${x.ts}-${x.id}`} className="cl3-sys">{String(x.body)}</div> : <div key={`${x.ts}-${x.id}`} className={`cl3-bub ${mine ? 'me' : ''}`}><div className="sm"><PlayerFx kind={fx.kind} animated={fx.animated}><b>{x.name}</b></PlayerFx> <small className="mut">{new Date(x.ts || x.at || 0).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><div className="cl3-txt">{String(x.body)}</div>{!mine && <div className="cl3-acts"><ReportBtn kind="user" target={x.uid} label="⚑" /><button className="btn sec sm" onClick={() => block(x.uid)} aria-label={L('Engelle', 'Block')}>⛔</button></div>}</div>; })}</div>
    {unseen > 0 && <button className="cl3-new" onClick={() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; setUnseen(0); }}>↓ {unseen} {L('yeni mesaj', 'new')}</button>}
    <div className="cl3-compose"><input value={m} maxLength={300} onChange={(e) => setM(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={L('Mesaj yaz…', 'Type a message…')} aria-label={L('Mesaj', 'Message')} /><button className="btn sm" disabled={!m.trim() || busy} onClick={send}>{busy ? '…' : L('Gönder', 'Send')}</button></div></div>
    <aside className="cl3-side"><b className="gold">{L('ÜYELER', 'MEMBERS')}</b>{mem.map((x) => <div key={x.userId} className="row sm" style={{ gap: 6 }}><i className={`cl3-dot ${x.online ? 'on' : ''}`} /><span className="sp cl3-nm">{x.name}</span><small className="mut">{roleName(x.role)}</small></div>)}</aside>{rep && null}</div>;
}

// ------------------------------------------------------------------ HABERLER
const NEWS_ICON: Record<string, string> = { member_join: '➕', member_leave: '➖', member_kick: '🚪', role_change: '🎖️', leader_change: '👑', task_done: '✅', big_donation: '💰', tournament_reg: '🏆', tournament_result: '🏅', war_scheduled: '⚔️', war_result: '⚔️', announcement: '📣', facility: '🏟️' };
const NEWS_GRP: [string, string, string, string[]][] = [['all', 'Tümü', 'All', []], ['members', 'Üyeler', 'Members', ['member_join', 'member_leave', 'member_kick', 'role_change', 'leader_change']], ['war', 'Savaş/Turnuva', 'War/Cup', ['war_scheduled', 'war_result', 'tournament_reg', 'tournament_result']], ['money', 'Bağış/Tesis', 'Money/Facility', ['big_donation', 'task_done', 'facility']]];
export function NewsV3({ clan, onTab }: { clan: any; onTab: (t: CTab) => void }) {
  const n = useApi<any[]>('/api/clan/news', []); const [g, setG] = useState('all'), [pg, setPg] = useState(1); const notify = useStore((x) => x.notify); const can = clan.perms.includes('settings'); const [ann, setAnn] = useState(''), [busy, setBusy] = useState(false);
  const types = NEWS_GRP.find((x) => x[0] === g)![3]; const all = (n.d || []).slice().reverse().filter((x) => !types.length || types.includes(x.type)); const pages = Math.max(1, Math.ceil(all.length / 12)); const rows = all.slice((pg - 1) * 12, pg * 12);
  const desc = (x: any) => { const d = x.data || {}; const nm = d.name || d.who || d.text || ''; switch (x.type) { case 'member_join': return L(`${nm} klana katıldı`, `${nm} joined`); case 'member_leave': return L(`${nm} klandan ayrıldı`, `${nm} left`); case 'war_result': return L(`Savaş sonucu • rakip ${d.opponent || ''}`, `War result vs ${d.opponent || ''}`); case 'war_scheduled': return L(`Savaş planlandı: ${d.size}v${d.size} • rakip ${d.opponent || ''}`, `War scheduled vs ${d.opponent || ''}`); default: return [nm, d.amount ? money(d.amount) : '', d.note || ''].filter(Boolean).join(' • '); } };
  const link = (x: any): CTab | undefined => (x.type.startsWith('war') ? 'wars' : x.type.startsWith('tournament') ? 'tournaments' : x.type.startsWith('member') || x.type === 'role_change' || x.type === 'leader_change' ? 'members' : x.type === 'big_donation' ? 'finance' : undefined);
  const post = async () => { if (!ann.trim() || busy) return; setBusy(true); const r = await api('POST', '/api/clan/announce', { text: ann.trim() }); setBusy(false); notify(r.ok ? L('Duyuru yayınlandı', 'Posted') : errText((r as any).data?.error)); if (r.ok) { setAnn(''); n.reload(); } };
  return <div className="cl3-split"><div className="cl3-list"><div className="cl3-tabs sm">{NEWS_GRP.map(([k, a, b]) => <button key={k} className={g === k ? 'on' : ''} onClick={() => { setG(k); setPg(1); }}>{L(a, b)}</button>)}</div><Status loading={n.loading && !n.d} err={n.err} />
    {n.d && rows.length === 0 && <p className="sm mut">{L('Bu filtrede haber yok.', 'No news here.')}</p>}
    {rows.map((x) => { const l = link(x); return <button key={x.id} className="cl3-row" style={{ textAlign: 'start' }} disabled={!l} onClick={() => l && onTab(l)}><span style={{ fontSize: 22 }}>{NEWS_ICON[x.type] || '📰'}</span><div className="sp"><b>{L(...([({ member_join: 'Üye katıldı', member_leave: 'Üye ayrıldı', member_kick: 'Üye çıkarıldı', role_change: 'Rol değişti', leader_change: 'Yeni başkan', task_done: 'Görev tamamlandı', big_donation: 'Büyük bağış', tournament_reg: 'Turnuva kaydı', tournament_result: 'Turnuva sonucu', war_scheduled: 'Savaş planlandı', war_result: 'Savaş sonucu', announcement: 'Duyuru' } as Record<string, string>)[x.type] || x.type, x.type] as [string, string]))}</b><small className="mut">{desc(x)}</small></div><small className="mut">{ago(x.ts)}</small></button>; })}
    {pages > 1 && <div className="row" style={{ justifyContent: 'center', gap: 8 }}><button className="btn sec sm" disabled={pg <= 1} onClick={() => setPg(pg - 1)}>‹</button><span className="sm mut">{pg}/{pages}</span><button className="btn sec sm" disabled={pg >= pages} onClick={() => setPg(pg + 1)}>›</button></div>}</div>
    <aside className="cl3-filters"><b className="gold">{L('DUYURU', 'ANNOUNCEMENT')}</b>{can ? <><textarea value={ann} maxLength={200} onChange={(e) => setAnn(e.target.value)} placeholder={L('Klana duyuru yaz…', 'Write an announcement…')} /><button className="btn sm" disabled={!ann.trim() || busy} onClick={post}>{L('Yayınla', 'Post')}</button></> : <p className="sm mut">{L('Duyuruları başkan ve yetkililer yayınlar.', 'Leaders and officers post announcements.')}</p>}</aside></div>;
}

export { Icon, useCallback };
