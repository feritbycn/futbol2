import React, { useEffect, useMemo } from 'react';
import { useStore } from '../game/store';
import { t } from '../i18n';
import { Icon } from './icons';
import { PlayerCard } from './card';
import { TrophyImg } from './TrophyImg';

const ICON: Record<string, string> = { buy: 'cart', sell: 'coin', upgrade: 'star', star: 'star', ovrUp: 'trend', skill: 'skill', levelUp: 'crown', transfer: 'swap', win: 'trophy', trophy: 'trophy', promotion: 'trend', legend: 'crown', power: 'trend' };
export function FxOverlay() {
  const fx = useStore((s) => s.fx), clear = useStore((s) => s.clearFx), q = useStore((s) => s.save?.settings.quality || 'high'), reduce = useStore((s) => s.save?.settings.reduceMotion);
  useEffect(() => { if (!fx) return; const id = setTimeout(clear, (fx as any).trophy ? 5500 : fx.player ? 4200 : 3200); return () => clearTimeout(id); }, [fx]);
  const n = reduce || q === 'low' ? 0 : q === 'medium' ? 18 : 36;
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({ l: (i * 97) % 100, d: 1.6 + ((i * 13) % 20) / 10, dl: ((i * 7) % 12) / 10, c: ['#ffd24a', '#38d2ff', '#ff6ec7', '#7dffa8', '#fff'][i % 5] })), [fx, n]);
  if (!fx) return null;
  return (
    <div className="fx" onClick={clear}>
      <div className="pw">{bits.map((b, i) => <i key={i} style={{ left: `${b.l}%`, background: b.c, animationDuration: `${b.d}s`, animationDelay: `${b.dl}s` }} />)}</div>
      {(fx as any).trophy ? <TrophyImg kind={(fx as any).trophy} size={200} tier="gold" /> : fx.player ? <PlayerCard p={fx.player} variant="large" upgrade width={170} /> : <Icon name={ICON[fx.kind] || 'star'} size={84} className="big-ico" />}
      <h2>{t(fx.title)}</h2>{fx.sub && <p>{t(fx.sub) === fx.sub ? fx.sub : t(fx.sub)}</p>}
    </div>
  );
}
