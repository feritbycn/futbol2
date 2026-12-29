import { adPaused, adLbl } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import React, { useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import * as J from '../game/jobs';
import { Icon, Modal } from '../ui/common';
import { Page } from './main';
import { ProdIcon, useCfgSync } from './discipline';
import { useConfirm } from './productPanel';
import { useAdWatch } from './adFlow';
import { jobName } from '../game/labels';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const KIND: Record<string, [string, string]> = { training: ['Antrenman programı', 'Training program'], stadium: ['Stadyum inşaatı', 'Stadium construction'], stadsys: ['Stadyum sistemi', 'Stadium system'], scout: ['Gözlemci araştırması', 'Scout research'], analysis: ['Transfer analizi', 'Transfer analysis'] };
const CAT = (k: string) => (k === 'analysis' ? 'scout' : k === 'stadsys' ? 'stadium' : k) as 'training' | 'stadium' | 'scout';
const SPEED: S.ProductId[] = ['speed1', 'speed3', 'speed6', 'speed12', 'speed24'];
const POS = ['GK', 'CB', 'LB', 'RB', 'CM', 'CAM', 'LW', 'RW', 'ST'];

export function Jobs() {
  useCfgSync(); const [cfm, ask] = useConfirm();
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [start, setStart] = useState<'training' | 'mass' | 'scout' | 'analysis' | null>(null); const [pl, setPl] = useState<string | null>(null);
  const cfg = D.cfgOf(s), d = D.disc(s); const jobs = J.jobsOf(s).filter((j) => !j.done); const done = J.jobsOf(s).filter((j) => j.done).slice(-5).reverse();
  const run = (f: (x: G.Save) => D.R, ok?: (r: D.R) => string) => { const r = mut((x: G.Save) => f(x)) as D.R; notify(r.ok ? (ok ? ok(r) : 'OK') : String(r.err)); };
  const runProd = (k: S.ProductId, f: (x: G.Save, tx: string) => D.R, ok?: (r: D.R) => string) => { void D.shopTx('use', k, (tx) => mut((x: G.Save) => f(x, tx)) as D.R).then((r) => notify(r.ok ? (ok ? ok(r) : 'OK') : String(r.err))); };
  const adw = useAdWatch(); const watch = (j: S.TimedJob) => void adw({ cat: CAT(j.kind), pid: j.id }, (r) => `-${r.info.cut} ${L('saat', 'h')}`);
  const trainings = S.TRAININGS.filter((t: any) => !t.team);
  const used = (k: string) => ((D.todayUse(s) as any).cats?.[CAT(k)] || 0) as number; const pct = (k: S.TimedJobKind) => (k === 'training' ? cfg.reward.speedTraining : k === 'stadsys' ? cfg.reward.speedStadium : k === 'stadium' ? cfg.reward.speedStadium : cfg.reward.speedScout); const reports = Object.values(((s as any).reports || {}) as Record<string, any>).slice(-5);
  return (
    <Page title={L('Süreçler ve Hızlandırma', 'Processes & Speed-ups')} back>
      <div className="card"><p className="sm mut">{L('Süreler oyun saatidir (1 maç haftası = 168 saat) ve yalnızca oynadığın resmi maçlarla ilerler; gerçek zamanla karışmaz. Hızlandırma süreyi kısaltır, maliyeti sıfırlamaz, ödül yalnızca bir kez verilir. Klanın resmi tesisleri etkilenmez.', 'Durations are game hours (1 match week = 168h) and advance only with official matches. Speed-ups cut time, never the cost; the reward is granted once. Official clan facilities are unaffected.')}</p>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn sm" onClick={() => setStart('training')}>{L('Antrenman başlat', 'Start training')}</button><button className="btn sm" onClick={() => setStart('mass')}>{L('Toplu antrenman', 'Squad training')}</button><button className="btn sm" onClick={() => run((x) => J.startStadium(x), () => L('İnşaat başladı (%20 ucuz)', 'Construction started (20% cheaper)'))}>{L('Stadyum inşaatı başlat', 'Start stadium build')}</button><button className="btn sm" onClick={() => setStart('analysis')}>{L('Transfer analizi', 'Transfer analysis')} ({J.ANALYSIS_COST})</button><button className="btn sm" onClick={() => setStart('scout')}>{L('Gözlemci araştırması', 'Scout research')} ({J.SCOUT_COST})</button></div></div>
      {jobs.length === 0 && <div className="card center"><p>{L('Devam eden süreç yok.', 'No active processes.')}</p></div>}
      {jobs.map((j) => <div key={j.id} className="card"><div className="row" style={{ justifyContent: 'space-between' }}><b>{L(...KIND[j.kind])}</b><span className="sm mut">{jobName(j, getLang() === 'tr')}</span></div>
        <div className="sm">{L('Kalan', 'Left')}: {j.left} {L('saat', 'h')} ({Math.ceil(j.left / S.HOURS_PER_ROUND)} {L('maç haftası', 'match weeks')}) · %{S.jobProgress(j)}</div>
        <div style={{ height: 6, background: '#ffffff1f', borderRadius: 3 }}><div style={{ width: `${S.jobProgress(j)}%`, height: 6, background: 'var(--gold)', borderRadius: 3 }} /></div>
        <div className="sm mut">{L('Reklam hızlandırma', 'Ad speed-ups')}: {j.ads}/{S.JOB_ADS_MAX[j.kind]} · {L('günlük', 'daily')} {used(j.kind)}/{cfg.limits[CAT(j.kind)]}</div><AdPauseNote k={CAT(j.kind) as any} />
        <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}><button className="btn sm" disabled={adPaused(CAT(j.kind) as any) || !S.canSpeedAd(j).ok || used(j.kind) >= cfg.limits[CAT(j.kind)]} onClick={() => watch(j)}><Icon name="ads" size={14} /> {adLbl(CAT(j.kind) as any, L(`Reklam: -%${pct(j.kind)}`, `Ad: -${pct(j.kind)}%`), L(`Ücretsiz: -%${pct(j.kind)}`, `Free: -${pct(j.kind)}%`))}</button>
          {(['trainFocus', 'scoutPack'] as S.ProductId[]).filter((k) => (d.inv[k] || 0) > 0 && ((k === 'trainFocus' && j.kind === 'training' && !j.meta.focus) || (k === 'scoutPack' && (j.kind === 'scout' || j.kind === 'analysis') && !j.meta.pack))).map((k) => <button key={k} className="btn sm sec" onClick={() => ask({ product: k, target: `${L(...KIND[j.kind])} · ${jobName(j, getLang() === 'tr')}`, ok: () => runProd(k, (x, tx) => (k === 'scoutPack' ? J.applyJobProduct(x, j.id, k, tx) : J.applyJobProduct(x, j.id, k, tx)), (r) => (r.info?.cut ? `-${r.info.cut} ${L('saat', 'h')}` : 'OK')) })}><ProdIcon id={k} size={18} /> {k === 'trainFocus' ? L('Odak +%25', 'Focus +25%') : `-${cfg.effects.scoutPack >= 2 ? cfg.effects.scoutPack : 12}${L('s', 'h')}`} ×{d.inv[k]}</button>)}
          {SPEED.filter((k) => (d.inv[k] || 0) > 0).map((k) => <button key={k} className="btn sm sec" onClick={() => ask({ product: k, target: `${L(...KIND[j.kind])} · ${jobName(j, getLang() === 'tr')}`, detail: `${j.left} ${L('saat', 'h')} → ${Math.max(0, j.left - cfg.effects[k])} ${L('saat', 'h')}`, ok: () => runProd(k, (x, tx) => J.speedProduct(x, j.id, k, tx), (r) => `-${r.info.cut} ${L('saat', 'h')}`) })}><ProdIcon id={k} size={18} /> {cfg.effects[k]}{L('s', 'h')} ×{d.inv[k]}</button>)}</div></div>)}
      {done.length > 0 && <div className="card"><b>{L('Tamamlananlar', 'Completed')}</b>{done.map((j) => <div key={j.id} className="sm mut">{L(...KIND[j.kind])} · {jobName(j, getLang() === 'tr')}{j.early ? ` · ${L('erken', 'early')}` : ''}</div>)}</div>}
      {reports.length > 0 && <div className="card"><b>{L('Transfer raporları', 'Transfer reports')}</b>{reports.map((r: any, i: number) => <div key={i} className="sm">{r.name} · OVR {r.ovr} · {L('potansiyel', 'potential')} ~{r.pot} (±{r.err})</div>)}<div className="sm mut">{L('Doğruluk analist seviyesine bağlıdır.', 'Accuracy depends on analyst level.')}</div></div>}
      {cfm}
      {start === 'training' && <Modal onClose={() => { setStart(null); setPl(null); }}><h3 style={{ marginTop: 0 }}>{L('Antrenman programı (72 saat, etki ×1.5)', 'Training program (72h, effect ×1.5)')}</h3>
        {!pl ? s.players.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 14).map((p) => <button key={p.id} className="trow2" onClick={() => setPl(p.id)}><div className="sp"><b>{p.name}</b><div className="sm mut">{p.position} · OVR {p.ovr}</div></div><i>›</i></button>) : trainings.map((t: any) => <button key={t.id} className="trow2" onClick={() => { const id = pl; setPl(null); setStart(null); run((x) => J.startTraining(x, id, t.id), () => L('Program başladı', 'Program started')); }}><div className="sp"><b>{t.id}</b></div><span className="sm">{t.cost}</span></button>)}</Modal>}
      {start === 'mass' && <Modal onClose={() => setStart(null)}><h3 style={{ marginTop: 0 }}>{L('Toplu antrenman (72 saat, tüm uygun kadro)', 'Squad training (72h, whole eligible squad)')}</h3><p className="sm mut">{L('Ücret baştan düşer; program bitince herkese uygulanır. Hızlandırma süreyi kısaltır, ücreti geri vermez.', 'Cost is paid upfront; applied to everyone when done. Speed-ups cut time, never the cost.')}</p>{trainings.filter((t: any) => t.id !== 'gkReflex').map((t: any) => { const n = G.squadTrainTargets(s, t.id).length, cost = G.squadTrainCost(s, t.id); return <button key={t.id} className="trow2" disabled={!n || s.money < cost} onClick={() => { setStart(null); run((x) => J.startSquadTraining(x, t.id), (r) => `${r.info.n} ${L('oyuncu', 'players')} · ${r.info.paid}`); }}><div className="sp"><b>{t.id}</b><div className="sm mut">{n} × {t.cost}</div></div><span className="sm">{cost}</span></button>; })}</Modal>}
      {start === 'analysis' && <Modal onClose={() => setStart(null)}><h3 style={{ marginTop: 0 }}>{L('Analiz edilecek oyuncu (transfer listesi)', 'Player to analyze (market)')}</h3>{s.market.slice(0, 12).map((p: any) => <button key={p.id} className="trow2" onClick={() => { setStart(null); run((x) => J.startAnalysis(x, p.id), () => L('Analiz başladı', 'Analysis started')); }}><div className="sp"><b>{p.name}</b><div className="sm mut">{p.position} · OVR {p.ovr}</div></div><i>›</i></button>)}{s.market.length === 0 && <p className="sm mut">{L('Transfer listesi boş.', 'Market is empty.')}</p>}</Modal>}
      {start === 'scout' && <Modal onClose={() => setStart(null)}><h3 style={{ marginTop: 0 }}>{L('Araştırılacak mevki', 'Position to scout')}</h3><p className="sm mut">{L('Rapor kalitesi gözlemcinin seviyesine ve tesise bağlıdır; reklam veya elmas daha iyi oyuncu garanti etmez.', 'Report quality depends on scout level and facility; ads/gems never guarantee better players.')}</p>{POS.map((p) => <button key={p} className="trow2" onClick={() => { setStart(null); run((x) => J.startScout(x, p), () => L('Araştırma başladı', 'Research started')); }}><div className="sp"><b>{p}</b></div><i>›</i></button>)}</Modal>}
    </Page>
  );
}
