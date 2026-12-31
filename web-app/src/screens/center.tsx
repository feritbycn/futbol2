import { useSubPage } from '../game/friendsLive';
import React, { useState } from 'react';
import { t, getLang } from '../i18n';
import { useStore } from '../game/store';
import { Icon, asset } from '../ui/common';
import { SkorxLogo } from '../ui/brand';
import { Page } from './main';
import { isOff, useGatesTick } from '../game/screenGate';
import { CENTER_CATS, ROUTE_LABEL, centerLoc, searchRoutes } from '../game/centerMap';
import { ROUTE_MAP } from '../game/routeMap';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const lab = (k: string) => (k === 'SkorX' ? 'SkorX' : t(k));
const MAINS = ['team', 'matches', 'clan', 'home', 'transfer'];
/** Ana menüye ait route'lar kök ekran olarak, diğerleri alt sayfa olarak açılır. */
export function openRoute(go: (r: string, p?: any) => void, root: (r: string) => void, r: string) { (MAINS.includes(r) ? root : go)(r); }
/** Kulüp Merkezi: 6 resimli kategori; seçim tam sayfa yönetim merkezi (sekmeli) açar. */
export function Center() {
  useGatesTick(); const go = useStore((x) => x.go), root = useStore((x) => x.root); const [q, setQ] = useState('');
  const hits = searchRoutes(q, lab).filter((h) => !isOff(h.route));
  return (
    <Page title={t('center.title')} nav>
      <div className="csrow"><div className="csearch"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('center.search')} aria-label={t('center.search')} /></div>
        {!isOff('calendar') && <button className="skx-btn cal-btn" onClick={() => go('calendar')} aria-label="Kariyer Takvimi" title="Kariyer Takvimi"><Icon name="clock" size={24} /><small>Takvim</small></button>}</div>
      {q.trim() ? <div className="card">{hits.length === 0 && <p className="sm mut">{t('center.none')}</p>}{hits.map((h) => <button key={h.route} className="trow2" onClick={() => openRoute(go, root, h.route)}><Icon name={ROUTE_LABEL[h.route][0]} size={20} /><div className="sp"><b>{h.text}</b><small className="mut"> {(() => { const c = centerLoc(h.route); return c ? `${getLang() === 'tr' ? c.cat.tr : c.cat.en} › ${getLang() === 'tr' ? c.tab.tr : c.tab.en}` : `${ROUTE_MAP[h.route]?.main} › ${ROUTE_MAP[h.route]?.tab}`; })()}</small></div><i>›</i></button>)}</div> : <>
        <div className="ccats">{CENTER_CATS.map((c) => <button key={c.id} className="ccat" onClick={() => go('centerHub', { cat: c.id })}>
          <div className="cart" style={c.art === 'stadium' ? { backgroundImage: 'linear-gradient(180deg,transparent 40%,#050b22cc),url(./assets/stadium-assets/stadium_6_50000.webp)' } : { background: c.art }}><Icon name={c.icon} size={34} /></div>
          <div className="cmeta"><b><Icon name={c.icon} size={14} /> {L(c.tr, c.en)}</b><small>{L(c.subTr, c.subEn)}</small></div></button>)}</div></>}
    </Page>
  );
}
/** Tam sayfa yönetim merkezi: sol sekmeler, sağda o sekmenin işlevleri (mevcut ekranlara gider). */
export function CenterHub() {
  useGatesTick(); const go = useStore((x) => x.go), root = useStore((x) => x.root), params = (useStore((x) => x.params) || {}) as { cat?: string; tab?: string };
  const cat = CENTER_CATS.find((c) => c.id === params.cat) || CENTER_CATS[0]; const [tab, setTab] = useState(params.tab || cat.tabs[0].id); useSubPage('centerHub', `${cat.id}.${tab}`); const cur = cat.tabs.find((x) => x.id === tab) || cat.tabs[0];
  return (
    <Page title={L(cat.tr, cat.en)} nav>
      <div className="chub">
        <div className="chub-tabs" role="tablist">{cat.tabs.filter((x) => x.routes.some((r) => !isOff(r))).map((x) => <button key={x.id} role="tab" aria-selected={x.id === cur.id} className={`chip${x.id === cur.id ? ' on' : ''}`} onClick={() => setTab(x.id)}>{L(x.tr, x.en)}</button>)}</div>
        <div className="chub-body card">{cur.routes.filter((r) => !isOff(r)).map((r) => <button key={r} className="trow2" onClick={() => openRoute(go, root, r)}><Icon name={ROUTE_LABEL[r][0]} size={22} /><div className="sp"><b>{lab(ROUTE_LABEL[r][1])}</b></div><i>›</i></button>)}</div>
      </div>
    </Page>
  );
}
