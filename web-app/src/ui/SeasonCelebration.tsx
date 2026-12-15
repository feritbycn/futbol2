import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Emblem, money } from './common';
import { TrophyArt } from '../screens/cupMuseum';
import { SC } from '../game/seasonCfg';
import type { Achievement, CelebKind } from '../game/seasonFlow';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const TXT: Record<CelebKind, [string, string]> = { champion: ['ŞAMPİYON!', 'CHAMPIONS!'], second: ['İKİNCİ', 'RUNNERS-UP'], third: ['ÜÇÜNCÜ', 'THIRD PLACE'], promoted: ['YÜKSELDİN', 'PROMOTED'], mid: ['SEZON TAMAMLANDI', 'SEASON COMPLETE'], relegated: ['SEZON TAMAMLANDI', 'SEASON COMPLETE'] };
const TIER: Record<CelebKind, string> = { champion: 'gold', second: 'silver', third: 'bronze', promoted: 'gold', mid: 'bronze', relegated: 'bronze' };
/** Sezon finali kutlaması: yalnız GERÇEK başarı türü için; 4–6 sn, atlanabilir. Tutar/“Hesaba aktarıldı” yalnız `credited` true iken (işlem kesinleşmiş). */
export function SeasonCelebration({ ach, credited, onDone, replay }: { ach: Achievement; credited: boolean; onDone: () => void; replay?: boolean }) {
  const s = useStore((x) => x.save)!; const dur = Math.min(6000, Math.max(4000, SC.celebMs));
  const club = s.club; const reduce = !!s.settings.reduceMotion || s.settings.quality === 'low';
  const [out, setOut] = React.useState(false); const done = React.useRef(false);
  const end = React.useCallback(() => { if (done.current) return; done.current = true; setOut(true); setTimeout(onDone, reduce ? 0 : 220); }, [onDone, reduce]);
  React.useEffect(() => { const t = setTimeout(end, dur); const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') end(); }; window.addEventListener('keydown', k); return () => { clearTimeout(t); window.removeEventListener('keydown', k); }; }, [end, dur]);
  const kind = ach.kind; const sad = kind === 'relegated';
  const conf = !reduce && (kind === 'champion' || kind === 'promoted') ? Array.from({ length: s.settings.quality === 'medium' ? 16 : 30 }, (_, i) => i) : [];
  return <div className={`scel k-${kind}${out ? ' out' : ''}`} role="dialog" aria-modal="true" aria-label={L(TXT[kind][0], TXT[kind][1])} onClick={end}>
    <div className="scel-lights" aria-hidden="true" />
    {conf.map((i) => <i key={i} className="scel-cf" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.18}s`, background: i % 3 ? '#f6d365' : i % 2 ? '#fff' : '#e4a52b' }} />)}
    <div className="scel-in">
      <div className="scel-trophy">{kind === 'promoted' ? <span className="scel-up">▲</span> : sad ? null : <TrophyArt kind="league" tier={TIER[kind]} size={kind === 'champion' ? 120 : 92} />}</div>
      <div className="scel-club"><Emblem club={club} size={44} /><b>{ach.clubName}</b></div>
      <h1>{L(TXT[kind][0], TXT[kind][1])}</h1>
      <div className="scel-sub">{ach.leagueName[getLang() === 'en' ? 'en' : 'tr']} · {L('Sezon', 'Season')} {ach.season}{kind !== 'champion' && !sad ? ` · ${ach.rank}.` : sad ? ` · ${ach.rank}.` : ''}</div>
      {ach.prize > 0 && <div className="scel-prize">{L(ach.prizeType === 'championPrize' ? 'Şampiyonluk Ödülü' : 'Lig Ödülü', ach.prizeType === 'championPrize' ? 'Championship Prize' : 'League Prize')}: <b>{money(ach.prize)} Altın</b>{credited && !replay && <em> · {L('Hesaba aktarıldı', 'Credited')}</em>}</div>}
      <button className="scel-skip" onClick={(e) => { e.stopPropagation(); end(); }}>{L('Atla', 'Skip')} ›</button>
    </div>
  </div>;
}
