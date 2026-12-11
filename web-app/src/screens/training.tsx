import React, { useEffect, useMemo, useState } from 'react';
import { posGroup, T_AREAS, AREA_ATTRS, TC, TRAININGS, effFatigue, fatLevel, FAT_COLOR, restEtaMin, type TArea, type Intensity, type AttrKey, type Player, INTENSITIES } from '@fi/shared';
import { t, getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as TR from '../game/train';
import { Icon, PlayerCard, Modal, Bar, money } from '../ui/common';
import { Page } from './main';
import { playAd } from '../game/ads';
import { useWide } from '../ui/useWide';

const useSave = () => useStore((s) => s.save as G.Save);
const AREA_TR: Record<TArea, string> = { shoot: 'Şut', speed: 'Hız', pass: 'Pas', dribble: 'Dribbling', defend: 'Savunma', physical: 'Fizik', keeper: 'Kaleci' };
const AREA_EN: Record<TArea, string> = { shoot: 'Shooting', speed: 'Speed', pass: 'Passing', dribble: 'Dribbling', defend: 'Defending', physical: 'Physical', keeper: 'Goalkeeping' };
const AREA_IC: Record<TArea, string> = { shoot: 'target', speed: 'run', pass: 'swap', dribble: 'ball', defend: 'shield', physical: 'dumbbell', keeper: 'glove' };
const INT_TR: Record<Intensity, string> = { light: 'Hafif', normal: 'Normal', intense: 'Yoğun' }; const INT_EN: Record<Intensity, string> = { light: 'Light', normal: 'Normal', intense: 'Intense' };
const FAT_TR = { rested: 'Dinlenmiş', slight: 'Hafif yorgun', tired: 'Yorgun', very: 'Çok yorgun', exhausted: 'Aşırı yorgun' }; const FAT_EN = { rested: 'Rested', slight: 'Slightly tired', tired: 'Tired', very: 'Very tired', exhausted: 'Exhausted' };
export const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), q = s % 60; return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(q).padStart(2, '0')}`; };
function useNow(active: boolean) { const [n, setN] = useState(Date.now()); useEffect(() => { if (!active) return; const id = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(id); }, [active]); return n; }

export function Training() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const params = useStore((x) => x.params) as any;
  const tr = getLang() !== 'en'; const T = (a: string, b: string) => (tr ? a : b); const AR = tr ? AREA_TR : AREA_EN, IN = tr ? INT_TR : INT_EN, FT = tr ? FAT_TR : FAT_EN;
  const { ref: wref, wide } = useWide(640);
  const [tab, setTab] = useState<'players' | 'team'>('players'); const [filt, setFilt] = useState<'all' | 'xi' | 'bench' | 'pos'>('all'); const [posG, setPosG] = useState<'GK' | 'DEF' | 'MID' | 'ATT'>('ATT');
  const [pid, setPid] = useState<string>(params?.pid || s.players[0]?.id || ''); const [sel, setSel] = useState<Set<string>>(new Set());
  const [area, setArea] = useState<TArea>('shoot'); const [attr, setAttr] = useState<AttrKey | undefined>(undefined); const [inten, setInten] = useState<Intensity>('normal');
  const [cancelFor, setCancelFor] = useState<string | null>(null); const [adBusy, setAdBusy] = useState(false); const [clash, setClash] = useState<{ pids: string[]; run: () => void; endAt: number; startAt: number } | null>(null);
  const [risk, setRisk] = useState<{ pids: string[]; run: () => void } | null>(null); const [ignoreRisk, setIgnoreRisk] = useState(false);
  const jobsN = TR.jobs(s).length; const now = useNow(jobsN > 0);
  const p = s.players.find((x) => x.id === pid) || s.players[0];
  useEffect(() => { if (!p) return; const a: TArea = p.position === 'GK' ? 'keeper' : area === 'keeper' ? 'shoot' : area; if (a !== area) setArea(a); }, [p?.id]);
  useEffect(() => { setAttr(undefined); }, [area]);
  const xi = new Set(s.lineupIds), bench = new Set(s.benchIds);
  const list = useMemo(() => s.players.filter((q) => filt === 'all' || (filt === 'xi' && xi.has(q.id)) || (filt === 'bench' && bench.has(q.id)) || (filt === 'pos' && posGroup(q.position) === posG)), [s.players, filt, posG, s.lineupIds.join(), s.benchIds.join()]);
  const nextSoon = (() => { const e = G.nextMatchEta(s, now); return !!e && e.realMs > 0 && e.realMs < 30 * 60_000; })();
  const doStart = (pids: string[], force = false) => {
    const risky = pids.filter((id) => { const q = s.players.find((x) => x.id === id)!; return q && fatLevel(effFatigue(q)) === 'exhausted'; });
    const run = () => { const r = mut((x: G.Save) => TR.start(x, pids, area, attr, inten)); const rej = r.rejected; notify(r.started.length ? T(`${r.started.length} futbolcu antrenmana gönderildi${rej.length ? ` (${rej.length} reddedildi)` : ''}`, `${r.started.length} player(s) sent to training${rej.length ? ` (${rej.length} rejected)` : ''}`) : rej[0]?.err === 'busy' ? T('Futbolcunun devam eden bir antrenmanı var.', 'This player is already training.') : rej[0]?.err === 'full' ? T('Antrenman tesisi kapasitesi dolu; devam eden antrenmanlar bitince tekrar deneyin.', 'Training facility is full; try again when sessions finish.') : rej[0]?.err === 'injured' ? T('Sakat futbolcu antrenman yapamaz.', 'Injured players cannot train.') : T('Bu alan bu futbolcu için uygun değil.', 'This area does not fit this player.')); };
    const ms = (() => { const e = G.nextMatchEta(s, now); return e && e.realMs > 0 ? now + e.realMs : null; })(); const endAt = now + TC.cfg.mins[inten] * 60_000; const inSquad = pids.some((id) => xi.has(id) || bench.has(id));
    if (!force && ms != null && inSquad && endAt > ms) { setClash({ pids, run, endAt, startAt: ms }); return; }
    if (risky.length && !force && !ignoreRisk) { setRisk({ pids: risky, run }); return; } run();
  };
  const doRest = (pids: string[]) => { const r = mut((x: G.Save) => TR.startRest(x, pids)); notify(r.started.length ? T(`${r.started.length} futbolcu dinlenmeye gönderildi`, `${r.started.length} player(s) resting`) : T('Zaten bir işlemde.', 'Already busy.')); };
  const pick = (ids: string[]) => ids.filter((id) => { const q = s.players.find((x) => x.id === id)!; return q && !q.injury && !TR.jobOf(s, id) && (area === 'keeper') === (q.position === 'GK'); });
  const selected = [...sel].filter((id) => s.players.some((x) => x.id === id));
  const pst = p ? TR.statusOf(s, p, now) : null; const gp = p ? TR.progressOf(p) : null; const lt = (p as any)?.lastTrain;
  const stText = (q: Player) => { const x = TR.statusOf(s, q, now); return x.kind === 'training' ? `${T('ANTRENMANDA', 'TRAINING')} — ${mmss(x.left || 0)}` : x.kind === 'rest' ? `${T('DİNLENİYOR', 'RESTING')} — ${mmss(x.left || 0)}` : x.kind === 'completed' ? T('ANTRENMAN TAMAMLANDI', 'TRAINING COMPLETE') : x.kind === 'restAdvised' ? T('DİNLENMESİ ÖNERİLİYOR', 'REST ADVISED') : x.kind === 'injured' ? T('SAKAT', 'INJURED') : ''; };
  const Row = ({ q }: { q: Player }) => { const f = effFatigue(q), lv = fatLevel(f); return (
    <div className={`trw${q.id === pid ? ' on' : ''}`} onClick={() => { setPid(q.id); TR.resetSeen && mut((x: G.Save) => TR.resetSeen(x, q.id)); }}>
      <input type="checkbox" checked={sel.has(q.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => setSel((o) => { const n = new Set(o); e.target.checked ? n.add(q.id) : n.delete(q.id); return n; })} aria-label="select" />
      <PlayerCard p={q} variant="mini" width={44} />
      <div className="trm"><b>{q.name}</b><small>{q.age} {T('yaş', 'y')} · {t(`pos.${q.position}`)} · GEN {q.ovr}</small>
        <div className="trb"><span><Bar v={q.fitness} kind={q.fitness < 40 ? 'r' : 'g'} /></span><em style={{ color: FAT_COLOR[lv] }}>● {FT[lv]}</em></div>
        {stText(q) && <small className={`trs ${TR.statusOf(s, q, now).kind}`}>{stText(q)}</small>}</div>
    </div>); };
  const eta = p ? restEtaMin(p) : 0;
  const Detail = p && <div className="trd">
    <div className="row" style={{ gap: 10, alignItems: 'center' }}><PlayerCard p={p} variant="medium" width={74} /><div className="sp"><b style={{ fontSize: 16 }}>{p.name}</b><div className="sm mut">{p.age} · {t(`pos.${p.position}`)} · {T('Potansiyel', 'Potential')} {p.potential}</div>
      <div className="trg"><span>GEN <b>{p.ovr}</b> → {gp!.next}</span><span className="mut"> · {T('Gelişim', 'Progress')}: <b>%{gp!.pct}</b></span></div><div className="trbar"><i style={{ width: `${gp!.pct}%` }} /></div>
      <div className="sm" style={{ color: FAT_COLOR[fatLevel(effFatigue(p))] }}>● {FT[fatLevel(effFatigue(p))]} · {T('Kondisyon', 'Fitness')} %{Math.round(p.fitness)}{effFatigue(p) >= 40 ? ` · ${T('toparlanma ≈', 'recovery ≈')} ${restEtaMin(p)} ${T('dk', 'min')}` : ''}</div></div></div>
    {pst && pst.kind !== 'idle' && pst.kind !== 'restAdvised' && <div className={`trst ${pst.kind}`}>{stText(p)}</div>}
    {pst?.kind === 'training' && (() => { const j = TR.jobOf(s, p.id)!; return <div className="row" style={{ gap: 8, margin: '6px 0', flexWrap: 'wrap' }}>
      <button className="btn sm" disabled={!!j.boost || adBusy} onClick={async () => { setAdBusy(true); try { const rid = `${j.id}:${Date.now().toString(36)}`; const r = await playAd({ cat: 'training', pid: p.id }); if (!r.ok) { notify(T('Reklam gösterilemedi; süre değişmedi.', 'Ad unavailable; time unchanged.')); return; } const out = mut((x: G.Save) => TR.halveWithAd(x, p.id, rid, r.verified || r.mode === 'test')); notify(out.ok ? T('Kalan süre %50 azaldı.', 'Remaining time reduced by 50%.') : T('Bu antrenmanda reklam avantajı zaten kullanıldı.', 'Ad bonus already used for this training.')); } finally { setAdBusy(false); } }}><Icon name="clock" size={15} /> {j.boost ? T('Reklam avantajı kullanıldı', 'Ad bonus used') : T('Reklam izle — Kalan süreyi %50 azalt', 'Watch ad — cut remaining time 50%')}</button>
      <button className="btn sm sec" onClick={() => setCancelFor(p.id)}><Icon name="warn" size={15} /> {T('Antrenmanı iptal et', 'Cancel training')}</button></div>; })()}
    {lt && !lt.seen && <div className="trres"><div className="gp">{lt.ovrTo > lt.ovrFrom ? <><b>GEN {lt.ovrFrom} → {lt.ovrTo}</b><span>+{lt.ovrTo - lt.ovrFrom} GEN</span></> : <b>{T('Gelişim ilerledi', 'Progress made')}</b>}</div>{lt.gains.map((g: any) => <div key={g.attr} className="sm">{t(`attr.${g.attr}`)}: {g.from} → {g.to}</div>)}</div>}
    <div className="trlab">{T('Alan', 'Area')}</div><div className="trchips">{T_AREAS.filter((a) => (a === 'keeper') === (p.position === 'GK')).map((a) => <button key={a} className={`trc${area === a ? ' on' : ''}`} onClick={() => setArea(a)}><Icon name={AREA_IC[a]} size={14} />{AR[a]}</button>)}</div>
    <div className="trlab">{T('Geliştirilecek özellik', 'Attribute')}</div><div className="trchips">{AREA_ATTRS[area].map((k) => <button key={k} className={`trc${(attr || AREA_ATTRS[area][0]) === k ? ' on' : ''}`} onClick={() => setAttr(k)}>{t(`attr.${k}`)} <small>{p.attrs[k]}</small></button>)}</div>
    <div className="trlab">{T('Yoğunluk', 'Intensity')}</div><div className="trchips">{INTENSITIES.map((i) => <button key={i} className={`trc${inten === i ? ' on' : ''}`} onClick={() => setInten(i)}>{IN[i]} <small>{TC.cfg.mins[i]} {T('dk', 'min')}</small></button>)}</div>
    <div className="row" style={{ gap: 8, marginTop: 10 }}><button className="btn sm" disabled={!!p.injury || !!TR.jobOf(s, p.id)} onClick={() => doStart([p.id])}><Icon name="dumbbell" size={15} /> {T('Antrenmana Gönder', 'Start Training')}</button>
      <button className="btn sm sec" disabled={!!TR.jobOf(s, p.id)} onClick={() => doRest([p.id])}><Icon name="heart" size={15} /> {T('Dinlendir', 'Rest')} · {TC.cfg.restMin} {T('dk', 'min')}</button></div>
    {nextSoon && (xi.has(p.id) || bench.has(p.id)) && <p className="sm" style={{ color: '#f59e0b' }}><Icon name="warn" size={13} /> {T('Maça az süre kaldı; maç kadrosundaki oyuncunun antrenmanı maç boyunca duraklatılır.', 'Match is near; training for squad players pauses during the match.')}</p>}
    <div className="trlab">{T('Toplu antrenman', 'Bulk training')}</div><div className="trchips">
      <button className="trc" disabled={!selected.length} onClick={() => doStart(pick(selected))}>{T('Seçililer', 'Selected')} ({selected.length})</button>
      <button className="trc" onClick={() => doStart(pick(s.lineupIds))}>{T('İlk 11', 'Starting XI')}</button>
      <button className="trc" onClick={() => doStart(pick(s.benchIds))}>{T('Yedekler', 'Bench')}</button>
      <button className="trc" onClick={() => doStart(pick(s.players.filter((q) => posGroup(q.position) === posGroup(p.position)).map((q) => q.id)))}>{T('Mevkiye göre', 'By position')} ({posGroup(p.position)})</button>
      <button className="trc" onClick={() => doRest(s.players.filter((q) => effFatigue(q) >= 40 && !TR.jobOf(s, q.id)).map((q) => q.id))}>{T('Yorgunları dinlendir', 'Rest tired')}</button></div>
  </div>;
  return <Page title={t('training.title')} back>
    <div className="seg span2" style={{ marginBottom: 8 }}><button className={tab === 'players' ? 'on' : ''} onClick={() => setTab('players')}>{T('Futbolcu antrenmanı', 'Player training')}</button><button className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>{T('Takım', 'Team')}</button><button onClick={() => useStore.getState().go('camp')}>{T('Kamp', 'Camp')} ›</button></div>
    {tab === 'players' ? <div ref={wref} className={`span2${wide ? ' trsplit' : ''}`}>
      <div className="trl"><div className="trchips" style={{ marginBottom: 6 }}>{(['all', 'xi', 'bench', 'pos'] as const).map((k) => <button key={k} className={`trc${filt === k ? ' on' : ''}`} onClick={() => setFilt(k)}>{k === 'all' ? T('Tümü', 'All') : k === 'xi' ? T('İlk 11', 'XI') : k === 'bench' ? T('Yedek', 'Bench') : T('Mevki', 'Position')}</button>)}
        {filt === 'pos' && (['GK', 'DEF', 'MID', 'ATT'] as const).map((g) => <button key={g} className={`trc${posG === g ? ' on' : ''}`} onClick={() => setPosG(g)}>{g}</button>)}</div>
        <div className={wide ? 'trscroll' : ''}>{list.map((q) => <Row key={q.id} q={q} />)}</div></div>
      <div className="trr">{Detail}</div>
    </div> : <div className="card span2"><h3>{t('training.squad')}</h3><p className="sm mut">{T('Takım antrenmanları anında uygulanır (mevcut sistem).', 'Team sessions apply instantly (existing system).')}</p>
      <div className="col">{TRAININGS.filter((x) => x.team || x.recovery && false).map((x) => <button key={x.id} className="btn sec" style={{ justifyContent: 'space-between', display: 'flex' }} onClick={() => { const r = mut((q: G.Save) => G.trainPlayer(q, s.players[0].id, x.id)); notify(r.ok ? t('training.done') : t(r.err || 'common.error')); }}><span>{t(`training.${x.id}`)}</span><span>{money(x.cost)}</span></button>)}</div></div>}
    {cancelFor && (() => { const q = s.players.find((x) => x.id === cancelFor); const j = q && TR.jobOf(s, q.id); if (!q || !j) return null; const m = Math.round((j.dur || 0) / 60000); const h = m >= 60 ? `${Math.floor(m / 60)} ${T('saatlik', 'hour')}` : `${m} ${T('dakikalık', 'min')}`; return <Modal onClose={() => setCancelFor(null)}><h3 style={{ marginTop: 0 }}>{T('Antrenmanı iptal et?', 'Cancel training?')}</h3>
      <p className="sm">{T(`${q.name} için başlayan ${h} antrenman iptal edilirse bu antrenmandaki ilerleme ve varsa reklamla kazandığın süre avantajı tamamen silinir. Yeniden gönderirsen antrenman baştan, tam süreyle ve %0 ilerlemeyle başlar. Şimdiye kadar oluşan yorgunluk korunur.`, `Cancelling the ${h} training for ${q.name} erases all progress and any ad time bonus. Sending again restarts it from the full duration at 0%. Fatigue already accrued is kept.`)}</p>
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => { const r = mut((x: G.Save) => TR.cancel(x, q.id)); setCancelFor(null); notify(r.ok ? T('Antrenman iptal edildi.', 'Training cancelled.') : T('Antrenman zaten tamamlandı.', 'Training already completed.')); }}>{T('Evet, iptal et', 'Yes, cancel')}</button><button className="btn sec" onClick={() => setCancelFor(null)}>{T('Vazgeç', 'Back')}</button></div></Modal>; })()}
    {clash && <Modal onClose={() => setClash(null)}><h3 style={{ marginTop: 0, color: '#f59e0b' }}><Icon name="warn" size={18} /> {T('Antrenman maçtan sonra bitecek', 'Training ends after the match')}</h3>
      <p className="sm">{T(`Seçilen antrenman ${new Date(clash.endAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} saatinde biter; sonraki maç ${new Date(clash.startAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} saatinde. Antrenmandaki futbolcu bu maçta oynayamaz.`, `Training ends at ${new Date(clash.endAt).toLocaleTimeString()}, the match starts at ${new Date(clash.startAt).toLocaleTimeString()}. The player cannot play in that match.`)}</p>
      <div className="col" style={{ gap: 6 }}><button className="btn" onClick={() => { const c = clash; setClash(null); c.run(); }}>{T('Yine de antrenmana gönder', 'Send anyway')}</button><button className="btn sec" onClick={() => { setInten('light'); setClash(null); }}>{T('Daha kısa antrenman seç', 'Pick shorter')}</button><button className="btn sec" onClick={() => setClash(null)}>{T('Vazgeç', 'Cancel')}</button></div></Modal>}
    {risk && <Modal onClose={() => setRisk(null)}><h3 style={{ marginTop: 0, color: '#ef4444' }}><Icon name="warn" size={18} /> {T('YÜKSEK SAKATLIK RİSKİ', 'HIGH INJURY RISK')}</h3>
      {risk.pids.slice(0, 4).map((id) => { const q = s.players.find((x) => x.id === id)!; return <p key={id} className="sm"><b>{q.name}</b> · {T('Kondisyon', 'Fitness')} %{Math.round(q.fitness)}</p>; })}
      <p className="sm mut">{T('Bu futbolcu son dönemde yoğun antrenman yaptı. Dinlendirilmesi öneriliyor.', 'This player trained hard recently. Rest is recommended.')}</p>
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => { doRest(risk.pids); setRisk(null); }}>{T('Dinlendir', 'Rest')}</button><button className="btn sec" onClick={() => { setIgnoreRisk(true); const r = risk; setRisk(null); r.run(); }}>{T('Yine de devam et', 'Continue anyway')}</button></div></Modal>}
  </Page>;
}
