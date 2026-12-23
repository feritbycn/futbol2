// 29/64 kupa müzesi: her kupa için özgün (kodla çizilmiş) görsel; kişisel ve klan ayrımı; sezon/rakip/skor/kadro/gol-asist/lig sırası; kalıcı rozet ve yıldız GERÇEK sonuçtan.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as Cups from '../game/cups';
import { api } from '../game/online';
import { Modal } from '../ui/common';
import { CupHistory } from '../ui/CupTable';
import { TrophyImg, TROPHY_KINDS } from '../ui/TrophyImg';
import { SeasonCelebration } from '../ui/SeasonCelebration';
import { achievements as SFa } from '../game/seasonFlow';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const TIER_COL: Record<string, [string, string]> = { gold: ['#f6d365', '#b8860b'], silver: ['#e5e7eb', '#8b95a5'], bronze: ['#e0a070', '#8a4b1f'] };
export const tierOf = (place: string) => (place === 'champion' ? 'gold' : place === 'final' ? 'silver' : place === 'semi' ? 'bronze' : null);
const HOW: Record<string, [string, string]> = { league: ['Ligi 1. sırada bitir.', 'Finish 1st in the league.'], national: ['Ulusal Kupa finalini kazan.', 'Win the National Cup final.'], continents: ['Lig sonunda hak kazan ve Kıtalar Kupası finalini kazan.', 'Qualify via the league and win the final.'], europe: ['Lig sonunda hak kazan ve Avrupa Elit finalini kazan.', 'Qualify via the league and win the final.'], champions: ['Lig sonunda üst sıralarda bitir ve Şampiyonlar Arenası finalini kazan.', 'Finish near the top and win the final.'], world: ['Şampiyonlar Arenası\'nı kazanarak hak kazan, sonra Dünya Kulüpler Kupası finalini kazan.', 'Win the Champions Arena to qualify, then win the final.'] };
const PLACE_TR: Record<string, string> = { champion: 'Şampiyon', final: 'Finalist', semi: 'Yarı finalist' };
/** Özgün kupa çizimleri: her kupa türü farklı silüet (gerçek kupaların kopyası değil). */
export function TrophyArt({ kind, tier = 'gold', size = 72 }: { kind: string; tier?: string; size?: number }) { return <TrophyImg kind={kind} tier={tier} size={size} fx={size >= 90} />; }
export const badgeOf = (golds: number) => (golds >= 10 ? 'Efsane' : golds >= 5 ? 'Altın yıldız' : golds >= 3 ? 'Gümüş yıldız' : golds >= 1 ? 'Bronz yıldız' : '—');
export function CupMuseum() {
  const s = useStore((x) => x.save as G.Save); const cs = Cups.cupsOf(s); const [scope, setScope] = useState<'me' | 'clan'>('me'); const [det, setDet] = useState<Cups.CupRecord | null>(null); const [info, setInfo] = useState<string | null>(null); const [rep, setRep] = useState<number | null>(null); const [clan, setClan] = useState<any>(null);
  useEffect(() => { if (scope !== 'clan') return; let ok = true; api<any>('GET', '/api/clan/museum').then((r) => ok && setClan(r.ok ? r.data : { error: (r as any).data?.error || 'offline' })); return () => { ok = false; }; }, [scope]);
  const mine = [...cs.archive].sort((a, b) => b.season - a.season); const golds = mine.filter((a) => a.place === 'champion').length;
  const nm = (id: string) => G.clubDef(s, id).name;
  return <Page title={L('Kupa müzesi', 'Trophy museum')} back>
    <div className="fbar"><div className="seg"><button className={scope === 'me' ? 'on' : ''} onClick={() => setScope('me')}>{L('Kişisel (takım)', 'Personal (team)')}</button><button className={scope === 'clan' ? 'on' : ''} onClick={() => setScope('clan')}>{L('Klan', 'Clan')}</button></div></div>
    {scope === 'me' && <div className="card span2"><b>{L('Kupa dolabı', 'Trophy cabinet')}</b><div className="tcab">{TROPHY_KINDS.map((k) => { const n = cs.archive.filter((a) => a.cup === k && a.place === 'champion').length; const last = [...cs.archive].reverse().find((a) => a.cup === k && a.place === 'champion'); return <button key={k} className={`tcab-i ${n ? 'won' : ''}`} onClick={() => setInfo(k)} aria-label={k}><TrophyImg kind={k} size={84} dim={!n} fx={!!n} /><b>{k === 'league' ? L('Lig şampiyonluğu', 'League title') : Cups.CUP_NAME_TR[k]}</b><span className="sm">{n ? `× ${n}` : '0'}</span>{last && <small className="mut">{L('Son', 'Last')}: {L('Sezon', 'Season')} {last.season}</small>}</button>; })}</div></div>}
    {scope === 'me' && <><div className="card"><b>{L('Başarı rozeti', 'Achievement badge')}: {badgeOf(golds)}</b><div className="sm mut">{'★'.repeat(Math.min(5, golds))}{'☆'.repeat(5 - Math.min(5, golds))} • {golds} {L('şampiyonluk', 'titles')} • {mine.filter((a) => a.place === 'final').length} {L('final', 'finals')}</div></div>
      {mine.length === 0 && <div className="card sm mut">{L('Henüz kupa yok: kupa kayıtları gerçek sonuçlardan yazılır.', 'No trophies yet: records are written from real results.')}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>{mine.filter((a) => tierOf(a.place)).map((a) => <button key={a.id} className="card" style={{ textAlign: 'center', minHeight: 44 }} onClick={() => setDet(a)}><TrophyArt kind={a.cup} tier={tierOf(a.place)!} /><div className="sm"><b>{Cups.CUP_NAME_TR[a.cup]}</b></div><div className="sm mut">{L('Sezon', 'Season')} {a.season} • {PLACE_TR[a.place]}</div></button>)}</div>
      <div className="card span2"><b>{L('Geçmiş sezonlar (arşiv)', 'Past seasons (archive)')}</b><CupHistory onPick={setDet} /></div></>}
    {scope === 'clan' && <div className="card">{!clan ? <div className="sm mut">{L('Yükleniyor…', 'Loading…')}</div> : clan.error ? <div className="sm mut">{clan.error === 'no_clan' ? L('Klan yok.', 'No clan.') : L('Çevrimdışı: klan müzesi sunucudan okunur.', 'Offline: the clan museum is read from the server.')}</div> : <>
      <b>{clan.clan.name}</b><div className="sm mut">{'★'.repeat(clan.stars)}{'☆'.repeat(5 - clan.stars)} • {clan.totals.gold} {L('altın', 'gold')} • {clan.totals.silver} {L('gümüş', 'silver')} • {clan.totals.bronze} {L('bronz', 'bronze')}</div>
      <div className="sm">{L('Katılım', 'Entries')}: {clan.totals.entries} • {L('Şampiyonluk oranı', 'Title rate')}: {clan.totals.entries > 0 ? `%${(Math.round((clan.totals.gold / clan.totals.entries) * 1000) / 10).toString().replace('.', ',')}` : L('Henüz yok', 'None yet')} <span className="mut">· {L('Yalnız resmi klan turnuvaları; üyelerin kişisel kupaları dahil değildir.', 'Official clan tournaments only; members’ personal trophies are not included.')}</span></div>
      {clan.trophies.length === 0 && <div className="sm mut">{L('Klan henüz turnuva tamamlamadı.', 'No finished tournaments yet.')}</div>}
      {clan.trophies.map((t: any) => <div key={t.tourId} className="row2 sm" style={{ margin: '8px 0' }}><TrophyArt kind={t.kind === 'champions' || t.kind === 'europe' || t.kind === 'continents' || t.kind === 'world' ? t.kind : 'national'} tier={t.medal || 'bronze'} size={48} /><span style={{ marginLeft: 8 }}><b>{t.name}</b> • {t.rank}. {L('sıra', 'place')}{t.final ? ` • ${L('final', 'final')} ${t.final.opp || ''} ${t.final.score}${t.final.pens ? ` (${t.final.pens})` : ''}` : ''}<br /><span className="mut">{t.roster.length ? `${L('Kadro', 'Roster')}: ${t.roster.join(', ')}` : ''}</span></span></div>)}</>}</div>}
    {info && <Modal onClose={() => setInfo(null)}><div style={{ textAlign: 'center' }}><TrophyImg kind={info} size={180} dim={!cs.archive.some((a) => a.cup === info && a.place === 'champion')} /><h3 style={{ margin: '6px 0' }}>{info === 'league' ? L('Lig şampiyonluğu', 'League title') : Cups.CUP_NAME_TR[info as 'national']}</h3></div>
      {(() => { const wins = cs.archive.filter((a) => a.cup === info && a.place === 'champion'); return wins.length ? <div className="sm">{[...wins].reverse().map((a) => <div key={a.id}>{L('Sezon', 'Season')} {a.season}{a.opp ? ` · ${L('Final', 'Final')}: ${nm(a.opp)} ${a.score || ''}` : ''}{a.league ? ` · ${L('Lig', 'League')} ${a.league.rank}. (${a.league.pts})` : ''}<button className="btn sm sec" style={{ marginLeft: 6, minHeight: 36 }} onClick={() => { setInfo(null); setDet(a); }}>{L('Detay', 'Details')}</button></div>)}</div> : <p className="sm">{L('Henüz kazanılmadı.', 'Not won yet.')} {HOW[info]?.[getLang() === 'tr' ? 0 : 1]}</p>; })()}
      <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setInfo(null)}>{L('Kapat', 'Close')}</button></Modal>}
    {det && <Modal onClose={() => setDet(null)}><div style={{ textAlign: 'center' }}><TrophyImg kind={det.cup} tier={tierOf(det.place) || 'bronze'} size={160} /><b>{Cups.CUP_NAME_TR[det.cup]} • {L('Sezon', 'Season')} {det.season}</b></div>
      <div className="sm" style={{ margin: '6px 0' }}>{PLACE_TR[det.place] || L('Katılım', 'Entered')}{det.opp ? ` • ${nm(det.opp)} ${det.score || ''}` : ''}</div>
      {det.league && <div className="sm">{L('Lig sırası', 'League rank')}: {det.league.rank} • {det.league.pts} {L('puan', 'pts')}</div>}
      {det.squad && det.squad.length > 0 && <div className="sm" style={{ marginTop: 6 }}><b>{L('Şampiyon kadro / ilk 11', 'Squad / starting XI')}</b><br />{det.squad.map((p) => `${p.name} (${p.pos})`).join(', ')}</div>}
      {det.scorers && det.scorers.length > 0 && <div className="sm" style={{ marginTop: 6 }}><b>{L('Gol / asist', 'Goals / assists')}</b><br />{det.scorers.map((p) => `${p.name} ${p.goals}G ${p.assists}A`).join(' • ')}</div>}
      {det.cup === 'league' && det.place === 'champion' && <button className="btn sec full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => { setRep(det.season); setDet(null); }}>{L('Kutlamayı tekrar izle', 'Replay celebration')}</button>}
      <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setDet(null)}>{L('Kapat', 'Close')}</button></Modal>}
    {rep != null && (() => { const a = SFa(s).find((x) => x.season === rep && x.kind === 'champion') || ({ id: 'r', season: rep, kind: 'champion', rank: 1, clubName: s.club.name, leagueName: G.leagueOf(s.leagueId).names, prize: 0, prizeType: 'championPrize' } as any); return <SeasonCelebration ach={a} credited replay onDone={() => setRep(null)} />; })()}
  </Page>;
}
