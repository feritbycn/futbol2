import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as S from '@fi/shared';
import { t, getLang } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
import { useStore } from '../game/store';
import { api, getSess, login, setSess, money, serverUrl, DEFAULT_SERVER } from '../game/online';
import { Bar, Crest, CLAN_CRESTS, Icon, Tag } from '../ui/common';
import * as C from '../game/club';
import { Page } from './main';
import { StadiumArt } from './stadiumCatalog';
import { Select } from '../ui/Select';
import { AppsPanel, InvitesPanel } from './clanApplyUi';
import { TransferDealsPanel } from '../ui/TransferDeals';
import { Discover, OverviewV3, MembersV3, ChatV3, NewsV3, TabRow, ImgCard, clanImg, type CTab } from './clanCenter';

/** Şampiyonluk efekt çerçevesi. kind 'none' ise çerçevesiz çizer. */
export function EffectFrame({ kind, animated = true, children }: { kind: S.EffectKind; animated?: boolean; children: React.ReactNode }) {
  if (kind === 'none') return <>{children}</>;
  return <div className={`fxf ${kind}`} style={animated ? undefined : { animation: 'none' }}><div className="fxin">{children}</div></div>;
}
/** Arma halkası: ışık yalnız kenarda akar. */
export function FxCrest({ kind, animated = true, children }: { kind: S.EffectKind; animated?: boolean; children: React.ReactNode }) {
  if (kind === 'none' || !kind) return <>{children}</>;
  return <span className={`fxc ${kind}`} style={animated ? undefined : { animation: 'none' }}>{children}</span>;
}
/** Oyuncu satırı efekti: üye adının etrafında ince çerçeve + parıltı. */
export function PlayerFx({ kind, animated = true, children }: { kind: S.EffectKind; animated?: boolean; children: React.ReactNode }) {
  if (kind === 'none') return <>{children}</>;
  return <span className={`fxp ${kind}`} style={animated ? undefined : { animation: 'none' }}>{children}</span>;
}
const clanKind = (effect: any): { kind: S.EffectKind; animated: boolean } => { const tr = getTestRank(); const k: S.EffectKind = tr ? S.effectForRank(tr) : effect?.kind || 'none'; return { kind: k, animated: tr ? S.ANIMATED[k] : !!effect?.animated }; };
const TEST_KEY = 'fi.testEffectRank';
export const getTestRank = (): number | null => { try { const v = localStorage.getItem(TEST_KEY); return v ? Number(v) : null; } catch { return null; } };
export const errText = (e?: string) => (e ? t(`v2.err.${e}`) !== `v2.err.${e}` ? t(`v2.err.${e}`) : e : t('v2.err.offline'));
export function useApi<T = any>(path: string, deps: any[] = []) {
  const [d, setD] = useState<T | null>(null); const [err, setErr] = useState(''); const [loading, setLoading] = useState(true);
  const seq = useRef(0); const load = useCallback(async () => { if (!path) { setLoading(false); return; } const my = ++seq.current; setLoading(true); const r = await api<any>('GET', path); if (my !== seq.current) return; /* eski yanıt yenisini ezmesin */ if (r.ok) { setD(r.data); setErr(''); } else setErr(r.data?.error || 'offline'); setLoading(false); }, [path]);
  useEffect(() => { load(); }, [load, ...deps]);
  return { d, err, loading, reload: load };
}
export const Status = ({ loading, err }: { loading: boolean; err: string }) => (loading ? <p className="sm mut">{t('v2.loading')}</p> : err ? <div className="card" style={{ borderColor: 'var(--red,#e5484d)' }}><p className="sm">{errText(err)}</p></div> : null);

