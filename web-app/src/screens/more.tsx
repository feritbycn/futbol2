import * as LNf from '../game/localNotif';
import React, { useState, useEffect } from 'react';
import { capacityOfModel, STADIUM_MODELS } from '@fi/shared';
import { modelOf, qualityOf, capacityOf } from '../game/stadium';
import { TierPanel } from './stadiumTier';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
import { STADIUM_STAGES, stadiumUpgradeCost, stadiumCapacityAt, extLevel, extEfficiency, qualityStars, stadiumQuality, COUNTRIES, leagueName, getFormation, createRng, generatePlayer, Gender, cardTier } from '@fi/shared';
import { setVolumes } from '../ui/sfx';
import { t, fmt, getLang, setLang, LANGS } from '../i18n';
import { useStore } from '../game/store';
import { DEV_BUILD, isTest as G_isTest } from '../game/devGate';
import * as Cards from '../game/cards';
import * as Shop from '../game/shop';
import * as G from '../game/state';
import { Modal, Bar, Emblem, Tag, Nav, PlayerCard, asset, Icon, Stars, UserName, Crest, CLAN_CRESTS, Avatar, AVATARS, AVATAR_COST, TEAM_LOGOS, TEAM_LOGO_COST } from '../ui/common';
import { ProductPanel } from './productPanel';
import { GoldShop } from './packs';
import { Page, PlayerDetail } from './main';
import * as C from '../game/club';
import { SkorxLogo } from '../ui/brand';
import { DevTimePanel } from '../ui/DevTimePanel';
import { TicketsPanel, BizPanel } from './club';
import { Select } from '../ui/Select';

const useSave = () => useStore((s) => s.save as G.Save);

const I_COIN = <Icon name="coin" size={18} />, I_AD = <Icon name="ads" size={16} />, I_GEM = <Icon name="gem" size={14} />, I_BALL = <Icon name="ball" size={16} />, I_TROPHY = <Icon name="trophy" size={16} />;
export function More() {
  const go = useStore((x) => x.go);
  const items: [string, string, string][] = [['stadium', 'stadium', 'more.stadium'], ['training', 'dumbbell', 'more.training'], ['finance', 'coin', 'more.finance'], ['staff', 'staff', 'more.staff'], ['facilities', 'building', 'more.facilities'], ['store', 'store', 'more.store'], ['career', 'trend', 'more.career'],
    ['fans', 'crowd', 'menu.fans'], ['tickets', 'ticket', 'menu.tickets'], ['bizs', 'store', 'menu.bizs'], ['shop', 'shirt', 'menu.shop'], ['sponsors', 'handshake', 'menu.sponsors'], ['reputation', 'badge', 'menu.rep'], ['news', 'news', 'menu.news'],
    ['achievements', 'medal', 'more.achievements'], ['league', 'table', 'more.table'], ['social', 'chat', 'nav.social'], ['online', 'globe', 'more.online'], ['press', 'press', 'more.press'], ['profile', 'profile', 'profile.title'], ['settings', 'gear', 'more.settings']];
  return <Page title={t('nav.more')} nav><button className="skx-hero" style={{ width: '100%', marginBottom: 10, cursor: 'pointer' }} onClick={() => go('skorx')}><SkorxLogo height={30} /><small className="mut">{t('skx.tagline')}</small></button><div className="grid3">{items.map(([id, ic, k]) => <button key={id} className="card center" style={{ margin: 0, padding: 14 }} onClick={() => go(id)}><Icon name={ic} size={32} style={{ color: '#ffcb2f' }} /><div className="sm">{t(k)}</div></button>)}</div></Page>;
}

