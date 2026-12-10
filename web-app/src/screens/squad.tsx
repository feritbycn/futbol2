import React, { useState } from 'react';
import { Player, FORMATIONS, canStarUp, starUpRequirements, SKILL_FOR_FIELD, SKILL_FOR_GK, SKILL_TIER_KEYS, posGroup, isAvailable, getFormation, cardClass } from '@fi/shared';
import { t, getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { Bar, Jersey, Icon, PlayerCard, Stars, Flag, money, Tag, Modal } from '../ui/common';
import * as P from '../game/push';
import { SkillBadge } from '../ui/icons';
import { Page, PlayerDetail } from './main';

const useSave = () => useStore((s) => s.save as G.Save);

export function Roster() {
  const s = useSave(), go = useStore((x) => x.go), rp = useStore((x) => x.params) as any; const [det, setDet] = useState<Player | null>(() => (rp?.pid ? s.players.find((q) => q.id === rp.pid) || null : null)), [f, setF] = useState('ALL'), [sort, setSort] = useState('ovr');
  const list = s.players.filter((p) => f === 'ALL' || posGroup(p.position) === f).sort((a, b) => (sort === 'ovr' ? b.ovr - a.ovr : sort === 'age' ? a.age - b.age : b.potential - a.potential));
  return (
    <Page title={t('mg.squad')} sub={`${s.players.length}/${G.SQUAD_CAP}`} back>
      {s.players.some((p) => p.suspension > 0) && <button className="btn sm sec" style={{ marginBottom: 8 }} onClick={() => go('discipline')}><Icon name="redcard" size={14} /> {getLang() === 'tr' ? `Disiplin Merkezi (${s.players.filter((p) => p.suspension > 0).length} cezalı)` : `Discipline Center (${s.players.filter((p) => p.suspension > 0).length} suspended)`}</button>}
      <div className="seg scroll" style={{ marginBottom: 8 }}>{['ALL', 'GK', 'DEF', 'MID', 'ATT'].map((g) => <button key={g} className={f === g ? 'on' : ''} onClick={() => setF(g)}>{g === 'ALL' ? t('team.all') : t(`grp.${g}`)}</button>)}</div>
      <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ marginBottom: 10 }}>{[['ovr', 'player.ovr'], ['age', 'player.age'], ['pot', 'player.potential']].map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}</select>
      {list.map((p) => <div className="trow" key={p.id} onClick={() => setDet(p)}><PlayerCard p={p} variant="medium" /><div className="mid"><div className="nm"><Flag cc={p.nationality} /><span>{p.name}</span></div><Stars n={p.stars} /><div className="meta">{t('player.age')} {p.age} | {t('player.potential')} {p.potential} | Lv {p.level}</div><div className="skrow">{p.skills.map((k) => <SkillBadge key={k.id} id={k.id} tier={k.tier} size={22} />)}</div></div>
        <div className="rt"><span className="chip">{t(`pos.${p.position}`)}</span><span className="sm mut">{Math.round(p.fitness)}%</span></div></div>)}
      {det && <PlayerDetail p={s.players.find((x) => x.id === det.id) || det} onClose={() => setDet(null)} />}
    </Page>
  );
}

export function Bench() {
  const s = useSave(), mut = useStore((x) => x.mutate);
  const bench = s.benchIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as Player[];
  const rest = s.players.filter((p) => !s.lineupIds.includes(p.id) && !s.benchIds.includes(p.id)).sort((a, b) => b.ovr - a.ovr);
  const row = (p: Player, on: boolean) => <div className="plist" key={p.id}><PlayerCard p={p} variant="mini" /><div className="sp"><b>{p.name}</b><div className="sm mut">{t(`pos.${p.position}`)} · {Math.round(p.fitness)}%</div></div>
    <button className={`btn sm ${on ? 'danger' : 'green'}`} disabled={!on && bench.length >= 9} onClick={() => mut((x: G.Save) => { x.benchIds = on ? x.benchIds.filter((i) => i !== p.id) : [...x.benchIds, p.id]; })}>{on ? t('common.delete') : t('detail.addBench')}</button></div>;
  return <Page title={t('mg.bench')} sub={`${bench.length}/9`} back><div className="card"><h3>{t('team.bench')}</h3>{bench.map((p) => row(p, true))}</div><div className="card"><h3>{t('team.reserves')}</h3>{rest.map((p) => row(p, false))}</div></Page>;
}

