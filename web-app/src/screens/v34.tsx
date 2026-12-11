import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as V34 from '../game/v34';
import * as WM from '../game/worldmkt';
import * as MS from '../game/matchservice';
import { Page } from './main';
import { PlayerCard } from '../ui/card';
import { Select } from '../ui/Select';
import { Flag, Icon } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
/** Yalnız GÖSTERİM: saniyelik yeniden çizim; otoriter süre kayıttaki endAt'tan okunur. Ekran kapanınca temizlenir. */
function useTick(ms = 1000) { const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f((n) => n + 1), ms); return () => clearInterval(i); }, [ms]); }
const mmss = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`; };
const ERR: Record<string, [string, string]> = { 'scout.busy': ['Zaten aktif bir araştırma var.', 'A search is already active.'], 'transfer.noMoney': ['Yetersiz bakiye.', 'Insufficient balance.'], 'common.error': ['İşlem yapılamadı.', 'Failed.'], 'camp.noMatch': ['Hedef maç yok.', 'No target match.'], 'camp.matchLive': ['Maç başladı; kamp başlatılamaz.', 'Match is live; no camp.'], 'camp.exists': ['Bu maç için kamp zaten var.', 'Camp already exists for this match.'], 'camp.busy': ['Başka bir kamp sürüyor.', 'Another camp is active.'] };
const errT = (e?: string) => (e && ERR[e] ? L(...ERR[e]) : L('İşlem yapılamadı.', 'Failed.'));

export function Scout() {
  useTick(); const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go);
  const [c, setC] = useState<V34.Crit>({ ...V34.DEFAULT_CRIT }); const [cf, setCf] = useState(false); const v = V34.v34(s); const j = v.scout; const t = V34.now(s); const left = j ? Math.max(0, j.endAt - t) : 0; const mins = V34.scoutMinutes(s);
  const countries = [...new Set(WM.search(s, { limit: 4000 }).map((r) => r.p.nationality))].sort();
  const start = () => { const r = mut((x: G.Save) => V34.scoutStart(x, c)); setCf(false); notify(r.ok ? L('Araştırma başladı', 'Search started') : errT(r.err)); };
  const cancel = () => { mut((x: G.Save) => V34.scoutCancel(x)); notify(L('Araştırma iptal edildi (ücret iade edilmedi)', 'Cancelled (fee not refunded)')); };
  const lvl = V34.scoutLevel(s);
  return <Page title={L('Futbolcu Gözlemcisi', 'Player Scout')} back>
    <div className="v34-grid">
      <div className="card"><b>{L('Gözlemci', 'Scout')}</b><div className="sm">{L('Seviye', 'Level')} {lvl}/5 · {L('Araştırma süresi', 'Duration')} {mins} {L('gerçek dk', 'real min')}<br />{L('Aday hedefi', 'Target')} {V34.CFG.scout.minResults}–{V34.CFG.scout.maxResults} · {L('Ücret', 'Fee')} {fmt(V34.CFG.scout.fee)} TL · {L('Kapasite', 'Capacity')}: 1</div><div className="sm mut" style={{ marginTop: 4 }}>{L('Kriterlere uygun aday yoksa bunu açıkça bildiririz; garanti oyuncu üretilmez. İptalde ücret iade edilmez. Gözlemci oyuncu satın almaz.', 'If no match exists we say so; no guaranteed players. Cancelling does not refund the fee. The scout never buys players.')}</div>
        {v.scoutHist.length > 0 && <div className="sm mut" style={{ marginTop: 6 }}>{L('Geçmiş', 'History')}: {v.scoutHist.slice(0, 3).map((h) => `${h.state === 'cancelled' ? '✗' : h.found.length}`).join(' · ')}</div>}</div>
      <div className="card"><b>{L('Arama ölçütleri', 'Criteria')}</b>
        <div className="v34-f"><label>{L('Mevki', 'Position')}<Select value={c.pos} onChange={(e) => setC({ ...c, pos: e.target.value })}>{['', 'GK', 'DEF', 'MID', 'ATT'].map((g) => <option key={g} value={g}>{g || L('Hepsi', 'All')}</option>)}</Select></label>
          <label>{L('Yaş', 'Age')} {c.minAge}–{c.maxAge}<input type="range" min={16} max={40} value={c.maxAge} onChange={(e) => setC({ ...c, maxAge: Number(e.target.value) })} /></label>
          <label>{L('Min GEN', 'Min OVR')} {c.minOvr}<input type="range" min={0} max={99} value={c.minOvr} onChange={(e) => setC({ ...c, minOvr: Math.min(Number(e.target.value), c.maxOvr) })} /></label>
          <label>{L('Min potansiyel', 'Min pot.')} {c.minPot}<input type="range" min={0} max={99} value={c.minPot} onChange={(e) => setC({ ...c, minPot: Number(e.target.value) })} /></label>
          <label>{L('Maks bütçe', 'Max budget')}<Select value={String(c.maxBudget)} onChange={(e) => setC({ ...c, maxBudget: Number(e.target.value) })}>{[[1e12, L('Sınırsız', 'Unlimited')], [1e6, '1M'], [5e6, '5M'], [25e6, '25M'], [100e6, '100M']].map(([x, l]) => <option key={String(x)} value={String(x)}>{l as string}</option>)}</Select></label>
          <label>{L('Ülke', 'Country')}<Select value={c.country} onChange={(e) => setC({ ...c, country: e.target.value })}><option value="">{L('Hepsi', 'All')}</option>{countries.map((x) => <option key={x} value={x}>{x}</option>)}</Select></label></div>
        <button className="btn full" disabled={!!j && j.state === 'active'} onClick={() => setCf(true)}>{L('Araştırmayı başlat', 'Start search')}</button>
        {cf && <div className="card" style={{ marginTop: 6, borderColor: 'var(--gold)' }}><div className="sm">{L(`${mins} gerçek dakika sürer, ${fmt(V34.CFG.scout.fee)} TL tek sefer tahsil edilir. Uygulama kapalıyken de ilerler. Transfer bedeli ayrıdır ve yalnız satın almada alınır.`, `Takes ${mins} real minutes; ${fmt(V34.CFG.scout.fee)} TL charged once. Continues while closed. Transfer fee is separate.`)}</div><div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn sm sec sp" onClick={() => setCf(false)}>{L('Vazgeç', 'Back')}</button><button className="btn sm sp" onClick={start}>{L('Onayla', 'Confirm')}</button></div></div>}</div>
      <div className="card"><b>{L('Aktif araştırma / adaylar', 'Active search / candidates')}</b>
        {!j && <div className="sm mut">{L('Aktif araştırma yok.', 'No active search.')}</div>}
        {j && j.state === 'active' && <div style={{ marginTop: 6 }}><div className="row sm"><span className="sp">{L('Kalan', 'Left')}</span><b className="gold">{mmss(left)}</b></div><div className="bar y"><i style={{ width: `${Math.min(100, ((t - j.startAt) / (j.endAt - j.startAt)) * 100)}%` }} /></div><button className="btn sm sec" style={{ marginTop: 6 }} onClick={cancel}>{L('İptal (iade yok)', 'Cancel (no refund)')}</button></div>}
        {j && j.state === 'done' && <div style={{ marginTop: 6 }}>{j.found.length === 0 && <div className="sm" style={{ color: '#ffd166' }}>{L('Kriterlere uygun aday bulunamadı. Ölçütleri gevşetip yeni araştırma başlatın.', 'No candidate matched. Loosen the criteria and search again.')}</div>}
          <div className="v34-cands">{j.found.map((id) => { const cd = V34.candidate(s, id); if (!cd) return null; const p = cd.p; return <div key={id} className="trow"><PlayerCard p={p} variant="mini" /><div className="mid"><div className="nm"><Flag cc={p.nationality} /><span>{p.name}</span></div><div className="meta">{p.position} · {p.age} {L('yaş', 'y')} · {p.ovr}/{p.potential}</div><div className="sm">{WM.clubName(s, cd.own ?? null)} · {fmt(cd.price)} TL · {fmt(WM.contractOf(s, id)?.salary || 0)}/{L('hf', 'wk')}</div><div className="sm" style={{ color: cd.available ? '#43e08a' : '#ff9d9d' }}>{cd.available ? L('Uygun', 'Available') : L('Artık uygun değil', 'No longer available')}</div></div>
            <div className="rt"><button className="btn sm sec" onClick={() => mut((x: G.Save) => G.toggleWatch(x, id))}>{(s.watchlist || []).includes(id) ? L('Takipte', 'Watching') : L('Takip et', 'Watch')}</button><button className="btn sm" disabled={!cd.available} onClick={() => go('worldMarket')}>{L('Teklif / Satın al', 'Offer / Buy')}</button></div></div>; })}</div>
          <button className="btn sm sec" style={{ marginTop: 6 }} onClick={() => mut((x: G.Save) => { const vv = V34.v34(x); if (vv.scout) { vv.scoutHist.unshift(vv.scout); vv.scoutHist = vv.scoutHist.slice(0, 10); vv.scout = undefined; } })}>{L('Yeni araştırma', 'New search')}</button></div>}</div>
    </div></Page>;
}

const LV: V34.CampLevel[] = ['light', 'pro', 'elite']; const LVN: Record<string, [string, string]> = { light: ['Hafif Kamp', 'Light Camp'], pro: ['Profesyonel Kamp', 'Pro Camp'], elite: ['Elit Kamp', 'Elite Camp'] };
export function Camp() {
  useTick(); const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const f = G.myFixture(s); const cur = V34.campOf(s, f?.id); const v = V34.v34(s); const t = V34.now(s);
  const start = (lv: V34.CampLevel) => { const r = mut((x: G.Save) => V34.campStart(x, lv)); notify(r.ok ? L('Kamp başladı', 'Camp started') : errT(r.err)); };
  return <Page title={L('Antrenman Kampı', 'Training Camp')} back>
    <div className="card sm">{L('Kamp, sıradaki resmi maç için geçici hazırlıktır: maçta moral ve takım kimyasına küçük bir artı verir. Kalıcı GEN, para ya da galibiyet garantisi yoktur; kondisyonu yenilemez, yorgunluk kuralları aynen sürer. Maç başladığında kamp bitmemişse etki uygulanmaz ve maç gecikmez. Aynı maç için tek kamp.', 'A camp is temporary preparation for the next official match: a small morale/chemistry boost. No permanent OVR, money or win guarantee; fitness is not restored. If the match starts before it ends, no effect is applied and the match is not delayed. One camp per match.')}</div>
    {f && <div className="card sm">{L('Hedef maç', 'Target')}: <b>{G.clubDef(s, f.home).name} – {G.clubDef(s, f.away).name}</b></div>}
    <div className="v34-grid">{LV.map((lv) => { const c = V34.CFG.camp[lv]; return <div key={lv} className="card"><b>{L(...LVN[lv])}</b><div className="sm">{c.min} {L('gerçek dk', 'real min')} · {fmt(c.fee)} TL<br />{L('Etki', 'Effect')}: {L('moral', 'morale')} +{c.boost}, {L('takım kimyası', 'chemistry')} +{c.boost}</div><button className="btn sm full" style={{ marginTop: 6 }} disabled={!f || !!cur || MS.isActive()} onClick={() => start(lv)}>{L('Başlat', 'Start')}</button></div>; })}</div>
    {cur && <div className="card"><b>{L('Aktif kamp', 'Active camp')}: {L(...LVN[cur.level])}</b>{cur.state === 'active' ? <><div className="row sm"><span className="sp">{L('Kalan', 'Left')}</span><b className="gold">{mmss(cur.endAt - t)}</b></div><div className="bar y"><i style={{ width: `${Math.min(100, ((t - cur.startAt) / (cur.endAt - cur.startAt)) * 100)}%` }} /></div></> : <div className="sm" style={{ color: '#43e08a' }}>{L('Tamamlandı — etki maç başlarken bir kez uygulanır.', 'Done — applied once at kickoff.')}</div>}</div>}
    {v.camps.filter((c) => c.state === 'applied' || c.state === 'void').slice(0, 4).map((c) => <div key={c.id} className="card sm">{L(...LVN[c.level])}: {c.state === 'applied' ? L('Etki uygulandı', 'Applied') : `${L('Etkisiz', 'No effect')} — ${c.reason || ''}`}</div>)}
  </Page>;
}

export function Processes() {
  useTick(); const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const t = Date.now(); const all = V34.processes(s, t); const act = all.filter((p) => p.state !== 'done'); const done = all.filter((p) => p.state === 'done');
  const row = (p: V34.Proc) => { const total = p.startAt && p.endAt ? p.endAt - p.startAt : 0; const left = p.endAt ? p.endAt - V34.now(s, t) : 0; const pct = total > 0 ? Math.min(100, ((total - Math.max(0, left)) / total) * 100) : p.state === 'active' && p.kind === 'live' ? 100 : 0;
    return <button key={p.key} className="proc" onClick={() => go(p.go, p.params)}><Icon name={p.kind === 'train' ? 'dumbbell' : p.kind === 'scout' ? 'search' : p.kind === 'camp' ? 'dumbbell' : p.kind === 'rest' ? 'clock' : 'ball'} size={18} /><span className="pi"><b>{L(p.tr, p.en)}</b><small>{p.target}</small></span><span className="pt">{p.state === 'waiting' ? L('Hazır', 'Ready') : p.kind === 'live' ? L('Canlı', 'Live') : p.endAt ? mmss(left) : '—'}<small>{p.kind === 'match' ? L('gerçek zaman', 'real time') : L('gerçek dk:sn', 'real m:s')}</small></span><span className="bar y pb2"><i style={{ width: `${pct}%` }} /></span></button>; };
  return <Page title={L('İşlemler', 'Processes')} back>
    <div className="card sm mut">{L('Tüm süreli işlemler mevcut servislerden okunur; süreler gerçek dakika/saniyedir (oyun tarihi değil). Bildirimler olay geçmişidir.', 'Timed jobs are read from the existing services; times are real minutes/seconds (not in-game dates).')}</div>
    <div className="card"><b>{L('Aktif', 'Active')} ({act.length})</b>{act.length === 0 && <div className="sm mut">{L('Aktif işlem yok.', 'Nothing active.')}</div>}<div className="proc-l">{act.map(row)}</div></div>
    {done.length > 0 && <div className="card"><b>{L('Tamamlanan', 'Completed')} ({done.length})</b><div className="proc-l">{done.map(row)}</div></div>}
  </Page>;
}

export function Friendly() {
  useTick(); const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [opp, setOpp] = useState(''); const [busy, setBusy] = useState(false); const [last, setLast] = useState<V34.FriendRec | null>(null);
  const clubs = G.world().clubs.filter((c) => c.gender === s.club.gender && c.leagueId === s.leagueId && c.id !== G.MY_ID); const oid = opp || clubs[0]?.id || ''; const f = V34.friendly(s); const chk = V34.friendlyCheck(s, oid); const used = f.day.key === new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10) ? f.day.n : 0;
  const FE: Record<string, [string, string]> = { 'friendly.official': ['Resmi maç sürerken dostluk maçı oynanmaz.', 'No friendlies during an official match.'], 'friendly.cool': ['Aynı rakibe 30 dk aralıkla.', 'Same opponent: 30 min apart.'], 'friendly.daily': ['Günlük 5 dostluk maçı sınırı doldu.', 'Daily limit of 5 reached.'], 'friendly.opp': ['Rakip geçersiz.', 'Invalid opponent.'], 'friendly.self': ['Kendinizle oynayamazsınız.', 'Cannot play yourself.'] };
  const play = () => { if (busy) return; setBusy(true); const r = mut((x: G.Save) => V34.friendlyPlay(x, oid)); setBusy(false); if (r.ok && r.rec) setLast(r.rec); else notify(r.err && FE[r.err] ? L(...FE[r.err]) : L('Oynanamadı', 'Failed')); };
  const bar = (a: number, b: number, lab: string) => <div className="fr-st"><b>{a}</b><span className="sp"><small>{lab}</small><span className="bar y"><i style={{ width: `${(a / ((a + b) || 1)) * 100}%` }} /></span></span><b>{b}</b></div>;
  return <Page title={L('Dostluk Maçı', 'Friendly')} back>
    <div className="card sm">{L('Yapay zekâ rakibe karşı taktik testi. Dostluk maçı resmi puanı, kupayı, ekonomiyi, GEN/XP’yi, cezaları, sakatlıkları ve görevleri etkilemez; sonuç yalnız dostluk geçmişine yazılır. Rakip ile diziliş: mevcut ilk 11 ve taktiğiniz kullanılır. Arkadaş/klan üyesi ile çevrimiçi dostluk bu sürümde yok.', 'Tactics test against an AI opponent. Does not affect official points, cups, economy, OVR/XP, bans, injuries or tasks; the result is stored only in friendly history. Uses your current XI and tactics. Online friendlies against friends/clan members are not available in this version.')}</div>
    <div className="v34-grid"><div className="card"><b>{L('Rakip', 'Opponent')}</b><Select value={oid} onChange={(e) => setOpp(e.target.value)}>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select><div className="sm mut" style={{ marginTop: 4 }}>{L('Diziliş', 'Formation')} {s.formationId} · {L('Bugün', 'Today')} {used}/{V34.FRIENDLY.perDay}</div>
      <button className="btn full" style={{ marginTop: 6 }} disabled={!chk.ok || busy} onClick={play}>{L('Dostluk maçını oyna', 'Play friendly')}</button>{!chk.ok && <div className="sm" style={{ color: '#ffd166', marginTop: 4 }}>{chk.err && FE[chk.err] ? L(...FE[chk.err]) : ''}{chk.waitMs ? ` (${mmss(chk.waitMs)})` : ''}</div>}</div>
      {last && <div className="card"><b>{s.club.name} {last.gf} – {last.ga} {last.oppName}</b>{bar(last.shots[0], last.shots[1], L('Şut', 'Shots'))}{bar(last.onTarget[0], last.onTarget[1], L('İsabetli şut', 'On target'))}{bar(last.poss[0], last.poss[1], L('Topa sahip olma %', 'Possession %'))}{bar(Math.round(last.xg[0] * 10) / 10, Math.round(last.xg[1] * 10) / 10, 'xG')}{last.motm && <div className="sm mut">{L('Maçın oyuncusu', 'MOTM')}: {last.motm}</div>}</div>}
      <div className="card"><b>{L('Dostluk geçmişi', 'Friendly history')}</b>{f.hist.length === 0 && <div className="sm mut">{L('Henüz yok', 'None yet')}</div>}{f.hist.slice(0, 6).map((h) => <div key={h.id} className="sm">{h.gf}–{h.ga} · {h.oppName}</div>)}</div></div>
  </Page>;
}