export function Stadium() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const st = s.stadiumStage, cap = capacityOf(s), nextCap = cap + capacityOfModel(modelOf(s), st + 1) - capacityOfModel(modelOf(s), st), n = Math.min(9, st + 1), lvl = extLevel(st), art = STADIUM_STAGES[Math.min(st, STADIUM_STAGES.length - 1)];
  const cost = stadiumUpgradeCost(st); const [tab, setTab] = useState<'tickets' | 'bizs'>('tickets'); const e = C.ensureEco(s);
  const q = qualityOf(s), stars = qualityStars(q); void e;
  return (
    <Page title={t('stadium.title')} back>
      <TierPanel />
      <div className="card"><h3 style={{ margin: '0 0 6px' }}>{L('Altyapı (TL) ve model', 'Infrastructure (TL) and model')}</h3>
        <div className="row" style={{ marginTop: 8 }}><b>{s.club.stadiumName}</b><span className="sp" /><Tag>{lvl > 0 ? `${t('stadium.level')} ${lvl}` : `${t('stadium.stage')} ${st + 1}/${STADIUM_STAGES.length}`}</Tag><Tag c="y">{'★'.repeat(stars)}{'☆'.repeat(5 - stars)} {q}</Tag></div>
        <div className="grid2 sm" style={{ margin: '8px 0' }}><div>{t('stadium.capacity')}<br /><b className="gold">{cap.toLocaleString()}</b></div><div>{t('stadium.attendance')}<br /><b>{s.lastAttendance.toLocaleString()}</b></div></div>
        <button className="btn full" style={{ marginTop: 10 }} disabled={s.money < cost} onClick={() => { const r = mut((x: G.Save) => G.upgradeStadium(x)); notify(r.ok ? t('common.success') : t(r.err || 'common.error')); }}>{`${t('stadium.upgrade')} → ${nextCap.toLocaleString()}${nextCap === cap ? '' : ` (+${(nextCap - cap).toLocaleString()})`} · ${fmt(cost)}`}</button>
        {lvl > 0 && <p className="sm mut">{t('stadium.ext', { eff: Math.round((1 - extEfficiency(st)) * 100) })}</p>}
        <p className="sm mut">{t('stadium.noGuarantee')}</p>
        <button className="btn full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => useStore.getState().go('stadiumSystems')}>{getLang() === 'tr' ? 'Teknik sistemler (22)' : 'Technical systems (22)'}</button>
        <button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => useStore.getState().go('stadiumCatalog')}>{getLang() === 'tr' ? `Modelleri karşılaştır • ${STADIUM_MODELS.find((m) => m.id === modelOf(s))?.name} Stadyumu` : 'Compare models'}</button></div>
      <div className="seg" style={{ margin: '8px 0' }}>{(['tickets', 'bizs'] as const).map((x) => <button key={x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>{t(x === 'tickets' ? 'stadium.tabTickets' : 'stadium.tabBiz')}</button>)}</div>
      {tab === 'tickets' ? <TicketsPanel /> : <BizPanel />}
    </Page>
  );
}

export function Finance() {
  const s = useSave(); const lg = G.leagueOf(s.leagueId);
  const wages = C.wageBill(s), staff = Object.values(s.staff).reduce((a, b) => a + b * 150, 0), upkeep = (s.stadiumStage + 1) * 120;
  const tv = lg.tvIncome, sponsor = Math.round(lg.sponsorPotential * 18 * (1 + s.fans / 5000));
  const row = (k: string, v: number) => <div className="row sm plist" key={k}><span className="sp">{t(k)}</span><b style={{ color: v >= 0 ? 'var(--green)' : 'var(--red)' }}>{v >= 0 ? '+' : ''}{v.toLocaleString()}</b></div>;
  return (
    <Page title={t('finance.title')} back>
      <div className="card center"><div className="sm mut">{t('finance.balance')}</div><div className="big gold">{I_COIN} {s.money.toLocaleString()}</div>{wages * 8 > s.money && <p style={{ color: 'var(--red)' }} className="sm"><Icon name="warn" size={13} /> {t('finance.warn')}</p>}</div>
      <div className="card"><h3>{t('finance.weekly')} ({t('finance.matchday')})</h3>{row('finance.tv', tv)}{row('finance.sponsors', sponsor)}{row('finance.tickets', Math.round(STADIUM_STAGES[s.stadiumStage] * 0.4 * s.ticketPrice))}{row('finance.wages', -wages)}{row('finance.staffWages', -staff)}{row('finance.upkeep', -upkeep)}</div>
      <p className="sm mut">{t('finance.safeguard')}</p>
    </Page>
  );
}

export function Staff() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  return <Page title={t('staff.title')} back>{G.STAFF_ROLES.map((r) => { const l = s.staff[r] || 0; return <div className="card row" key={r}><div className="sp"><div className="bold sm">{t(`staff.${r}`)}</div><Stars n={l} max={5} small /></div><button className="btn sm" disabled={l >= 5 || s.money < G.staffCost(l)} onClick={() => { const ok = mut((x: G.Save) => G.hireStaff(x, r)); notify(ok ? t('common.success') : t('common.insufficient')); }}>{l >= 5 ? 'MAX' : `${t('staff.hire')} · ${fmt(G.staffCost(l))}`}</button></div>; })}<p className="sm mut">{t('staff.budgetWarn')}</p></Page>;
}
export function Facilities() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  return <Page title={t('facility.title')} back>{G.FACILITIES.map((f) => { const l = s.facilities[f] || 0, c = Math.round(20000 * Math.pow(1.9, l)); return <div className="card row" key={f}><div className="sp"><div className="bold sm">{t(`facility.${f}`)}</div><Bar v={l} max={10} kind="y" /></div><button className="btn sm" disabled={l >= 10 || s.money < c} onClick={() => { const ok = mut((x: G.Save) => G.upgradeFacility(x, f)); notify(ok ? t('common.success') : t('common.insufficient')); }}>{l >= 10 ? 'MAX' : `Lv${l + 1} · ${fmt(c)}`}</button></div>; })}</Page>;
}