const KIND: Record<string, { key: keyof NonNullable<G.Save['setPieces']>; attr: string }> = { captain: { key: 'captain', attr: 'leadership' }, penalty: { key: 'penalty', attr: 'penalties' }, freeKick: { key: 'freeKick', attr: 'freeKick' }, cornerLeft: { key: 'cornerLeft', attr: 'crossing' }, cornerRight: { key: 'cornerRight', attr: 'crossing' } };
export function Picker() {
  const s = useSave(), mut = useStore((x) => x.mutate), params = useStore((x) => x.params) || { kind: 'captain' }; const [side, setSide] = useState<'cornerLeft' | 'cornerRight'>('cornerLeft');
  const kind = params.kind === 'corners' ? side : params.kind; const k = KIND[kind]; const cur = G.mySetup(s).setPieces[k.key];
  const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as Player[];
  const title = params.kind === 'corners' ? t('mg.corners') : t(`mg.${params.kind === 'freeKick' ? 'freekick' : params.kind}`);
  return (
    <Page title={title} back>
      {params.kind === 'corners' && <div className="seg" style={{ marginBottom: 10 }}><button className={side === 'cornerLeft' ? 'on' : ''} onClick={() => setSide('cornerLeft')}>{t('team.cornerL')}</button><button className={side === 'cornerRight' ? 'on' : ''} onClick={() => setSide('cornerRight')}>{t('team.cornerR')}</button></div>}
      <p className="sm mut">{t('picker.hint')}</p>
      {[...xi].sort((a, b) => (b.attrs as any)[k.attr] - (a.attrs as any)[k.attr]).map((p) => <div key={p.id} className="trow" onClick={() => mut((x: G.Save) => { x.setPieces = { ...(x.setPieces || {}), [k.key]: p.id }; })} style={cur === p.id ? { borderColor: '#ffcb2f', boxShadow: '0 0 14px #ffcb2f66' } : undefined}>
        <PlayerCard p={p} variant="mini" /><div className="mid"><div className="nm"><span>{p.name}</span></div><div className="meta">{t(`attr.${k.attr}`)}: <b>{(p.attrs as any)[k.attr]}</b></div><Bar v={(p.attrs as any)[k.attr]} kind="y" /></div>{cur === p.id && <Icon name="check" size={26} style={{ color: '#ffcb2f' }} />}</div>)}
    </Page>
  );
}

export function Kits() {
  const s = useSave(), mut = useStore((x) => x.mutate); const [slot, setSlot] = useState<'home' | 'away' | 'third'>('home');
  const kits = s.kits || { home: { c1: s.club.colors[0], c2: s.club.colors[1], pattern: 1 }, away: { c1: s.club.colors[1], c2: s.club.colors[0], pattern: 0 }, third: { c1: '#111111', c2: '#f1c40f', pattern: 2 } };
  const k = kits[slot]; const PAL = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#1f3a93', '#8e44ad', '#d81b60', '#ecf0f1', '#2c3e50', '#111111'];
  const set = (patch: Partial<G.Kit>) => mut((x: G.Save) => { x.kits = { ...(x.kits || kits), [slot]: { ...(x.kits || kits)[slot], ...patch } }; });
  const Pick = ({ v, on }: { v: string; on: (c: string) => void }) => <div className="row" style={{ flexWrap: 'wrap' }}>{PAL.map((c) => <button key={c} onClick={() => on(c)} aria-label={c} style={{ width: 32, height: 32, borderRadius: 9, background: c, border: v === c ? '3px solid #fff' : '1px solid #0006' }} />)}</div>;
  return (
    <Page title={t('mg.kits')} back>
      <div className="seg" style={{ marginBottom: 10 }}>{(['home', 'away', 'third'] as const).map((n) => <button key={n} className={slot === n ? 'on' : ''} onClick={() => setSlot(n)}>{t(`club.${n}`)}</button>)}</div>
      <div className="card center"><Jersey c1={k.c1} c2={k.c2} pattern={k.pattern} size={150} /></div>
      <div className="card"><label>{t('club.colors')} 1</label><Pick v={k.c1} on={(c) => set({ c1: c })} /><label>{t('club.colors')} 2</label><Pick v={k.c2} on={(c) => set({ c2: c })} /><label>{t('club.pattern')}</label><div className="seg">{[0, 1, 2, 3, 4].map((i) => <button key={i} className={k.pattern === i ? 'on' : ''} onClick={() => set({ pattern: i })}>{i + 1}</button>)}</div></div>
    </Page>
  );
}

