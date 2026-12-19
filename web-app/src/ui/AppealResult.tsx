// V4.3.132: Disiplin itirazı sonucu: merkezi ResultDialog ile gösterilir. Yalnızca gösterir; kararı yeniden UYGULAMAZ.
import { ResultDialog } from './ResultDialog';
import type { RSpec, RTone } from '../game/resultMgr';
import { getLang } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export type AppealInfo = { result: 'accepted' | 'partial' | 'rejected'; before: number; after: number; name: string; action?: string; factors: { key: string; delta: number }[] };
const FN: Record<string, [string, string]> = { severity: ['Olayın ağırlığı', 'Severity'], foul: ['Faul türü ve maç kaydı', 'Foul type / match record'], referee: ['Hakem kararı', 'Referee decision'], history: ['Disiplin geçmişi', 'Discipline history'], timing: ['Kartın dakikası', 'Card minute'], evidence: ['Savunma dosyası', 'Defense file'], random: ['Olay yorumu', 'Interpretation'] };
/** Gerçek değerlendirme etkenlerinden gerekçe metni: yalnızca hesaplanan etken değerleri (negatif = ceza lehine karar, pozitif = itiraz lehine). */
const WHY_NEG: Record<string, [string, string]> = { referee: ['Hakemin kararını destekleyen değerlendirme', 'Assessment supporting the referee decision'], history: ['Futbolcunun olumsuz disiplin geçmişi', 'Negative discipline record'], severity: ['Olayın ağırlığı yüksek bulundu', 'The incident was judged serious'], foul: ['Faulün türü ve maç kaydı aleyhte', 'Foul type and match record weighed against'], random: ['Olay yorumu aleyhte değerlendirildi', 'Interpretation went against the player'] };
const WHY_POS: Record<string, [string, string]> = { referee: ['Hakem kararı lehe değerlendirildi', 'Referee decision weighed in favour'], history: ['Disiplin geçmişi lehe', 'Discipline record in favour'], timing: ['Kartın verildiği dakika lehe', 'Card minute in favour'], evidence: ['Savunma dosyası kabul gördü', 'Defense file accepted'], random: ['Olay yorumu lehe değerlendirildi', 'Interpretation in favour'], foul: ['Faul bağlamı lehe', 'Foul context in favour'] };
export const appealEffect = (before: number, after: number) => (before > 0 && after <= 0 ? 'lifted' : after < before ? 'reduced' : 'same') as 'lifted' | 'reduced' | 'same';
export function appealSpec(info: AppealInfo): RSpec {
  const eff = appealEffect(info.before, info.after);
  const tone: RTone = info.result === 'accepted' ? 'success' : info.result === 'partial' ? 'warning' : 'error';
  const title = info.result === 'accepted' ? L('İtiraz kabul edildi', 'Appeal accepted') : info.result === 'partial' ? L('İtiraz kısmen kabul edildi', 'Appeal partly accepted') : L('İtiraz reddedildi', 'Appeal rejected');
  const effTxt = eff === 'lifted' ? L('Ceza kaldırıldı', 'Suspension lifted') : eff === 'reduced' ? L('Ceza süresi azaltıldı', 'Suspension reduced') : L('Ceza süresi değişmedi', 'Suspension unchanged');
  const rows = (info.factors || []).filter((f) => f.key !== 'base');
  const mc = (n: number) => `${n} ${L('maç', 'match')}`;
  const neg = rows.filter((f) => f.delta < 0 && WHY_NEG[f.key]).sort((a, b) => a.delta - b.delta), pos = rows.filter((f) => f.delta > 0 && WHY_POS[f.key]).sort((a, b) => b.delta - a.delta);
  const items = [...(info.result === 'rejected' ? neg.map((f) => ({ text: L(...WHY_NEG[f.key]), tone: 'error' as RTone })) : pos.map((f) => ({ text: L(...WHY_POS[f.key]), tone: 'success' as RTone })).concat(neg.slice(0, 2).map((f) => ({ text: L(...WHY_NEG[f.key]), tone: 'warning' as RTone })))), ...(info.result === 'rejected' && rows.every((f) => f.key !== 'evidence' || f.delta === 0) ? [{ text: L('Savunma dosyası eklenmedi', 'No defense file was added'), tone: 'warning' as RTone }] : [])];
  return { tone, icon: 'scales', title, player: info.name || undefined, action: info.action || L('Disiplin Kurulu Kararı', 'Disciplinary board decision'),
    before: { label: L('Önceki ceza', 'Previous ban'), value: mc(info.before), tone: eff === 'same' ? 'neu' : 'bad' }, after: { label: L('Güncel ceza', 'Current ban'), value: mc(info.after), tone: eff === 'same' ? 'neu' : 'good' },
    status: { text: effTxt, tone: eff === 'same' ? (info.result === 'rejected' ? 'error' : 'warning') : 'success' },
    list: items.length ? { title: L('Kararın gerekçeleri', 'Reasons for the decision'), items } : undefined,
    factors: rows.map((f) => ({ k: FN[f.key] ? L(...FN[f.key]) : f.key, v: f.delta })),
    reason: info.result === 'rejected' ? { text: L('İtiraz sonucunda mevcut cezanın devamına karar verildi.', 'The existing ban was upheld after the appeal.') } : undefined };
}
export function AppealResult({ info, onClose }: { info: AppealInfo; onClose: () => void }) { return <ResultDialog spec={appealSpec(info)} onClose={onClose} />; }