// ---- Mağaza (yer tutucu satın alma, reklam) ----
const PACKS = [{ id: 'bronze', cost: 20, odds: { 'Bronz/Bronze': 70, 'Gümüş/Silver': 25, 'Altın/Gold': 5 }, lo: 45, hi: 70 }, { id: 'silver', cost: 60, odds: { 'Bronz/Bronze': 25, 'Gümüş/Silver': 50, 'Altın/Gold': 22, 'Safir/Sapphire': 3 }, lo: 55, hi: 78 }, { id: 'gold', cost: 150, odds: { 'Gümüş/Silver': 30, 'Altın/Gold': 50, 'Safir/Sapphire': 17, 'Elmas/Diamond': 3 }, lo: 65, hi: 88 }];
const CATS: [string, string, string][] = [['feat', 'Öne Çıkanlar', 'Featured'], ['gold', 'Altın ve Paketler', 'Gold & Packs'], ['trainBox', 'Antrenman Kartları', 'Training Cards'], ['gems', 'Elmas Paketleri', 'Gem Packs'], ['disc', 'Disiplin', 'Discipline'], ['health', 'Sağlık', 'Health'], ['energy', 'Kondisyon', 'Fitness'], ['morale', 'Motivasyon', 'Motivation'], ['speed', 'Hızlandırıcılar', 'Speed-ups'], ['prog', 'Antrenman ve Gözlemci', 'Training & Scout'], ['cos', 'Kozmetik Ürünler', 'Cosmetics'], ['inv', 'Envanterim', 'Inventory']];
export function Store() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const [got, setGot] = useState<any>(null); const [cat, setCat] = useState('feat');
  const today = new Date().getDate();
  const open = (pk: typeof PACKS[0]) => {
    if (s.diamonds < pk.cost) return notify(t('common.insufficient'));
    let pl: any;
    mut((x: G.Save) => { x.diamonds -= pk.cost; const rng = createRng(`pack:${Date.now()}`); const w = Object.values(pk.odds); const r = rng.next() * 100; let acc = 0, i = 0; for (; i < w.length; i++) { acc += w[i]; if (r < acc) break; }
      const ovr = Math.round(pk.lo + ((pk.hi - pk.lo) * (i + rng.next())) / w.length); pl = generatePlayer(rng.fork('x'), { gender: x.club.gender, ovr: Math.min(ovr, pk.hi), index: 100 + (Date.now() % 4000) }); pl.id = `PK${Date.now()}`; pl.contract.salary = 40; x.players.push(pl); });
    setGot(pl);
  };
  const ad = () => { if (s.adsDay === today && s.adsToday >= 5) return notify(t('store.adLimit')); mut((x: G.Save) => { if (x.adsDay !== today) { x.adsDay = today; x.adsToday = 0; } x.adsToday++; x.diamonds += 5; }); notify('+5 (test)'); };
  return (
    <Page title={t('store.title')} back>
      <div className="seg scroll">{CATS.map(([id, tr, en]) => <button key={id} className={cat === id ? 'on' : ''} style={{ whiteSpace: 'nowrap' }} onClick={() => setCat(id)}>{getLang() === 'tr' ? tr : en}</button>)}</div>
      {cat === 'feat' && <ProductPanel mode="store" only={['disciplinePack', 'treatPro', 'energyTeam', 'moraleTeam', 'speed24']} />}
      {cat === 'gold' && <GoldShop only="gold" />}{cat === 'trainBox' && <GoldShop only="cards" />}
      {cat === 'gems' && <>      <div className="card"><p className="sm" style={{ color: 'var(--gold)' }}>{t('store.demoNote')}</p><p className="sm mut">{t('store.noPayToWin')}</p></div>
      <div className="card"><h3>{t('store.ads')}</h3><button className="btn full" onClick={ad}>{I_AD} {t('store.adReward')} · {t('store.adLimit')} 5</button><p className="sm mut">{t('store.adNoMatch')}</p></div>
      <div className="card"><h3>{t('store.packs')}</h3>{PACKS.map((pk) => <div key={pk.id} className="plist"><div className="sp"><div className="bold">{t(`store.pack.${pk.id}`)}</div><div className="sm mut">{t('store.odds')}: {Object.entries(pk.odds).map(([k, v]) => `${k.split('/')[getLang() === 'tr' ? 0 : 1]} %${v}`).join(' · ')}</div></div><button className="btn sm" onClick={() => open(pk)}>{I_GEM}{pk.cost}</button></div>)}</div>
      <div className="card"><h3>{t('store.iap')}</h3>{['100', '550', t('store.removeAds'), t('store.seasonPass')].map((x) => <div key={x} className="plist"><span className="sp">{x}</span><button className="btn sm sec" disabled>{t('common.needsServer')}</button></div>)}</div>
</>}
      {cat === 'disc' && <ProductPanel mode="store" cat="discipline" />}{cat === 'health' && <ProductPanel mode="store" cat="health" />}{cat === 'energy' && <ProductPanel mode="store" cat="energy" />}{cat === 'morale' && <ProductPanel mode="store" cat="morale" />}{cat === 'speed' && <ProductPanel mode="store" cat="speed" />}{cat === 'prog' && <><ProductPanel mode="store" cat="training" /><ProductPanel mode="store" cat="scout" /></>}
      {cat === 'cos' && <div className="card"><p className="sm mut">{getLang() === 'tr' ? 'Kozmetik ürünler her iki modda da kullanılabilir ve sportif avantaj vermez.' : 'Cosmetics work in both modes and give no sporting advantage.'}</p><button className="btn full" onClick={() => go('skorx')}>SkorX {getLang() === 'tr' ? 'görünümleri' : 'cosmetics'}</button><button className="btn sec full" style={{ marginTop: 6 }} onClick={() => go('shop')}>{getLang() === 'tr' ? 'Kulüp mağazası (formalar)' : 'Club shop (kits)'}</button></div>}
      {cat === 'inv' && <ProductPanel mode="inv" />}
      {got && <PlayerDetail p={got} onClose={() => setGot(null)} />}
    </Page>
  );
}