export function Formations() {
  const s = useSave(), mut = useStore((x) => x.mutate), root = useStore((x) => x.back);
  return (
    <Page title={t('mg.formations')} back>
      <div className="grid2">{FORMATIONS.map((f) => { const lock = f.unlockLevel > s.managerLevel; return (
        <button key={f.id} className="card" disabled={lock} style={{ margin: 0, textAlign: 'center', opacity: lock ? 0.55 : 1, borderColor: s.formationId === f.id ? '#ffcb2f' : undefined, boxShadow: s.formationId === f.id ? '0 0 16px #ffcb2f66' : undefined }} onClick={() => { mut((x: G.Save) => { x.formationId = f.id; G.autoPick(x); }); root(); }}>
          <svg viewBox="0 0 100 120" width="100%" style={{ maxHeight: 130 }}><rect width="100" height="120" rx="8" fill="#0c5a2c" /><line x1="0" y1="60" x2="100" y2="60" stroke="#fff6" />{f.slots.map((sl, i) => <circle key={i} cx={8 + sl.x * 84} cy={8 + (1 - sl.y) * 104} r="5.5" fill={sl.pos === 'GK' ? '#e0a62d' : '#fff'} stroke="#000" strokeOpacity=".4" />)}</svg>
          <b>{f.id}</b><div className="sm mut">{lock ? <><Icon name="lock" size={12} /> {t('team.locked')} {f.unlockLevel}</> : t('common.ok')}</div></button>); })}</div>
    </Page>
  );
}

export function Skills() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), celebrate = useStore((x) => x.celebrate), params = useStore((x) => x.params);
  const [pid, setPid] = useState<string>(params?.pid || s.players[0].id); const p = s.players.find((x) => x.id === pid) || s.players[0];
  const list = p.position === 'GK' ? SKILL_FOR_GK : SKILL_FOR_FIELD;
  const teach = (id: any) => { const r = mut((x: G.Save) => G.teachSkill(x, p.id, id)); if (r.ok) celebrate({ kind: 'skill', title: 'fx.skill', sub: t(`skill.${id}`) }); else notify(t(r.err || 'common.error')); };
  return (
    <Page title={t('mg.skills')} back>
      <div className="card"><select value={p.id} onChange={(e) => setPid(e.target.value)}>{s.players.map((x) => <option key={x.id} value={x.id}>{x.name} ({t(`pos.${x.position}`)} {x.ovr})</option>)}</select>
        <div className="row" style={{ marginTop: 10 }}><PlayerCard p={p} variant="medium" /><div className="sp sm"><div className="mut">{t('skills.slots')}: {p.skills.length}/{G.SKILL_MAX}</div><div className="skrow" style={{ marginTop: 6 }}>{p.skills.map((k) => <SkillBadge key={k.id} id={k.id} tier={k.tier} size={30} />)}</div></div></div></div>
      {list.map((id) => { const have = p.skills.find((k) => k.id === id); const tier = (have?.tier || 0) + 1; const cost = G.skillCost(tier); const blocked = (!have && p.skills.length >= G.SKILL_MAX) || (have && have.tier >= 4);
        return <div key={id} className="plist"><SkillBadge id={id} tier={have?.tier || 1} size={34} /><div className="sp"><b className="sm">{t(`skill.${id}`)}</b><div className="sm mut">{have ? t(SKILL_TIER_KEYS[have.tier]) : t('skills.new')}</div></div>
          <button className="btn sm" disabled={!!blocked || s.money < cost} onClick={() => teach(id)}>{have ? (have.tier >= 4 ? 'MAX' : t('skills.upgrade')) : t('skills.learn')} · {money(cost)}</button></div>; })}
    </Page>
  );
}

