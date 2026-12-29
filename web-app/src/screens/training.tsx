import { adPaused, adLbl } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Select } from '../ui/Select';
import { posGroup, T_AREAS, AREA_ATTRS, TC, TRAININGS, effFatigue, fatLevel, FAT_COLOR, restEtaMin, sessionPower, needFor, type TArea, type Intensity, type AttrKey, type Player, INTENSITIES } from '@fi/shared';
import { t, getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as TR from '../game/train';
import { Icon, PlayerCard, Modal, Bar, money } from '../ui/common';
import { Page } from './main';
import { TrainPlanner } from './trainPlanner';
import { playAd, adMode } from '../game/ads';
import { useWide } from '../ui/useWide';

const useSave = () => useStore((s) => s.save as G.Save);
const AREA_TR: Record<TArea, string> = { shoot: 'Şut', speed: 'Hız', pass: 'Pas', dribble: 'Dribbling', defend: 'Savunma', physical: 'Fizik', keeper: 'Kaleci' };
const AREA_EN: Record<TArea, string> = { shoot: 'Shooting', speed: 'Speed', pass: 'Passing', dribble: 'Dribbling', defend: 'Defending', physical: 'Physical', keeper: 'Goalkeeping' };
const AREA_IC: Record<TArea, string> = { shoot: 'target', speed: 'run', pass: 'swap', dribble: 'ball', defend: 'shield', physical: 'dumbbell', keeper: 'glove' };
const INT_TR: Record<Intensity, string> = { light: 'Hafif', normal: 'Normal', intense: 'Yoğun' }; const INT_EN: Record<Intensity, string> = { light: 'Light', normal: 'Normal', intense: 'Intense' };
const INT_NOTE_TR: Record<Intensity, string> = { light: 'Düşük yorgunluk', normal: 'Dengeli gelişim', intense: 'Yüksek yorgunluk' }; const INT_NOTE_EN: Record<Intensity, string> = { light: 'Low fatigue', normal: 'Balanced growth', intense: 'High fatigue' };
const FAT_TR = { rested: 'Dinlenmiş', slight: 'Hafif yorgun', tired: 'Yorgun', very: 'Çok yorgun', exhausted: 'Aşırı yorgun' }; const FAT_EN = { rested: 'Rested', slight: 'Slightly tired', tired: 'Tired', very: 'Very tired', exhausted: 'Exhausted' };
export const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), q = s % 60; return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(q).padStart(2, '0')}`; };
/** Kalan süre: her zaman SS:DD:SS (örn. 01:24:36). */
export const hms = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const p = (n: number) => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };
const clock = (ms: number) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const pctFmt = (v: number) => v.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
/** Tek ortak saat: ekranda bir interval; arka plandan dönünce hemen yenilenir. */
function useNow(active: boolean) { const [n, setN] = useState(Date.now()); useEffect(() => { if (!active) return; const id = setInterval(() => setN(Date.now()), 1000); const vis = () => { if (!document.hidden) setN(Date.now()); }; document.addEventListener('visibilitychange', vis); return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); }; }, [active]); return n; }
const Flame = ({ size = 18 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 4-3 5-3 9a3 3 0 0 0 1.5 2.6C10 12 11 9 12 8c0 3 4 4.5 4 8a4 4 0 0 1-8 0c0 .6.1 1 .3 1.4A6 6 0 0 0 12 22a6 6 0 0 0 6-6c0-5-6-6.5-6-14Z" /></svg>;
/** Ekran durumu modül düzeyinde: ekrandan çıkıp dönünce seçili oyuncu, filtre ve seçimler sıfırlanmaz. */
const UI = { pid: '', sel: new Set<string>(), q: '', filt: 'all' as 'all' | 'xi' | 'bench' | 'pos', posG: 'ATT' as 'GK' | 'DEF' | 'MID' | 'ATT', st: 'all' as 'all' | 'ready' | 'tired' | 'busy' | 'injured', area: 'shoot' as TArea, attr: undefined as AttrKey | undefined, inten: 'normal' as Intensity, view: 'plan' as 'list' | 'plan' | 'act', listTop: 0 };
type Plan = { p: Player; area: TArea; attr: AttrKey };

/** Antrenmanda çevrilebilir kart: ön yüz mevcut kart bileşeni; arka yüz modeldeki GERÇEK özellikler (saha/kaleci). Animasyon ~300 ms; azaltılmış harekette anında. Kart boyutu/seçili oyuncu/kaydırma değişmez. */
function TrainFlip({ p, keys, sel }: { p: any; keys: readonly string[]; sel: string }) {
  const [on, setOn] = React.useState(false); const tr = getLang() === 'tr';
  return <div className={`tcf${on ? ' on' : ''}`}>
    <div className="tcf-in">
      <div className="tcf-f" aria-hidden={on}><PlayerCard p={p} variant="medium" width={78} /></div>
      <div className="tcf-b" aria-hidden={!on}><b className="tcf-h">{tr ? 'KART ARKA YÜZÜ' : 'CARD BACK'}</b>
        <div className="tcf-l">{keys.map((k) => { const v = Math.round(p.attrs[k] ?? 0); return <div key={k} className={`tcf-r${sel === k ? ' sel' : ''}`}><span>{t(`attr.${k}`)}</span><b>{v}</b><i style={{ width: `${Math.max(3, Math.min(100, v))}%` }} /></div>; })}</div></div>
    </div>
    <button type="button" className="tcf-btn" aria-pressed={on} onClick={() => setOn(!on)}>{on ? (tr ? 'Ön yüze çevir' : 'Flip to front') : (tr ? '↻ Arka yüz' : '↻ Back')}</button>
  </div>;
}

export function Training() {
  const s = useSave(), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const params = useStore((x) => x.params) as any;
  const tr = getLang() !== 'en'; const T = (a: string, b: string) => (tr ? a : b); const AR = tr ? AREA_TR : AREA_EN, IN = tr ? INT_TR : INT_EN, INN = tr ? INT_NOTE_TR : INT_NOTE_EN, FT = tr ? FAT_TR : FAT_EN;
  const { ref: wref, wide, w } = useWide(1);
  const mode: 3 | 2 | 1 = w >= 720 ? 3 : w >= 470 ? 2 : 1;
  const tab: 'players' | 'team' = params?.tab === 'team' ? 'team' : 'players';
  const [, force] = useState(0); const rerender = () => force((n) => n + 1);
  const [pid, setPidS] = useState<string>(() => (params?.pid && s.players.some((x) => x.id === params.pid) ? params.pid : UI.pid && s.players.some((x) => x.id === UI.pid) ? UI.pid : s.players[0]?.id || ''));
  const setPid = (id: string) => { UI.pid = id; setPidS(id); };
  const [cancelFor, setCancelFor] = useState<string | null>(null); const [adBusy, setAdBusy] = useState<string | null>(null);
  const [clash, setClash] = useState<{ pids: string[]; run: () => void; endAt: number; startAt: number; now: number } | null>(null);
  const [risk, setRisk] = useState<{ pids: string[]; run: () => void } | null>(null); const [ignoreRisk, setIgnoreRisk] = useState(false);
  const [bulk, setBulk] = useState<{ kind: 'train' | 'rest'; title: string; pids: string[] } | null>(null); const [teamAsk, setTeamAsk] = useState<string | null>(null);
  const lock = useRef(0); const armed = () => Date.now() - lock.current > 450; /* çift tıklama, açılan onay penceresindeki butona ikinci tık olarak düşmesin */ const listRef = useRef<HTMLDivElement>(null);
  const jobsN = TR.jobs(s).length; const now = useNow(jobsN > 0 || !!clash);
  const p = s.players.find((x) => x.id === pid) || s.players[0];
  const area: TArea = p ? (p.position === 'GK' ? 'keeper' : UI.area === 'keeper' ? TR.AREA_BY_POS(p) : UI.area) : UI.area; const inten = UI.inten;
  const attrKeys = p ? AREA_ATTRS[area].filter((k) => p.attrs[k] != null) : []; const attr: AttrKey | undefined = attrKeys.includes(UI.attr as AttrKey) ? UI.attr : attrKeys[0];
  const xi = useMemo(() => new Set(s.lineupIds), [s.lineupIds.join()]); const bench = useMemo(() => new Set(s.benchIds), [s.benchIds.join()]);
  const stKind = (q: Player): 'ready' | 'tired' | 'busy' | 'injured' => { const x = TR.statusOf(s, q, now); return x.kind === 'injured' ? 'injured' : x.kind === 'training' || x.kind === 'rest' ? 'busy' : effFatigue(q) >= 40 ? 'tired' : 'ready'; };
  const qn = UI.q.trim().toLocaleLowerCase('tr');
  const list = useMemo(() => s.players.filter((q) => (UI.filt === 'all' || (UI.filt === 'xi' && xi.has(q.id)) || (UI.filt === 'bench' && bench.has(q.id)) || (UI.filt === 'pos' && posGroup(q.position) === UI.posG)) && (!qn || q.name.toLocaleLowerCase('tr').includes(qn)) && (UI.st === 'all' || stKind(q) === UI.st)), [s.players, UI.filt, UI.posG, UI.st, qn, xi, bench, Math.floor(now / 5000)]);
  const selected = [...UI.sel].filter((id) => s.players.some((x) => x.id === id)); const hidden = selected.filter((id) => !list.some((q) => q.id === id)).length;
  useEffect(() => { const el = listRef.current; if (el && UI.listTop) el.scrollTop = UI.listTop; }, [mode]);
  const nextEta = () => { const e = G.nextMatchEta(s, now); return e && e.realMs > 0 ? now + e.realMs : null; };
  const nextSoon = (() => { const e = G.nextMatchEta(s, now); return !!e && e.realMs > 0 && e.realMs < 30 * 60_000; })();
  const durMs = TC.cfg.mins[inten] * 60_000;

  const msgFor = (r: TR.StartRes) => { const n = r.started.length, rej = r.rejected; const why = (e: string) => e === 'busy' ? T('antrenmanda', 'busy') : e === 'full' ? T('tesis dolu', 'facility full') : e === 'injured' ? T('sakat', 'injured') : T('alan uygun değil', 'area mismatch'); return n ? T(`${n} futbolcu antrenmana gönderildi${rej.length ? ` · ${rej.length} atlandı (${[...new Set(rej.map((x) => why(x.err)))].join(', ')})` : ''}`, `${n} player(s) sent to training${rej.length ? ` · ${rej.length} skipped` : ''}`) : rej[0]?.err === 'busy' ? T('Futbolcunun devam eden bir antrenmanı var.', 'This player is already training.') : rej[0]?.err === 'full' ? T('Antrenman tesisi kapasitesi dolu; devam eden antrenmanlar bitince tekrar deneyin.', 'Training facility is full; try again when sessions finish.') : rej[0]?.err === 'injured' ? T('Sakat futbolcu antrenman yapamaz.', 'Injured players cannot train.') : T('Bu alan bu futbolcu için uygun değil.', 'This area does not fit this player.'); };
  const doStart = (pids: string[], force = false) => {
    if (Date.now() - lock.current < 700) return; lock.current = Date.now();
    const risky = pids.filter((id) => { const q = s.players.find((x) => x.id === id)!; return q && fatLevel(effFatigue(q)) === 'exhausted'; });
    const run = () => { const r = mut((x: G.Save) => TR.start(x, pids, area, attr, inten)); notify(msgFor(r)); };
    const ms = nextEta(); const endAt = now + durMs; const inSquad = pids.some((id) => xi.has(id) || bench.has(id));
    if (!force && ms != null && inSquad && endAt > ms) { setClash({ pids, run, endAt, startAt: ms, now }); return; }
    if (risky.length && !force && !ignoreRisk) { setRisk({ pids: risky, run }); return; } run();
  };
  const doRest = (pids: string[]) => { if (Date.now() - lock.current < 700) return; lock.current = Date.now(); const r = mut((x: G.Save) => TR.startRest(x, pids)); notify(r.started.length ? T(`${r.started.length} futbolcu dinlenmeye gönderildi`, `${r.started.length} player(s) resting`) : T('Zaten bir işlemde.', 'Already busy.')); };

  /** Toplu planı işlem anında doğrular: uygun / uygun olmayan (neden) + mevkiye uygun özellik. */
  const planBulk = (pids: string[]): { ok: Plan[]; skip: { p: Player; why: string }[] } => {
    const ok: Plan[] = [], skip: { p: Player; why: string }[] = []; let free = Math.max(0, TR.capacity(s) - TR.trainingCount(s)); const seen = new Set<string>();
    for (const id of pids) { const q = s.players.find((x) => x.id === id); if (!q || seen.has(id)) continue; seen.add(id);
      if (q.injury) { skip.push({ p: q, why: T('Sakat', 'Injured') }); continue; } if (TR.jobOf(s, id)) { skip.push({ p: q, why: T('Zaten antrenmanda/dinlenmede', 'Already busy') }); continue; }
      if (free <= 0) { skip.push({ p: q, why: T('Tesis kapasitesi dolu', 'Facility full') }); continue; }
      const a: TArea = q.position === 'GK' ? 'keeper' : area !== 'keeper' ? area : TR.AREA_BY_POS(q); const keys = AREA_ATTRS[a].filter((k) => q.attrs[k] != null);
      ok.push({ p: q, area: a, attr: attr && keys.includes(attr) ? attr : keys[0] }); free--; }
    return { ok, skip };
  };
  const bulkPick = (kind: 'xi' | 'bench' | 'sel' | 'pos' | 'tired'): { title: string; pids: string[] } => kind === 'xi' ? { title: T('İlk 11\'i antrene et', 'Train starting XI'), pids: [...s.lineupIds] } : kind === 'bench' ? { title: T('Yedekleri antrene et', 'Train bench'), pids: [...s.benchIds] } : kind === 'sel' ? { title: T(`Seçili futbolcular (${selected.length})`, `Selected (${selected.length})`), pids: selected } : kind === 'pos' ? { title: T(`Mevkiye göre (${p ? posGroup(p.position) : ''})`, 'By position'), pids: p ? s.players.filter((q) => posGroup(q.position) === posGroup(p.position)).map((q) => q.id) : [] } : { title: T('Yorgunları dinlendir', 'Rest tired'), pids: s.players.filter((q) => effFatigue(q) >= 40).map((q) => q.id) };
  const openBulk = (kind: 'xi' | 'bench' | 'sel' | 'pos' | 'tired') => { lock.current = Date.now() - 300; const b = bulkPick(kind); setBulk({ kind: kind === 'tired' ? 'rest' : 'train', ...b }); };
  const confirmBulk = () => { if (!bulk) return; const b = bulk; setBulk(null); lock.current = Date.now();
    if (b.kind === 'rest') { const ids = b.pids.filter((id) => !TR.jobOf(s, id)); const r = mut((x: G.Save) => TR.startRest(x, ids)); notify(r.started.length ? T(`${r.started.length} futbolcu dinlenmeye gönderildi · ${b.pids.length - r.started.length} atlandı`, `${r.started.length} resting`) : T('Dinlendirilecek uygun futbolcu yok.', 'No eligible player.')); return; }
    const r = mut((x: G.Save) => { const pl = (() => { const out: Plan[] = [], skip: string[] = []; let free = Math.max(0, TR.capacity(x) - TR.trainingCount(x)); for (const id of b.pids) { const q = x.players.find((z) => z.id === id); if (!q || q.injury || TR.jobOf(x, id) || free <= 0) { skip.push(id); continue; } const a: TArea = q.position === 'GK' ? 'keeper' : area !== 'keeper' ? area : TR.AREA_BY_POS(q); const keys = AREA_ATTRS[a].filter((k) => q.attrs[k] != null); out.push({ p: q, area: a, attr: attr && keys.includes(attr) ? attr : keys[0] }); free--; } return { out, skip }; })();
      const groups = new Map<string, Plan[]>(); for (const e of pl.out) { const k = `${e.area}|${e.attr}`; (groups.get(k) || groups.set(k, []).get(k)!).push(e); }
      const total: TR.StartRes = { started: [], rejected: pl.skip.map((pid) => ({ pid, err: 'busy' as const })), risky: [] };
      for (const g of groups.values()) { const rr = TR.start(x, g.map((e) => e.p.id), g[0].area, g[0].attr, inten); total.started.push(...rr.started); total.rejected.push(...rr.rejected); } return total; });
    notify(msgFor(r));
  };
  const askStartOne = () => { if (p) doStart([p.id]); };

  const stText = (q: Player) => { const x = TR.statusOf(s, q, now); return x.kind === 'training' ? `${T('Antrenmanda', 'Training')} · ${hms(x.left || 0)}` : x.kind === 'rest' ? `${T('Dinleniyor', 'Resting')} · ${hms(x.left || 0)}` : x.kind === 'completed' ? T('Antrenman tamamlandı', 'Training complete') : x.kind === 'injured' ? T('Sakat', 'Injured') : ''; };
  const Row = ({ q }: { q: Player }) => { const f = effFatigue(q), lv = fatLevel(f); const x = TR.statusOf(s, q, now); const txt = stText(q); return (
    <div className={`tc-row${q.id === pid ? ' on' : ''}`} onClick={() => { setPid(q.id); if (mode === 1) { UI.view = 'plan'; rerender(); } TR.resetSeen && mut((y: G.Save) => TR.resetSeen(y, q.id)); }}>
      <input type="checkbox" checked={UI.sel.has(q.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => { e.target.checked ? UI.sel.add(q.id) : UI.sel.delete(q.id); rerender(); }} aria-label={T('Toplu işlem için seç', 'Select for bulk')} />
      <PlayerCard p={q} variant="mini" width={42} />
      <div className="tc-m"><b title={q.name}>{q.name}</b><small>{q.age} {T('yaş', 'y')} · {t(`pos.${q.position}`)} · GEN {q.ovr}</small>
        <div className="tc-fb"><span><Bar v={q.fitness} kind={q.fitness < 40 ? 'r' : 'g'} /></span><em>%{Math.round(q.fitness)}</em></div>
        <small className={`tc-s ${x.kind}`} style={x.kind === 'idle' || x.kind === 'restAdvised' ? { color: FAT_COLOR[lv] } : undefined}>● {txt || FT[lv]}</small></div>
    </div>); };

  // ---- orta panel hesapları (gerçek yapılandırma) ----
  const gp = p ? TR.progressOf(p) : null; const pst = p ? TR.statusOf(s, p, now) : null; const lt = (p as any)?.lastTrain;
  const capped = !!p && p.ovr >= p.potential; const hasNext = !!p && !capped && !!gp && gp.next > p.ovr;
  const est = (i: Intensity) => { if (!p || !attr) return null; const pts = sessionPower(p, i, TR.ctxOf(s)); const need = needFor(p.attrs[attr]); return { pct: Math.round((pts / need) * 100), fit: TC.cfg.fitLoss[i], fat: TC.cfg.fatigueUp[i], inj: (TR.TRAIN_INJ_RATE[i] ?? 0) * 100 }; };
  const E = est(inten);
  const whyNoStart = !p ? '' : p.injury ? T('Sakat futbolcu antrenman yapamaz.', 'Injured players cannot train.') : TR.jobOf(s, p.id) ? T('Bu futbolcunun devam eden bir işlemi var.', 'This player already has a session.') : TR.trainingCount(s) >= TR.capacity(s) ? T('Antrenman tesisi kapasitesi dolu.', 'Facility full.') : '';
  const whyNoRest = !p ? '' : TR.jobOf(s, p.id) ? T('Bu futbolcunun devam eden bir işlemi var.', 'This player already has a session.') : '';

  const jobsL = TR.jobs(s).map((j) => ({ j, q: s.players.find((x) => x.id === j.pid)! })).filter((e) => e.q).sort((a, b) => a.j.endAt - b.j.endAt);
  const watch = async (j: TR.TJob, q: Player) => { setAdBusy(j.id); try { const rid = `${j.id}:${Date.now().toString(36)}`; const r = await playAd({ cat: 'training', pid: q.id }); if (!r.ok) { notify(/limit/.test(r.err) ? T('Günlük reklam limiti doldu; süre değişmedi.', 'Daily ad limit reached; time unchanged.') : T('Reklam gösterilemedi; süre değişmedi.', 'Ad unavailable; time unchanged.')); return; } const out = mut((x: G.Save) => TR.halveWithAd(x, q.id, rid, r.verified || r.mode === 'test')); notify(out.ok ? T('Kalan süre %50 azaldı.', 'Remaining time reduced by 50%.') : T('Bu antrenmanda reklam avantajı zaten kullanıldı.', 'Ad bonus already used for this training.')); } finally { setAdBusy(null); } };
  const am = adMode('training');

  const Left = <section className="tc-col tc-left" aria-label={T('Futbolcular', 'Players')}>
    <header className="tc-ch"><h3>{T('Futbolcular', 'Players')}</h3><span>{s.players.length} {T('oyuncu', 'players')}</span></header>
    <div className="tc-tools">
      <label className="tc-search"><Icon name="search" size={15} /><input value={UI.q} onChange={(e) => { UI.q = e.target.value; rerender(); }} placeholder={T('Oyuncu ara…', 'Search player…')} aria-label={T('Oyuncu ara', 'Search player')} /></label>
      <Select className="tc-sel" value={UI.st} onChange={(e) => { UI.st = e.target.value as any; rerender(); }} aria-label={T('Durum filtresi', 'Status filter')}>{([['all', T('Durum: hepsi', 'Any status')], ['ready', T('Hazır', 'Ready')], ['tired', T('Yorgun', 'Tired')], ['busy', T('Antrenmanda / dinlenmede', 'Training / resting')], ['injured', T('Sakat', 'Injured')]] as const).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      <div className="tc-chips">{(['all', 'xi', 'bench', 'pos'] as const).map((k) => <button key={k} className={`tc-chip${UI.filt === k ? ' on' : ''}`} onClick={() => { UI.filt = k; rerender(); }}>{k === 'all' ? T('Tümü', 'All') : k === 'xi' ? T('İlk 11', 'XI') : k === 'bench' ? T('Yedek', 'Bench') : T('Mevki', 'Position')}</button>)}</div>
      {UI.filt === 'pos' && <div className="tc-chips">{(['GK', 'DEF', 'MID', 'ATT'] as const).map((g) => <button key={g} className={`tc-chip${UI.posG === g ? ' on' : ''}`} onClick={() => { UI.posG = g; rerender(); }}>{g}</button>)}</div>}
      <div className="tc-selbar"><label><input type="checkbox" checked={list.length > 0 && list.every((q) => UI.sel.has(q.id))} onChange={(e) => { list.forEach((q) => (e.target.checked ? UI.sel.add(q.id) : UI.sel.delete(q.id))); rerender(); }} aria-label={T('Görünenlerin hepsini seç', 'Select all shown')} /> {T('Tümü', 'All')}</label><span>{T('Seçili', 'Selected')}: <b>{selected.length}</b>{hidden > 0 && <em> ({hidden} {T('filtre dışında', 'hidden by filter')})</em>}</span>{selected.length > 0 && <button className="tc-link" onClick={() => { UI.sel.clear(); rerender(); }}>{T('Temizle', 'Clear')}</button>}</div>
    </div>
    <div className="tc-scroll" ref={listRef} onScroll={(e) => { UI.listTop = (e.target as HTMLElement).scrollTop; }}>{list.length === 0 ? <p className="sm mut tc-empty">{s.players.length === 0 ? T('Kadroda futbolcu yok.', 'No players in squad.') : T('Filtreye uyan futbolcu yok.', 'No player matches.')}</p> : list.map((q) => <Row key={q.id} q={q} />)}</div>
  </section>;

  const Mid = <section className="tc-col tc-mid" aria-label={T('Antrenman programı', 'Training program')}>
    <header className="tc-ch"><h3>{T('Antrenman programı', 'Training program')}</h3>{mode === 2 && <button className="tc-link" onClick={() => { UI.view = 'act'; rerender(); }}>{T('Aktif işlemler', 'Active')} ({jobsL.length}) ›</button>}</header>
    {!p ? <p className="sm mut tc-empty">{T('Antrenman için futbolcu yok.', 'No player.')}</p> : <><div className="tc-scroll">
      <div className="tc-hero"><TrainFlip key={p.id} p={p} keys={attrKeys} sel={attr || ''} />
        <div className="tc-hi"><b className="tc-nm">{p.name}</b><div className="sm mut">{p.age} {T('yaş', 'y')} · {t(`pos.${p.position}`)} · GEN {p.ovr} · {T('Potansiyel', 'Potential')} {p.potential}</div>
          <div className="tc-gen">{hasNext ? <span>GEN <b>{p.ovr}</b> → <b>{gp!.next}</b></span> : <span>GEN <b>{p.ovr}</b></span>}<span className="mut"> · {T('Gelişim', 'Progress')}: <b>%{gp!.pct}</b></span></div>
          <div className="trbar" title={T('Gerçekleşmiş ilerleme', 'Realised progress')}><i style={{ width: `${gp!.pct}%` }} /></div>
          {capped && <small className="tc-warn">{T('Potansiyel sınırında: GEN artışı garanti değil, özellik ilerlemesi sınırlı.', 'At potential cap: no GEN gain guaranteed.')}</small>}
          <div className="tc-two"><div><small>{T('Kondisyon', 'Fitness')} %{Math.round(p.fitness)}</small><Bar v={p.fitness} kind={p.fitness < 40 ? 'r' : 'g'} /></div><div><small style={{ color: FAT_COLOR[fatLevel(effFatigue(p))] }}>{T('Yorgunluk', 'Fatigue')} %{Math.round(effFatigue(p))} · {FT[fatLevel(effFatigue(p))]}</small><Bar v={effFatigue(p)} kind={effFatigue(p) >= 60 ? 'r' : 'g'} /></div></div>
          {effFatigue(p) >= 40 && <small className="mut">{T('Toparlanma ≈', 'Recovery ≈')} {restEtaMin(p)} {T('dk', 'min')}</small>}</div></div>
      {pst && (pst.kind === 'training' || pst.kind === 'rest') && <div className={`trst ${pst.kind}`}>{stText(p)}</div>}
      {lt && !lt.seen && <div className="trres"><div className="gp">{lt.ovrTo > lt.ovrFrom ? <><b>GEN {lt.ovrFrom} → {lt.ovrTo}</b><span>+{lt.ovrTo - lt.ovrFrom} GEN</span></> : <b>{lt.gains.length ? T('Özellik gelişti; GEN değişmedi', 'Attribute improved; GEN unchanged') : T('Bu seansta özellik artmadı', 'No attribute gain this session')}</b>}</div>{lt.gains.map((g: any) => <div key={g.attr} className="sm">{t(`attr.${g.attr}`)}: {g.from} → {g.to}</div>)}{!lt.gains.some((g: any) => g.attr === lt.main) && lt.reason && <div className="sm mut">{lt.reason === 'potential_cap' ? T('Neden: oyuncu potansiyel sınırında; GEN bu sınırı aşamaz.', 'Reason: player is at the potential cap.') : lt.reason === 'attr_max' ? T('Neden: özellik zaten en üst değerde (99).', 'Reason: attribute is already 99.') : T(`Neden: ilerleme birikti (bir sonraki +1 için %${lt.progress ?? 0}); henüz tam bir puan değil.`, `Reason: progress accumulated (${lt.progress ?? 0}% to next +1).`)}</div>}</div>}
      {(() => { const rc = TR.recommend(p); return <div className="tc-sug"><span>💡 {T('Akıllı öneri', 'Smart pick')}: <b>{t(`attr.${rc.attr}`)}</b> <small className="mut">— {rc.why}</small></span>{!(attr === rc.attr) && <button className="tc-link" onClick={() => { UI.area = rc.area; UI.attr = rc.attr; rerender(); }}>{T('Uygula', 'Apply')}</button>}</div>; })()}
      <div className="tc-lab">{T('Geliştirilecek özellik', 'Attribute to train')}</div>
      {p.position !== 'GK' && <div className="tc-chips">{T_AREAS.filter((a) => a !== 'keeper').map((a) => <button key={a} className={`tc-chip sm${area === a ? ' on' : ''}`} onClick={() => { UI.area = a; UI.attr = undefined; rerender(); }}><Icon name={AREA_IC[a]} size={13} />{AR[a]}</button>)}</div>}
      <div className="tc-attrs">{attrKeys.map((k) => <button key={k} className={`tc-attr${attr === k ? ' on' : ''}`} onClick={() => { UI.attr = k; rerender(); }}><span>{t(`attr.${k}`)}</span><b>{p.attrs[k]}</b></button>)}</div>
      <div className="tc-lab">{T('Antrenman yoğunluğu', 'Intensity')}</div>
      <div className="tc-int">{INTENSITIES.map((i) => <button key={i} className={`tc-ic ${i}${inten === i ? ' on' : ''}`} onClick={() => { UI.inten = i; rerender(); }}>{inten === i && <i className="tc-tick"><Icon name="check" size={12} /></i>}<span className="tc-ico">{i === 'light' ? <Icon name="run" size={20} /> : i === 'normal' ? <Icon name="dumbbell" size={20} /> : <Flame size={20} />}</span><b>{IN[i]}</b><em>{TC.cfg.mins[i]} {T('dk', 'min')}</em><small>{INN[i]}</small></button>)}</div>
      {attr && <div className="tc-sel"><b>{t(`attr.${attr}`)}</b><span>{T('Mevcut güç', 'Current')} <b>{p.attrs[attr as keyof typeof p.attrs]}</b></span><span>{T('Süre', 'Duration')} <b>{TC.cfg.mins[inten]} {T('dk', 'min')}</b></span><span>{T('Maliyet', 'Cost')} <b>{T('Ücretsiz', 'Free')}</b></span><span>GEN <b>{p.ovr}</b> / {T('Potansiyel', 'Pot.')} <b>{p.potential}</b></span><span>{T('Kalan gelişim kapasitesi', 'Growth room left')} <b>{Math.max(0, p.potential - p.ovr)} GEN</b></span></div>}
      <div className="tc-est"><div className="tc-lab" style={{ margin: 0 }}>{T('Tahmini etkiler', 'Estimated effects')}</div>
        {E ? <div className="tc-est3"><div><small>{T('Gelişim', 'Growth')}</small><b className="up">{capped ? T('sınırlı', 'limited') : `≈ %${E.pct}`}</b><em>{T('özellik ilerlemesi', 'attr. progress')}</em></div><div><small>{T('Kondisyon', 'Fitness')}</small><b className="dn">−{E.fit}</b><em>{T('puan', 'pts')}</em></div><div><small>{T('Yorgunluk', 'Fatigue')}</small><b className="wn">+{E.fat}</b><em>{T('puan', 'pts')}</em></div><div><small>{T('Sakatlık riski', 'Injury risk')}</small><b className="rk">%{pctFmt(E.inj)}</b><em>{T('seans başına', 'per session')}</em></div></div> : <p className="sm mut">{T('Tahmin mevcut değil.', 'Estimate unavailable.')}</p>}
        <small className="mut">{T('Tahmini değerler kesin sonuç değildir; yaş, potansiyel, tesis ve teknik ekip etkileri hesaba katılır.', 'Estimates are not guaranteed; age, potential, facility and staff are included.')}</small></div>
      {nextSoon && (xi.has(p.id) || bench.has(p.id)) && <p className="sm" style={{ color: '#f59e0b' }}><Icon name="warn" size={13} /> {T('Maça az süre kaldı; maç kadrosundaki oyuncunun antrenmanı maç boyunca duraklatılır.', 'Match is near; squad players pause during the match.')}</p>}
    </div>
    <footer className="tc-foot">{(whyNoStart || whyNoRest) && <small className="tc-why">{whyNoStart || whyNoRest}</small>}
      <div className="tc-btns"><button className="btn tc-go" disabled={!!whyNoStart} onClick={askStartOne}><Icon name="dumbbell" size={15} /> {T('Antrenmana Gönder', 'Start Training')}</button>
        <button className="btn sec tc-rest" disabled={!!whyNoRest} onClick={() => doRest([p.id])}><Icon name="heart" size={15} /> {T('Dinlendir', 'Rest')} · {TC.cfg.restMin} {T('dk', 'min')}</button></div></footer></>}
  </section>;

  const Right = <section className="tc-col tc-right" aria-label={T('Devam eden işlemler', 'Active sessions')}>
    <header className="tc-ch"><h3><Icon name="clock" size={16} /> {T('Devam eden işlemler', 'Active sessions')}</h3><span>{jobsL.length}</span>{mode === 2 && <button className="tc-link" onClick={() => { UI.view = 'plan'; rerender(); }}>‹ {T('Program', 'Program')}</button>}</header>
    <div className="tc-scroll">
      {jobsL.length === 0 ? <p className="sm mut tc-empty">{T('Devam eden antrenman veya dinlenme yok.', 'No active sessions.')}</p> : jobsL.map(({ j, q }) => { const at = TR.clock(s, now); const left = TR.leftMs(j, at); const total = j.kind === 'train' ? (j.dur || Math.max(1, j.endAt - j.startAt + (j.boost?.skipMs || 0))) : Math.max(1, j.endAt - j.startAt); const pct = Math.round(Math.min(1, Math.max(0, (total - left) / total)) * 100);
        return <div key={j.id} className="tc-job" onClick={() => setPid(q.id)}>
          <PlayerCard p={q} variant="mini" width={40} />
          <div className="tc-jm"><div className="tc-jt"><b title={q.name}>{q.name}</b><span className="tc-time">{hms(left)}</span></div>
            <small>{j.kind === 'rest' ? T('Dinlenme', 'Rest') : `${IN[j.intensity!]} · ${t(`attr.${j.attr}`)}`}</small>
            <div className="tc-jb"><span><i style={{ width: `${pct}%` }} /></span><em>%{pct}</em></div>
            <small className="mut">{T('Bitiş', 'Ends')} {clock(j.endAt)}</small>
            {j.kind === 'train' && <div className="tc-jbtn"><button className="btn sm tc-ad" disabled={!!j.boost || adBusy === j.id || am === 'off'} title={am === 'off' && !adPaused('training') ? T('Reklam sağlayıcı bu sürümde yapılandırılmadı', 'Ad provider not configured') : ''} onClick={(e) => { e.stopPropagation(); void watch(j, q); }}><Icon name="ads" size={13} /> {j.boost ? T('Reklam avantajı kullanıldı', 'Ad bonus used') : am === 'free' ? T('Süreyi %50 azalt (ücretsiz)', 'Halve time (free)') : am === 'test' ? T('Süreyi %50 azalt (TEST)', 'Halve time (TEST)') : T('Süreyi %50 azalt (reklam)', 'Halve time (ad)')}</button>
              <button className="btn sm tc-x" onClick={(e) => { e.stopPropagation(); setCancelFor(q.id); }}><Icon name="close" size={12} /> {T('İptal', 'Cancel')}</button></div>}
            {j.kind === 'train' && !j.boost && am !== 'off' && <small className="mut">{T('Reklam hakkı: bu seans için 1 (günlük ortak limit geçerli)', 'Ad: 1 for this session (daily shared limit applies)')}</small>}
            {j.kind === 'train' && am === 'off' && <small className="mut">{adPaused('training') ? <AdPauseNote k="training" /> : T('Reklam sağlayıcı yapılandırılmadı', 'Ad provider not configured')}</small>}
          </div></div>; })}
      <div className="tc-lab"><Icon name="friends" size={14} /> {T('Toplu işlemler', 'Bulk actions')}</div>
      <div className="tc-bulk">{([['xi', T('İlk 11\'i antrene et', 'Train XI'), 'friends', s.lineupIds.length], ['bench', T('Yedekleri antrene et', 'Train bench'), 'bench', s.benchIds.length], ['sel', T(`Seçili futbolcular (${selected.length})`, `Selected (${selected.length})`), 'check', selected.length], ['pos', T('Mevkiye göre', 'By position') + (p ? ` (${posGroup(p.position)})` : ''), 'formation', 1], ['tired', T('Yorgunları dinlendir', 'Rest tired'), 'heart', 1]] as const).map(([k, lab, ic, n]) => <button key={k} className="tc-bb" disabled={!n || (k === 'sel' && !selected.length)} onClick={() => openBulk(k as any)}><Icon name={ic} size={15} /><span>{lab}</span><i>›</i></button>)}</div>
    </div>
  </section>;

  const TeamTab = <div className="tc-team"><h3>{t('training.squad')}</h3><p className="sm mut">{T('Takım antrenmanı tüm kadroya uygulanır; ücret tahsil edilir, etkiler anında işlenir.', 'Team sessions apply to the whole squad; cost is charged and effects apply instantly.')}</p>
    <div className="tc-tgrid">{TRAININGS.filter((x) => x.team).map((x) => <div key={x.id} className="tc-tcard"><b>{t(`training.${x.id}`)}</b><small className="mut">{T('Ücret', 'Cost')}: {money(x.cost)} · {T('Kondisyon', 'Fitness')} −{Math.round(x.fitnessCost / 2)}{x.chemistry ? ` · ${T('Uyum', 'Chemistry')} +${x.chemistry}` : ''}{x.tactical ? ` · ${T('Taktik', 'Tactical')} +${x.tactical}` : ''}</small><button className="btn sm" disabled={s.money < x.cost} onClick={() => setTeamAsk(x.id)}>{s.money < x.cost ? T('Bakiye yetersiz', 'Not enough money') : T('Başlat', 'Start')}</button></div>)}</div>
    <p className="sm mut" style={{ marginTop: 8 }}>{T('Kamp için üstteki Kamp sekmesini kullan.', 'Use the Camp tab for camps.')}</p></div>;

  const view = mode === 3 ? null : mode === 2 ? (UI.view === 'act' ? 'act' : 'plan') : UI.view;
  const body = tab === 'team' ? TeamTab : <div ref={wref} className={`tc3 m${mode}`}>
    {mode === 1 && <div className="tc-seg" role="tablist">{(['list', 'plan', 'act'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => { UI.view = v; rerender(); }}>{v === 'list' ? `${T('Liste', 'List')} (${s.players.length})` : v === 'plan' ? T('Program', 'Program') : `${T('Aktif', 'Active')} (${jobsL.length})`}</button>)}</div>}
    {(mode !== 1 || view === 'list') && Left}{(mode === 3 || (mode === 2 && view !== 'act') || (mode === 1 && view === 'plan')) && Mid}{(mode === 3 || (mode === 2 && view === 'act') || (mode === 1 && view === 'act')) && Right}
  </div>;
  const sc = bulk && (bulk.kind === 'rest' ? { ok: bulk.pids.filter((id) => !TR.jobOf(s, id)).map((id) => ({ p: s.players.find((x) => x.id === id)!, area, attr: attr! })), skip: bulk.pids.filter((id) => TR.jobOf(s, id)).map((id) => ({ p: s.players.find((x) => x.id === id)!, why: T('Zaten bir işlemde', 'Already busy') })) } : planBulk(bulk.pids));
  const bms = nextEta();
  return <Page title={t('training.title')} back>
    <div ref={tab === 'team' ? wref : undefined} className="span2 tc-wrap">{body}</div>
    {cancelFor && (() => { const q = s.players.find((x) => x.id === cancelFor); const j = q && TR.jobOf(s, q.id); if (!q || !j) return null; const m = Math.round((j.dur || 0) / 60000); const h = m >= 60 ? `${Math.floor(m / 60)} ${T('saatlik', 'hour')}` : `${m} ${T('dakikalık', 'min')}`; return <Modal onClose={() => setCancelFor(null)}><h3 style={{ marginTop: 0 }}>{T('Antrenmanı iptal et?', 'Cancel training?')}</h3>
      <p className="sm">{T(`${q.name} için başlayan ${h} antrenman iptal edilirse bu antrenmandaki ilerleme ve varsa reklamla kazandığın süre avantajı tamamen silinir. Yeniden gönderirsen antrenman baştan, tam süreyle ve %0 ilerlemeyle başlar. Şimdiye kadar oluşan yorgunluk korunur; daha önce kazanılmış kalıcı gelişim silinmez.`, `Cancelling the ${h} training for ${q.name} erases all progress and any ad time bonus. Sending again restarts it from the full duration at 0%. Fatigue already accrued is kept; permanent gains are not lost.`)}</p>
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => { const r = mut((x: G.Save) => TR.cancel(x, q.id)); setCancelFor(null); notify(r.ok ? T('Antrenman iptal edildi.', 'Training cancelled.') : T('Antrenman zaten tamamlandı.', 'Training already completed.')); }}>{T('Evet, iptal et', 'Yes, cancel')}</button><button className="btn sec" onClick={() => setCancelFor(null)}>{T('Vazgeç', 'Back')}</button></div></Modal>; })()}
    {clash && <Modal onClose={() => setClash(null)}><h3 style={{ marginTop: 0, color: '#f59e0b' }}><Icon name="warn" size={18} /> {T('Antrenman maçtan sonra bitecek', 'Training ends after the match')}</h3>
      <p className="sm">{T(`${clash.pids.map((id) => s.players.find((x) => x.id === id)?.name).filter(Boolean).slice(0, 3).join(', ')}${clash.pids.length > 3 ? ` +${clash.pids.length - 3}` : ''} için seçilen antrenman ${clock(clash.endAt)} saatinde biter; sonraki maç ${clock(clash.startAt)} saatinde. Maça kalan hazırlık süresi: ${hms(Math.max(0, clash.startAt - now))}. Antrenmandaki futbolcu bu maçta oynayamaz.`, `Training ends at ${clock(clash.endAt)}, the match starts at ${clock(clash.startAt)} (in ${hms(Math.max(0, clash.startAt - now))}). The player cannot play in that match.`)}</p>
      <div className="col" style={{ gap: 6 }}><button className="btn" onClick={() => { if (!armed()) return; const c = clash; setClash(null); c.run(); }}>{T('Yine de antrenmana gönder', 'Send anyway')}</button><button className="btn sec" onClick={() => { if (!armed()) return; UI.inten = 'light'; setClash(null); rerender(); }}>{T('Daha kısa antrenman seç', 'Pick shorter')}</button><button className="btn sec" onClick={() => setClash(null)}>{T('Vazgeç', 'Cancel')}</button></div></Modal>}
    {risk && <Modal onClose={() => setRisk(null)}><h3 style={{ marginTop: 0, color: '#ef4444' }}><Icon name="warn" size={18} /> {T('YÜKSEK SAKATLIK RİSKİ', 'HIGH INJURY RISK')}</h3>
      {risk.pids.slice(0, 4).map((id) => { const q = s.players.find((x) => x.id === id)!; return <p key={id} className="sm"><b>{q.name}</b> · {T('Kondisyon', 'Fitness')} %{Math.round(q.fitness)}</p>; })}
      <p className="sm mut">{T('Bu futbolcu son dönemde yoğun antrenman yaptı. Dinlendirilmesi öneriliyor.', 'This player trained hard recently. Rest is recommended.')}</p>
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => { if (!armed()) return; lock.current = 0; doRest(risk.pids); setRisk(null); }}>{T('Dinlendir', 'Rest')}</button><button className="btn sec" onClick={() => { if (!armed()) return; setIgnoreRisk(true); const r = risk; setRisk(null); r.run(); }}>{T('Yine de devam et', 'Continue anyway')}</button></div></Modal>}
    {bulk && bulk.kind === 'train' && <TrainPlanner title={bulk.title} pids={bulk.pids} inten={inten} onClose={() => setBulk(null)} onIntensity={(i) => { UI.inten = i; rerender(); }} />}
    {bulk && bulk.kind === 'rest' && sc && <Modal onClose={() => setBulk(null)}><h3 style={{ marginTop: 0 }}>{bulk.title}</h3>
      <div className="tc-bm">
        {false && <p className="sm">{T('Yoğunluk', 'Intensity')}: <b>{IN[inten]}</b> · {TC.cfg.mins[inten]} {T('dk', 'min')} · {T('Ücret', 'Cost')}: <b>{T('Ücretsiz', 'Free')}</b> · {T('Bitiş', 'Ends')}: <b>{clock(now + durMs)}</b></p>}
        <div className="tc-lab">{T('Uygun', 'Eligible')} ({sc.ok.length})</div>
        {sc.ok.length === 0 ? <p className="sm mut">{T('Uygun futbolcu yok.', 'None.')}</p> : <ul className="tc-ul">{sc.ok.slice(0, 40).map((e) => <li key={e.p.id}><b>{e.p.name}</b> <small className="mut">{t(`pos.${e.p.position}`)}{bulk.kind === 'train' ? ` · ${AR[e.area]} · ${t(`attr.${e.attr}`)} ${e.p.attrs[e.attr]}` : ` · ${T('Kondisyon', 'Fitness')} %${Math.round(e.p.fitness)}`}</small></li>)}</ul>}
        {sc.skip.length > 0 && <><div className="tc-lab">{T('Uygun olmayanlar', 'Skipped')} ({sc.skip.length})</div><ul className="tc-ul">{sc.skip.slice(0, 40).map((e) => <li key={e.p.id}><b>{e.p.name}</b> <small style={{ color: '#f59e0b' }}>{e.why}</small></li>)}</ul></>}
      </div>
      <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="btn" disabled={sc.ok.length === 0} onClick={() => armed() && confirmBulk()}>{T(`Onayla (${sc.ok.length})`, `Confirm (${sc.ok.length})`)}</button><button className="btn sec" onClick={() => setBulk(null)}>{T('Vazgeç', 'Cancel')}</button></div></Modal>}
    {teamAsk && (() => { const x = TRAININGS.find((q) => q.id === teamAsk)!; return <Modal onClose={() => setTeamAsk(null)}><h3 style={{ marginTop: 0 }}>{t(`training.${x.id}`)}</h3><p className="sm">{T(`Ücret ${money(x.cost)} tahsil edilir ve etkiler tüm kadroya anında uygulanır.`, `Cost ${money(x.cost)} is charged; effects apply to the whole squad at once.`)}</p><div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => { const r = mut((q: G.Save) => G.trainPlayer(q, s.players[0].id, x.id)); setTeamAsk(null); notify(r.ok ? t('training.done') : t(r.err || 'common.error')); }}>{T('Onayla', 'Confirm')}</button><button className="btn sec" onClick={() => setTeamAsk(null)}>{T('Vazgeç', 'Cancel')}</button></div></Modal>; })()}
  </Page>;
}
