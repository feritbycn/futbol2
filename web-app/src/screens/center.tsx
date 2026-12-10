import React, { useState } from 'react';
import { t } from '../i18n';
import { useStore } from '../game/store';
import { Icon, Modal } from '../ui/common';
import { SkorxLogo } from '../ui/brand';
import { Page } from './main';

type Item = [string, string, string]; // route, icon, label key
interface Cat { id: string; icon: string; items: Item[]; art: string }
export const CATS_CENTER: Cat[] = [
  { id: 'club', icon: 'shield', art: 'linear-gradient(135deg,#1d4ed8,#0b1c55 55%,#7c3aed)', items: [['fans', 'crowd', 'menu.fans'], ['reputation', 'badge', 'menu.rep'], ['news', 'news', 'menu.news'], ['away', 'clock', 'menu.away'], ['career', 'trend', 'more.career'], ['press', 'press', 'more.press']] },
  { id: 'finance', icon: 'coin', art: 'linear-gradient(135deg,#065f46,#06231f 60%,#b8860b)', items: [['finance', 'chart', 'menu.finance'], ['bank', 'coin', 'menu.bank'], ['sponsors', 'handshake', 'menu.sponsors'], ['shop', 'shirt', 'menu.shop'], ['store', 'store', 'more.store']] },
  { id: 'stadium', icon: 'stadium', art: 'stadium', items: [['stadium', 'stadium', 'more.stadium'], ['tickets', 'ticket', 'menu.tickets'], ['bizs', 'store', 'menu.bizs'], ['facilities', 'building', 'more.facilities'], ['staff', 'staff', 'more.staff']] },
  { id: 'football', icon: 'team', art: 'linear-gradient(135deg,#7c2d12,#1c0f08 60%,#2563eb)', items: [['team', 'team', 'nav.team'], ['worldMarket', 'swap', 'menu.worldMarket'], ['contracts', 'handshake', 'menu.contracts'], ['academy', 'team', 'menu.academy'], ['locker', 'team', 'menu.locker'], ['calendar', 'clock', 'menu.calendar'], ['discipline', 'redcard', 'menu.discipline'], ['fdk', 'redcard', 'menu.fdk'], ['health', 'injury', 'menu.health'], ['fitness', 'battery', 'menu.fitness'], ['board', 'star', 'menu.board'], ['careerHist', 'team', 'menu.careerHist'], ['awards', 'trophy', 'menu.awards'], ['legends', 'star', 'menu.legends'], ['national', 'team', 'menu.national'], ['jobs', 'clock', 'menu.jobs'], ['training', 'dumbbell', 'more.training'], ['development', 'star', 'menu.development'], ['transfer', 'swap', 'nav.transfer'], ['transferWindow', 'clock', 'menu.transferWindow'], ['guide', 'star', 'menu.guide'], ['watchlist', 'heart', 'menu.watchlist'], ['templates', 'formation', 'menu.templates'], ['fanClub', 'fans', 'menu.fanClub'], ['support', 'shield', 'menu.support'], ['goals', 'star', 'menu.goals'], ['cards', 'star', 'menu.cards'], ['loans', 'shield', 'menu.loans'], ['packs', 'star', 'menu.packs'], ['stock', 'team', 'menu.stock'], ['celebrate', 'trophy', 'menu.celebrate'], ['coachHub', 'staff', 'menu.coachHub'], ['wageReq', 'handshake', 'menu.wageReq'], ['emergency', 'warn', 'menu.emergency'], ['community', 'chat', 'menu.community'], ['seasonPass', 'star', 'menu.seasonPass'], ['favTeam', 'star', 'menu.favTeam'], ['autotd', 'clock', 'menu.autotd'], ['gmarket', 'swap', 'menu.gmarket'], ['tactics', 'tactics', 'menu.tactics'], ['formations', 'formation', 'menu.formations']] },
  { id: 'compete', icon: 'trophy', art: 'linear-gradient(135deg,#a16207,#1a1205 55%,#1d4ed8)', items: [['league', 'table', 'more.table'], ['cups', 'trophy', 'menu.cups'], ['cupMuseum', 'medal', 'menu.cupMuseum'], ['ranking', 'trophy', 'nav.ranking'], ['achievements', 'medal', 'more.achievements'], ['online', 'globe', 'more.online'], ['skorx', 'skx', 'SkorX']] },
  { id: 'social', icon: 'chat', art: 'linear-gradient(135deg,#be185d,#2a0a1c 60%,#2563eb)', items: [['social', 'chat', 'nav.social'], ['friends', 'chat', 'menu.friends'], ['clan', 'shield', 'nav.clan'], ['clanContrib', 'shield', 'menu.clanContrib'], ['globalRank', 'trophy', 'menu.globalRank'], ['clanCalendar', 'clock', 'menu.clanCalendar'], ['myTeams', 'shield', 'menu.myTeams'], ['officialSquad', 'shield', 'menu.officialSquad'], ['assistant', 'tactics', 'menu.assistant'], ['profile', 'profile', 'profile.title'], ['settings', 'gear', 'more.settings'], ['saveSafety', 'gear', 'menu.saveSafety']] },
];
const lab = (k: string) => (k === 'SkorX' ? 'SkorX' : t(k));