export function Development() {
  const s = useSave(), mut = useStore((x) => x.mutate), celebrate = useStore((x) => x.celebrate); const [det, setDet] = useState<Player | null>(null);
  const list = [...s.players].sort((a, b) => Number(canStarUp(b).ok) - Number(canStarUp(a).ok) || b.devPoints - a.devPoints);
  return (
    <Page title={t('mg.dev')} sub={t('dev.sub')} back>
      {list.map((p) => { const c = canStarUp(p), req = starUpRequirements(p); return (
        <div className="trow" key={p.id}><PlayerCard p={p} variant="medium" onClick={() => setDet(p)} /><div className="mid"><div className="nm"><span>{p.name}</span></div><Stars n={p.stars} />
          <div className="meta">Lv {p.level} / {req.minLevel} · {t('player.devPoints')} {p.devPoints} / {req.minDevPoints}</div><div className="meta">{t('player.potential')} {p.potential} / {req.minPotential}</div></div>
          <div className="rt"><span /><button className="btn sm" disabled={!c.ok} onClick={() => { const ok = mut((x: G.Save) => G.starUp(x, p.id)); if (ok) celebrate({ kind: 'star', title: 'fx.star', sub: p.name }); }}>{p.stars >= 7 ? 'MAX' : t('detail.develop')}</button></div></div>); })}
      {det && <PlayerDetail p={s.players.find((x) => x.id === det.id) || det} onClose={() => setDet(null)} />}
    </Page>
  );
}

