// V4.3.262 — Online Arena canlı maç parçaları: rakip bulundu (hazırlık), taktik molası, iki takım karşılaştırması, karşı plan, maç sonu ve maç detayları.
// Tüm değerler sunucudan gelir; burada yalnız gösterilir ve istek gönderilir. Yeni metinler dil dosyalarındadır (arena.m.*).
import { isCountry } from '@fi/shared';
import { Flag, FlagImg } from '../ui/Flag';
import { countryName, useCountry, wantFlag } from '../game/country';
import { useNames } from '../ui/CountryPicker';
import { TAC_ROWS, tacVal } from '../game/arenaPlan';
import React from 'react';
import * as S from '@fi/shared';
import type { MatchEvent } from '@fi/match-engine';
import * as AR from '../game/arena';
import { Modal } from '../ui/common';
import { t, getLang } from '../i18n';
import { TeamLogo } from './arenaUi';

const m_ = (k: string) => t(`arena.m.${k}`); const lgn = (x: any) => (x ? (getLang() === 'tr' ? x.lgTr : x.lgEn) : '');
const TAC: [string, string, string][] = [['mentality', 'tactic.mentality', 'mentality.'], ['press', 'tactic.press', 'press.'], ['defLine', 'tactic.line', 'line.'], ['passing', 'tactic.passing', 'passing.'], ['tempo', 'tactic.tempo', 'tempo.'], ['attackSide', 'tactic.side', 'side.']];
const PW: [keyof S.Lines, string][] = [['attack', 'att'], ['midfield', 'mid'], ['defense', 'def'], ['keeper', 'gk']];
const Bar = ({ a, b, label }: { a: number; b: number; label: string }) => { const k = (v: number) => Math.max(6, Math.min(100, ((v - 35) / 65) * 100)); return <div className="arl-b"><b className={a >= b ? 'up' : ''}>{Math.round(a)}</b><i className="l"><u style={{ width: `${k(a)}%` }} /></i><span>{label}</span><i className="r"><u style={{ width: `${k(b)}%` }} /></i><b className={b >= a ? 'up' : ''}>{Math.round(b)}</b></div>; };
export const PowerBars = ({ me, opp, pw }: { me: any; opp: any; pw: { me: S.Lines; opp: S.Lines } }) => <div className="arl-bars"><Bar a={me.power} b={opp.power} label={m_('power')} />{PW.map(([k, l]) => <Bar key={k} a={pw.me[k]} b={pw.opp[k]} label={m_(l)} />)}</div>;
/** İki takımın dizilişi ve taktiği yan yana. */
export function TacCompare({ my, opp, myForm, oppForm }: { my?: any; opp?: any; myForm: string; oppForm: string }) { return <table className="arl-tc"><thead><tr><th>{m_('me')}</th><th aria-hidden /><th>{m_('opp')}</th></tr></thead><tbody><tr><td><b>{myForm}</b></td><th scope="row">{m_('form')}</th><td><b>{oppForm}</b></td></tr>{my && opp && TAC.map(([k, l, p]) => <tr key={k}><td>{t(p + my[k])}</td><th scope="row">{t(l)}</th><td>{t(p + opp[k])}</td></tr>)}{my && opp && (my.counter || opp.counter) && <tr><td>{my.counter ? '✓' : '—'}</td><th scope="row">{t('tactic.counter')}</th><td>{opp.counter ? '✓' : '—'}</td></tr>}</tbody></table>; }
const Side = ({ x, form, ready }: { x: any; form: string; ready: boolean }) => <div className="arl-tm"><TeamLogo x={x} size={46} /><b>{x.name} <Flag uid={x.uid} w={16} /></b>{x.mgr && <small>{m_('manager')}: {x.mgr}</small>}<small>{m_('league')}: <em>{lgn(x)}</em></small>{x.wpts != null && !x.ai && <small>{m_('week')}: <em>{x.wpts}</em></small>}<small>{m_('rating')}: <em>{x.rating || '—'}</em></small><small>{m_('form')}: <em>{form}</em></small><span className={`arl-rd${ready ? ' ok' : ''}`}>{ready ? m_('isReady') : m_('waiting')}</span></div>;
/** Rakip bulundu: 15 sn hazırlık. Saat sunucudadır; süre dolunca maç kendiliğinden başlar. */
export function PrepScreen({ ar, me, opp, my, sec, busy, onReady, onEdit }: { ar: AR.ArenaInfo; me: any; opp: any; my?: any; sec: number; busy: boolean; onReady: () => void; onEdit: () => void }) {
  return <div className="arl-prep" role="dialog" aria-modal="true" aria-label={m_('found')} data-testid="arena-prep"><div className="arl-h"><h2>{m_('found')}</h2><span>{m_('starts')} <b>{sec}</b></span></div>
    <div className="arl-g"><Side x={me} form={ar.myForm} ready={!!ar.brk?.me} /><div className="arl-c">{ar.pw && <PowerBars me={me} opp={opp} pw={ar.pw} />}<TacCompare my={my} opp={ar.oppTac} myForm={ar.myForm} oppForm={ar.oppForm} />{ar.free && <p className="arl-free" role="status">{m_('free')}</p>}<p className="arl-ty">{m_('type')}: <b>{opp.ai ? m_('ai') : m_('real')}</b></p></div><Side x={opp} form={ar.oppForm} ready={!!ar.brk?.opp} /></div>
    <div className="arl-f"><button className="btn sec" onClick={onEdit}>{m_('edit')}</button><button className="btn" disabled={busy || ar.brk?.me} onClick={onReady}>{ar.brk?.me ? `✓ ${m_('isReady')}` : m_('ready')}</button></div></div>;
}
/** Taktik molası kartı (sahanın üstünde). */
export function BreakCard({ ar, sec, busy, onReady, onTac, onSub }: { ar: AR.ArenaInfo; sec: number; busy: boolean; onReady: () => void; onTac: () => void; onSub: () => void }) { const b = ar.brk!; return <div className="arl-tmo" role="status" data-testid="arena-timeout"><div><b>{m_('tmo')}</b><small>{b.mine ? m_('tmoMine') : m_('tmoOpp')}</small></div><strong>{sec}</strong><p>{m_('tmoHint')}</p><div className="arl-tb"><button className="btn sm sec" onClick={onTac}>{t('tactic.title')}</button><button className="btn sm sec" onClick={onSub}>{AR.L('Oyuncu Değiştir', 'Subs')}</button><button className="btn sm" disabled={busy || b.me} onClick={onReady}>{b.me ? `✓ ${m_('isReady')}` : m_('ready')}</button></div><small>{m_('opp')}: {b.opp ? m_('isReady') : m_('waiting')}</small></div>; }
/** Pencereler açıkken de görünen geri sayım. */
export const BreakPill = ({ kind, sec }: { kind: 'prep' | 'tmo'; sec: number }) => <div className="arl-pill" role="timer">{kind === 'prep' ? m_('starts') : m_('tmo')} <b>{sec}</b></div>;
const KEY4: (keyof S.Tactics)[] = ['mentality', 'press'];
export interface Sug { plan: S.CounterPlan | null; lines: string[]; ok: boolean }
/** Taktik sekmesi: rakip bildirimi, kısa karşılaştırma ve HER ZAMAN görünen öneri + düğmeler (altta sabit). */
export function TacPanel({ ar, my, alert, sug, busy, live, onApply, onAll, onInfo }: { ar: AR.ArenaInfo; my?: any; alert: string[] | null; sug: Sug; busy: boolean; live: boolean; onApply: () => void; onAll: () => void; onInfo: () => void }) {
  const more = sug.lines.length - 2; const o: any = ar.oppTac;
  return <div className="arx" data-testid="arena-tac">
    <div className="arx-s">{alert && <div className="arx-al" role="alert"><b>{m_('changed')}</b>{alert.map((x) => <span key={x}>{x}</span>)}</div>}
      <table className="arl-tc arx-t"><thead><tr><th>{m_('me')}</th><th aria-hidden /><th>{m_('opp')}</th></tr></thead><tbody><tr><td><b>{ar.myForm}</b></td><th scope="row">{m_('form')}</th><td><b>{ar.oppForm}</b></td></tr>{my && o && TAC_ROWS.filter((r) => KEY4.includes(r[0])).map(([k, l]) => <tr key={k}><td>{tacVal(t, k, my[k])}</td><th scope="row">{t(l)}</th><td>{tacVal(t, k, o[k])}</td></tr>)}</tbody></table>
      <button className="arx-all" onClick={onAll}>{m_('all')}</button></div>
    {live && <div className={`arx-c${sug.ok ? ' ok' : ''}`} data-testid="arena-plan"><b>{m_('sug')}{more > 0 && <button className="arx-m" onClick={onAll}>{t('arena.m.more', { n: more })}</button>}</b>{sug.plan ? sug.lines.slice(0, 2).map((x) => <p key={x}>{x}</p>) : <p className="mut">{m_('fitNow')}</p>}</div>}
    <div className="arx-b">{live && <button className={`btn sm arx-ap${sug.ok ? ' ok' : ''}`} disabled={!sug.ok && (busy || !sug.plan)} onClick={() => { if (!sug.ok) onApply(); }} aria-live="polite">{sug.ok ? `✓ ${m_('applied')}` : m_('apply')}</button>}<button className="btn sm sec" onClick={onInfo}>{m_('info')}</button></div></div>;
}
/** Ekrana sığan pencere: başlık ve Kapat sabit, yalnız içerik kayar. Maçı DURDURMAZ. */
const Win = ({ title, id, onClose, children }: { title: string; id: string; onClose: () => void; children: React.ReactNode }) => <Modal onClose={onClose}><div className="arw" data-testid={id}><div className="arw-h"><h3>{title}</h3><button className="arw-x" aria-label={t('common.close')} onClick={onClose}>×</button></div><div className="arw-b">{children}</div><button className="btn full" onClick={onClose}>{t('common.close')}</button></div></Modal>;
type Row = [string, React.ReactNode, React.ReactNode, boolean?];
const Tbl = ({ rows, me, opp }: { rows: Row[]; me: string; opp: string }) => <table className="arl-tc arw-t"><thead><tr><th>{me}</th><th aria-hidden /><th>{opp}</th></tr></thead><tbody>{rows.map(([l, a, b, d]) => <tr key={l} className={d ? 'df' : ''}><td>{a}</td><th scope="row">{l}</th><td>{b}</td></tr>)}</tbody></table>;
export interface Alt { id: string; name: string; risk: string; patch: Partial<S.Tactics> }
/** İki takımın bütün taktik ayarları yan yana; farklı değerler vurgulanır. Altında önerinin tam içeriği ve diğer seçenekler. */
export function TacWindow({ ar, my, sug, alts, busy, live, onAlt, onClose }: { ar: AR.ArenaInfo; my?: any; sug: Sug; alts: Alt[]; busy: boolean; live: boolean; onAlt: (a: Alt) => void; onClose: () => void }) {
  const o: any = ar.oppTac || {}; const rows: Row[] = [[m_('form'), ar.myForm, ar.oppForm, ar.myForm !== ar.oppForm], ...(my ? TAC_ROWS.map(([k, l]): Row => [t(l), tacVal(t, k, my[k]), tacVal(t, k, o[k]), o[k] !== undefined && my[k] !== o[k]]) : [])]; const h = Math.ceil(rows.length / 2);
  return <Win title={m_('tacCmp')} id="arena-tacwin" onClose={onClose}><div className="arw-2"><Tbl rows={rows.slice(0, h)} me={m_('me')} opp={m_('opp')} /><Tbl rows={rows.slice(h)} me={m_('me')} opp={m_('opp')} /></div>
    {live && sug.plan && !sug.ok && <div className="arx-c"><b>{m_('willDo')}</b><p>{sug.lines.join(' ')}</p><p className="mut">{sug.plan.why.map((w) => m_(`w.${w}`)).join(' ')}</p></div>}
    {live && !!alts.length && <div className="arw-o"><b>{m_('others')}</b>{alts.map((a) => <div className="arm-o" key={a.id}><div><b>{a.name}</b><small>{a.risk}</small></div><button className="btn sm" disabled={busy} onClick={() => onAlt(a)}>{m_('apply')}</button></div>)}</div>}{live && <small className="mut arw-n">{m_('noWin')}</small>}</Win>;
}
const Team = ({ x, pw, me }: { x: any; pw?: number; me?: boolean }) => { const nm = useNames(); const c = useCountry((s) => (x.uid ? s.f[x.uid] : undefined)); React.useEffect(() => { if (x.uid) wantFlag(x.uid); }, [x.uid]); return <div className={`arw-tm${me ? ' me' : ''}`}><TeamLogo x={x} size={46} /><b>{x.name}</b>{x.mgr && <small>{m_('manager')}: <em>{x.mgr}</em></small>}{isCountry(c) && <small className="arw-fl"><FlagImg c={c} w={18} /> {nm ? countryName(c) : c}</small>}{lgn(x) && <small>{m_('league')}: <em>{lgn(x)}</em></small>}{x.rating > 0 && <small>{m_('rating')}: <em>{x.rating}</em></small>}{!me && <small>{m_('type')}: <em>{x.ai ? m_('ai') : m_('real')}</em></small>}{!!pw && <strong>{pw}</strong>}</div>; };
/** Takım karşılaştırması: yalnız maçın o anki verisi. Bilinmeyen değer uydurulmaz, satırı yazılmaz. */
export function TeamWindow({ ar, my, me, opp, onClose }: { ar: AR.ArenaInfo; my?: any; me: any; opp: any; onClose: () => void }) {
  const ga = Math.round(ar.gen?.me || me.power || 0), gb = Math.round(ar.gen?.opp || opp.power || 0); const o: any = ar.oppTac; const n = (a: number, b: number): [React.ReactNode, React.ReactNode] => [<b className={a >= b ? 'up' : ''}>{a}</b>, <b className={b >= a ? 'up' : ''}>{b}</b>];
  const rows: Row[] = [...(ga && gb ? [[m_('power'), ...n(ga, gb)] as Row] : []), ...(ar.pw ? PW.map(([k, l]): Row => [m_(l), ...n(ar.pw!.me[k], ar.pw!.opp[k])]) : []), [m_('form'), ar.myForm, ar.oppForm], ...(my && o ? TAC_ROWS.filter((r) => KEY4.includes(r[0])).map(([k, l]): Row => [t(l), tacVal(t, k, my[k]), tacVal(t, k, o[k])]) : [])];
  return <Win title={m_('teamCmp')} id="arena-teamwin" onClose={onClose}><div className="arw-g"><Team x={me} pw={ga} me /><div className="arw-c">{ga > 0 && gb > 0 && <div className="arw-pw" role="img" aria-label={`${m_('power')} ${ga} - ${gb}`}><i style={{ width: `${(ga / (ga + gb)) * 100}%` }} /><i /></div>}<Tbl rows={rows} me={m_('me')} opp={m_('opp')} /></div><Team x={opp} pw={gb} /></div></Win>;
}

