import React, { useState } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { getLang } from '../i18n';
import { Page } from './main';
import { Emblem } from '../ui/common';
import { TrophyImg } from '../ui/TrophyImg';
import { teamProfile, compRate, pctText, COMP_KEYS, type CompKey } from '../game/achProfile';
import { CUP_NAME_TR } from '../game/cups';
import { Select } from '../ui/Select';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nameOf = (k: CompKey) => (k === 'league' ? L('Lig şampiyonluğu', 'League title') : CUP_NAME_TR[k]);
/** Takım başarı profili (salt okunur). Oranlar gerçek arşivden; payda 0 → "Henüz yok"; eksik veri → "kayıt eksik". Gizli bilgi yok. */
export function TeamProfileScreen() {
  const s = useStore((x) => x.save as G.Save); const p = teamProfile(s); const tr = getLang() === 'tr';
  const [fComp, setFComp] = useState<'all' | CompKey>('all'); const seasons = [...new Set(p.history.map((h) => h.season))].sort((a, b) => b - a); const [fSeason, setFSeason] = useState<number | 'all'>('all');
  const rows = p.history.filter((h) => (fComp === 'all' || h.comp === fComp) && (fSeason === 'all' || h.season === fSeason));
  return <Page title={L('Takım başarı profili', 'Team achievements')} back>
    {p.demo && <div className="card sm" style={{ borderColor: '#f59e0b' }}>{L('Bu hesap demo/tek oyunculu: geçmiş, çevrimiçi gerçek başarı sayılmaz.', 'Demo/single-player account: history is not an online verified record.')}</div>}
    <div className="card row" style={{ gap: 10 }}><Emblem club={s.club} size={54} /><div className="sp"><b>{p.identity.clubName}</b><div className="sm mut">{p.identity.manager} · {L('Seviye', 'Level')} {p.identity.level} · {p.identity.leagueName} ({L('kademe', 'tier')} {p.identity.tier})</div><div className="sm">{L('Toplam kupa', 'Total trophies')}: <b>{p.trophyTotal}</b></div></div></div>
    <div className="card"><b>{L('Kupa dolabı', 'Cabinet')}</b><div className="tcab">{COMP_KEYS.map((k) => <div key={k} className={`tcab-i ${p.trophies[k] ? 'won' : ''}`}><TrophyImg kind={k} size={64} dim={!p.trophies[k]} fx={false} /><b>{nameOf(k)}</b><span className="sm">× {p.trophies[k]}</span><small className="mut">{L('Katılım', 'Entries')} {p.participations[k]} · {pctText(compRate(p, k), tr)}</small></div>)}</div>
      {p.leagueTitlesByTier.length > 0 && <div className="sm" style={{ marginTop: 6 }}>{L('Lig şampiyonlukları (kademe bazlı)', 'League titles by tier')}: {p.leagueTitlesByTier.map((x) => `${x.tier === null ? L('kayıt eksik', 'missing') : `${x.tier}. ${L('kademe', 'tier')}`}: ${x.n}`).join(' · ')}</div>}</div>
    <div className="card sm"><b>{L('Oranlar', 'Rates')}</b><div>{L('Şampiyonluk oranı', 'Title rate')}: {pctText(p.rates.championship, tr)}</div><div>{L('Maç galibiyet oranı', 'Match win rate')}: {pctText(p.rates.matchWin, tr)}{p.rates.matchWinMissing ? ` (${L('kayıt eksik', 'records incomplete')})` : ''}</div><div>{L('Final kazanma oranı', 'Final win rate')}: {pctText(p.rates.finalWin, tr)} ({p.records.finalsWon}/{p.records.finalsPlayed})</div>
      <div>{L('En uzun üst üste lig şampiyonluğu', 'Longest title streak')}: {p.records.longestTitleStreak || L('Henüz yok', 'None yet')}</div><div>{L('En yüksek sezon puanı', 'Best season points')}: {p.records.bestSeasonPoints ?? L('Henüz yok', 'None yet')} · {L('en çok gol', 'most goals')}: {p.records.bestSeasonGoals ?? L('Henüz yok', 'None yet')}</div>
      <div className="mut">{L('Yenilmezlik serisi: kayıt eksik. ', 'Unbeaten run: record missing. ')}{p.records.tourLegsNote}</div></div>
    <div className="card"><b>{L('Katılım geçmişi', 'History')}</b>
      <div className="row2" style={{ gap: 6, flexWrap: 'wrap', margin: '6px 0' }}><Select value={fComp} onChange={(e) => setFComp(e.target.value as any)} style={{ minHeight: 44 }}><option value="all">{L('Tüm organizasyonlar', 'All competitions')}</option>{COMP_KEYS.map((k) => <option key={k} value={k}>{nameOf(k)}</option>)}</Select>
        <Select value={String(fSeason)} onChange={(e) => setFSeason(e.target.value === 'all' ? 'all' : Number(e.target.value))} style={{ minHeight: 44 }}><option value="all">{L('Tüm sezonlar', 'All seasons')}</option>{seasons.map((x) => <option key={x} value={x}>{L('Sezon', 'Season')} {x}</option>)}</Select></div>
      {rows.length === 0 && <div className="sm mut">{L('Henüz tamamlanmış katılım yok.', 'No completed entries yet.')}</div>}
      {rows.map((h, i) => <div key={i} className="row2 sm" style={{ margin: '3px 0' }}><span>{L('Sezon', 'Season')} {h.season} · {nameOf(h.comp)}</span><span className="sp" /><b>{h.place}</b>{h.opp ? <span className="mut"> · {G.clubDef(s, h.opp).short} {h.score || ''}</span> : null}</div>)}</div>
  </Page>;
}