export function Notifications() {
  const s = useSave(), go = useStore((x) => x.go), notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate);
  const list = G.notifications(s); const lang = getLang() === 'en' ? 'en' : 'tr'; const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
  const [inbox, setInbox] = React.useState<any[]>([]); const [prefs, setPrefs] = React.useState<Awaited<ReturnType<typeof P.loadPrefs>>>(null); const [st, setSt] = React.useState<Awaited<ReturnType<typeof P.pushStatus>>>(null); const [open, setOpen] = React.useState(false);
  const refresh = () => { void P.loadInbox().then(setInbox); void P.pushStatus().then(setSt); };
  React.useEffect(() => { refresh(); void P.loadPrefs().then(setPrefs); }, []);
  const local = ((s as any).eco?.news || []).filter((n: any) => P.LOCAL_EVENTS[n.key] && !n.read).slice(0, 8).map((n: any) => ({ id: `n${n.id}`, ...P.LOCAL_EVENTS[n.key], title: lang === 'en' ? P.LOCAL_EVENTS[n.key].en : P.LOCAL_EVENTS[n.key].tr, at: 0, read: true, local: true }));
  const CATN: Record<P.PushCat, [string, string]> = { match: ['Maç', 'Match'], tournament: ['Turnuva / kura / ödül', 'Tournament / draw / prize'], transfer: ['Transfer', 'Transfer'], health: ['Sakatlık / ceza', 'Injury / discipline'], develop: ['Geliştirme', 'Development'], sponsor: ['Sponsor', 'Sponsor'], message: ['Mesaj', 'Messages'], system: ['Sistem', 'System'] };
  const tap = (n: any) => { if (!n.local && !n.read) void P.markRead([n.id]).then(refresh); const g = String(n.go || '').split('/')[0]; if (g) go(g, n.params); };
  const setCat = async (c: P.PushCat, v: boolean) => { const r = await P.savePrefs({ cats: { [c]: v } }); if (r) setPrefs(r as any); else notify(T('Tercihler için çevrimiçi hesap gerekir.', 'An online account is needed for preferences.')); };
  return <Page title={t('notif.title')} back>
    <div className="card row" style={{ justifyContent: 'space-between' }}><div className="sp sm"><b>{T('Bildirim durumu', 'Notification status')}</b><div className="mut">{st ? (st.fcm === 'configured' ? T('Anlık bildirim (FCM) açık', 'Push (FCM) enabled') : T('Anlık bildirim yapılandırılmadı — yalnız uygulama içi kutu', 'Push not configured — in-app inbox only')) : T('Çevrimdışı / misafir: yalnız uygulama içi bildirimler', 'Offline / guest: in-app notifications only')}{st ? ` · ${T('cihaz', 'devices')} ${st.devices} · ${T('Android izni/kanalı gerçek cihazda sınanır', 'Android permission/channel is verified on a device')}` : ''}</div></div><button className="btn sm" onClick={() => setOpen(true)}>{T('Bildirim tercihleri', 'Preferences')}</button></div>
    {list.length === 0 && inbox.length === 0 && local.length === 0 && <div className="card center mut">{t('notif.none')}</div>}
    {inbox.map((n) => <button key={n.id} className="card row" style={{ width: '100%', textAlign: 'start', opacity: n.read ? 0.7 : 1 }} onClick={() => tap(n)}><Icon name={n.cat === 'match' ? 'ball' : n.cat === 'message' ? 'chat' : n.cat === 'health' ? 'injury' : 'bell'} size={24} /><div className="sp"><b>{n.title}</b><div className="sm mut">{n.body}</div></div>{!n.read && <Tag c="g">{T('Yeni', 'New')}</Tag>}</button>)}
    {local.map((n: any) => <button key={n.id} className="card row" style={{ width: '100%', textAlign: 'start' }} onClick={() => { mut((x: G.Save) => { (x as any).eco?.news && ((x as any).eco.news.find((q: any) => `n${q.id}` === n.id).read = 1); }); tap(n); }}><Icon name="bell" size={24} /><div className="sp"><b>{n.title}</b></div></button>)}
    {list.map((n, i) => <button key={i} className="card row" style={{ width: '100%', textAlign: 'start', opacity: n.seen ? 0.6 : 1 }} onClick={() => { mut((x: G.Save) => G.markNotifSeen(x, n.sig)); if (n.go) go(n.go); }}><Icon name={n.icon} size={24} style={{ color: n.seen ? 'var(--mut)' : 'var(--gold)' }} /><span className="sp">{t(n.key, n.p)}</span>{!n.seen && <Tag c="g">{T('Yeni', 'New')}</Tag>}</button>)}
    {open && <Modal onClose={() => setOpen(false)}><h3 style={{ marginTop: 0 }}>{T('Bildirim tercihleri', 'Notification preferences')}</h3>
      {!prefs ? <p className="sm mut">{T('Tercihler hesabına bağlıdır; çevrimiçi giriş yap.', 'Preferences are tied to your account; sign in online.')}</p> : <>
        <label className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{T('Tüm bildirimler', 'All notifications')}</span><input type="checkbox" checked={prefs.enabled} onChange={async (e) => { const r = await P.savePrefs({ enabled: e.target.checked }); if (r) setPrefs(r as any); }} /></label>
        {P.PUSH_CATS.map((c) => <label key={c} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{T(...CATN[c])}</span><input type="checkbox" checked={prefs.cats[c]} disabled={!prefs.enabled} onChange={(e) => void setCat(c, e.target.checked)} /></label>)}
        <p className="sm mut">{T('Android sistem kısıtları ve uygulamayı zorla durdurma bildirim teslimini garanti etmez.', 'Android system limits and force-stop can prevent delivery; it is not guaranteed.')}</p></>}</Modal>}
  </Page>;
}