export function Center() {
  const go = useStore((x) => x.go), root = useStore((x) => x.root); const [q, setQ] = useState(''); const [open, setOpen] = useState<Cat | null>(null);
  const nav = (r: string) => { setOpen(null); (['team', 'matches', 'clan', 'home'].includes(r) ? root : go)(r); };
  const all = CATS_CENTER.flatMap((c) => c.items.map((i) => ({ i, c })));
  const hits = q.trim() ? all.filter(({ i }) => lab(i[2]).toLowerCase().includes(q.trim().toLowerCase())) : [];
  return (
    <Page title={t('center.title')} nav>
      <p className="sm mut" style={{ margin: '0 0 8px' }}>{t('center.sub')}</p>
      <div className="csearch"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('center.search')} /></div>
      {q.trim() ? <div className="card">{hits.length === 0 && <p className="sm mut">{t('center.none')}</p>}{hits.map(({ i, c }) => <button key={i[0]} className="trow2" onClick={() => nav(i[0])}><Icon name={i[1]} size={20} /><div className="sp"><b>{lab(i[2])}</b><small>{t(`center.${c.id}`)}</small></div><i>›</i></button>)}</div> : <>
        <button className="skx-hero" style={{ width: '100%', marginBottom: 10, cursor: 'pointer', textAlign: 'start' }} onClick={() => go('skorx')}><div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}><SkorxLogo height={30} /><small className="mut">{t('skx.tagline')}</small></div></button>
        <div className="ccats">{CATS_CENTER.map((c) => <button key={c.id} className="ccat" onClick={() => setOpen(c)}>
          <div className="cart" style={c.art === 'stadium' ? { backgroundImage: 'linear-gradient(180deg,transparent 40%,#050b22cc),url(./assets/stadium-assets/stadium_6_50000.webp)' } : { background: c.art }}><Icon name={c.icon} size={46} /></div>
          <div className="cmeta"><b><Icon name={c.icon} size={14} /> {t(`center.${c.id}`)}</b><small>{t(`center.${c.id}.sub`)}</small></div></button>)}</div></>}
      {open && <Modal onClose={() => setOpen(null)}><h3 style={{ marginTop: 0 }}><Icon name={open.icon} size={18} /> {t(`center.${open.id}`)}</h3>
        {open.items.map(([r, ic, k]) => <button key={r} className="trow2" onClick={() => nav(r)}><Icon name={ic} size={20} /><div className="sp"><b>{lab(k)}</b></div><i>›</i></button>)}</Modal>}
    </Page>
  );
}