export interface StatRow { label: string; h: any; a: any; u: string }
/** Sunucudaki arena maçının sonucu: takımlar, skor, puan, sıra, lig, özet istatistik ve üç düğme. */
export function ArenaEnd({ end, mode, me, opp, my, op, gold, rk, rows, official, note, onFind, onHome, onDetails, onOfficial }: { end: any; mode: string; me: any; opp: any; my: number; op: number; gold: number; rk: any; rows: StatRow[]; official: boolean; note: React.ReactNode; onFind: () => void; onHome: () => void; onDetails: () => void; onOfficial: () => void }) {
  const L = AR.L; const v = end.st === 'void'; const res = v ? L('Maç geçersiz sayıldı', 'Match voided') : my > op ? L('Galibiyet!', 'Victory!') : my === op ? L('Beraberlik', 'Draw') : L('Mağlubiyet', 'Defeat'); const g = gold || end.gold;
  return <div className="modal fint-w" role="dialog" aria-modal="true"><div className={`sheet arl-end${my > op && !v ? ' win' : ''}`} data-testid="arena-end"><h3>{res}</h3>
    <div className="arl-es"><div><TeamLogo x={me} size={44} /><b>{me.name}</b></div><strong>{my} - {op}</strong><div><TeamLogo x={opp} size={44} /><b>{opp.name}</b></div></div>
    {mode === 'ranked' && !v && <div className="arm-chips"><span>{m_('week')} <b>+{end.pts}</b></span><span>{m_('rating')} <b className={end.dr < 0 ? 'dn' : ''}>{end.dr > 0 ? '+' : ''}{end.dr}</b></span>{rk && <><span>{m_('rank')} <b>#{rk.rank}</b></span><span>{m_('weekTotal')} <b>{rk.pts}</b></span><span>{m_('league')} <b>{lgn(rk)}</b></span></>}{g > 0 && <span><b>+{g.toLocaleString('tr-TR')} Altın</b></span>}</div>}{note}
    <div className="arl-er">{rows.slice(0, 4).map((r) => <div key={r.label}><b>{r.h}{r.u}</b><span>{r.label}</span><b>{r.a}{r.u}</b></div>)}</div>
    {official && <button className="btn full" onClick={onOfficial}>{L('Resmî Maça Git', 'Go to Official Match')}</button>}
    <div className="arl-e3"><button className={`btn${official ? ' sec' : ''}`} onClick={onFind}>{m_('find')}</button><button className="btn sec" onClick={onHome}>{m_('back')}</button><button className="btn sec" onClick={onDetails}>{m_('details')}</button></div></div></div>;
}
export function MatchDetails({ rows, na, nb, opp, evs, line, onClose }: { rows: StatRow[]; na: string; nb: string; opp: any; evs: MatchEvent[]; line: (e: MatchEvent) => React.ReactNode; onClose: () => void }) { const sh = (h: number, a: number) => (h + a > 0 ? Math.round((h / (h + a)) * 100) : 50); return <Modal onClose={onClose}><h3 style={{ marginTop: 0 }}>{m_('details')}</h3><p className="sm mut">{opp?.name} · {m_('type')}: {opp?.ai ? m_('ai') : m_('real')}</p><div className="lv-stats"><div className="lv-sh"><b className="arm-nm">{na}</b><b className="arm-nm">{nb}</b></div>{rows.map((r) => <div className="lv-sr" key={r.label}><b>{r.h}{r.u}</b><span>{r.label}<div className="b"><i style={{ width: `${sh(+r.h, +r.a)}%`, background: '#2b6cb0' }} /><i style={{ width: `${100 - sh(+r.h, +r.a)}%`, background: '#c53030' }} /></div></span><b>{r.a}{r.u}</b></div>)}</div><div className="lv-ev" style={{ marginTop: 8 }}>{evs.map((e, i) => <React.Fragment key={i}>{line(e)}</React.Fragment>)}</div><button className="btn full" style={{ marginTop: 8 }} onClick={onClose}>{t('common.close')}</button></Modal>; }