export function Career() {
  const s = useSave(); const st = s.stats;
  return <Page title={t('career.title')} back><div className="card"><h3>{t('career.start')}</h3><div className="grid3 center sm"><span>{t('profile.total')}<br /><b>{st.played}</b></span><span>{t('profile.wins')}<br /><b>{st.won}</b></span><span>{t('profile.draws')}<br /><b>{st.drawn}</b></span><span>{t('profile.losses')}<br /><b>{st.lost}</b></span><span>{I_BALL}<br /><b>{st.gf}-{st.ga}</b></span><span>{I_TROPHY}<br /><b>{s.titles}</b></span></div></div>
    <div className="card"><h3>{t('career.goals')}</h3><p className="sm">• {t('league.up')}</p><p className="sm">• {t('mission.top5')}</p><p className="sm">• {t('stadium.title')}: {STADIUM_STAGES[s.stadiumStage].toLocaleString()}</p></div><p className="sm mut">{t('career.noEnd')} {t('career.bots')}</p></Page>;
}

const ACH = [{ id: 'firstWin', k: 'ach.firstWin', f: (s: G.Save) => s.stats.won, g: 1 }, { id: 'firstTitle', k: 'ach.firstTitle', f: (s: G.Save) => s.titles, g: 1 }, { id: 'goals100', k: 'ach.goals100', f: (s: G.Save) => s.stats.gf, g: 100 }, { id: 'wins100', k: 'ach.wins100', f: (s: G.Save) => s.stats.won, g: 100 },
  { id: 'm1000', k: 'ach.matches1000', f: (s: G.Save) => s.stats.played, g: 1000 }, { id: 'tm', k: 'ach.transferMaster', f: (s: G.Save) => s.stats.bought, g: 20 }, { id: 'st100k', k: 'ach.stadium100k', f: (s: G.Save) => s.stadiumStage + 1, g: 9 }, { id: 'team90', k: 'ach.team90', f: (s: G.Save) => Math.round(G.setupPower(G.mySetup(s)).effective), g: 90 }];
export function Achievements() {
  const s = useSave(), mut = useStore((x) => x.mutate);
  return <Page title={t('ach.title')} back>{ACH.map((a) => { const v = Math.min(a.f(s), a.g), done = v >= a.g, got = s.claimed.includes('A' + a.id); return <div className="card row" key={a.id}><div className="sp"><div className="bold sm">{t(a.k)}</div><Bar v={v} max={a.g} kind="g" /><div className="sm mut">{v}/{a.g}</div></div><button className="btn sm" disabled={!done || got} onClick={() => mut((x: G.Save) => { x.claimed.push('A' + a.id); x.diamonds += 10; G.addXp(x, 50); })}>{got ? t('ach.claimed') : done ? '+10' : t('ach.locked')}</button></div>; })}</Page>;
}

