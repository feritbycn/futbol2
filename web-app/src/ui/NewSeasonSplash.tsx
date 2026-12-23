import { useTurn } from '../game/present';
import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as S from '@fi/shared';
import { SC } from '../game/seasonCfg';
import { Emblem } from './common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** "YENİ SEZON BAŞLIYOR": ~3 sn, atlanabilir; gerçek takvim yılı ve gerçek arma. Süre ayarı: settings.newSeasonMs (2–4 sn). */
export function NewSeasonSplash() {
  const fx = useStore((x) => x.seasonFx), set = useStore((x) => x.setSeasonFx), save = useStore((x) => x.save); const done = React.useRef(false); const turn = useTurn('newSeason', !!fx);
  const end = React.useCallback(() => { if (done.current) return; done.current = true; set(null); }, [set]);
  React.useEffect(() => { if (!fx || !turn) return; done.current = false; const ms = Math.min(4000, Math.max(2000, SC.newSeasonMs)); const t = setTimeout(end, ms); const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') end(); }; window.addEventListener('keydown', k); return () => { clearTimeout(t); window.removeEventListener('keydown', k); }; }, [fx, end, turn]);
  if (!fx || !save || !turn) return null;
  const year = S.dateOf(fx.season, 1).getFullYear();
  return <div className="nss" role="dialog" aria-modal="true" aria-label={L('Yeni sezon başlıyor', 'New season starting')} onClick={end}>
    <div className="nss-in"><Emblem club={save.club} size={72} /><div className="nss-t">{L('YENİ SEZON BAŞLIYOR', 'NEW SEASON STARTING')}</div><div className="nss-y">{fx.club} · {L('Sezon', 'Season')} {year}/{String(year + 1).slice(2)}</div><button className="scel-skip" onClick={(e) => { e.stopPropagation(); end(); }}>{L('Atla', 'Skip')} ›</button></div>
  </div>;
}
