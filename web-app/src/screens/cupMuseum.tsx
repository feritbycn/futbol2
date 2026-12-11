// 29/64 kupa müzesi: her kupa için özgün (kodla çizilmiş) görsel; kişisel ve klan ayrımı; sezon/rakip/skor/kadro/gol-asist/lig sırası; kalıcı rozet ve yıldız GERÇEK sonuçtan.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as Cups from '../game/cups';
import { api } from '../game/online';
import { Modal } from '../ui/common';
import { SeasonCelebration } from '../ui/SeasonCelebration';
import { achievements as SFa } from '../game/seasonFlow';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const TIER_COL: Record<string, [string, string]> = { gold: ['#f6d365', '#b8860b'], silver: ['#e5e7eb', '#8b95a5'], bronze: ['#e0a070', '#8a4b1f'] };
export const tierOf = (place: string) => (place === 'champion' ? 'gold' : place === 'final' ? 'silver' : place === 'semi' ? 'bronze' : null);
const PLACE_TR: Record<string, string> = { champion: 'Şampiyon', final: 'Finalist', semi: 'Yarı finalist' };
/** Özgün kupa çizimleri: her kupa türü farklı silüet (gerçek kupaların kopyası değil). */
export function TrophyArt({ kind, tier = 'gold', size = 72 }: { kind: string; tier?: string; size?: number }) {
  const [c1, c2] = TIER_COL[tier] || TIER_COL.gold; const id = `tg${kind}${tier}`;
  const shape: Record<string, React.ReactNode> = {
    national: <><path d="M20 14h40v22c0 14-9 22-20 26-11-4-20-12-20-26z" fill={`url(#${id})`} /><path d="M40 22l4 9 10 1-7.5 6.5 2.5 9.5-9-5-9 5 2.5-9.5L26 32l10-1z" fill="#fff" opacity=".85" /><rect x="28" y="64" width="24" height="6" rx="2" fill={c2} /></>,
    champions: <><path d="M24 12h32l-3 26c-1 8-7 12-13 12s-12-4-13-12z" fill={`url(#${id})`} /><circle cx="40" cy="26" r="7" fill="#fff" opacity=".85" /><path d="M24 16c-9 0-9 14 0 15M56 16c9 0 9 14 0 15" stroke={c2} strokeWidth="3" fill="none" /><rect x="35" y="50" width="10" height="10" fill={c2} /><rect x="26" y="60" width="28" height="8" rx="2" fill={c2} /></>,
    europe: <><path d="M26 14h28v20c0 10-6 16-14 16s-14-6-14-16z" fill={`url(#${id})`} /><path d="M18 22c0 10 6 14 10 14M62 22c0 10-6 14-10 14" stroke={c2} strokeWidth="3" fill="none" /><path d="M30 24h20M30 30h20" stroke="#fff" opacity=".7" strokeWidth="2" /><rect x="36" y="50" width="8" height="12" fill={c2} /><rect x="24" y="62" width="32" height="7" rx="2" fill={c2} /></>,
    continents: <><circle cx="40" cy="30" r="17" fill={`url(#${id})`} /><path d="M26 28c6-4 10 2 14-2s8 2 14-1M28 38c6 2 8-3 12-1s8 4 12 0" stroke="#fff" opacity=".7" strokeWidth="2" fill="none" /><rect x="36" y="47" width="8" height="12" fill={c2} /><rect x="26" y="59" width="28" height="8" rx="3" fill={c2} /></>,
    world: <><path d="M40 6l7 16-7 28-7-28z" fill={`url(#${id})`} /><circle cx="40" cy="50" r="8" fill={c2} /><path d="M22 52c0-12 8-20 18-20s18 8 18 20" stroke={c1} strokeWidth="3" fill="none" /><rect x="24" y="62" width="32" height="8" rx="2" fill={c2} /></>,
    league: <><path d="M40 8l22 8v18c0 16-10 26-22 32-12-6-22-16-22-32V16z" fill={`url(#${id})`} /><path d="M26 24c0 16 6 24 14 28M54 24c0 16-6 24-14 28" stroke="#fff" opacity=".7" strokeWidth="2" fill="none" /><path d="M40 22l3.5 8 8.5.5-6.5 5.5 2 8.5-7.5-4.5-7.5 4.5 2-8.5-6.5-5.5 8.5-.5z" fill="#fff" opacity=".9" /></>,
  };
  return <svg viewBox="0 0 80 76" width={size} height={size * 0.95} role="img" aria-label={kind}><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient></defs>{shape[kind] || shape.national}</svg>;
}
export const badgeOf = (golds: number) => (golds >= 10 ? 'Efsane' : golds >= 5 ? 'Altın yıldız' : golds >= 3 ? 'Gümüş yıldız' : golds >= 1 ? 'Bronz yıldız' : '—');
export function CupMuseum() {
  const s = useStore((x) => x.save as G.Save); const cs = Cups.cupsOf(s); const [scope, setScope] = useState<'me' | 'clan'>('me'); const [det, setDet] = useState<Cups.CupRecord | null>(null); const [rep, setRep] = useState<number | null>(null); const [clan, setClan] = useState<any>(null);
  useEffect(() => { if (scope !== 'clan') return; let ok = true; api<any>('GET', '/api/clan/museum').then((r) => ok && setClan(r.ok ? r.data : { error: (r as any).data?.error || 'offline' })); return () => { ok = false; }; }, [scope]);
  const mine = [...cs.archive].sort((a, b) => b.season - a.season); const golds = mine.filter((a) => a.place === 'champion').length;
  const nm = (id: string) => G.clubDef(s, id).name;
  return <Page title={L('Kupa müzesi', 'Trophy museum')} back>
    <div className="row2" style={{ gap: 6, margin: '6px 0' }}><button className={`btn sm ${scope === 'me' ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setScope('me')}>{L('Kişisel (takım)', 'Personal (team)')}</button><button className={`btn sm ${scope === 'clan' ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setScope('clan')}>{L('Klan', 'Clan')}</button></div>
    {scope === 'me' && <><div className="card"><b>{L('Başarı rozeti', 'Achievement badge')}: {badgeOf(golds)}</b><div className="sm mut">{'★'.repeat(Math.min(5, golds))}{'☆'.repeat(5 - Math.min(5, golds))} • {golds} {L('şampiyonluk', 'titles')} • {mine.filter((a) => a.place === 'final').length} {L('final', 'finals')}</div></div>
      {mine.length === 0 && <div className="card sm mut">{L('Henüz kupa yok: kupa kayıtları gerçek sonuçlardan yazılır.', 'No trophies yet: records are written from real results.')}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>{mine.filter((a) => tierOf(a.place)).map((a) => <button key={a.id} className="card" style={{ textAlign: 'center', minHeight: 44 }} onClick={() => setDet(a)}><TrophyArt kind={a.cup} tier={tierOf(a.place)!} /><div className="sm"><b>{Cups.CUP_NAME_TR[a.cup]}</b></div><div className="sm mut">{L('Sezon', 'Season')} {a.season} • {PLACE_TR[a.place]}</div></button>)}</div>
      <div className="card"><b>{L('Geçmiş sezonlar (arşiv)', 'Past seasons (archive)')}</b>{mine.map((a) => <div key={a.id} className="row2 sm" style={{ margin: '3px 0' }}><span>{L('Sezon', 'Season')} {a.season} • {Cups.CUP_NAME_TR[a.cup]}</span><span className="sp" /><span>{a.place === 'champion' ? 'Altın' : a.place === 'final' ? 'Gümüş' : a.place === 'semi' ? 'Bronz' : L('Katılım', 'Entered')}</span><button className="btn sm sec" style={{ minHeight: 44, marginLeft: 6 }} onClick={() => setDet(a)}>{L('İncele', 'View')}</button></div>)}</div></>}
    {scope === 'clan' && <div className="card">{!clan ? <div className="sm mut">{L('Yükleniyor…', 'Loading…')}</div> : clan.error ? <div className="sm mut">{clan.error === 'no_clan' ? L('Klan yok.', 'No clan.') : L('Çevrimdışı: klan müzesi sunucudan okunur.', 'Offline: the clan museum is read from the server.')}</div> : <>
      <b>{clan.clan.name}</b><div className="sm mut">{'★'.repeat(clan.stars)}{'☆'.repeat(5 - clan.stars)} • {clan.totals.gold} {L('altın', 'gold')} • {clan.totals.silver} {L('gümüş', 'silver')} • {clan.totals.bronze} {L('bronz', 'bronze')}</div>
      {clan.trophies.length === 0 && <div className="sm mut">{L('Klan henüz turnuva tamamlamadı.', 'No finished tournaments yet.')}</div>}
      {clan.trophies.map((t: any) => <div key={t.tourId} className="row2 sm" style={{ margin: '8px 0' }}><TrophyArt kind={t.kind === 'champions' || t.kind === 'europe' || t.kind === 'continents' || t.kind === 'world' ? t.kind : 'national'} tier={t.medal || 'bronze'} size={48} /><span style={{ marginLeft: 8 }}><b>{t.name}</b> • {t.rank}. {L('sıra', 'place')}{t.final ? ` • ${L('final', 'final')} ${t.final.opp || ''} ${t.final.score}${t.final.pens ? ` (${t.final.pens})` : ''}` : ''}<br /><span className="mut">{t.roster.length ? `${L('Kadro', 'Roster')}: ${t.roster.join(', ')}` : ''}</span></span></div>)}</>}</div>}
    {det && <Modal onClose={() => setDet(null)}><div style={{ textAlign: 'center' }}><TrophyArt kind={det.cup} tier={tierOf(det.place) || 'bronze'} size={96} /><b>{Cups.CUP_NAME_TR[det.cup]} • {L('Sezon', 'Season')} {det.season}</b></div>
      <div className="sm" style={{ margin: '6px 0' }}>{PLACE_TR[det.place] || L('Katılım', 'Entered')}{det.opp ? ` • ${nm(det.opp)} ${det.score || ''}` : ''}</div>
      {det.league && <div className="sm">{L('Lig sırası', 'League rank')}: {det.league.rank} • {det.league.pts} {L('puan', 'pts')}</div>}
      {det.squad && det.squad.length > 0 && <div className="sm" style={{ marginTop: 6 }}><b>{L('Şampiyon kadro / ilk 11', 'Squad / starting XI')}</b><br />{det.squad.map((p) => `${p.name} (${p.pos})`).join(', ')}</div>}
      {det.scorers && det.scorers.length > 0 && <div className="sm" style={{ marginTop: 6 }}><b>{L('Gol / asist', 'Goals / assists')}</b><br />{det.scorers.map((p) => `${p.name} ${p.goals}G ${p.assists}A`).join(' • ')}</div>}
      {det.cup === 'league' && det.place === 'champion' && <button className="btn sec full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => { setRep(det.season); setDet(null); }}>{L('Kutlamayı tekrar izle', 'Replay celebration')}</button>}
      <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setDet(null)}>{L('Kapat', 'Close')}</button></Modal>}
    {rep != null && (() => { const a = SFa(s).find((x) => x.season === rep && x.kind === 'champion') || ({ id: 'r', season: rep, kind: 'champion', rank: 1, clubName: s.club.name, leagueName: G.leagueOf(s.leagueId).names, prize: 0, prizeType: 'championPrize' } as any); return <SeasonCelebration ach={a} credited replay onDone={() => setRep(null)} />; })()}
  </Page>;
}