export function Profile() {
  const s = useSave(), go = useStore((x) => x.go), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const st = s.stats; const [pick, setPick] = useState<string | null>(null); const free = !s.avatar; const [lpick, setLpick] = useState<string | null>(null); const lfree = !s.club.logo;
  return <Page title={t('profile.title')} back><div className="card row">{s.avatar ? <Avatar id={s.avatar} size={72} /> : <Emblem club={s.club} size={64} />}<div className="sp"><b><UserName name={s.username} tag={(s.clan as any)?.tag} crest={s.clan?.crest} size={22} /></b> {s.guest && <Tag>{t('profile.guest')}</Tag>}<div className="sm mut">{t('xp.level')} {s.managerLevel}</div><div className="sm mut">{countryName(s.club.country)} · {leagueName(G.leagueOf(s.leagueId), getLang())}</div></div></div>
    <div className="card"><div className="grid3 center sm"><span>{t('profile.total')}<br /><b>{st.played}</b></span><span>{t('profile.winRate')}<br /><b>{st.played ? Math.round((st.won / st.played) * 100) : 0}%</b></span><span>{t('profile.trophies')}<br /><b>{s.trophies}</b></span></div></div>
    <div className="card"><h3>{t('avatar.title')}</h3><p className="sm mut">{free ? t('avatar.firstFree') : t('avatar.changeCost', { n: AVATAR_COST.toLocaleString() })}</p>
      <div className="crestgrid">{AVATARS.map(([id, nm]) => <button key={id} className={s.avatar === id ? 'on' : ''} onClick={() => id !== s.avatar && setPick(id)}><img src={asset(`avatars/${id}.png`)} alt={nm} /><small>{nm}</small></button>)}</div></div>
    <div className="card"><h3>{t('logo.title')}</h3><p className="sm mut">{lfree ? t('avatar.firstFree') : t('avatar.changeCost', { n: TEAM_LOGO_COST.toLocaleString() })}</p>
      <div className="crestgrid">{TEAM_LOGOS.map(([id, nm]) => <button key={id} className={s.club.logo === id ? 'on' : ''} onClick={() => id !== s.club.logo && setLpick(id)}><img src={asset(`team-logos/${id}.png`)} alt={nm} /><small>{nm}</small></button>)}</div></div>
    {lpick && <Modal onClose={() => setLpick(null)}><div className="center"><Emblem club={{ ...s.club, logo: lpick }} size={96} /><h3>{TEAM_LOGOS.find(([k]) => k === lpick)?.[1]}</h3><p className="sm">{lfree ? t('avatar.freeConfirm') : t('avatar.payConfirm', { n: TEAM_LOGO_COST.toLocaleString() })}</p>
      <div className="grid2"><button className="btn sec" onClick={() => setLpick(null)}>{t('common.cancel')}</button><button className="btn" disabled={!lfree && s.money < TEAM_LOGO_COST} onClick={() => { const r = mut((x: G.Save) => C.changeLogo(x, lpick, TEAM_LOGO_COST)); setLpick(null); notify(r.ok ? t('avatar.done') : t(r.err || 'common.error')); }}>{lfree ? t('avatar.choose') : <><Icon name="coin" size={14} /> {TEAM_LOGO_COST.toLocaleString()}</>}</button></div></div></Modal>}
    {pick && <Modal onClose={() => setPick(null)}><div className="center"><Avatar id={pick} size={96} /><h3>{AVATARS.find(([k]) => k === pick)?.[1]}</h3><p className="sm">{free ? t('avatar.freeConfirm') : t('avatar.payConfirm', { n: AVATAR_COST.toLocaleString() })}</p>
      <div className="grid2"><button className="btn sec" onClick={() => setPick(null)}>{t('common.cancel')}</button><button className="btn" disabled={!free && s.money < AVATAR_COST} onClick={() => { const r = mut((x: G.Save) => C.changeAvatar(x, pick, AVATAR_COST)); setPick(null); notify(r.ok ? t('avatar.done') : t(r.err || 'common.error')); }}>{free ? t('avatar.choose') : <><Icon name="coin" size={14} /> {AVATAR_COST.toLocaleString()}</>}</button></div></div></Modal>}
    <div className="card sm"><div>{t('profile.created')}: {new Date(s.createdAt).toLocaleDateString()}</div><div>{t('profile.clan')}: {s.clan ? `${s.clan.name} [${s.clan.tag}]` : t('profile.noClan')}</div><div>ID: {s.club.id}</div></div></Page>;
}
const countryName = (cc: string) => { const c = COUNTRIES.find((x) => x.cc === cc); return c ? (getLang() === 'tr' ? c.tr : c.en) : cc; };

export function Social() {
  const s = useSave();
  return <Page title={t('social.title')} nav><div className="card"><p className="sm">{t('social.needServer')}</p><label>{t('social.myCode')}</label><div className="chip">{(s.club.id + '-' + s.username).toUpperCase().slice(0, 12)} ({t('common.demo')})</div><p className="sm mut">{t('social.rewards')}</p></div></Page>;
}
export function Ranking() {
  const s = useSave(); const rows = G.standings(s);
  return <Page title={t('rank.title')} nav><div className="card" style={{ borderColor: 'var(--gold)' }}><p className="sm">{t('rank.notVerified')}</p></div><div className="card"><h3>{t('rank.local')}</h3>{rows.slice(0, 12).map((r, i) => { const c = G.clubDef(s, r.id); return <div className="plist" key={r.id}><b>{i + 1}</b><Emblem club={c} size={24} /><span className="sp sm">{c.name}{r.id === G.MY_ID ? ` (${t('rank.you')})` : ` · ${t('common.ai')}`}</span><b>{r.points}</b></div>; })}</div></Page>;
}
export function Online() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [url, setUrl] = useState(s.settings.serverUrl); const [st, setSt] = useState('');
  const test = async () => { setSt('...'); try { const r = await fetch(url.replace(/\/$/, '') + '/health'); const j = await r.json(); setSt(j.ok ? t('online.status.connected') : t('online.status.offline')); mut((x: G.Save) => { x.settings.serverUrl = url; }); } catch { setSt(t('online.status.offline')); } };
  return <Page title={t('online.title')} back><div className="card"><p className="sm" style={{ color: 'var(--gold)' }}>{t('online.demoHonesty')}</p><label>{t('online.server')}</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://oyun.alanadiniz.com" /><button className="btn full" style={{ marginTop: 8 }} onClick={test} disabled={!url}>{t('online.test')}</button>{st && <p>{st}</p>}<p className="sm mut">{t('online.vpsHint')} {t('online.needServer')}</p></div></Page>;
}

