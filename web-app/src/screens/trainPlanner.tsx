import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Select } from '../ui/Select';
import { posGroup, TC, effFatigue, fatLevel, sessionPower, needFor, AREA_ATTRS, type Intensity, type AttrKey, type TArea, type Player } from '@fi/shared';
import { t, getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as TR from '../game/train';
import * as MD from '../game/matchday';
import * as MS from '../game/matchservice';
import { Icon, PlayerCard, Bar } from '../ui/common';

const tr = () => getLang() !== 'en'; const T = (a: string, b: string) => (tr() ? a : b);
const hm = (ms: number, ref = Date.now()) => { const d = new Date(ms); const h = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); return new Date(ref).toDateString() === d.toDateString() ? h : `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} ${h}`; };
const hms = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const p = (n: number) => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };
const INT: Record<Intensity, [string, string]> = { light: ['Hafif', 'Light'], normal: ['Normal', 'Normal'], intense: ['Yoğun', 'Intense'] };
type Pick = { area: TArea; attr: AttrKey; manual: boolean };
export type PlannerProps = { title: string; pids: string[]; inten: Intensity; area?: TArea; attr?: AttrKey; onClose: () => void; onIntensity: (i: Intensity) => void };

/** Ortak toplu antrenman planlayıcı: İlk 11 / Yedekler / Seçili / Mevkiye göre aynı bileşeni kullanır. Taslaktır; onaya kadar veri değiştirmez. */
export function TrainPlanner({ title, pids, inten, onClose, onIntensity }: PlannerProps) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [now, setNow] = useState(Date.now()); useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  // Arka plan kaydırması kilitli; geri tuşu / Esc önce pencereyi kapatır.
  useEffect(() => { const old = document.body.style.overflow; document.body.style.overflow = 'hidden'; history.pushState({ tp: 1 }, ''); let closed = false; const pop = () => { closed = true; onClose(); }; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('popstate', pop); window.addEventListener('keydown', esc); return () => { document.body.style.overflow = old; window.removeEventListener('popstate', pop); window.removeEventListener('keydown', esc); if (!closed && history.state?.tp) history.back(); }; }, []);
  const mv = MD.view(s, now); const eta = G.nextMatchEta(s, now); const kickoffAt = mv.kickoffAt || (eta && eta.realMs > 0 ? now + eta.realMs : undefined); const locked = !!mv.locked; const live = (() => { try { return MS.isActive(); } catch { return false; } })();
  const fx = G.myFixture(s); const durMs = TC.cfg.mins[inten] * 60_000; const endAt = TR.clock(s, now) + durMs;
  const xi = useMemo(() => new Set(s.lineupIds), [s.lineupIds.join()]); const bench = useMemo(() => new Set(s.benchIds), [s.benchIds.join()]);
  const all = useMemo(() => pids.map((id) => s.players.find((x) => x.id === id)).filter(Boolean) as Player[], [pids.join(), s.players]);
  const elig = (p: Player) => TR.eligibility(s, p, { now, endAt, kickoffAt, locked, live, squad: xi.has(p.id) || bench.has(p.id) });
  const rows = all.map((p) => ({ p, e: elig(p) })); const okRows = rows.filter((r) => r.e.ok), bad = rows.filter((r) => !r.e.ok);
  const [sel, setSel] = useState<Set<string>>(() => new Set(okRows.map((r) => r.p.id))); // seçili açılır; tek tek kaldırılabilir
  const [mode, setMode] = useState<'smart' | 'manual'>('smart'); const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [q, setQ] = useState(''), [pg, setPg] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT'>('ALL'); const [showBad, setShowBad] = useState(false); const [askReset, setAskReset] = useState(false);
  const [busy, setBusy] = useState(false); const [report, setReport] = useState<null | { started: number; skipped: { name: string; why: string }[]; planned: number }>(null); const [notice, setNotice] = useState(''); const [clash, setClash] = useState<null | string[]>(null);
  const busyRef = useRef(false);
  const pickOf = (p: Player): Pick => { const m = picks[p.id]; if (m && (mode === 'manual' || m.manual)) return m; const r = TR.recommend(p); return { area: r.area, attr: r.attr, manual: false }; };
  const setAttr = (p: Player, attr: AttrKey) => { setPicks((x) => ({ ...x, [p.id]: { area: TR.ATTR_AREA[attr], attr, manual: true } })); };
  const manualN = Object.values(picks).filter((x) => x.manual).length;
  const visible = okRows.filter(({ p }) => (pg === 'ALL' || posGroup(p.position) === pg) && (!q.trim() || p.name.toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr'))));
  const selOk = okRows.filter((r) => sel.has(r.p.id)); const n = selOk.length;
  const est = (p: Player) => { const pk = pickOf(p); const pts = sessionPower(p, inten, TR.ctxOf(s)); const capped = p.ovr >= p.potential; return { pct: Math.round((pts / needFor(p.attrs[pk.attr])) * 100), capped }; };
  const affected = (list: Player[]) => list.filter((p) => (xi.has(p.id) || bench.has(p.id)) && kickoffAt && endAt > kickoffAt);
  const hit = affected(selOk.map((r) => r.p));
  const rec = (p: Player) => TR.recommend(p);

  const run = (planOnly: Player[]) => {
    if (busyRef.current) return; busyRef.current = true; setBusy(true);
    try {
      // Onay anında durumu yeniden doğrula; değiştiyse sessizce başlatma, yeni özet göster.
      const fresh = useStore.getState().save as G.Save; const nowT = Date.now(); const end2 = TR.clock(fresh, nowT) + durMs; const k2 = MD.view(fresh, nowT).kickoffAt || kickoffAt; const lk = MD.view(fresh, nowT).locked;
      const stale = selOk.filter(({ p }) => { const q2 = fresh.players.find((x) => x.id === p.id); return !q2 || !TR.eligibility(fresh, q2, { now: nowT, endAt: end2, kickoffAt: k2, locked: lk, live: (() => { try { return MS.isActive(); } catch { return false; } })(), squad: fresh.lineupIds.includes(p.id) || fresh.benchIds.includes(p.id) }).ok; });
      if (stale.length) { setSel((x) => { const y = new Set(x); stale.forEach((r) => y.delete(r.p.id)); return y; }); setNotice(T(`Durum değişti: ${stale.length} oyuncu artık uygun değil (${stale.slice(0, 3).map((r) => r.p.name).join(', ')}). Güncel özeti kontrol edip tekrar onaylayın.`, `State changed: ${stale.length} player(s) no longer eligible. Review and confirm again.`)); return; }
      const planSet = new Set(planOnly.map((p) => p.id)); const skipped: { name: string; why: string }[] = []; let started = 0, planned = 0;
      mut((x: G.Save) => {
        const groups = new Map<string, { area: TArea; attr: AttrKey; ids: string[] }>(); const planPicks: Record<string, { area: TArea; attr: AttrKey }> = {}; const planIds: string[] = [];
        for (const { p } of selOk) { const pk = pickOf(p); if (planSet.has(p.id)) { planIds.push(p.id); planPicks[p.id] = { area: pk.area, attr: pk.attr }; continue; } const key = `${pk.area}|${pk.attr}`; (groups.get(key) || groups.set(key, { area: pk.area, attr: pk.attr, ids: [] }).get(key)!).ids.push(p.id); }
        for (const g of groups.values()) { const r = TR.start(x, g.ids, g.area, g.attr, inten, nowT); started += r.started.length; for (const rj of r.rejected) skipped.push({ name: x.players.find((z) => z.id === rj.pid)?.name || rj.pid, why: rj.err === 'full' ? T('Tesis kapasitesi dolu', 'Facility full') : rj.err === 'busy' ? T('Zaten bir işlemde', 'Busy') : rj.err === 'injured' ? T('Sakat', 'Injured') : T('Uygun değil', 'Not eligible') }); }
        if (planIds.length && fx) { if (TR.schedulePlan(x, fx.id, planIds, planPicks, inten, nowT)) planned = planIds.length; }
      });
      setReport({ started, skipped, planned }); setClash(null);
    } finally { busyRef.current = false; setBusy(false); }
  };
  const start = () => { if (n === 0 || busy) return; if (hit.length && !clash) { setClash(hit.map((p) => p.name)); return; } run([]); };

  const Card = ({ p }: { p: Player }) => { const pk = pickOf(p), e = est(p), f = effFatigue(p), rc = rec(p); const on = sel.has(p.id); const opts = TR.allowedAttrs(p); return (
    <div className={`pl-card${on ? ' on' : ''}`}>
      <label className="pl-ck"><input type="checkbox" checked={on} onChange={(ev) => setSel((x) => { const y = new Set(x); ev.target.checked ? y.add(p.id) : y.delete(p.id); return y; })} aria-label={`${p.name} ${T('seç', 'select')}`} /></label>
      <PlayerCard p={p} variant="mini" width={44} />
      <div className="pl-b"><b title={p.name}>{p.name}</b><small>{t(`pos.${p.position}`)} · GEN {p.ovr} · {p.age} {T('yaş', 'y')}</small>
        <div className="pl-fb"><span><Bar v={p.fitness} kind={p.fitness < 40 ? 'r' : 'g'} /></span><em>{T('Kon.', 'Fit')} %{Math.round(p.fitness)}</em><em>{T('Yor.', 'Fat')} %{Math.round(f)}</em></div>
        <div className="pl-at"><Select value={pk.attr} onChange={(ev) => setAttr(p, ev.target.value as AttrKey)} aria-label={T('Özellik', 'Attribute')}>{opts.map((o) => <option key={o.attr} value={o.attr}>{t(`attr.${o.attr}`)} ({p.attrs[o.attr]})</option>)}</Select>{pk.manual ? <i className="pl-tag">{T('elle', 'manual')}</i> : <i className="pl-tag sm">{T('akıllı', 'smart')}</i>}</div>
        <small className="pl-why">{pk.manual ? T('Elle seçildi', 'Chosen manually') : rc.why} · {e.capped ? T('gelişim sınırlı', 'growth limited') : `≈ %${e.pct} ${T('ilerleme', 'progress')}`} · {T('risk', 'risk')} %{((TR.TRAIN_INJ_RATE[inten] || 0) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</small></div>
    </div>); };

  return <div className="pl-ov" role="dialog" aria-modal="true" aria-label={title}><div className="pl">
    <header className="pl-h"><h3>{title}</h3><div className="pl-sum"><span>{T('Seçili', 'Selected')} <b>{n}</b></span><span>{T('Uygun', 'Eligible')} <b>{okRows.length}</b></span><span>{T('Toplam', 'Total')} <b>{all.length}</b></span><span>{T('Süre', 'Time')} <b>{TC.cfg.mins[inten]} {T('dk', 'min')}</b></span><span>{T('Bitiş', 'Ends')} <b>{hm(endAt, now)}</b></span><span>{T('Ücret', 'Cost')} <b>{T('Ücretsiz', 'Free')}</b></span></div><button className="pl-x" onClick={onClose} aria-label={T('Kapat', 'Close')}><Icon name="close" size={16} /></button></header>
    {report ? <div className="pl-body"><div className="pl-rep"><h4>{report.started ? T(`${report.started} futbolcu antrenmana başladı`, `${report.started} player(s) started`) : T('Hiçbir futbolcu başlamadı', 'Nobody started')}</h4>{report.planned > 0 && <p className="sm">{T(`${report.planned} futbolcu maç sonrasına planlandı; maç oynandığında uygunluk yeniden kontrol edilir.`, `${report.planned} planned after the match; eligibility is re-checked then.`)}</p>}{report.skipped.length > 0 && <><p className="sm" style={{ color: '#f59e0b' }}>{T('Atlananlar', 'Skipped')} ({report.skipped.length}):</p><ul className="pl-ul">{report.skipped.map((x, i) => <li key={i}><b>{x.name}</b> — {x.why}</li>)}</ul></>}<button className="btn" onClick={onClose}>{T('Tamam', 'Done')}</button></div></div> :
    <><div className="pl-body">
      <div className="pl-bar"><div className="pl-seg"><button className={mode === 'smart' ? 'on' : ''} onClick={() => { if (mode === 'manual' && manualN) setAskReset(true); else setMode('smart'); }}>{T('Akıllı', 'Smart')}</button><button className={mode === 'manual' ? 'on' : ''} onClick={() => setMode('manual')}>{T('Manuel', 'Manual')}</button></div>
        <div className="pl-ints">{(['light', 'normal', 'intense'] as Intensity[]).map((i) => <button key={i} className={`pl-i ${i}${inten === i ? ' on' : ''}`} onClick={() => onIntensity(i)}>{INT[i][tr() ? 0 : 1]} · {TC.cfg.mins[i]} {T('dk', 'min')}</button>)}</div>
        <input className="pl-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('İsim ara…', 'Search…')} aria-label={T('İsim ara', 'Search')} />
        <Select className="pl-sel" value={pg} onChange={(e) => setPg(e.target.value as any)} aria-label={T('Mevki', 'Position')}>{['ALL', 'GK', 'DEF', 'MID', 'ATT'].map((g) => <option key={g} value={g}>{g === 'ALL' ? T('Tüm mevkiler', 'All positions') : g}</option>)}</Select>
        <button className="pl-link" onClick={() => setSel((x) => { const y = new Set(x); const allOn = visible.every((r) => y.has(r.p.id)); visible.forEach((r) => (allOn ? y.delete(r.p.id) : y.add(r.p.id))); return y; })}>{visible.length > 0 && visible.every((r) => sel.has(r.p.id)) ? T('Görünenleri kaldır', 'Clear shown') : T('Görünenleri seç', 'Select shown')}</button></div>
      {mode === 'manual' && <div className="pl-apply"><span>{T('Seçili uygunlara aynı özellik:', 'Same attribute for selected:')}</span><Select onChange={(e) => { const a = e.target.value as AttrKey; if (!a) return; let skipN = 0; setPicks((x) => { const y = { ...x }; for (const r of selOk) { if (TR.allowedAttrs(r.p).some((o) => o.attr === a)) y[r.p.id] = { area: TR.ATTR_AREA[a], attr: a, manual: true }; else skipN++; } return y; }); if (skipN) setNotice(T(`${skipN} oyuncunun mevkisine bu özellik uygun değil; öneri korundu.`, `${skipN} player(s) skipped (not valid for position).`)); e.target.value = ''; }} value=""><option value="">{T('Seç…', 'Pick…')}</option>{[...new Set(selOk.flatMap((r) => TR.allowedAttrs(r.p).map((o) => o.attr)))].map((a) => <option key={a} value={a}>{t(`attr.${a}`)}</option>)}</Select></div>}
      {askReset && <div className="pl-warn"><span>{T(`Elle yapılan ${manualN} seçim var. Akıllı moda geçince sıfırlansın mı?`, `${manualN} manual picks. Reset on Smart?`)}</span><button className="btn sm" onClick={() => { setPicks({}); setMode('smart'); setAskReset(false); }}>{T('Sıfırla', 'Reset')}</button><button className="btn sm sec" onClick={() => { setMode('smart'); setAskReset(false); }}>{T('Koru', 'Keep')}</button></div>}
      {notice && <div className="pl-warn"><span>{notice}</span><button className="pl-link" onClick={() => setNotice('')}>×</button></div>}
      {clash && <div className="pl-warn big"><b><Icon name="warn" size={14} /> {T('Antrenman maçtan sonra bitecek', 'Training ends after kickoff')}</b><span>{T(`Maç ${kickoffAt ? hm(kickoffAt, now) : ''}, antrenman ${hm(endAt, now)} bitiyor. Etkilenen ${clash.length} oyuncu: ${clash.slice(0, 5).join(', ')}${clash.length > 5 ? '…' : ''}. Antrenmandaki oyuncu bu maçta oynayamaz.`, `${clash.length} affected: ${clash.slice(0, 5).join(', ')}`)}</span><div className="pl-wb"><button className="btn sm" onClick={() => { const aff = new Set(hit.map((p) => p.id)); setSel((x) => { const y = new Set(x); aff.forEach((id) => y.delete(id)); return y; }); setClash(null); }}>{T('Sadece uygun yedekleri seç', 'Only unaffected')}</button>{fx && <button className="btn sm" onClick={() => run(hit)}>{T('Maç sonrasına planla', 'Plan after match')}</button>}<button className="btn sm sec" onClick={() => setClash(null)}>{T('Seçimi düzenle', 'Edit selection')}</button><button className="btn sm sec" onClick={() => run([])}>{T('Yine de devam et', 'Continue anyway')}</button></div></div>}
      {okRows.length === 0 ? <p className="sm mut pl-empty">{T('Uygun oyuncu yok; nedenler aşağıda. Başlatma kapalı.', 'No eligible players. Start is disabled.')}</p> : <div className="pl-grid">{visible.map(({ p }) => <Card key={p.id} p={p} />)}{visible.length === 0 && <p className="sm mut pl-empty">{T('Filtreye uyan uygun oyuncu yok.', 'No match.')}</p>}</div>}
      {bad.length > 0 && <div className="pl-bad"><button className="pl-bh" onClick={() => setShowBad(!showBad)} aria-expanded={showBad}>{showBad ? '▾' : '▸'} {T('Uygun olmayanlar', 'Not eligible')} ({bad.length})</button>{showBad && <div className="pl-grid">{bad.map(({ p, e }) => <div key={p.id} className="pl-card off"><PlayerCard p={p} variant="mini" width={40} /><div className="pl-b"><b>{p.name}</b><small style={{ color: '#f59e0b' }}>{e.why}{e.left != null ? ` · ${hms(e.left)}` : ''}</small></div></div>)}</div>}</div>}
    </div>
    <footer className="pl-f"><div className="pl-fi"><b>{n}</b> {T('oyuncu', 'players')} · {INT[inten][tr() ? 0 : 1]} · {T('Bitiş', 'Ends')} {hm(endAt, now)} · {T('Ücretsiz', 'Free')}{okRows.length < all.length ? ` · ${okRows.length}/${all.length}` : ''}</div><div className="pl-fb2"><button className="btn sec" onClick={onClose}>{T('Vazgeç', 'Cancel')}</button><button className="btn" disabled={n === 0 || busy} onClick={start}>{busy ? T('Gönderiliyor…', 'Sending…') : T(`Antrenmanı Başlat (${n})`, `Start Training (${n})`)}</button></div></footer></>}
  </div></div>;
}
