// V4.3.260 — Yeni özellik tanıtımı: yönetim tanımlar, sunucu sürüm + yayın saati + açık/kapalı durumunu denetler; hesap ve sürüm başına bir kez gösterilir.
import React, { useEffect } from 'react';
import { useTurn } from '../game/present';
import { useStore } from '../game/store';
import * as AR from '../game/arena';
import { getSess } from '../game/online';
const L = AR.L;
export const featImg = (i: string) => (i.startsWith('arena:') ? AR.LOGO[(i.slice(6) || 'arena') as 'arena'] || AR.LOGO.arena : i);
export function FeatureIntro() {
  const f = AR.useArena((x) => x.intro); const go = useStore((x) => x.go), busy = useStore((x) => x.screen === ('live' as any) || x.screen === ('arenaMatch' as any)); const save = useStore((x) => !!x.save);
  useEffect(() => { if (!save) return; const run = () => { if (!document.hidden && getSess()) { void AR.loadFeatures(); void AR.loadArena(); } }; const a = setTimeout(run, 1800); const i = setInterval(run, 120_000); return () => { clearTimeout(a); clearInterval(i); }; }, [save]);
  const turn = useTurn('feature', !!f && !busy); if (!f || !turn) return null; const close = (play: boolean) => { const r = AR.splitRoute(f.route); AR.markFeature(f.id); if (play) go(r.screen as any, r.params); };
  return <div className="modal fint-w" role="dialog" aria-modal="true" aria-labelledby="fi-t" data-testid="feature-intro"><div className="sheet fint">{f.image && <img src={featImg(f.image)} alt="" />}<div><em>{L('YENİ ÖZELLİK', 'NEW FEATURE')}</em><h2 id="fi-t">{L(f.name, f.nameEn)}</h2><p>{L(f.desc, f.descEn)}</p><button className="btn full" onClick={() => close(true)}>{L(f.btn, f.btnEn)}</button><button className="btn sec full" onClick={() => close(false)}>{L('Daha Sonra', 'Later')}</button></div></div></div>;
}