export function Settings() {
  const s = useSave(), mut = useStore((x) => x.mutate), reset = useStore((x) => x.reset), notify = useStore((x) => x.notify), go = useStore((x) => x.go);
  const [tAmt, setTAmt] = useState('1000000'); const [tab, setTab] = useState<'gen' | 'snd' | 'ntf' | 'game' | 'acct'>('gen');
  const tog = (k: keyof G.Settings, label: string) => <div className="row plist"><span className="sp">{t(label)}</span><button className={`btn sm ${(s.settings as any)[k] ? '' : 'sec'}`} onClick={() => mut((x: G.Save) => { (x.settings as any)[k] = !(x.settings as any)[k]; })}>{(s.settings as any)[k] ? 'ON' : 'OFF'}</button></div>;
  const H = ({ children }: { children: string }) => <div className="set-h">{children}</div>;
  return <Page title={t('settings.title')} back>
    <div className="set2">
    <nav className="set2-l" aria-label={getLang() === 'tr' ? 'Ayar kategorileri' : 'Settings categories'}>{([['gen', 'Genel ve Görünüm', 'General & Look', 'gear'], ['snd', 'Ses', 'Sound', 'megaphone'], ['ntf', 'Bildirimler', 'Notifications', 'bell'], ['acct', 'Hesap ve Veri', 'Account & Data', 'profile'], ...(DEV_BUILD ? [['game', 'Oyun / Test', 'Game / Test', 'star']] : [])] as const).map(([k, a, b, ic]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k as any)}><Icon name={ic as any} size={18} /><span>{getLang() === 'tr' ? a : b}</span></button>)}
      <div className="set2-sep" />{([['saveSafety', 'Güvenlik / Gizlilik', 'Security / Privacy', 'shield'], ['community', 'Topluluk', 'Community', 'friends'], ['autotd', 'Teknik ekip', 'Staff', 'staff'], ['support', 'Destek', 'Support', 'chat']] as const).map(([r, a, b, ic]) => <button key={r} className="lnk" onClick={() => go(r)}><Icon name={ic as any} size={18} /><span>{getLang() === 'tr' ? a : b}</span><i aria-hidden>›</i></button>)}</nav>
    <div className="set2-r">
    {tab === 'gen' && <>

      <div className="card setc">    <label>{t('settings.language')}</label><Select value={s.lang} onChange={(e) => { setLang(e.target.value); mut((x: G.Save) => { x.lang = e.target.value; }); }}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</Select>
      <H>{getLang() === 'tr' ? 'Görünüm' : 'Appearance'}</H><label>{getLang() === 'tr' ? 'Yazı boyutu' : 'Text size'}</label><div className="seg">{(['small', 'normal', 'large'] as const).map((z) => <button key={z} className={(s.settings.textScale || 'normal') === z ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.settings.textScale = z; })}>{getLang() === 'tr' ? { small: 'Küçük', normal: 'Normal', large: 'Büyük' }[z] : { small: 'Small', normal: 'Normal', large: 'Large' }[z]}</button>)}</div>
      <label>{t('settings.theme')}</label><div className="seg"><button className={s.settings.theme === 'system' ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.settings.theme = 'system'; })}>{getLang() === 'tr' ? 'Sistem' : 'System'}</button><button className={s.settings.theme === 'dark' ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.settings.theme = 'dark'; })}>{t('settings.dark')}</button><button className={s.settings.theme === 'light' ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.settings.theme = 'light'; })}>{t('settings.light')}</button></div>
      <label>{t('settings.quality')}</label><div className="seg">{(['high', 'medium', 'low'] as const).map((q) => <button key={q} className={s.settings.quality === q ? 'on' : ''} onClick={() => mut((x: G.Save) => { x.settings.quality = q; })}>{t(`settings.${q}`)}</button>)}</div>
      <label>{getLang() === 'tr' ? 'Kart efektleri' : 'Card effects'}</label><div className="seg">{(['low', 'normal', 'high'] as const).map((q) => <button key={q} className={((s.settings as any).cardFx || (s.settings.quality === 'medium' ? 'normal' : s.settings.quality === 'low' ? 'low' : 'high')) === q ? 'on' : ''} onClick={() => mut((x: G.Save) => { (x.settings as any).cardFx = q; })}>{getLang() === 'tr' ? (q === 'low' ? 'Düşük' : q === 'normal' ? 'Normal' : 'Yüksek') : q === 'low' ? 'Low' : q === 'normal' ? 'Normal' : 'High'}</button>)}</div>
      <H>{getLang() === 'tr' ? 'Arayüz tercihleri' : 'Interface'}</H>{tog('vibration', 'settings.vibration')}{tog('reduceMotion', 'settings.animations')}{tog('colorblind', 'settings.colorblind')}</div></>}
    {tab === 'snd' && <div className="card setc">
      <H>{getLang() === 'tr' ? 'Ses' : 'Sound'}</H>{(['master', 'crowd', 'fx', 'music'] as const).map((k) => { const v = s.settings.vol || { master: 0.8, crowd: 1, fx: 1, music: 0.7 }; return <div key={k} className="row plist"><span className="sp">{({ master: ['Genel ses', 'Master'], crowd: ['Tribün', 'Crowd'], fx: ['Efekt (düdük)', 'Effects'], music: ['Müzik', 'Music'] } as any)[k][getLang() === 'tr' ? 0 : 1]}</span><input type="range" min={0} max={1} step={0.05} value={v[k]} onChange={(ev) => { const nv = { ...v, [k]: Number(ev.target.value) }; setVolumes(nv); mut((x: G.Save) => { x.settings.vol = nv; }); }} /></div>; })}
      <p className="sm mut">{getLang() === 'tr' ? 'Sesler cihazda sentezlenir (harici kayıt/telif yok); uygulama arka plandayken sessiz.' : 'Sounds are synthesized on device (no external recordings); muted in background.'}</p>
      {tog('sound', 'settings.sound')}{tog('crowd', 'settings.crowd')}{([['whistle', 'Hakem düdüğü', 'Referee whistle'], ['goal', 'Gol sesleri', 'Goal sounds'], ['crowd', 'Tribün sesleri', 'Crowd sounds'], ['notif', 'Maç bildirim sesleri', 'Match notification sounds']] as const).map(([k, a, b]) => { const on = ((s.settings as any).snd || {})[k] !== false; return <div key={k} className="row plist"><span className="sp">{getLang() === 'tr' ? a : b}</span><button className={`btn sm ${on ? '' : 'sec'}`} onClick={() => mut((x: G.Save) => { const o = ((x.settings as any).snd ||= {}); o[k] = !on; })}>{on ? (getLang() === 'tr' ? 'Açık' : 'On') : (getLang() === 'tr' ? 'Kapalı' : 'Off')}</button></div>; })}
</div>}
    {tab === 'ntf' && <div className="card setc">
      <H>{getLang() === 'tr' ? 'Maç bildirimleri' : 'Match notifications'}</H><div className="col" style={{ gap: 6 }}>{(['detailed', 'compact', 'important', 'strip', 'off'] as const).map((m) => <button key={m} className={`btn sm ${(s.settings.matchNotif || 'compact') === m ? '' : 'sec'}`} style={{ textAlign: 'start' }} onClick={() => mut((x: G.Save) => { x.settings.matchNotif = m; })}>{getLang() === 'tr' ? { detailed: 'Ayrıntılı maç bildirimleri', compact: 'Kompakt maç bildirimleri', important: 'Yalnızca önemli olaylar', strip: 'Sadece canlı skor şeridinde göster', off: 'Maç bildirimlerini kapat' }[m] : { detailed: 'Detailed match notifications', compact: 'Compact match notifications', important: 'Important events only', strip: 'Show only in live score strip', off: 'Turn match notifications off' }[m]}</button>)}</div>
      <p className="sm mut">{getLang() === 'tr' ? 'Bildirimler kapalı olsa bile maç ve otomatik sezon çalışmaya devam eder.' : 'The match and auto season keep running even when notifications are off.'}</p>
<DeviceNotif />
{C.NOTIF_TYPES.map((n) => <div key={n} className="row plist"><span className="sp sm">{t(`notifT.${n}`)}</span><button className={`btn sm ${C.ensureEco(s).notifOff[n] ? 'sec' : ''}`} onClick={() => mut((x: G.Save) => { const o = C.ensureEco(x).notifOff; o[n] = !o[n]; })}>{C.ensureEco(s).notifOff[n] ? 'OFF' : 'ON'}</button></div>)}<p className="sm mut">{t('settings.fcmNote')}</p>
</div>}
    {tab === 'game' && <>{DEV_BUILD && <div className="card"><div className="row plist"><span className="sp"><b>{t('settings.testMode')}</b><br /><span className="sm mut">{t('settings.testModeInfo')}</span></span><button className={`btn sm ${(s.settings as any).testMode ? '' : 'sec'}`} onClick={() => mut((x: G.Save) => { Cards.setTestMode(x, !(x.settings as any).testMode); })}>{(s.settings as any).testMode ? t('common.on') : t('common.off')}</button></div>
      {G_isTest(s) && <><DevTimePanel s={s} /><button className="btn sm full" style={{ marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => Cards.grantTest(x)); notify(r.ok ? `+${r.n}` : '!'); }}>{t('menu.cards')}: +{Cards.TEST_GRANT} × {Cards.CARD_TYPES.length * Cards.QUALITIES.length}</button><button className="btn sm sec full" style={{ marginTop: 6 }} onClick={() => go('cards')}>{t('menu.cards')}</button>
        <div className="sm" style={{ marginTop: 8 }}><b>{getLang() === 'tr' ? 'Test kaynağı ekle (istediğin kadar)' : 'Add test resources (any amount)'}</b></div>
        <div className="row" style={{ gap: 6, marginTop: 4 }}><input className="inp" inputMode="numeric" style={{ flex: 1, minHeight: 44 }} value={tAmt} onChange={(e) => setTAmt(e.target.value.replace(/[^0-9]/g, ''))} placeholder="1000000" /></div>
        <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{([['money', 'TL'], ['gold', getLang() === 'tr' ? 'Altın' : 'Gold'], ['diamonds', getLang() === 'tr' ? 'Elmas' : 'Diamonds']] as const).map(([k, lb]) => <button key={k} className="btn sm" style={{ minHeight: 44 }} onClick={() => { const r = mut((x: G.Save) => Shop.grantTestResource(x, k, Number(tAmt))) as any; notify(r.ok ? `+${Number(tAmt).toLocaleString()} ${lb}` : '!'); }}>+ {lb}</button>)}</div>
        <div className="sm mut">{getLang() === 'tr' ? 'Test altını yalnız test modu açıkken harcanır.' : 'Test gold is only spendable while test mode is on.'}</div></>}</div>}
      {!DEV_BUILD && <div className="card setc"><div className="row plist"><span className="sp"><b>{t('settings.testMode')}</b><br /><span className="sm mut">{getLang() === 'tr' ? 'Test modu bu derlemede kapalı. Yalnızca geliştirme/önizleme derlemesinde (web önizleme zip) açılır; mağaza sürümünde gerçek ekonomi korunur.' : 'Test mode is off in this build. It only exists in the development/preview build; the store build keeps the real economy.'}</span></span><span className="btn sm sec" aria-disabled>{t('common.off')}</span></div></div>}
    </>}
    {tab === 'acct' && <>
    <div className="card"><h3>{t('settings.assets')}</h3><p className="sm mut">assets/LICENSES.md</p><p className="sm mut">{t('settings.version')}: 0.1.0 ({t('common.demo')})</p></div>
    <div className="card"><button className="btn sec full" onClick={() => { const b = new Blob([JSON.stringify(s)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'futbol-imparatorlugu-kayit.json'; a.click(); }}>{t('settings.export')}</button>
      <button className="btn danger full" style={{ marginTop: 8 }} onClick={() => { if (confirm(t('settings.resetConfirm'))) reset(); }}>{t('settings.reset')}</button></div></>}
    </div></div></Page>;
}

/** V3.4/12: cihaz bildirimi tercihleri — kategori aç/kapat, sessiz saatler, izin. Sistem kanal/izin ayarları önceliklidir. */
function DeviceNotif() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const tr = getLang() === 'tr'; const P = LNf.prefsOf(s); const [perm, setPerm] = useState<string>('…');
  useEffect(() => { void LNf.permission(false).then(setPerm); }, []);
  const ask = async () => { const r = await LNf.permission(true); setPerm(r); await LNf.ensureChannels(); notify(r === 'granted' ? (tr ? 'Bildirim izni verildi' : 'Permission granted') : r === 'unavailable' ? (tr ? 'Bu cihaz/tarayıcıda cihaz bildirimi yok; oyun içi merkez çalışır' : 'Device notifications unavailable here; in-app center works') : (tr ? 'İzin verilmedi; oyun içi merkez çalışır' : 'Not granted; in-app center still works')); };
  const set = (f: (n: LNf.NPrefs) => void) => mut((x: G.Save) => { f(LNf.prefsOf(x)); });
  return <div className="card"><b>{tr ? 'Cihaz bildirimleri' : 'Device notifications'}</b>
    <div className="row sm" style={{ gap: 8, margin: '6px 0' }}><span className="sp">{tr ? 'İzin' : 'Permission'}: {perm === 'granted' ? (tr ? 'verildi' : 'granted') : perm === 'denied' ? (tr ? 'reddedildi' : 'denied') : perm === 'unavailable' ? (tr ? 'bu ortamda yok' : 'n/a here') : (tr ? 'istenmedi' : 'not asked')}</span><button className="btn sm" onClick={ask}>{tr ? 'İzin iste' : 'Ask permission'}</button></div>
    {LNf.NCAT_KEYS.map((k) => <div key={k} className="row plist"><span className="sp sm">{LNf.NCAT_TR[k]}</span><button className={`btn sm ${P.cats[k] ? '' : 'sec'}`} aria-pressed={P.cats[k]} onClick={() => set((n) => { n.cats[k] = !n.cats[k]; })}>{P.cats[k] ? (tr ? 'Açık' : 'On') : (tr ? 'Kapalı' : 'Off')}</button></div>)}
    <div className="row plist"><span className="sp sm">{tr ? 'Sessiz saatler' : 'Quiet hours'} ({String(P.quiet.from).padStart(2, '0')}:00–{String(P.quiet.to).padStart(2, '0')}:00)</span><button className={`btn sm ${P.quiet.on ? '' : 'sec'}`} onClick={() => set((n) => { n.quiet.on = !n.quiet.on; })}>{P.quiet.on ? (tr ? 'Açık' : 'On') : (tr ? 'Kapalı' : 'Off')}</button></div>
    <p className="sm mut">{tr ? 'Cihazın Rahatsız Etmeyin ayarı ve sistem kanal ayarları önceliklidir. Sessiz saatte kalan hatırlatmalar sonradan tekrar gönderilmez. Bildirime dokunmak yalnızca ilgili ekranı açar.' : 'Device Do Not Disturb and system channel settings take priority. Reminders in quiet hours are not re-sent. Tapping a notification only opens the screen.'}</p></div>;
}