/** Giriş/kayıt: gerçek hesap, sunucuda benzersiz menajer adı. */
function Account({ onDone }: { onDone: () => void }) {
  const s = useStore((x) => x.save), go = useStore((x) => x.go), notify = useStore((x) => x.notify);
  const [url, setUrl] = useState(s?.settings.serverUrl || DEFAULT_SERVER || ''); const [u, setU] = useState(s?.username || ''); const [p, setP] = useState(''); const [reg, setReg] = useState(true); const [busy, setBusy] = useState(false); const [code, setCode] = useState(''); const [rec, setRec] = useState(false); const [rc, setRc] = useState(''); const [pid, setPid] = useState('');
  const submit = async () => { setBusy(true); const r = await login(url, reg ? '' : u, p, reg, s?.club?.country); setBusy(false); if (r.ok) { notify(t('v2.loggedIn')); if (r.data?.recoveryCode) { setCode(r.data.recoveryCode); setPid(r.data.playerId || ''); } else onDone(); } else notify(errText(r.data?.error)); };
  const recover = async () => { setBusy(true); const r = await api<any>('POST', '/api/recover', { username: u, recoveryCode: rc, newPassword: p }, url.replace(/\/$/, '')); setBusy(false); if (r.ok) { const l = await login(url, u, p, false); if (l.ok) { setCode(r.data.recoveryCode); notify(t('v2.recovery.done')); } } else notify(errText(r.data?.error)); };
  if (code) return <div className="card"><h3>{t('v2.recovery.title')}</h3>{pid && <div className="card" style={{ textAlign: 'center' }}><div className="sm mut">{L('Oyuncu ID (giriş için sakla)', 'Player ID (keep for sign-in)')}</div><b className="gold" style={{ fontSize: 20, letterSpacing: 1, userSelect: 'all' }}>{pid}</b></div>}<p className="sm">{t('v2.recovery.note')}</p><div className="card" style={{ textAlign: 'center', fontSize: 20, letterSpacing: 2, userSelect: 'all' }}><b>{code}</b></div><button className="btn full" onClick={onDone}>{t('v2.recovery.saved')}</button></div>;
  return <div className="card"><h3>{t('v2.account')}</h3><p className="sm mut">{t('v2.accountNote')}</p>
    {!DEFAULT_SERVER && <><label>{t('online.server')}</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://oyun.alanadiniz.com" /></>}
    {reg ? <p className="sm mut">{L('Takım adın oyunda görünen adındır. Hesabına yalnız sana özel Oyuncu ID (FI-…) ve şifrenle girilir; ID kayıttan sonra gösterilir.', 'Your team name is your in-game name. You sign in with your Player ID (FI-…) and password; the ID is shown after registering.')}</p> : <><label>{L('Oyuncu ID veya giriş adı', 'Player ID or login name')}</label><input value={u} onChange={(e) => setU(e.target.value)} autoCapitalize="none" placeholder="FI-12345678" /></>}<label>{t('v2.password')}</label><input type="password" value={p} onChange={(e) => setP(e.target.value)} />
    <div className="row2" style={{ marginTop: 8, gap: 6 }}><button className="btn full" disabled={busy || !url || (!reg && u.length < 3) || p.length < 6} onClick={submit}>{reg ? t('v2.register') : t('v2.login')}</button><button className="btn sec" onClick={() => setReg(!reg)}>{reg ? t('v2.haveAccount') : t('v2.newAccount')}</button></div>
    {!reg && <><button className="btn sec sm full" style={{ marginTop: 6 }} onClick={() => setRec(!rec)}>{t('v2.recovery.forgot')}</button>{rec && <><label>{t('v2.recovery.code')}</label><input value={rc} onChange={(e) => setRc(e.target.value)} autoCapitalize="characters" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" /><p className="sm mut">{t('v2.recovery.hint')}</p><button className="btn sm full" disabled={busy || !url || u.length < 3 || p.length < 6 || rc.length < 10} onClick={recover}>{t('v2.recovery.reset')}</button></>}</>}
    <button className="btn sec sm full" style={{ marginTop: 6 }} onClick={() => go('online')}>{t('online.title')}</button></div>;
}

const TAB_NAMES: [CTab, string][] = [['overview', 'Genel Bakış'], ['members', 'Üyeler'], ['apps', 'Başvurular'], ['invite', 'Davet'], ['wars', 'Savaşlar'], ['tournaments', 'Turnuvalar'], ['chat', 'Sohbet'], ['news', 'Haberler'], ['finance', 'Finans'], ['transfer', 'Transfer'], ['manage', 'Yönetim']];
const tabState: { tab: CTab } = { tab: 'overview' }; // ekran bazlı sekme (geri dönüşte korunur)
export function ClanHub() {
  const go = useStore((x) => x.go), notify = useStore((x) => x.notify); const [sess, setS] = useState(getSess()); const [tab, setTabS] = useState<CTab>(tabState.tab); const [tick, setTick] = useState(0);
  const setTab = (x: CTab) => { tabState.tab = x; setTabS(x); };
  const me = useApi<any>(sess ? '/api/clan/me' : '', [sess, tick]); const refresh = () => setTick((x) => x + 1);
  const clan = me.d?.clan; const mutate = useStore((x) => x.mutate); const saveLv = useStore((x) => ((x.save as any)?.clanUnlock ? 999 : (x.save?.managerLevel ?? 1)));
  const weekly = useApi<any>(clan ? '/api/rankings/weekly' : '', [clan?.id]); const wars = useApi<any>(clan ? '/api/war/me' : '', [clan?.id, tick]);
  useEffect(() => { if (me.d) { try { const e = me.d.clan ? me.d.effect : null; e?.kind && e.kind !== 'none' ? localStorage.setItem('fi.myFx', JSON.stringify({ kind: e.kind, animated: !!e.animated })) : localStorage.removeItem('fi.myFx'); } catch { /* */ } } }, [me.d]);
  useEffect(() => { if (me.d) mutate((x: any) => C.syncClan(x, me.d.clan ? { id: me.d.clan.id, name: me.d.clan.name, tag: me.d.clan.tag, crest: me.d.clan.crest, memberCount: me.d.clan.memberCount ?? Object.keys(me.d.clan.members || {}).length, leaderId: me.d.clan.leaderId } : null)); }, [me.d]);
  const [auto, setAuto] = useState<'idle' | 'busy' | 'fail'>(sess ? 'idle' : 'busy');
  useEffect(() => { if (sess || saveLv < C.CLAN.minLevel) return; let live = true; setAuto('busy'); void import('../game/adminSync').then((m) => m.ensureAccount()).then((ok) => { if (!live) return; if (ok && getSess()) setS(getSess()); else setAuto('fail'); }).catch(() => live && setAuto('fail')); return () => { live = false; }; }, [sess]); // eslint-disable-line
  if (saveLv < C.CLAN.minLevel) return <Page title={t('clan.title')} nav><div className="card center" data-testid="clan-locked"><Icon name="lock" size={36} /><h3>{t('clan.locked')}</h3><p className="sm mut">{t('clan.lockedLevel', { n: C.CLAN.minLevel, me: saveLv })}</p></div></Page>;
  if (!sess && auto === 'busy') return <Page title={t('clan.title')} nav><div className="card sm mut" role="status">{t('v2.loading')}</div></Page>;
  if (!sess) return <Page title={t('clan.title')} nav>{(DEFAULT_SERVER || serverUrl()) && <WeeklyBoard />}<Account onDone={() => setS(getSess())} /><div className="card"><p className="sm mut">{t('v2.clanNeedsAccount')}</p><button className="btn sm" onClick={() => setAuto('idle')}>{L('Tekrar dene', 'Retry')}</button></div></Page>;
  return <Page title={clan ? clan.name : t('clan.title')} nav>
    <Status loading={me.loading} err={me.err} />
    <Status loading={me.loading && !me.d} err={me.err} />
    {me.d && !clan && <Discover hasClan={false} onJoined={refresh} />}
    {clan && <div className="cl3">
      <TabRow tab={tab} set={setTab} tabs={TAB_NAMES.filter(([k]) => k === 'apps' ? clan.perms.includes('approve') : k === 'invite' ? clan.perms.includes('invite') : k !== 'manage' || clan.perms.some((p: string) => ['settings', 'approve', 'setRoles', 'facility', 'announce'].includes(p)))} badge={{ apps: clan.applications?.length || 0 }} />
      <div className="cl3-body" key={tab}>
        {tab === 'overview' && <><OverviewV3 clan={clan} wallet={me.d.wallet} effect={me.d.effect} onChange={refresh} setTab={setTab} weekly={weekly.d} activeWar={wars.d?.active} /><details className="cl3-more"><summary>TAG / {t('clan.title')}</summary>{clan.perms?.includes('setRoles') ? <TagEdit cur={clan.tag} pending={clan.tagPending} done={refresh} /> : null}<CenterCard clan={clan} onChange={refresh} /></details></>}
        {tab === 'members' && <MembersV3 clan={clan} onChange={refresh} effect={me.d.effect} />}
        {tab === 'apps' && <AppsPanel onChange={refresh} />}
        {tab === 'invite' && <InvitesPanel clan={{ ...clan, memberCount: Object.keys(clan.members || {}).length, cap: clan.cap }} />}
        {tab === 'wars' && <><div className="cl3-banner" style={{ backgroundImage: `url(${clanImg('war')})` }} aria-hidden /><Wars clan={clan} onChange={refresh} /></>}
        {tab === 'tournaments' && <Tournaments clan={clan} onChange={refresh} />}
        {tab === 'chat' && <ChatV3 effect={me.d.effect} />}
        {tab === 'news' && <NewsV3 clan={clan} onTab={setTab} />}
        {tab === 'transfer' && <TransferDealsPanel scope="clan" />}
        {tab === 'finance' && <><div className="cl3-card"><h4>{t('v2.vault')}</h4><div className="gold" style={{ fontSize: 22, fontWeight: 700 }}>{money(clan.balance)}</div><div className="sm mut">{t('v2.myWallet')}: {money(me.d.wallet?.balance || 0)} · 💎 {me.d.wallet?.diamonds || 0}</div><div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}><button className="btn sm" onClick={() => go('clanLedger')}>{t('v2.ledger')}</button><button className="btn sec sm" onClick={() => go('clanTasks')}>{t('v2.tasksFinance')}</button></div></div><FinanceCenter /></>}
        {tab === 'manage' && <Manage clan={clan} onChange={refresh} go={go} notify={notify} />}
      </div></div>}
  </Page>;
}
const MEDAL = ['🥇', '🥈', '🥉'];
export function WeeklyBoard({ clanId }: { clanId?: number }) {
  const w = useApi<any>('/api/rankings/weekly', []); const d = w.d; const [k, setK] = useState<'clans' | 'users'>('clans');
  if (!d) return null; const list: any[] = d[k] || [];
  return <div className="card"><h3>{t('v2.weekly.title')}</h3><p className="sm mut">{d.week ? t('v2.weekly.info') : t('v2.weekly.none')}</p>
    <div className="seg"><button className={k === 'clans' ? 'on' : ''} onClick={() => setK('clans')}>{t('v2.weekly.clans')}</button><button className={k === 'users' ? 'on' : ''} onClick={() => setK('users')}>{t('v2.weekly.users')}</button></div>
    {list.map((r) => <div key={r.rank} className="row sm" style={{ padding: '4px 0', ...(k === 'clans' && r.id === clanId ? { color: 'var(--gold)' } : {}) }}><b style={{ width: 28 }}>{MEDAL[r.rank - 1] || r.rank}</b><span className="sp">{k === 'clans' && r.rank <= 10 ? <PlayerFx kind={S.effectForRank(r.rank)} animated={S.ANIMATED[S.effectForRank(r.rank)]}>{r.name}</PlayerFx> : r.name}</span>{r.rank <= 2 && <Tag c="y">{t(r.rank === 1 ? 'v2.weekly.first' : 'v2.weekly.second')}</Tag>}<b>{r.score}</b></div>)}
  </div>;
}
/** Klan merkezi (15/64): seviye ≠ klan XP; geliştirme kasadan atomik, kapasite sunucuda genişler. */
function CenterCard({ clan, onChange }: { clan: any; onChange: () => void }) {
  const notify = useStore((x) => x.notify); const c = clan.center; const can = clan.perms.includes('facility'); const [busy, setBusy] = useState(false); if (!c) return null; const fmt = (n: number) => n.toLocaleString('tr-TR');
  const up = async () => { setBusy(true); const r = await api('POST', '/api/clan/center/upgrade', {}); setBusy(false); notify(r.ok ? `Merkez seviye ${r.data.level} • kapasite ${r.data.cap}` : errText(r.data?.error)); if (r.ok) onChange(); };
  return <div className="card"><b>Klan Merkezi — Seviye {c.level} • kapasite {c.cap}</b><div className="sm mut">Klan XP (resmi sportif olaylardan): <b>{fmt(c.xp)}</b> • Merkez seviyesi klan XP&apos;den ayrıdır{c.nextCapAt ? ` • Seviye ${c.nextCapAt}: kapasite ${c.nextCap}` : ''}</div>
    {c.cost != null ? <button className="btn full" style={{ marginTop: 6, minHeight: 44 }} disabled={!can || busy || clan.balance < c.cost} onClick={up}>Geliştir (${fmt(c.cost)})</button> : <div className="sm">En yüksek seviye</div>}{!can && <div className="sm mut">Geliştirme yetkisi: başkan / yardımcı</div>}{can && c.cost != null && clan.balance < c.cost && <div className="sm" style={{ color: 'var(--red)' }}>Kasa yetersiz</div>}</div>;
}
function Overview({ clan, wallet, effect, onChange }: { clan: any; wallet: any; effect: any; onChange: () => void }) {
  const pt = S.prestigeTier(clan.prestige), ft = S.fanTitle(clan.fans); const go = useStore((x) => x.go);
  const tr = getTestRank(); const kind: S.EffectKind = tr ? S.effectForRank(tr) : effect?.kind || 'none'; const animated = tr ? S.ANIMATED[kind] : !!effect?.animated;
  return <>
    <EffectFrame kind={kind} animated={animated}><div className="card"><div className="row2"><FxCrest kind={kind} animated={animated}><Crest id={clan.crest} size={52} /></FxCrest><b style={{ fontSize: 18 }}>{clan.name}</b><Tag>{clan.tag}</Tag>{kind !== 'none' && <Tag c="y">{t(`v2.effect.${kind}`)}</Tag>}</div><p className="sm mut">{clan.desc || '—'}</p>
      {clan.perms?.includes('setRoles') ? <TagEdit cur={clan.tag} pending={clan.tagPending} done={onChange} /> : null}
      <div className="row sm"><span>{t('v2.members')}</span><span className="sp" /><b>{clan.memberCount}/{clan.cap}</b></div>
      <div className="row sm"><span>{t('v2.prestige')}</span><span className="sp" /><b>{Math.round(clan.prestige)} · {pt.name}</b></div><Bar v={clan.prestige} kind="y" />
      <div className="row sm" style={{ marginTop: 6 }}><span>{t('v2.motivation')}</span><span className="sp" /><b>{Math.round(clan.motivation)}</b></div><Bar v={clan.motivation} kind="g" />
      <div className="row sm" style={{ marginTop: 6 }}><span>{t('v2.fanPower')}</span><span className="sp" /><b>{clan.fans.toLocaleString('tr-TR')} · {ft.name}</b></div></div></EffectFrame>
    <WeeklyBoard clanId={clan.id} />
    <div className="card"><h3>{t('v2.vault')}</h3><div className="gold" style={{ fontSize: 22, fontWeight: 700 }}>{money(clan.balance)}</div><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => go('clanLedger')}>{t('v2.ledger')}</button><button className="btn full" style={{ marginTop: 6 }} onClick={() => go('clanTasks')}>{t('v2.tasksFinance')}</button></div>
    <div className="card"><h3>{t('v2.record')}</h3><p className="sm">{t('v2.winsTotal')}: <b>{clan.stats.wins}</b></p><p className="sm mut">{t('v2.myWallet')}: {money(wallet.balance)} · 💎 {wallet.diamonds}</p></div></>;
}
function Members({ clan, onChange, effect }: { clan: any; onChange: () => void; effect?: any }) {
  const fx = clanKind(effect);
  const notify = useStore((x) => x.notify); const can = (p: S.Perm) => clan.perms.includes(p);
  const act = async (path: string, body: any) => { const r = await api('POST', path, body); notify(r.ok ? t('common.success') : errText(r.data?.error)); if (r.ok) onChange(); };
  const sess = getSess();
  return <>{clan.applications.length > 0 && <div className="card"><h3>{t('v2.applications')}</h3>{clan.applications.map((id: number) => <div className="plist" key={id}><span className="sp">#{id}</span><button className="btn sm" onClick={() => act('/api/clan/approve', { userId: id, accept: true })}>{t('v2.accept')}</button><button className="btn sec sm" onClick={() => act('/api/clan/approve', { userId: id, accept: false })}>{t('v2.reject')}</button></div>)}</div>}
    <div className="card"><h3>{t('v2.members')} ({clan.members.length}/{clan.cap})</h3>{[...clan.members].sort((a: any, b: any) => S.ROLE_RANK[b.role as S.Role] - S.ROLE_RANK[a.role as S.Role]).map((m: any) => <div className="plist" key={m.userId}><span className="sp"><PlayerFx kind={fx.kind} animated={fx.animated}><b>{m.name}</b></PlayerFx> <Tag>{t(`v2.role.${m.role}`)}</Tag><br /><small className="mut">{t('v2.lastActive')}: {new Date(m.lastActive).toLocaleString()}</small></span>
      {can('setRoles') && m.userId !== sess?.id && <Select value={m.role} onChange={(e) => act('/api/clan/role', { userId: m.userId, role: e.target.value })}>{(['leader', 'deputy', 'officer', 'member'] as S.Role[]).map((r) => <option key={r} value={r}>{t(`v2.role.${r}`)}</option>)}</Select>}
      {m.userId !== sess?.id && <ReportBtn kind="user" target={m.userId} />}{can('kick') && m.userId !== sess?.id && S.ROLE_RANK[clan.role as S.Role] > S.ROLE_RANK[m.role as S.Role] && <button className="btn sec sm" onClick={() => act('/api/clan/kick', { userId: m.userId })}>{t('v2.kick')}</button>}</div>)}
      <button className="btn sec sm full" style={{ marginTop: 8 }} onClick={() => act('/api/clan/leave', {})}>{t('v2.leave')}</button></div></>;
}

const TIER_ICON = ['🥉', '🥈', '🥇', '💠', '💎', '🏆', '👑'];
const fdt = (ts: number) => new Date(ts).toLocaleString();
/** Klan savaşları ve klan ligi: gerçek sunucu verisi; başkan/yardımcı kuyruğa girer, kadro kilitlenir, maçlar sunucuda otomatik oynanır. */
export function Wars({ clan, onChange }: { clan: any; onChange: () => void }) {
  const notify = useStore((x) => x.notify); const go = useStore((x) => x.go); const [tick, setTick] = useState(0); const w = useApi<any>('/api/war/me', [tick]); const tb = useApi<any>('/api/war/table', [tick]);
  const [size, setSize] = useState<5 | 10 | 20>(5); const [sel, setSel] = useState<number[]>([]); const [an, setAn] = useState<any>(null); const [open, setOpen] = useState('');
  const mem: any[] = clan.members; const uname = (id: number) => mem.find((m) => m.userId === id)?.name || `#${id}`;
  const done = async (p: Promise<any>) => { const r = await p; notify(r.ok ? t('common.success') : errText(r.data?.error)); setTick((x) => x + 1); onChange(); };
  const toggle = (id: number) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length < size ? [...x, id] : x));
  const act = w.d?.active; void act;
  const [tab, setTab] = useState<'new' | 'act' | 'teams' | 'hist'>('new'); const actives: any[] = w.d?.actives || []; const queues: any[] = w.d?.queues || []; const free: number[] = w.d?.freeMembers || mem.map((m: any) => m.userId);
  const sizeOk = (n: number) => free.length >= n && (queues.length + actives.length) < (w.d?.maxActive ?? 2);
  const loadAn = async (id: string) => { const r = await api<any>('GET', `/api/war/${id}/analysis`); if (r.ok) { setAn(r.data); setOpen(id); } else notify(errText(r.data?.error)); };
  if (w.loading && !w.d) return <Status loading err="" />; if (w.err) return <Status loading={false} err={w.err} />; const L = w.d.league;
  const me0 = getSess()?.id ?? 0; const actCard = (act: any) => { const opp = act.a === clan.id ? act.b : act.a; const mine = act.a === clan.id ? act.rosterA : act.rosterB; return <div key={act.id} className="card"><div className="row2"><b>{act.size}v{act.size}</b><Tag>{act.status === 'scheduled' ? t('v2.war.scheduled') : t('v2.war.locked')}</Tag><span className="sp" /><small className="mut">{t('v2.war.vs')} #{opp}</small><ReportBtn kind="clan" target={opp} ctx={{ matchId: String(act.id) }} /></div>
      <p className="sm mut">{getLang() === 'tr' ? 'Savaş bitişi' : 'War ends'}: {fdt(act.endAt || act.startAt)}</p>{(() => { const pr = (act.pairs || []).find((x: number[]) => x.includes(me0)); if (!pr || act.status !== 'locked') return null; const played = (act.matches || []).some((m: any) => m.a === me0 || m.b === me0); const rd = (act.ready || []).includes(me0); return <button className="btn full" disabled={played || rd} onClick={() => done(api('POST', `/api/war/${act.id}/start`, {}))}>{played ? (getLang() === 'tr' ? 'Maçın oynandı' : 'Match played') : rd ? (getLang() === 'tr' ? 'Rakip bekleniyor…' : 'Waiting for opponent…') : (getLang() === 'tr' ? 'Maçımı Başlat' : 'Start my match')}</button>; })()}<p className="sm">{t('v2.war.strength')}: {act.a === clan.id ? act.strengthA : act.strengthB} / {act.a === clan.id ? act.strengthB : act.strengthA}</p>
      <p className="sm mut">{t('v2.war.roster')}: {mine.map(uname).join(', ')}</p><p className="sm mut">{t('v2.war.offlineNote')}</p>
      <div className="row2" style={{ gap: 6 }}><button className="btn sm" onClick={() => loadAn(act.id)}>{t('v2.war.analysis')}</button>
        <button className="btn sec sm" onClick={() => go('oppAnalysis', { war: act.id, mine: act.a === clan.id ? act.strengthA : act.strengthB })}>{t('v2.war.prepare')}</button>
        {w.d.canManage && act.status === 'scheduled' && <button className="btn sec sm" disabled={sel.length !== act.size} onClick={() => done(api('POST', '/api/war/roster', { warId: act.id, roster: sel }))}>{t('v2.war.setRoster')} ({sel.length}/{act.size})</button>}</div>
      {w.d.canManage && act.status === 'scheduled' && <div className="row2" style={{ gap: 4, flexWrap: 'wrap', marginTop: 6 }}>{mem.map((m) => <button key={m.userId} className={`btn sm ${sel.includes(m.userId) ? '' : 'sec'}`} onClick={() => toggle(m.userId)}>{m.name}</button>)}</div>}</div>; };
  return <>
    <div className="card"><div className="row2"><b style={{ fontSize: 17 }}>{TIER_ICON[L.tier]} {t(`v2.war.tier.${L.tier}`)} {['I', 'II', 'III'][L.div]}</b><span className="sp" /><Tag c="y">{L.pts} {t('v2.war.pts')}</Tag></div>
      <p className="sm mut">{t('v2.war.record', { w: L.w, d: L.d, l: L.l })} · {t('v2.war.unbeaten')}: {L.unbeaten}</p>
      <div className="row2" style={{ gap: 4 }}>{L.form.map((f: string, i: number) => <span key={i} className={`fxtag ${f === 'W' ? 'gold' : f === 'D' ? 'silver' : 'bronze'}`}>{f}</span>)}{L.form.length === 0 && <span className="sm mut">{t('v2.war.noForm')}</span>}</div></div>
    <div className="row2" style={{ gap: 6, margin: '8px 0', flexWrap: 'wrap' }}>{([['new', getLang() === 'tr' ? 'Yeni Savaş' : 'New war'], ['act', (getLang() === 'tr' ? 'Aktif Savaşlar' : 'Active') + ` (${actives.length})`], ['teams', (getLang() === 'tr' ? 'Savaş Ekipleri' : 'Teams') + ` (${queues.length + actives.length})`], ['hist', getLang() === 'tr' ? 'Savaş Geçmişi' : 'History']] as const).map(([k, lb]) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} onClick={() => setTab(k as any)}>{lb}</button>)}</div>
    {tab === 'new' && w.d.canManage && <div className="card"><h3>{t('v2.war.new')}</h3>
      <div className="row2" style={{ gap: 6 }}>{([5, 10, 20] as const).map((n) => <button key={n} className={`btn sm ${size === n ? '' : 'sec'}`} disabled={!sizeOk(n)} onClick={() => { setSize(n); setSel([]); }}>{n}v{n}</button>)}</div>
      <p className="sm mut">{t('v2.war.rosterHint', { n: size, c: sel.length })}</p>
      <div className="row2" style={{ gap: 4, flexWrap: 'wrap' }}>{mem.filter((m) => free.includes(m.userId)).map((m) => <button key={m.userId} className={`btn sm ${sel.includes(m.userId) ? '' : 'sec'}`} onClick={() => toggle(m.userId)}>{m.name}</button>)}</div>
      <button className="btn full" style={{ marginTop: 8 }} disabled={!sizeOk(size) || (sel.length !== 0 && sel.length !== size)} onClick={() => done(api('POST', '/api/war/queue', { size, roster: sel.length ? sel : undefined }))}>{t('v2.war.enter')}</button></div>}
    {tab === 'teams' && <div className="card"><h3>{getLang() === 'tr' ? 'Savaş Ekipleri' : 'War teams'}</h3>{queues.length === 0 && actives.length === 0 && <p className="sm mut">{getLang() === 'tr' ? 'Henüz ekip yok.' : 'No teams yet.'}</p>}
      {queues.map((q: any) => <div className="plist" key={q.id}><span className="sp"><b>{q.id} · {q.size}v{q.size}</b> <Tag c="y">{getLang() === 'tr' ? 'Rakip aranıyor' : 'Searching'}</Tag><br /><small className="mut">{q.roster.map(uname).join(', ')}</small></span>{w.d.canManage && <button className="btn sec sm" onClick={() => done(api('POST', '/api/war/cancel', { id: q.id }))}>{t('v2.war.cancel')}</button>}</div>)}
      {actives.map((a: any) => <div className="plist" key={a.id}><span className="sp"><b>{a.id} · {a.size}v{a.size}</b> <Tag>{a.status === 'scheduled' ? t('v2.war.scheduled') : t('v2.war.locked')}</Tag><br /><small className="mut">{(a.a === clan.id ? a.rosterA : a.rosterB).map(uname).join(', ')}</small></span></div>)}
      <p className="sm mut">{getLang() === 'tr' ? `Boşta üye: ${free.length} · Etkin ekip: ${queues.length + actives.length}/${w.d?.maxActive ?? 2}. Bir oyuncu aynı anda yalnız tek savaşta olabilir; kendi klanının ekipleri birbiriyle eşleşmez.` : `Free members: ${free.length} · Active teams: ${queues.length + actives.length}/${w.d?.maxActive ?? 2}. A player can be in one war at a time; your own teams never face each other.`}</p></div>}
    {tab === 'act' && <>{actives.length === 0 && <div className="card"><p className="sm mut">{getLang() === 'tr' ? 'Aktif savaş yok.' : 'No active wars.'}</p></div>}{actives.map(actCard)}</>}
    {tab === 'new' && <details className="card"><summary><b>{getLang() === 'tr' ? 'Klan Savaşları Nasıl Oynanır?' : 'How clan wars work'}</b></summary><p className="sm mut">{getLang() === 'tr' ? `Başkan veya yardımcı, boşta üyelerden 5v5 / 10v10 ekip kurar ve rakip aranır. Rakip bulununca 60 dakikalık savaş başlar; her oyuncu kendi 4 dakikalık maçını başlatır (rakip hazır olunca oynanır). Bitmesine 10 dk kala hatırlatma gelir, 5 dk kala oynanmayan maçlar son kadro ve taktiklerle otomatik başlar; oynamayan mağlup sayılmaz. Maç galibiyeti 3, beraberlik 1, mağlubiyet 0 puan; toplam puan eşitse gol averajı, o da eşitse beraberlik. Her ekibin kendi kimliği, kadrosu, rakibi ve sonucu vardır. Bir oyuncu aynı anda tek aktif savaşta olur. En fazla ${w.d?.maxActive ?? 2} eş zamanlı ekip, günde en fazla ${w.d?.cfg?.perDay ?? 3} savaş. Rakip, seçilen kadronun gücüne göre aranır: ilk ${Math.round((w.d?.cfg?.win1Ms ?? 10000) / 1000)} sn en fazla %${w.d?.cfg?.pct1 ?? 5} güç ve ${w.d?.cfg?.lvl1 ?? 1} klan seviyesi farkı, sonra %${w.d?.cfg?.pct2 ?? 10} ve ${w.d?.cfg?.lvl2 ?? 2} seviye. Gerçek rakip bulunamazsa benzer güçte simülasyon klanı kullanılabilir; simülasyon savaşları gerçek maç motoruyla oynanır, klan lig puanı ve kasa ödülü vermez.` : 'Leaders form 5v5 / 10v10 teams from free members; each team has its own ID, roster, opponent and result. A player is in one active war at a time.'}</p></details>}
    {an && open && <div className="card"><div className="row2"><FxCrest kind={an.clan.fx || 'none'} animated={S.ANIMATED[(an.clan.fx || 'none') as S.EffectKind]}><Crest id={an.clan.crest} size={40} /></FxCrest><PlayerFx kind={an.clan.fx || 'none'} animated={S.ANIMATED[(an.clan.fx || 'none') as S.EffectKind]}><b>{an.clan.name}</b></PlayerFx><Tag>{an.clan.tag}</Tag><span className="sp" /><button className="btn sec sm" onClick={() => { setAn(null); setOpen(''); }}>×</button></div>
      <div className="row sm"><span>{t('v2.war.an.league')}</span><span className="sp" /><b>{t(`v2.war.tier.${S.CLAN_TIERS.indexOf(an.clan.league)}`)}</b></div>
      <div className="row sm"><span>{t('v2.prestige')}</span><span className="sp" /><b>{an.clan.prestige}</b></div><div className="row sm"><span>{t('v2.war.an.motivation')}</span><span className="sp" /><b>{an.clan.motivation}</b></div>
      <div className="row sm"><span>{t('v2.fanPower')}</span><span className="sp" /><b>{an.clan.fans.toLocaleString('tr-TR')}</b></div><div className="row sm"><span>{t('v2.war.an.avg')}</span><span className="sp" /><b>{an.avgStrength}</b></div>
      <div className="row sm"><span>{t('v2.war.an.winRate')}</span><span className="sp" /><b>%{an.winRate}</b></div><div className="row sm"><span>{t('v2.war.an.attack')} / {t('v2.war.an.defense')}</span><span className="sp" /><b>{an.attack} / {an.defense}</b></div>
      <div className="row2" style={{ gap: 4, margin: '6px 0' }}>{an.form.map((f: string, i: number) => <span key={i} className={`fxtag ${f === 'W' ? 'gold' : f === 'D' ? 'silver' : 'bronze'}`}>{f}</span>)}</div>
      <small className="mut">{t('v2.war.an.roster')}: {an.roster.map((r: any) => `${r.name} (${r.rating})`).join(', ')}</small></div>}
    {tb.d && <div className="card"><h3>{t('v2.war.table')}</h3>{tb.d.rows.map((r: any, i: number) => <div className="plist" key={r.clanId}><span className="sp"><b>{i + 1}. {r.name}</b> <Tag>{r.tag}</Tag><br /><small className="mut">{r.w}-{r.d}-{r.l} · {r.diff >= 0 ? '+' : ''}{r.diff}</small></span><b>{r.pts}</b></div>)}<small className="mut">{t('v2.war.moveRule')}</small></div>}
    {tab === 'hist' && w.d.history.length > 0 && <div className="card"><h3>{t('v2.war.history')}</h3>{w.d.history.map((h: any) => { const me = h.a === clan.id; const won = h.result.winner === (me ? 'a' : 'b'); const draw = h.result.winner === 'draw'; return <div className="plist" key={h.id} onClick={() => setOpen(open === 'h' + h.id ? '' : 'h' + h.id)}><ReportBtn kind="clan" target={me ? h.b : h.a} ctx={{ matchId: String(h.id) }} /><span className="sp"><b>{h.size}v{h.size}</b> {me ? h.result.a : h.result.b}–{me ? h.result.b : h.result.a} <span className={`fxtag ${draw ? 'silver' : won ? 'gold' : 'bronze'}`}>{draw ? 'B' : won ? 'G' : 'M'}</span>
        {open === 'h' + h.id && <><br />{h.matches.map((m: any, i: number) => <small className="mut" key={i}>{me ? m.ga : m.gb}-{me ? m.gb : m.ga}{i < h.matches.length - 1 ? ' · ' : ''}</small>)}</>}</span></div>; })}</div>}
  </>;
}


/** Turnuva ayrıntısı: animasyonlu kura (torbalar → gruplar), canlı grup tabloları, tur sonuçları ve nihai sıralama. Hepsi sunucudaki gerçek maç sonuçlarından. */
function TourneyDetail({ id, myClan, onClose }: { id: string; myClan: number; onClose: () => void }) {
  const d = useApi<any>(`/api/clan/tournaments/${id}`); const [seen, setSeen] = useState(0); const run = d.d?.run;
  useEffect(() => { if (!run?.draw) return; setSeen(0); const iv = setInterval(() => setSeen((x) => (x >= 99 ? x : x + 1)), 450); return () => clearInterval(iv); }, [run?.draw?.seed]);
  if (d.loading || d.err || !d.d) return <div className="card"><Status loading={d.loading} err={d.err} /></div>;
  const nm = (cid: number) => run?.entrants?.find((e: any) => e.id === cid)?.name || `#${cid}`; const mine = (cid: number) => (cid === myClan ? { fontWeight: 800 } : undefined);
  const tabs: Record<string, any[]> = {}; (run?.draw?.groups || []).forEach((g: number[], gi: number) => { tabs[gi] = g.map((cid) => ({ id: cid, p: 0, pts: 0, diff: 0 })); });
  for (const r of run?.rounds || []) if (r.kind === 'group') for (const x of r.results) { const T = tabs[x.group]; const A = T.find((q) => q.id === x.a), B = T.find((q) => q.id === x.b); const tp = S.clanMatchResult([x.pa], [x.pb]); A.p++; B.p++; A.pts += tp.tablePointsA; B.pts += tp.tablePointsB; A.diff += x.pa - x.pb; B.diff += x.pb - x.pa; }
  Object.values(tabs).forEach((T) => T.sort((a, b) => b.pts - a.pts || b.diff - a.diff || a.id - b.id));
  const total = (run?.draw?.pots?.length || 0) + (run?.draw?.groups?.length || 0);
  return <div className="card"><div className="row2"><b>{d.d.name}</b><Tag>{t(`v2.tour.status.${d.d.cancelled ? 'cancelled' : d.d.status}`)}</Tag><span className="sp" /><button className="btn sec sm" onClick={onClose}>×</button></div>
    <p className="sm mut">{t('v2.tour.entrants', { n: d.d.entrants })} · {t('v2.fee')}: {money(d.d.fee)}</p>
    {!run && <p className="sm mut">{t('v2.tour.waitDraw')}</p>}
    {run?.draw && <><h3>{t('v2.tour.draw')}</h3>
      <div className="row2" style={{ gap: 6, flexWrap: 'wrap' }}>{run.draw.pots.map((pot: number[], pi: number) => <div key={pi} className="card" style={{ margin: 0, padding: 6, opacity: seen > pi ? 1 : 0.15, transition: 'opacity .4s' }}><small className="mut">{t('v2.tour.pot', { n: pi + 1 })}</small>{pot.map((c) => <div key={c} className="sm" style={mine(c)}>{nm(c)}</div>)}</div>)}</div>
      <div className="row2" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>{run.draw.groups.map((g: number[], gi: number) => <div key={gi} className="card" style={{ margin: 0, padding: 6, opacity: seen > run.draw.pots.length + gi ? 1 : 0.15, transition: 'opacity .4s' }}><small className="mut">{t('v2.tour.group', { n: String.fromCharCode(65 + gi) })}</small>{g.map((c) => <div key={c} className="sm" style={mine(c)}>{nm(c)}</div>)}</div>)}</div>
      {seen < total && <small className="mut">{t('v2.tour.drawing')}</small>}
      <h3>{t('v2.tour.tables')}</h3>{Object.entries(tabs).map(([gi, T]) => <div key={gi} style={{ marginBottom: 6 }}><small className="mut">{t('v2.tour.group', { n: String.fromCharCode(65 + Number(gi)) })}</small>{T.map((r, i) => <div className="row sm" key={r.id} style={mine(r.id)}><span>{i + 1}. {nm(r.id)}</span><span className="sp" /><span>{r.p} · {r.pts} {t('v2.war.pts')}</span></div>)}</div>)}</>}
    {run?.rounds?.filter((r: any) => r.results.length).map((r: any) => <div key={r.name}><h3>{t(`v2.tour.round.${r.name.startsWith('G') ? 'G' : r.name}`, { n: r.name.slice(1) })}</h3>{r.results.map((x: any, i: number) => <div className="row sm" key={i}><span style={mine(x.a)}>{nm(x.a)}</span><span className="sp" /><b>{x.pa}–{x.pb}</b><span className="sp" /><span style={mine(x.b)}>{nm(x.b)}</span>{x.tb && <Tag>{t(`v2.tour.tb.${x.tb}`)}</Tag>}</div>)}</div>)}
    {run?.ranking?.length > 0 && <><h3>{t('v2.tour.final')}</h3>{run.ranking.slice(0, 10).map((cid: number, i: number) => <div className="row sm" key={cid} style={mine(cid)}><span>{i + 1}. {nm(cid)}</span><span className="sp" /><b>{money(S.totalPrize(d.d.kind, i + 1, d.d.teamSize))}</b></div>)}</>}
  </div>;
}

const TIERS = ['Bronz', 'Gümüş', 'Altın', 'Platin', 'Elmas', 'Şampiyon', 'Efsane'];
/** Katılım hakkı (sportif yeterlilik): sunucu kararı; hak yoksa ücret alınmaz. */
function Elig({ id }: { id: string }) {
  const e = useApi<any>(`/api/clan/tournaments/${id}/eligibility`); if (!e.d) return null;
  return <p className="sm" style={{ color: e.d.ok ? 'var(--green)' : 'var(--red)' }}>{e.d.ok ? (e.d.viaSeason ? 'Katılım hakkı: geçmiş sezon başarısıyla kazanıldı' : 'Katılım hakkı: uygun') : `Katılım hakkı yok: en az ${TIERS[e.d.needTier] || e.d.needTier} lig gerekir (şu an ${TIERS[e.d.tier] || e.d.tier}); ücret alınmaz`}</p>;
}
export function Tournaments({ clan, onChange }: { clan: any; onChange: () => void }) {
  const notify = useStore((x) => x.notify); const l = useApi<any[]>('/api/clan/tournaments'); const [openT, setOpenT] = useState(''); const can = clan.perms.includes('tournament');
  const reg = async (tr: any) => { const ids = clan.members.map((m: any) => m.userId).slice(0, tr.teamSize); const r = await api('POST', `/api/clan/tournaments/${tr.id}/register`, { members: ids }); notify(r.ok ? t('common.success') : errText(r.data?.error)); if (r.ok) { onChange(); l.reload(); } };
  const cancel = async (tr: any) => { const r = await api('POST', `/api/clan/tournaments/${tr.id}/cancel`, {}); notify(r.ok ? t('v2.refunded', { n: money(r.data.refunded) }) : errText(r.data?.error)); if (r.ok) { onChange(); l.reload(); } };
  const go = useStore((x) => x.go); return <><div className="cl3-grid5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}><ImgCard img={clanImg('museum')} title="Ödül geçmişi / koleksiyon" sub="Kazanılan ödüller" onClick={() => go('prizes')} /></div>{openT && <TourneyDetail id={openT} myClan={clan.id} onClose={() => setOpenT('')} />}<Status loading={l.loading} err={l.err} />{l.d && l.d.length === 0 && <div className="card"><p className="sm mut">{t('v2.noTournaments')}</p></div>}
    {l.d?.map((tr) => <div className="card" key={tr.id}><div className="row2" onClick={() => setOpenT(tr.id)} style={{ cursor: 'pointer' }}><b>{tr.name}</b><Tag>{tr.teamSize}v{tr.teamSize}</Tag><span className="sp" /><small className="mut">{t('v2.tour.details')} ›</small></div><p className="sm">{t('v2.fee')}: <b>{money(tr.fee)}</b> · {t('v2.regOpen')}: {new Date(tr.opensAt).toLocaleDateString()} → {new Date(tr.locksAt).toLocaleDateString()}</p><Elig id={tr.id} /><p className="sm mut">{tr.rulesPublished}</p><p className="sm mut">{t('v2.prizeNote')}</p>
      {can && tr.status === 'open' && <div className="row2" style={{ gap: 6 }}><button className="btn sm" onClick={() => reg(tr)}>{t('v2.register')}</button><button className="btn sec sm" onClick={() => cancel(tr)}>{t('v2.cancelReg')}</button></div>}</div>)}</>;
}
function News() { const n = useApi<any[]>('/api/clan/news'); return <div className="card"><Status loading={n.loading} err={n.err} />{n.d?.length === 0 && <p className="sm mut">{t('v2.noNews')}</p>}{n.d?.map((x) => <div className="plist sm" key={x.id}><span className="sp">{t(`v2.news.${x.type}`)}</span><small className="mut">{new Date(x.ts).toLocaleString()}</small></div>)}</div>; }
function Chat({ effect }: { effect?: any }) {
  const fx = clanKind(effect);
  const notify = useStore((x) => x.notify); const [tick, setTick] = useState(0); const c = useApi<any[]>('/api/clan/chat', [tick]); const [m, setM] = useState('');
  useEffect(() => { const i = setInterval(() => setTick((x) => x + 1), 8000); return () => clearInterval(i); }, []);
  const send = async () => { const r = await api('POST', '/api/clan/chat', { body: m }); if (r.ok) { setM(''); setTick((x) => x + 1); } else notify(errText(r.data?.error)); };
  const report = async (uid: number) => { const r = await api('POST', '/api/report', { userId: uid, reason: 'chat' }); notify(r.ok ? t('v2.reported') : errText(r.data?.error)); };
  const block = async (uid: number) => { const r = await api('POST', '/api/block', { userId: uid }); notify(r.ok ? t('v2.blocked') : errText(r.data?.error)); setTick((x) => x + 1); };
  return <div className="card"><Status loading={c.loading && !c.d} err={c.err} />{c.d?.map((x) => <div className="sm" key={x.id} style={{ marginBottom: 4 }}><PlayerFx kind={fx.kind} animated={fx.animated}><b>{x.name}</b></PlayerFx>: {x.body} {x.uid !== getSess()?.id && <small className="mut"><a onClick={() => report(x.uid)}>⚑</a> <a onClick={() => block(x.uid)}>⛔</a></small>}</div>)}
    <div className="row2" style={{ gap: 6, marginTop: 8 }}><input value={m} maxLength={300} onChange={(e) => setM(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && m.trim() && send()} /><button className="btn sm" disabled={!m.trim()} onClick={send}>{t('v2.send')}</button></div></div>;
}
export function Manage({ clan, onChange, go, notify }: { clan: any; onChange: () => void; go: (s: string) => void; notify: (m: string) => void }) {
  const [desc, setDesc] = useState(clan.desc || ''); const [mode, setMode] = useState(clan.joinMode); const can = (p: S.Perm) => clan.perms.includes(p);
  const save = async () => { const r = await api('POST', '/api/clan/settings', { desc, joinMode: mode }); notify(r.ok ? t('common.success') : errText(r.data?.error)); if (r.ok) onChange(); };
  return <>
    <div className="card"><h3>{t('v2.tasksFinance')}</h3><button className="trow2" onClick={() => go('clanTasks')}><Icon name="check" size={20} /><div className="sp"><b>{t('v2.tasks')}</b><small>{t('v2.dailySupport')}</small></div><i>›</i></button><button className="trow2" onClick={() => go('clanLedger')}><Icon name="chart" size={20} /><div className="sp"><b>{t('v2.ledger')}</b><small>{t('v2.ledgerSub')}</small></div><i>›</i></button></div>
    {can('settings') && <div className="card"><h3>{t('v2.settings')}</h3><textarea value={desc} maxLength={200} onChange={(e) => setDesc(e.target.value)} /><Select value={mode} onChange={(e) => setMode(e.target.value)}>{['open', 'approval', 'invite'].map((m) => <option key={m} value={m}>{t(`v2.join.${m}`)}</option>)}</Select><button className="btn full" style={{ marginTop: 6 }} onClick={save}>{t('v2.save')}</button></div>}
    {clan.proposals.length > 0 && <div className="card"><h3>{t('v2.votes')}</h3>{clan.proposals.map((p: any) => <div className="plist" key={p.id}><span className="sp">{p.note} · {money(p.amount)}<br /><small className="mut">{t(`v2.prop.${p.status}`)} · ✔ {p.yes.length} ✖ {p.no.length}</small></span>{p.status === 'open' && <><button className="btn sm" onClick={async () => { const r = await api('POST', '/api/clan/vote', { id: p.id, yes: true }); notify(r.ok ? t('common.success') : errText(r.data?.error)); onChange(); }}>✔</button><button className="btn sec sm" onClick={async () => { const r = await api('POST', '/api/clan/vote', { id: p.id, yes: false }); notify(r.ok ? t('common.success') : errText(r.data?.error)); onChange(); }}>✖</button></>}</div>)}</div>}</>;
}

// ---------------------------------------------------------------- Görevler ve Finans
function Prog({ label, v, max, reward, paid }: { label: string; v: number; max: number; reward: number; paid: boolean }) {
  return <div style={{ marginBottom: 10 }}><div className="row sm"><span>{label}</span><span className="sp" /><b>{Math.min(v, max).toLocaleString('tr-TR')}/{max.toLocaleString('tr-TR')}</b>{paid ? <Tag c="g">+{money(reward)} ✓</Tag> : <Tag>+{money(reward)}</Tag>}</div><Bar v={Math.min(v, max)} max={max} kind={paid ? 'g' : 'y'} /></div>;
}
function Countdown({ to }: { to: number }) { const [n, setN] = useState(Date.now()); useEffect(() => { const i = setInterval(() => setN(Date.now()), 30000); return () => clearInterval(i); }, []); const m = Math.max(0, Math.floor((to - n) / 60000)); return <span>{Math.floor(m / 60)}s {m % 60}dk</span>; }
/** Ortak antrenman: sunucuda başlar, gerçek süresi dolunca tamamlanır (buton basışı sayılmaz). */
function PracticeBtn({ onDone }: { onDone: () => void }) {
  const notify = useStore((x) => x.notify); const [ends, setEnds] = useState(0); const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const rem = Math.max(0, ends - Date.now()); // yalnız geri sayım göstergesi; kabul kararı sunucudadır
  const start = async () => { const r = await api<any>('POST', '/api/clan/practice/start', {}); if (r.ok) setEnds(Date.now() + r.data.remainingMs); else notify(errText(r.data?.error)); };
  const finish = async () => { const r = await api<any>('POST', '/api/clan/practice/finish', {}); if (r.ok) { notify('Antrenman tamamlandı'); setEnds(0); onDone(); } else notify(r.data?.error === 'not_finished' ? `Antrenman sürüyor (${Math.ceil((r.data.remainingMs || 0) / 1000)} sn)` : errText(r.data?.error)); };
  return ends === 0 ? <button className="btn sm" style={{ minHeight: 44 }} onClick={start}>Antrenmanı başlat</button> : <button className="btn sm" style={{ minHeight: 44 }} onClick={finish}>{rem > 0 ? `Sürüyor… ${Math.ceil(rem / 1000)} sn` : 'Antrenmanı tamamla'}</button>;
}
function TaskHistory() {
  const h = useApi<any>('/api/clan/tasks/history', []); const [open, setOpen] = useState(false); const fmt = (n: number) => n.toLocaleString('tr-TR');
  return <><button className="btn sec full" style={{ minHeight: 44 }} onClick={() => setOpen(!open)}>Görev geçmişi</button>{open && h.d && <div className="card"><div className="sm mut">Bugün {fmt(h.d.paidToday)} / {fmt(h.d.dailyCap)} • bu hafta {fmt(h.d.paidWeek)} / ${fmt(h.d.weeklyCap)}</div>{h.d.rows.length === 0 && <div className="sm mut">Henüz görev ödülü yok.</div>}{h.d.rows.map((r: any) => <div key={r.id} className="row sm" style={{ padding: '4px 0', borderTop: '1px solid #ffffff14' }}><span className="sp">{r.note}<br /><span className="mut">{new Date(r.at).toLocaleString('tr-TR')}</span></span><b>+${fmt(r.amount)}</b></div>)}</div>}</>;
}
function SupportHistory() {
  const h = useApi<any>('/api/clan/ads/history', []); const [open, setOpen] = useState(false); const [tab, setTab] = useState<'daily' | 'weekly' | 'monthly'>('daily'); const fmt = (n: number) => n.toLocaleString('tr-TR');
  const rows: { key: string; amount: number; views: number }[] = h.d?.[tab] || []; const max = Math.max(1, ...rows.map((r) => r.amount));
  return <><button className="btn sec full" style={{ minHeight: 44 }} onClick={() => setOpen(!open)}>Destek geçmişi</button>{open && h.d && <div className="card">
    {!h.d.enabled && <p className="sm" style={{ color: 'var(--gold)' }}>Klan kasası reklam desteği şu an pasif: sağlayıcı politikası doğrulanana kadar reklam izlemek klan kasasına $ aktarmaz. Yalnız devredilemez kişisel kozmetik ödül ve reklamsız klan görevleri açıktır.</p>}
    <div className="sm mut">Ömür boyu: {fmt(h.d.lifetime.views)} izlenme • ${fmt(h.d.lifetime.amount)} • {fmt(h.d.lifetime.contributors)} benzersiz katkıcı</div>
    <div className="row2" style={{ gap: 6, margin: '8px 0' }}>{(['daily', 'weekly', 'monthly'] as const).map((k) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{k === 'daily' ? 'Günlük' : k === 'weekly' ? 'Haftalık' : 'Aylık'}</button>)}</div>
    {rows.length === 0 ? <div className="sm mut">Henüz doğrulanmış izleme yok.</div> : <div role="img" aria-label="Destek grafiği" style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 90 }}>{rows.map((r) => <div key={r.key} title={`${r.key}: ${fmt(r.amount)} Altın / ${r.views} izlenme`} style={{ flex: 1, minWidth: 4, height: `${Math.max(4, (r.amount / max) * 100)}%`, background: 'var(--gold)', borderRadius: 2 }} />)}</div>}
    {rows.slice(-5).reverse().map((r) => <div key={r.key} className="sm row2"><span>{r.key}</span><span className="sp" /><b>{fmt(r.amount)} Altın</b><span className="mut"> · {r.views} izlenme</span></div>)}
  </div>}</>;
}
// ---------------------------------------------------------------- 22/64 Klan stadyumu
const SYS_TR: Record<string, string> = { capacity: 'Kapasite', seat: 'Koltuk konforu', camera: 'Kamera sistemi', broadcast: 'Yayın', var: 'VAR', pitch: 'Zemin', lighting: 'Işık', security: 'Güvenlik', vip: 'VIP', screen: 'Dev ekran', roof: 'Çatı', sound: 'Ses', heating: 'Isıtma', drainage: 'Drenaj', turnstile: 'Turnike', internet: 'İnternet', press: 'Basın', locker: 'Soyunma', access: 'Erişilebilirlik', health: 'Sağlık', parking: 'Otopark', emergency: 'Acil altyapı' };
const FIN_TR: Record<string, string> = { capacity: 'Kapasite ≥ 45.000', prestige: 'Prestij ≥ 75', satisfaction: 'Memnuniyet ≥ 70', maint: 'Bakım ≥ 90', security: 'Güvenlik ≥ 3', broadcast: 'Yayın ≥ 1080p', camera: 'Kamera ≥ 8' };
export function ClanStadiumScreen() {
  const notify = useStore((x) => x.notify); const [tick, setTick] = useState(0); const v = useApi<any>('/api/clan/stadium', [tick]); const d = v.d; const [seats, setSeats] = useState('0'); const fmt = (n: number) => n.toLocaleString('tr-TR');
  const act = async (op: string, arg?: any) => { const r = await api<any>('POST', '/api/clan/stadium/act', { op, arg }); notify(r.ok ? (r.data.proposal ? 'Teklif oylamaya açıldı (48 saat)' : t('common.success')) : errText(r.data?.error)); setTick((x) => x + 1); };
  const idx = d ? Math.max(0, S.STADIUM_MODELS.findIndex((m) => m.id === d.model)) : 0;
  return <Page title="Klan stadyumu" back><Status loading={v.loading && !d} err={v.err} />
    {d && <><div className="card"><div style={{ display: 'flex', gap: 10 }}><StadiumArt idx={idx} w={120} /><div className="sp"><b>{d.name} Stadyumu</b><div className="sm mut">{fmt(d.capacity)} kapasite • {'★'.repeat(d.stars)}{'☆'.repeat(5 - d.stars)} {d.quality}</div><div className="sm mut">Genel seviye {fmt(d.level)} • bakım %{d.maint} • taraftar {fmt(d.fans)}</div><div className="sm mut">Etkinlik {d.events} • gelir ${fmt(d.revenue)}</div></div></div>
      <p className="sm mut">Tek klan karşılaşması tek stadyum etkinliğidir (20 bireysel maç 20 gelir değildir). Stadyum resmi sportif avantaj sağlamaz; savaş gücü ve kadro etkilenmez.</p></div>
      {d.canManage ? <div className="card"><h3>Yönetim</h3>{d.job && <p className="sm" style={{ color: 'var(--gold)' }}>Sürüyor: {SYS_TR[d.job.sys]} {d.job.level} — {Math.max(0, Math.ceil((d.job.readyAt - Date.now()) / 3600000))} saat</p>}
        <div className="row2" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn sm" style={{ minHeight: 44 }} onClick={() => act('level')}>Genel seviye +1 • ${fmt(d.nextLevelCost)}</button><button className="btn sm sec" style={{ minHeight: 44 }} disabled={d.repairCost <= 0} onClick={() => act('repair')}>Bakım • ${fmt(d.repairCost)}</button></div>
        <div className="row2" style={{ gap: 6, marginTop: 8 }}><input type="number" min={0} value={seats} onChange={(e) => setSeats(e.target.value)} style={{ width: 110 }} /><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => act('combined', Math.floor(Number(seats)))}>Kombine koltuk (≤ %30)</button><span className="sm mut">Tekil: {fmt(d.tickets.single)} • kombine: {fmt(d.tickets.combined)}</span></div>
        <p className="sm mut">Büyük harcamalar ve model satın alma klan oylamasına gider (48 saat, yarıdan fazla evet).{d.openProposal ? ' Açık bir stadyum teklifi var.' : ''}</p></div> : <p className="sm mut">Yönetim işlemleri lider ve yardımcılara aittir.</p>}
      <div className="card"><h3>Final adaylığı</h3>{d.final.checks.map((c: any) => <div key={c.key} className="sm row2"><span>{FIN_TR[c.key] || c.key}</span><span className="sp" /><b style={{ color: c.ok ? '#34d27a' : '#e5484d' }}>{fmt(c.have)} / {fmt(c.need)} {c.ok ? '✓' : '✗'}</b></div>)}<p className="sm">{d.final.ok ? 'Uygun: tarafsız ev sahibi seçimine girer.' : 'Henüz uygun değil.'}</p></div>
      <div className="card"><h3>Modeller (klan fiyatı)</h3>{d.catalog.map((m: any, i: number) => <div key={m.id} className="row2 sm" style={{ gap: 8, margin: '6px 0' }}><StadiumArt idx={i} w={64} /><div className="sp"><b>{m.name}</b><div className="mut">{fmt(m.capacity)} • {'★'.repeat(m.stars)} • {m.price ? `${fmt(m.price)} Altın` : 'Ücretsiz'}</div></div>{m.owned ? <Tag>Mevcut</Tag> : d.canManage ? <button className="btn sm" style={{ minHeight: 44 }} onClick={() => act('buy', m.id)}>Teklif aç</button> : null}</div>)}</div>
      <div className="card"><h3>Sistemler (22)</h3>{d.systems.map((s: any) => <div key={s.id} className="row2 sm" style={{ margin: '6px 0' }}><span>{SYS_TR[s.id] || s.id}</span><span className="sp" /><span className="mut">{s.level}/{s.max}{s.busy ? ' ⏳' : ''}</span>{d.canManage && s.level < s.max && <button className="btn sm" style={{ minHeight: 44, marginLeft: 6 }} disabled={!!d.job} onClick={() => act('system', s.id)}>{fmt(s.cost)} Altın</button>}</div>)}</div>
      <div className="card"><h3>Geçmiş</h3>{d.log.length === 0 && <div className="sm mut">Henüz kayıt yok.</div>}{d.log.map((l: any, i: number) => <div key={i} className="sm">{new Date(l.at).toLocaleDateString('tr-TR')} • {l.op}{l.sys ? ` ${SYS_TR[l.sys]}` : ''}{l.to && typeof l.to === 'string' ? ` → ${l.to}` : ''}{l.net != null ? ` +${fmt(l.net)} Altın (${fmt(l.sold)} seyirci)` : l.amount ? ` −${fmt(l.amount)} Altın` : ''}</div>)}</div></>}
  </Page>;
}
// ---------------------------------------------------------------- 25/64 Klan tesisleri
const FAC_TR: Record<string, [string, string]> = { center: ['Klan merkezi', 'Üye kapasitesi'], training: ['Antrenman', 'Ortak antrenman ödülü'], medical: ['Sağlık', 'Stadyum bakım indirimi'], analysis: ['Analiz', 'Rakip analiz derinliği'], media: ['Medya', 'Haber erişimi'], hall: ['Şeref salonu', 'Vitrin yuvası'], fan: ['Taraftar', 'Stadyum talebi'], sponsor: ['Sponsor', 'Sponsor geliri'] };
export function ClanFacilitiesScreen() {
  const notify = useStore((x) => x.notify); const go = useStore((x) => x.go); const [tick, setTick] = useState(0); const v = useApi<any>('/api/clan/facilities', [tick]); const d = v.d; const fmt = (n: number) => n.toLocaleString('tr-TR');
  const act = async (fac: string) => { const r = fac === 'center' ? await api<any>('POST', '/api/clan/center/upgrade', {}) : await api<any>('POST', '/api/clan/facilities/act', { fac }); notify(r.ok ? (r.data.proposal ? 'Teklif oylamaya açıldı (48 saat)' : t('common.success')) : errText(r.data?.error)); setTick((x) => x + 1); };
  return <Page title="Klan tesisleri" back><Status loading={v.loading && !d} err={v.err} />
    {d && <>{d.suspended && <div className="card" style={{ borderColor: '#e5484d' }}><b>Bakım ödenmedi: tesis faydaları askıda.</b><div className="sm mut">Kasaya bakiye eklenince ilk hafta kapanışında otomatik ödenir.</div></div>}
      <div className="card sm mut">Haftalık bakım: ${fmt(d.upkeepWeekly)} • {d.note}{d.job ? ` • Sürüyor: ${FAC_TR[d.job.fac]?.[0]} ${d.job.level} (${Math.max(0, Math.ceil((d.job.readyAt - Date.now()) / 3600000))} saat)` : ''}</div>
      {d.facilities.map((f: any) => <div className="card" key={f.id}><div className="row2"><b>{FAC_TR[f.id]?.[0]}</b><span className="sp" /><span className="tag">Seviye {f.level}/{f.max}</span></div><div className="sm mut">{FAC_TR[f.id]?.[1]}{f.benefit ? `: ${f.benefit}` : `: ${f.now} → ${f.next ?? 'en yüksek'}`}</div>
        {d.canManage && f.cost != null && <button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} disabled={f.busy || (!!d.job && f.id !== 'center')} onClick={() => act(f.id)}>Geliştir • ${fmt(f.cost)}{f.ms ? ` • ${Math.round(f.ms / 3600000)} saat` : ''}</button>}</div>)}
      <button className="btn sec full" style={{ minHeight: 44 }} onClick={() => go('clanStadium')}>Klan stadyumu</button></>}
  </Page>;
}
// ---------------------------------------------------------------- 26/64 Klan personeli
const CROLE_TR: Record<string, string> = { stadium: 'Stadyum müdürü', marketing: 'Pazarlama', fan: 'Taraftar sorumlusu', finance: 'Mali işler', sponsor: 'Sponsor sorumlusu', press: 'Basın', analysis: 'Analiz', health: 'Sağlık' };
export function ClanStaffScreen() {
  const notify = useStore((x) => x.notify); const [tick, setTick] = useState(0); const v = useApi<any>('/api/clan/staff', [tick]); const d = v.d; const fmt = (n: number) => n.toLocaleString('tr-TR');
  const call = async (path: string, body: any) => { const r = await api<any>('POST', path, body); notify(r.ok ? t('common.success') : errText(r.data?.error)); setTick((x) => x + 1); };
  return <Page title="Klan personeli" back><Status loading={v.loading && !d} err={v.err} />
    {d && <><div className="card sm mut">Haftalık maaş: ${fmt(d.weeklyPayroll)} (hafta başına tek ödeme){d.suspended ? ' • KASA YETERSİZ: personel etkileri askıda' : ''}. Sözleşme 8 hafta; işe alım ve ayrılış bedeli 4 haftalık maaş.</div>
      {d.roles.map((r: any) => <div className="card" key={r.role}><b>{CROLE_TR[r.role]}</b>{r.member ? <div className="row2 sm"><span>{r.member.name} • {r.member.age} yaş • deneyim {r.member.exp} • {'★'.repeat(r.member.stars)}{'☆'.repeat(5 - r.member.stars)} • ${fmt(r.member.salary)}/hafta</span><span className="sp" />{d.canManage && <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => call('/api/clan/staff/release', { role: r.role })}>Ayrıl</button>}</div>
        : r.market.map((c: any) => <div key={c.id} className="row2 sm" style={{ margin: '4px 0' }}><span>{c.name} • {c.age} yaş • deneyim {c.exp} • {'★'.repeat(c.stars)} • {fmt(c.salary)}/hafta</span><span className="sp" />{d.canManage && <button className="btn sm" style={{ minHeight: 44 }} onClick={() => call('/api/clan/staff/hire', { role: r.role, id: c.id })}>İşe al {fmt(c.fee)}</button>}</div>)}</div>)}</>}
  </Page>;
}
// ---------------------------------------------------------------- 27/64 Klan sponsorları
const CSLOT_TR: Record<string, string> = { main: 'Ana sponsor', stadium: 'Stadyum isim hakkı', digital: 'Dijital', tournament: 'Turnuva', broadcast: 'Yayın', champion: 'Şampiyonluk' };
const CCOND_TR = (c: any) => !c ? 'Şart yok (prim otomatik)' : c.kind === 'members' ? `Üye sayısı ${c.target}+` : c.kind === 'wins' ? `${c.target} galibiyet` : `${c.target}+ taraftar`;
export function ClanSponsorsScreen() {
  const notify = useStore((x) => x.notify); const [tick, setTick] = useState(0); const v = useApi<any>('/api/clan/sponsors', [tick]); const d = v.d; const fmt = (n: number) => n.toLocaleString('tr-TR');
  const call = async (path: string, body: any) => { const r = await api<any>('POST', path, body); notify(r.ok ? t('common.success') : errText(r.data?.error)); setTick((x) => x + 1); };
  return <Page title="Klan sponsorları" back><Status loading={v.loading && !d} err={v.err} />
    {d && <><div className="card sm mut">{d.note} Haftalık ödeme hafta başına tek kez klan kasasına yatar; sözleşme sonunda şart sağlanırsa prim tek kez ödenir. Tesis/personel çarpanı: ×{d.multiplier.toFixed(2)}</div>
      <div className="card"><b>Aktif sözleşmeler</b>{d.active.length === 0 ? <div className="sm mut">Yok</div> : d.active.map((a: any) => <div key={a.id} className="row2 sm" style={{ margin: '4px 0' }}><span>{CSLOT_TR[a.slot]} • {a.brand} • {fmt(a.weekly)}/hafta • {a.weeksLeft} hafta kaldı • {CCOND_TR(a.cond)} ({a.met ? 'şu an sağlanıyor' : 'sağlanmıyor'}) • prim {fmt(a.bonus)}</span><span className="sp" />{d.canManage && <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => call('/api/clan/sponsors/cancel', { slot: a.slot })}>Bitir</button>}</div>)}</div>
      <div className="card"><b>Teklifler</b>{d.offers.map((o: any) => <div key={o.id} className="row2 sm" style={{ margin: '4px 0' }}><span>{CSLOT_TR[o.slot]} • {o.brand} • {o.weeks} hafta • {fmt(o.weekly)}/hafta • prim {fmt(o.bonus)} • {CCOND_TR(o.cond)}{o.eligible ? '' : ' • prestij yetersiz'}</span><span className="sp" />{d.canManage && o.eligible && <button className="btn sm" style={{ minHeight: 44 }} onClick={() => call('/api/clan/sponsors/sign', { id: o.id })}>İmzala</button>}</div>)}</div></>}
  </Page>;
}
export function ClanTasks() {
  const notify = useStore((x) => x.notify); const [tick, setTick] = useState(0); const tk = useApi<any>('/api/clan/tasks', [tick]); const [amt, setAmt] = useState('1000'); const w = useApi<any>('/api/me/wallet', [tick]);
  useEffect(() => { api('POST', '/api/clan/checkin'); }, []);
  const act = async (path: string, body?: any) => { const r = await api('POST', path, body || {}); notify(r.ok ? t('common.success') : errText(r.data?.error)); setTick((x) => x + 1); };
  const d = tk.d;
  return <Page title={t('v2.tasksFinance')} back>
    <Status loading={tk.loading && !d} err={tk.err} />
    {d && <><SupportHistory /><TaskHistory />
      <div className="card"><div className="row2"><h3 style={{ margin: 0 }}>{t('v2.dailySupport')}</h3><span className="sp" /><small className="mut">{t('v2.resetsIn')}: <Countdown to={d.resetAt} /></small></div>
        {d.ad.enabled ? <>
          <p className="sm">{t('v2.adRule', { r: money(d.ad.perView), n: d.ad.perAccountPerDay })}</p>
          <Prog label={t('v2.monthContrib')} v={d.ad.monthContributed} max={d.ad.monthCap} reward={0} paid={d.ad.closed} />
          <p className="sm mut">{t('v2.adRemaining')}: <b>{money(d.ad.remaining)}</b> · {t('v2.todayAd')}: {money(d.ad.todayContributed)} · {t('v2.weekAd')}: {money(d.ad.weekContributed)} · {t('v2.lifeAd')}: {d.ad.lifetimeViews} / {money(d.ad.lifetimeAmount)}</p>
          {d.ad.closed ? <p className="sm" style={{ color: 'var(--gold)' }}>{t('v2.adClosed')}</p> : <button className="btn full" disabled>{t('v2.watchAd')} (+{money(Math.min(d.ad.perView, d.ad.remaining))})</button>}
          <p className="sm mut">{t('v2.adNoNative')}</p></> :
          <><p className="sm">{t('v2.adOffNote')}</p><p className="sm mut">{t('v2.adOffPersonal')}</p></>}
        <p className="sm mut">{t('v2.adPrivacy')}</p></div>
      <div className="card"><h3>{t('v2.sportTasks')}</h3>
        <Prog label={`${t('v2.dailyLogin')} (${d.login.need > 0 ? `${d.login.need}/${d.eligible}` : '—'})`} v={d.login.progress} max={Math.max(1, d.login.need)} reward={d.login.reward} paid={d.login.paid} />
        <p className="sm mut" style={{ marginTop: -6 }}>{t('v2.loginNote', { r: money(d.login.reward) })}{!d.iAmEligible && ` ${t('v2.notEligible')}`}</p>
        <Prog label={`${t('v2.practice')}`} v={d.practice.progress} max={Math.max(1, d.practice.need)} reward={d.practice.reward} paid={d.practice.paid} />
        {d.iAmEligible && !d.practice.done && <PracticeBtn onDone={() => setTick((x) => x + 1)} />}
        <Prog label={t('v2.dailyWins')} v={d.wins.progress} max={d.wins.need} reward={d.wins.reward} paid={d.wins.paid} />
        <Prog label={t('v2.donationGoal')} v={d.donation.progress} max={d.donation.need} reward={d.donation.reward} paid={d.donation.paid} />
        <Prog label={t('v2.weeklyWins')} v={d.weekly.wins} max={d.weekly.need} reward={d.weekly.reward} paid={d.weekly.paid} />
        <p className="sm mut">{t('v2.caps', { d: money(d.caps.dayPaid), dc: money(d.caps.dayCap), w: money(d.caps.weekPaid), wc: money(d.caps.weekCap) })}</p></div>
      <div className="card"><h3>{t('v2.donate')}</h3><p className="sm mut">{t('v2.donateNote')} {t('v2.earnedBalance')}: <b>{money(w.d?.earned || 0)}</b></p><div className="row2" style={{ gap: 6 }}><input type="number" min={100} value={amt} onChange={(e) => setAmt(e.target.value)} /><button className="btn sm" disabled={!(Number(amt) >= 100)} onClick={() => act('/api/clan/donate', { amount: Math.floor(Number(amt)), key: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}` })}>{t('v2.donate')}</button></div></div>
    </>}
  </Page>;
}

// ---------------------------------------------------------------- Kasa Hareketleri
const FILTERS = ['all', 'ad', 'donation', 'task', 'ticket', 'sponsor', 'tournament', 'expense'];
const SRC: Record<string, string> = { ad: 'Reklam desteği', donation: 'Bağış', task: 'Görev', ticket: 'Bilet', sponsor: 'Sponsor', tournament: 'Turnuva', prize: 'Ödül', expense: 'Harcama', reversal: 'Düzeltme' };
export function FinanceCenter() {
  const f = useApi<any>('/api/clan/finance/summary', []); const [open, setOpen] = useState(false); const fmt = (n: number) => n.toLocaleString('tr-TR'); const d = f.d;
  const dl = async () => { const s = getSess(); try { const r = await fetch(serverUrl() + '/api/clan/ledger/export', { headers: s ? { authorization: `Bearer ${s.token}` } : {} }); if (!r.ok) return; const u = URL.createObjectURL(await r.blob()); const el = document.createElement('a'); el.href = u; el.download = 'klan-kasa.csv'; el.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } catch { /* çevrimdışı */ } };
  const days: any[] = d?.daily || []; const max = Math.max(1, ...days.map((x) => Math.max(x.in, x.out))); const cats: any[] = d?.categories || []; const cmax = Math.max(1, ...cats.map((x) => x.in + x.out));
  return <><button className="btn sec full" style={{ minHeight: 44 }} onClick={() => setOpen(!open)}>Finans merkezi (gelir / gider)</button>{open && d && <div className="card">
    <div className="sm mut">{fmt(d.entries)} kayıt • gelir {fmt(d.totalIn)} • gider ${fmt(d.totalOut)} • zincir {d.chain.ok && d.chain.balanceOk ? 'doğrulandı ✓' : 'HATA'}</div>
    <h4>Kategori</h4>{cats.map((c) => <div key={c.source} className="sm" style={{ margin: '4px 0' }}><div className="row2"><span>{SRC[c.source] || c.source}</span><span className="sp" /><span className="mut">+{fmt(c.in)} / −{fmt(c.out)}</span></div><div style={{ height: 6, width: `${Math.max(2, ((c.in + c.out) / cmax) * 100)}%`, background: c.in >= c.out ? '#34d27a' : '#e5484d', borderRadius: 3 }} /></div>)}
    <h4>Son {days.length} gün</h4><div role="img" aria-label="Günlük gelir gider" style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 80 }}>{days.map((x) => <div key={x.key} title={`${x.key}: +${fmt(x.in)} / −${fmt(x.out)}`} style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: 1, height: '100%' }}><div style={{ flex: 1, height: `${(x.in / max) * 100}%`, background: '#34d27a', minHeight: x.in ? 2 : 0 }} /><div style={{ flex: 1, height: `${(x.out / max) * 100}%`, background: '#e5484d', minHeight: x.out ? 2 : 0 }} /></div>)}</div>
    <button className="btn sm sec" style={{ minHeight: 44, marginTop: 8 }} onClick={dl}>CSV dışa aktar (tüm kayıtlar)</button></div>}</>;
}
export function ClanLedger() {
  const [filter, setFilter] = useState('all'); const [q, setQ] = useState(''); const [qq, setQq] = useState(''); const [page, setPage] = useState(1); const [open, setOpen] = useState<string | null>(null);
  const l = useApi<any>(`/api/clan/ledger?filter=${filter}&q=${encodeURIComponent(qq)}&page=${page}&size=15`, [filter, qq, page]);
  useEffect(() => { const i = setTimeout(() => { setQq(q); setPage(1); }, 300); return () => clearTimeout(i); }, [q]);
  const d = l.d; const pages = d ? Math.max(1, Math.ceil(d.total / d.size)) : 1;
  const Net = ({ label, s }: { label: string; s: any }) => <div className="card" style={{ padding: 8, textAlign: 'center', flex: 1 }}><small className="mut">{label}</small><div style={{ color: s.net >= 0 ? '#34d27a' : '#e5484d', fontWeight: 700 }}>{s.net >= 0 ? '+' : ''}{money(s.net)}</div><small style={{ color: '#34d27a' }}>+{money(s.in)}</small> <small style={{ color: '#e5484d' }}>-{money(s.out)}</small></div>;
  return <Page title={t('v2.ledger')} back>
    <FinanceCenter />
    <Status loading={l.loading && !d} err={l.err} />
    {d && <>
      <div className="card"><small className="mut">{t('v2.vault')}</small><div className="gold" style={{ fontSize: 24, fontWeight: 700 }}>{money(d.balance)}</div><p className="sm mut">{t('v2.ledgerImmutable')}</p></div>
      <div className="row2" style={{ gap: 6 }}><Net label={t('v2.today')} s={d.stats.day} /><Net label={t('v2.week')} s={d.stats.week} /><Net label={t('v2.month')} s={d.stats.month} /></div>
      <div className="row2" style={{ gap: 4, overflowX: 'auto', margin: '6px 0' }}>{FILTERS.map((f) => <button key={f} className={`btn sm ${filter === f ? '' : 'sec'}`} onClick={() => { setFilter(f); setPage(1); }}>{t(`v2.f.${f}`)}</button>)}</div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('center.search')} />
      <div className="card" style={{ marginTop: 8 }}>{d.rows.length === 0 && <p className="sm mut">{t('v2.noEntries')}</p>}
        {d.rows.map((r: any) => <div key={r.id}><button className="trow2" onClick={() => setOpen(open === r.id ? null : r.id)} style={{ width: '100%' }}><div className="sp"><b>{t(`v2.src.${r.source}`)}</b><small>{new Date(r.ts).toLocaleString()} · {r.id}</small></div><b style={{ color: r.dir === 'in' ? '#34d27a' : '#e5484d' }}>{r.dir === 'in' ? '+' : '-'}{money(r.amount)}</b></button>
          {open === r.id && <div className="sm mut" style={{ padding: '4px 8px 8px' }}><div>{t('v2.prevBal')}: {money(r.prev)} → {t('v2.nextBal')}: {money(r.next)}</div><div>{t('v2.status')}: {r.verified ? t('v2.verified') : t('v2.unverified')}</div><div>{t('v2.actor')}: {r.actor ? `#${r.actor}` : t('v2.anon')}</div>{r.note && <div>{r.note}</div>}{r.ref && <div>{t('v2.source')}: {r.ref}</div>}{r.reverses && <div>{t('v2.reverses')}: {r.reverses}</div>}</div>}</div>)}
        <div className="row2" style={{ gap: 6, justifyContent: 'center', marginTop: 8 }}><button className="btn sec sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><small>{page}/{pages}</small><button className="btn sec sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</button></div></div></>}
  </Page>;
}

// ---------------------------------------------------------------- Efekt test modu (sunucusuz önizleme)
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export function ClanTest() {
  const [rank, setRank] = useState<number>(getTestRank() || 1); const [low, setLow] = useState(false); const [apply, setApply] = useState(getTestRank() != null); const [crest, setCrest] = useState('02'); const notify = useStore((x) => x.notify);
  const kind = S.effectForRank(rank); const animated = S.ANIMATED[kind] && !low;
  const toggleApply = () => { const v = !apply; setApply(v); try { v ? localStorage.setItem(TEST_KEY, String(rank)) : localStorage.removeItem(TEST_KEY); } catch { /* depolama kapalı */ } if (v) notify(t('v2.test.applied')); };
  const pick = (r: number) => { setRank(r); if (apply) { try { localStorage.setItem(TEST_KEY, String(r)); } catch { /* */ } } };
  const names = ['Kara Kurtlar', 'Duman Klan', 'Gece Kartalları'];
  return <Page title={t('v2.test.title')} back>
    <div className="card"><p className="sm">{t('v2.test.intro')}</p><p className="sm mut">{t('v2.test.note')}</p></div>
    <div className="card"><h3>{t('v2.test.rank')}</h3><div className="row2" style={{ gap: 4, flexWrap: 'wrap' }}>{RANKS.map((r) => <button key={r} className={`btn sm ${rank === r ? '' : 'sec'}`} onClick={() => pick(r)}>{r === 11 ? t('v2.test.noEffect') : t('v2.test.rankLabel', { n: r })}</button>)}</div>
      <div className="row2" style={{ marginTop: 8, gap: 6, flexWrap: "wrap" }}><button className={`btn sm ${low ? '' : 'sec'}`} onClick={() => setLow(!low)}>{t('v2.test.low')}</button><button className={`btn sm ${apply ? '' : 'sec'}`} onClick={toggleApply}>{t('v2.test.apply')}</button></div>
      <label style={{ marginTop: 8 }}>Arma</label><div className="row2" style={{ gap: 4, flexWrap: 'wrap' }}>{CLAN_CRESTS.slice(0, 12).map(([id]) => <button key={id} className={`btn sm ${crest === id ? '' : 'sec'}`} onClick={() => setCrest(id)}><Crest id={id} size={22} /></button>)}</div></div>
    <EffectFrame kind={kind} animated={animated}><div className="card"><div className="row2"><Crest id={crest} size={44} /><div className="sp"><b style={{ fontSize: 18 }}>{t('v2.test.sample')}</b> <Tag>SMP</Tag><br /><small className="mut">{t('v2.members')} 20/20 · {S.prestigeTier(72).name}</small></div>{kind !== 'none' && <Tag c="y">{t(`v2.effect.${kind}`)}</Tag>}</div></div></EffectFrame>
    <div className="card"><h3>{t('v2.test.member')}</h3>{names.map((n, i) => <div className="plist" key={n}><span className="sp"><PlayerFx kind={kind} animated={animated}><b>{n.split(' ')[0]}</b></PlayerFx> {kind !== 'none' && <span className={`fxtag ${kind}`}>{t(`v2.effect.${kind}`)}</span>}<br /><small className="mut">{t(`v2.role.${i === 0 ? 'leader' : 'member'}`)}</small></span></div>)}</div>
    <div className="card"><h3>{t('v2.test.chat')}</h3><div className="sm"><PlayerFx kind={kind} animated={animated}><b>{names[0].split(' ')[0]}</b></PlayerFx> {kind !== 'none' && <span className={`fxtag ${kind}`}>{t(`v2.effect.${kind}`)}</span>}: Selam klan! 👋</div></div>
  </Page>;
}

function TagEdit({ cur, pending, done }: { cur: string; pending?: boolean; done: () => void }) {
  const notify = useStore((x) => x.notify); const [v, setV] = useState(cur);
  const msg: Record<string, string> = { tag_length: 'Etiket 2–5 karakter olmalı', tag_chars: 'Yalnız harf ve rakam', tag_blocked: 'Bu etiket kullanılamaz', tag_reserved: 'Ayrılmış etiket', tag_taken: 'Etiket kullanımda', tag_cooldown: 'Etiket 7 günde bir değişir' };
  const save = async () => { const r = await api<any>('POST', '/api/clan/tag', { tag: v }); notify(r.ok ? 'Etiket güncellendi' : (msg[r.data?.error] || 'Değiştirilemedi')); if (r.ok) done(); };
  return <div className="row sm" style={{ gap: 6 }}><span>Etiket{pending ? ' ⚠ (seçim bekliyor)' : ''}</span><span className="sp" /><input style={{ width: 80, minHeight: 44 }} maxLength={5} value={v} onChange={(e) => setV(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /><button className="btn sm" disabled={v.length < 2 || v === cur && !pending} onClick={save}>Kaydet</button></div>;
}

/** V4.0.9 Aşama 55–57: şikâyet — ortalanmış pencere, kategoriler sunucudan, benzersiz istek kimliği (çift kayıt yok), başarıda Tamam'sız kapanmayan bildirim, açık hata nedeni + yeniden dene. */
const ERR_TXT: Record<string, string> = { rate_limited: 'Bugünlük şikâyet sınırına ulaştın.', duplicate: 'Bu hedef için zaten açık bir şikâyetin var.', self: 'Kendini veya kendi klanını şikâyet edemezsin.', not_found: 'Şikâyet edilen kişi veya klan bulunamadı.', bad_category: 'Seçilen kategori artık geçerli değil. Lütfen yeniden seç.', text_required: '“Diğer” kategorisinde açıklama yazmak zorunlu (en az 5 karakter).', empty: 'Lütfen bir sebep seç veya açıklama yaz.', invalid: 'Gönderilen bilgi geçersiz.', unauthorized: 'Oturum bulunamadı. Çevrimiçi hesapla giriş yapmalısın.', no_server: 'Sunucuya bağlanılamadı. Bağlantını kontrol edip tekrar dene.' };
export function ReportBtn({ kind, target, ctx, label }: { kind: 'user' | 'clan'; target: number; ctx?: { matchId?: string; clanId?: string }; label?: string }) {
  const [open, setOpen] = useState(false); const [cats, setCats] = useState<{ id: string; tr: string; en: string; needsText: boolean; kinds?: string[] }[]>([]); const [ci, setCi] = useState(''); const [txt, setTxt] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState<{ ticket: string } | null>(null); const reqId = useRef(''); const go = useStore((x) => x.go); const tr = getLang() === 'tr';
  useEffect(() => { if (!open || cats.length) return; void api<any>('GET', '/api/complaints/cats').then((r) => { const l = (r.ok ? r.data?.cats : []) || []; const f = l.filter((c: any) => !c.kinds || c.kinds.includes(kind) || ['bad_username', 'bad_club', 'bad_clan_name', 'bad_logo', 'abuse', 'harass', 'spam', 'cheat', 'collusion', 'rmt', 'other'].includes(c.id)); setCats(f); if (!ci && f[0]) setCi(kind === 'clan' && f.find((c: any) => c.id === 'clan') ? 'clan' : f[0].id); }); }, [open]); // eslint-disable-line
  const cur = cats.find((c) => c.id === ci); const need = !!cur?.needsText; const ok = !!ci && (!need || txt.trim().length >= 5);
  const openIt = (e: React.MouseEvent) => { e.stopPropagation(); reqId.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; setErr(''); setOpen(true); };
  const send = async () => {
    if (busy || !ok) return; setBusy(true); setErr(''); const base = cur ? (tr ? cur.tr : cur.en) : ci; const reason = (txt.trim() ? `${base}: ${txt.trim()}` : base).slice(0, 600);
    try { const r = await api<any>('POST', '/api/social/report', { target: Number(target), kind, reason, category: ci, reqId: reqId.current, ...(ctx ? { ctx } : {}) });
      if (r.ok && r.data?.ticket) { setOpen(false); setTxt(''); setDone({ ticket: r.data.ticket }); } else setErr(ERR_TXT[(r.data as any)?.error] || (r.status === 401 ? ERR_TXT.unauthorized : `Gönderilemedi (${(r.data as any)?.error || r.status || 'ağ hatası'}). Tekrar deneyebilirsin; aynı istek çift kaydedilmez.`)); }
    catch { setErr(ERR_TXT.no_server); } finally { setBusy(false); }
  };
  return <><button className="btn sec sm" aria-label={tr ? 'Şikâyet et' : 'Report'} style={{ minHeight: 44 }} onClick={openIt}>{label || '⚑'}</button>
    {open && <div className="modal" role="dialog" aria-modal="true" aria-label={tr ? 'Şikâyet' : 'Report'} onClick={() => !busy && setOpen(false)} style={{ alignItems: 'center', justifyContent: 'center', padding: 12 }}><div className="sheet" onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px,100%)', maxHeight: '92dvh', overflowY: 'auto', color: '#F1F5FF', display: 'flex', flexDirection: 'column', gap: 6, borderRadius: 18 }}>
      <b style={{ fontSize: 17 }}>{kind === 'clan' ? (tr ? 'Klanı şikâyet et' : 'Report clan') : (tr ? 'Oyuncuyu şikâyet et' : 'Report player')}</b>
      <label className="sm" style={{ color: '#A9B9D0' }}>{tr ? 'Sebep' : 'Reason'}</label>
      <select className="inp" style={{ width: '100%', minHeight: 44 }} value={ci} onChange={(e) => { setCi(e.target.value); setErr(''); }}>{cats.map((c) => <option key={c.id} value={c.id}>{tr ? c.tr : c.en}</option>)}</select>
      <label className="sm" style={{ color: '#A9B9D0' }}>{need ? (tr ? 'Açıklama (zorunlu)' : 'Details (required)') : (tr ? 'Açıklama (isteğe bağlı)' : 'Details (optional)')}</label>
      <textarea className="inp" rows={3} maxLength={300} style={{ width: '100%' }} placeholder={tr ? 'Ne oldu? Kısaca yaz…' : 'What happened?'} value={txt} onChange={(e) => setTxt(e.target.value)} onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })} />
      {err && <p role="alert" className="sm" style={{ color: '#ff8b84', margin: 0 }}>{err}</p>}
      <div className="row" style={{ gap: 8, position: 'sticky', bottom: 0, paddingTop: 6 }}><button className="btn sec" style={{ minHeight: 44 }} disabled={busy} onClick={() => setOpen(false)}>{tr ? 'Vazgeç' : 'Cancel'}</button><button className="btn" style={{ minHeight: 44, flex: 1 }} disabled={busy || !ok} title={!ok ? (need ? 'Açıklama yaz' : 'Sebep seç') : undefined} onClick={() => void send()}>{busy ? '…' : err ? (tr ? 'Tekrar dene' : 'Retry') : (tr ? 'Gönder' : 'Send')}</button></div></div></div>}
    {done && <div className="modal" role="alertdialog" aria-modal="true" aria-label={tr ? 'Şikâyetin Alındı' : 'Report received'} style={{ alignItems: 'center', justifyContent: 'center', padding: 12 }}><div className="sheet" style={{ width: 'min(420px,100%)', color: '#F1F5FF', textAlign: 'center', borderRadius: 18 }}>
      <b style={{ fontSize: 18, color: '#EAC34E' }}>{tr ? 'Şikayetin Alındı' : 'Report received'}</b><p className="sm">{tr ? 'Şikayetin başarıyla kaydedildi. İnceleme sonucunu Ayarlar > Şikayetlerim bölümünden takip edebilirsin.' : 'Your report was saved. Track the result under Settings > My Reports.'}</p>
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 1, margin: '6px 0' }}>{done.ticket}</div>
      <div className="col" style={{ gap: 6 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={async () => { try { await navigator.clipboard.writeText(done.ticket); useStore.getState().notify(tr ? 'Takip numarası kopyalandı' : 'Copied'); } catch { useStore.getState().notify(tr ? 'Kopyalanamadı' : 'Copy failed'); } }}>{tr ? 'Takip numarasını kopyala' : 'Copy tracking number'}</button><button className="btn sec" style={{ minHeight: 44 }} onClick={() => { setDone(null); go('complaints'); }}>{tr ? 'Şikayetlerime Git' : 'My reports'}</button><button className="btn" style={{ minHeight: 44 }} onClick={() => setDone(null)}>{tr ? 'Tamam' : 'OK'}</button></div></div></div>}</>;
}
