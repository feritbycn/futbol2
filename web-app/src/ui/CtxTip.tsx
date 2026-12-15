import { useStore } from '../game/store';
import { getLang } from '../i18n';
import { tipFor, dismissTip, skipAllTips } from '../game/ctxTip';
/** Kısa bağlamsal ipucu: sayfa içeriğinin üstünde tek satır; "Anladım" bu ekranı, "Atla" tüm ipuçlarını kapatır. Açılır pencere değildir. */
export function CtxTip({ sc }: { sc: string }) {
  const s = useStore((x) => x.save); const mutate = useStore((x) => x.mutate); const tip = tipFor(s, sc); if (!tip) return null; const tr = getLang() !== 'en';
  return <div className="card sm ctx-tip" role="note" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '6px 0' }}><span style={{ flex: '1 1 200px' }}>💡 {tr ? tip.tr : tip.en}</span><button className="btn sm sec" onClick={() => mutate((x) => dismissTip(x, sc))}>{tr ? 'Anladım' : 'Got it'}</button><button className="btn sm sec" onClick={() => mutate((x) => skipAllTips(x))} title={tr ? 'Rehberi kapat; Ayarlar > Rehber\'den yeniden açılır' : 'Turn off tips; reopen in the guide'}>{tr ? 'Atla' : 'Skip'}</button></div>;
}
