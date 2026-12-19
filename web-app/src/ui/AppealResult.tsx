// V4.3.129: Disiplin itirazı sonuç penceresi (kompakt, ortalı). Yalnızca gösterir; kararı yeniden UYGULAMAZ.
import { useEffect } from 'react';
import { getLang } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);

export type AppealInfo = { result: 'accepted' | 'partial' | 'rejected'; before: number; after: number; name: string; factors: { key: string; delta: number }[] };
const FN: Record<string, [string, string]> = { severity: ['Olayın ağırlığı', 'Severity'], foul: ['Faul türü ve maç kaydı', 'Foul type / match record'], referee: ['Hakem kararı', 'Referee decision'], history: ['Disiplin geçmişi', 'Discipline history'], timing: ['Kartın dakikası', 'Card minute'], evidence: ['Savunma dosyası', 'Defense file'], random: ['Olay yorumu', 'Interpretation'] };
const TONE = { accepted: { c: '#3ddc84', tr: 'İtiraz kabul edildi', en: 'Appeal accepted' }, partial: { c: '#ffb938', tr: 'İtiraz kısmen kabul edildi', en: 'Appeal partly accepted' }, rejected: { c: '#ff5c5c', tr: 'İtiraz reddedildi', en: 'Appeal rejected' } } as const;
export const appealEffect = (before: number, after: number) => (before > 0 && after <= 0 ? 'lifted' : after < before ? 'reduced' : 'same') as 'lifted' | 'reduced' | 'same';
const Scales = () => <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v17M7 20h10M5 6.5h14" /><path d="M5 6.5 2.5 13a3 3 0 0 0 5 0zM19 6.5 16.5 13a3 3 0 0 0 5 0z" /><circle cx="12" cy="3.6" r="1" /></svg>;
export function AppealResult({ info, onClose }: { info: AppealInfo; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const t = TONE[info.result] || TONE.rejected; const eff = appealEffect(info.before, info.after);
  const effTxt = eff === 'lifted' ? L('Ceza kaldırıldı', 'Suspension lifted') : eff === 'reduced' ? L('Ceza süresi azaltıldı', 'Suspension reduced') : L('Ceza süresi değişmedi', 'Suspension unchanged');
  const rows = (info.factors || []).filter((f) => f.key !== 'base');
  const mc = (n: number) => `${n} ${L('maç', 'match')}`;
  return <div className="ar-ov" role="dialog" aria-modal="true" onClick={onClose}>
    <div className={`ar ar-${info.result}`} style={{ ['--ac' as any]: t.c }} onClick={(e) => e.stopPropagation()}>
      <div className="ar-hd"><span className="ar-ic"><Scales /></span><b className="ar-tt">{L(t.tr, t.en)}</b><button type="button" className="ar-x" aria-label={L('Kapat', 'Close')} onClick={onClose}>×</button></div>
      <div className="ar-nm" title={info.name}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg><span>{info.name}</span></div>
      <div className="ar-cmp"><span className="ar-lb">{L('Kalan ceza', 'Remaining ban')}</span>
        <div className="ar-row"><span className={`ar-pill ${eff === 'same' ? 'ar-neu' : 'ar-bad'}`}>{mc(info.before)}</span><span className="ar-arr" aria-hidden>→</span><span className={`ar-pill ${eff === 'same' ? 'ar-neu' : 'ar-good'}`}>{mc(info.after)}</span></div>
        <div className={`ar-eff ar-eff-${eff}`}>{eff !== 'same' && <i aria-hidden>✓</i>}{effTxt}</div></div>
      <div className="ar-fh">{L('Değerlendirme etkenleri', 'Evaluation factors')}</div>
      <div className="ar-fl">{rows.map((f) => <div key={f.key} className="ar-fr"><span>{FN[f.key] ? L(FN[f.key][0], FN[f.key][1]) : f.key}</span><b className={f.delta > 0 ? 'ar-p' : f.delta < 0 ? 'ar-n' : 'ar-z'}>{f.delta > 0 ? '+' : f.delta < 0 ? '−' : ''}{Math.abs(f.delta)}</b></div>)}</div>
      <button type="button" className="ar-ok" onClick={onClose}>{L('Tamam', 'OK')}</button>
    </div></div>;
}
