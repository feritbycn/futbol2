import * as IRT from '../game/injuryRt';
import { adPaused, adPauseText, adLbl } from '../game/adPause';
import React, { useEffect, useRef, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { showResult } from '../game/resultMgr';
import { productApplied } from '../game/resultSpecs';
import { Icon, PlayerCard } from '../ui/common';
import { askConfirm } from '../ui/confirmBox';
import { useAdWatch } from './adFlow';
import { errTxt } from './discipline';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const TREAT = ['treatBasic', 'treatAdv', 'treatPro'] as const; const NAMES: Record<string, [string, string]> = { treatBasic: ['Temel Tedavi', 'Basic Treatment'], treatAdv: ['Gelişmiş Tedavi', 'Advanced Treatment'], treatPro: ['Profesyonel Sağlık', 'Pro Health'] };
/** İlk 11'deki sakat/cezalı oyuncular. */
export const problemsOf = (s: G.Save) => { const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as G.Save['players']; return { injured: xi.filter((p) => p.injury), banned: xi.filter((p) => p.suspension > 0) }; };
/** Ham hata anahtarını (ör. min_reached) anlaşılır Türkçe/İngilizce metne çevirir. */
export const fixErr = (e: unknown) => { const k = String(e || ''); const t = errTxt(k); return t && t !== k ? t : L('İşlem şu an yapılamadı.', 'The action could not be completed.'); };

/** Kadro Kontrol Merkezi (maç başlatırken / Takımım uyarısı): sakat ve cezalı oyuncular, oyuncuya özel işlem pencereleri, otomatik en iyi kadro. */
export function LineupFix({ onClose, onStart }: { onClose: () => void; onStart?: () => void }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const adw = useAdWatch();
  const { injured, banned } = problemsOf(s); const d = D.disc(s); const cfg = D.cfgOf(s);
  const [act, setAct] = useState<{ pid: string; kind: 'heal' | 'pen' } | null>(null); const total = injured.length + banned.length;
  const closed = useRef(false); const done = () => { if (closed.current) return; closed.current = true; onClose(); };
  // ilk 11'deki tüm sorunlar çözülünce pencere kendiliğinden kapanır (yalnız pencere açıkken çözülmüşse)
  const seen = useRef(total > 0); useEffect(() => { if (total > 0) seen.current = true; else if (seen.current) { notify(L('Kadro hazır: ilk 11’de sorun kalmadı', 'Lineup ready: no problems left in the XI')); done(); } }, [total]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (act) setAct(null); else done(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [act]);
  const fixAuto = () => {
    const before = problemsOf(s); const n0 = before.injured.length + before.banned.length; const snap = JSON.stringify(s.lineupIds);
    mut((x: G.Save) => G.autoPick(x)); const after = problemsOf(useStore.getState().save as G.Save); const n1 = after.injured.length + after.banned.length;
    if (n1 > 0) notify(L(`Yeterli uygun yedek bulunamadı: ${n1} sorunlu oyuncu ilk 11’de kaldı.`, `Not enough eligible substitutes: ${n1} problem player(s) remain in the XI.`)); else { notify(JSON.stringify((useStore.getState().save as G.Save).lineupIds) === snap && n0 === 0 ? L('Kadro zaten uygun', 'Lineup already valid') : L('En iyi uygun kadro kuruldu', 'Best available XI selected')); done(); onStart?.(); }
  };
  const P = (id: string) => s.players.find((p) => p.id === id);
  const ap = act ? P(act.pid) : undefined;
  const heal = (k: (typeof TREAT)[number], p: G.Save['players'][number]) => { const nm = k === 'treatBasic' ? L('Temel Tedavi Paketi', 'Basic Treatment') : k === 'treatAdv' ? L('Gelişmiş Tedavi Paketi', 'Advanced Treatment') : L('Profesyonel Sağlık Paketi', 'Pro Medical Pack'); const pl0 = { name: p.name, injury: p.injury ? { matchesLeft: p.injury.matchesLeft } : null }; const r = mut((x: G.Save) => D.applyProduct(x, k, p.id)) as D.R; const sp = productApplied(k, nm, pl0, r); if (r.ok) { if (sp) showResult(sp); else notify(L(`${p.name}: sakatlık ${r.info.before} → ${r.info.after} maç`, `${p.name}: injury ${r.info.before} → ${r.info.after}`)); setAct(null); } else if (sp) showResult(sp); else notify(fixErr(r.err)); };
  const penProd = (p: G.Save['players'][number]) => { const a = D.activeOf(s, p.id); if (!a) return null; for (const prod of ['yellowPardon', 'redReduce'] as const) { const r = S.productUse(prod, { kind: a.kind, left: p.suspension }, !!s.clan && a.comp === 'clan'); if (r.ok) return { prod, after: r.after }; } return null; };
  const flag = (p: G.Save['players'][number]) => ({ inj: !!p.injury });
  return <div className="kk-ov" role="dialog" aria-modal="true" aria-label={L('Kadro Kontrol Merkezi', 'Lineup Control Center')} onClick={done}>
    <div className="kk" onClick={(e) => e.stopPropagation()}>
      <div className="kk-h"><b className="kk-t"><Icon name="shield" size={18} /> {L('Kadro Kontrol Merkezi', 'Lineup Control Center')}</b><button type="button" className="kk-x" onClick={done} aria-label={L('Kapat', 'Close')}><Icon name="close" size={16} /></button></div>
      <div className="kk-stats"><div><b>{total}</b><small>{L('Sorunlu oyuncu', 'Problem players')}</small></div><div className="r"><b>{injured.length}</b><small>{L('Sakat', 'Injured')}</small></div><div className="y"><b>{banned.length}</b><small>{L('Cezalı', 'Suspended')}</small></div></div>
      <div className="kk-list">
        {total === 0 && <p className="sm center mut" style={{ margin: 8 }}>{L('Sorun kalmadı.', 'All clear.')}</p>}
        {[...injured, ...banned.filter((p) => !p.injury)].map((p) => { const inj = flag(p).inj; return <div key={p.id} className="kk-it">
          <div className="kk-c"><PlayerCard p={p} variant="mini" width={52} /></div>
          <div className="kk-b"><b className="kk-n">{p.name}</b><span className="sm mut">OVR {p.ovr} · {p.position}</span>
            <span className={`kk-tag ${inj ? 'r' : 'y'}`}>{inj ? `${L('Sakat', 'Injured')} · ${p.injury!.matchesLeft} ${L('maç', 'match')}` : `${L('Cezalı', 'Suspended')} · ${p.suspension} ${L('maç', 'match')}`}</span>
            <button type="button" className="btn sm kk-a" onClick={() => setAct({ pid: p.id, kind: inj ? 'heal' : 'pen' })}>{inj ? L('Tedavi Et', 'Treat') : L('Cezayı Çöz', 'Resolve')}</button></div></div>; })}
      </div>
      <div className="kk-f"><button type="button" className="btn full kk-auto" onClick={fixAuto}>{L('Otomatik En İyi Kadroyu Kur', 'Auto-build best lineup')}</button>
        {banned.length === 0 && injured.length > 0 && onStart && <button type="button" className="btn sec full kk-sec" onClick={() => { done(); onStart(); }}>{L('Yine de bu kadroyla başlat', 'Start anyway')}</button>}</div>
      {act && ap && <div className="kk-ov kk-sub" onClick={() => setAct(null)}><div className="kk kk-s" onClick={(e) => e.stopPropagation()}>
        <div className="kk-h"><b className="kk-t">{act.kind === 'heal' ? L('Tedavi Seçenekleri', 'Treatment options') : L('Disiplin Seçenekleri', 'Discipline options')}</b><button type="button" className="kk-x" onClick={() => setAct(null)} aria-label={L('Kapat', 'Close')}><Icon name="close" size={16} /></button></div>
        <div className="kk-who"><PlayerCard p={ap} variant="mini" width={40} /><div><b>{ap.name}</b><div className="sm mut">{act.kind === 'heal' ? (ap.injury ? `${L('Kalan sakatlık', 'Injury left')}: ${ap.injury.matchesLeft} ${L('maç', 'match')}` : '') : `${L('Kalan ceza', 'Suspension left')}: ${ap.suspension} ${L('maç', 'match')}`}</div></div></div>
        {act.kind === 'heal' ? <div className="kk-opts">
          <button type="button" className="kk-o gold" disabled={!IRT.canTreat(ap) || adPaused('health')} onClick={() => void adw({ cat: 'health', pid: ap.id }, (r) => `${r.info.before} → ${r.info.after}`).then((ok) => { if (ok) setAct(null); })}><span><b>{adLbl('health', L('Reklamla iyileştir', 'Heal with ad'), L('Ücretsiz iyileştir', 'Heal free'))}</b><small>{!IRT.canTreat(ap) ? IRT.noTreatMsg(getLang() === 'tr') : adPaused('health') ? adPauseText(getLang() === 'tr', 'health') : adLbl('health', L('Reklam izle; sakatlık süresi kısalır', 'Watch an ad to shorten the injury'), L('Günlük ücretsiz hakkınla sakatlık süresi kısalır', 'Use a free daily right to shorten the injury'))}</small></span><em>{L('Ücretsiz', 'Free')}</em></button>
          {TREAT.map((k) => { const n = d.inv[k] || 0; return <button key={k} type="button" className="kk-o" disabled={n <= 0 || !IRT.canTreat(ap)} onClick={() => heal(k, ap)}><span><b>{L(...NAMES[k])}</b><small>{L(`Sakatlığı −${cfg.effects[k]} maç kısaltır`, `Shortens the injury by ${cfg.effects[k]} match`)}</small></span><em>×{n}</em></button>; })}
          <button type="button" className="kk-o" onClick={() => { done(); go('health'); }}><span><b>{L('Sağlık Merkezine Git', 'Go to Health Center')}</b><small>{L('Tüm tedavi ve plan seçenekleri', 'All treatment and plan options')}</small></span><em>›</em></button>
        </div> : (() => { const pp = penProd(ap); const a = D.activeOf(s, ap.id); return <div className="kk-opts">
          {pp ? <button type="button" className="kk-o" disabled={(d.inv[pp.prod] || 0) <= 0} onClick={async () => { if (!(await askConfirm(L(`${ap.name} için bir disiplin kartı kullanılsın mı?`, `Use a discipline card on ${ap.name}?`)))) return; const r = mut((x: G.Save) => D.useProduct(x, pp.prod, ap.id)) as D.R; if (r.ok) { notify(L(`Kalan ceza: ${r.info.left} maç`, `Remaining: ${r.info.left}`)); setAct(null); } else notify(fixErr(r.err)); }}><span><b>{pp.prod === 'yellowPardon' ? L('Sarı Kart Affı', 'Yellow card pardon') : L('Kırmızı Kart Azaltma', 'Red card reduction')}</b><small>{L(`Cezayı ${cfg.effects[pp.prod]} maç azaltır`, `Reduces the suspension by ${cfg.effects[pp.prod]}`)}</small></span><em>×{d.inv[pp.prod] || 0}</em></button>
            : <p className="sm mut" style={{ margin: 0 }}>{L('Bu ceza için kart kullanılamıyor.', 'Cards cannot be used for this suspension.')}</p>}
          <button type="button" className="kk-o gold" disabled={adPaused('penalty') || !a} onClick={() => { if (!a) return; void adw({ cat: 'penalty', pid: ap.id, pen: a.id, kind: a.kind }, (r) => (r.info.reduced ? L('Ceza 1 maç azaldı', 'Penalty reduced by 1') : `${r.info.watched}/${r.info.need}`)).then(() => setAct(null)); }}><span><b>{adLbl('penalty', L('Reklamla ceza çöz', 'Resolve with ad'), L('Ücretsiz ceza azalt', 'Reduce free'))}</b><small>{adPaused('penalty') ? adPauseText(getLang() === 'tr', 'penalty') : adLbl('penalty', L('Reklam izle; ceza azalır', 'Watch ads to reduce the suspension'), L('Günlük ücretsiz hakkınla ceza azalır', 'Use a free daily right to reduce the suspension'))}</small></span><em>{L('Ücretsiz', 'Free')}</em></button>
          <button type="button" className="kk-o" onClick={() => { done(); go('discipline', { focus: ap.id }); }}><span><b>{L('Disiplin Merkezi', 'Discipline Center')}</b><small>{L('Tüm kart, reklam ve itiraz seçenekleri', 'All cards, ads and appeals')}</small></span><em>›</em></button>
        </div>; })()}
        <button type="button" className="btn sec full" style={{ marginTop: 8, minHeight: 38 }} onClick={() => setAct(null)}>{L('Geri', 'Back')}</button>
      </div></div>}
    </div></div>;
}
