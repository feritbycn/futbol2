/** VAR olayı → görünüm: başlık, neden ikonu, karar etiketi/rengi. Saf fonksiyonlar; motor olay verisinden türer, sahte olay üretmez. */
export type VarTone = 'review' | 'good' | 'bad' | 'gold' | 'gray' | 'red' | 'yellow' | 'blue';
export interface VarView { phase: 'review' | 'decision'; subject: string; title: string; reasonIcon: 'offside' | 'foul' | 'hand' | 'penalty' | 'card' | 'id' | 'goal'; reason?: string; decision?: string; tone: VarTone; incidentId: string }
const T = (tr: boolean, a: string, b: string) => (tr ? a : b);
export const SUBJECT_TITLE = (s: string, tr: boolean) => s === 'goal' ? T(tr, 'Potansiyel Gol İptali', 'Potential Goal Disallowed') : s === 'penalty' ? T(tr, 'Potansiyel Penaltı', 'Potential Penalty') : s === 'red' ? T(tr, 'Potansiyel Kırmızı Kart', 'Potential Red Card') : T(tr, 'Oyuncu Kimliği Kontrol Ediliyor', 'Checking Player Identity');
const REASON: Record<string, [string, string]> = { offside: ['Ofsayt şüphesi', 'Offside check'], foul: ['Hücum faulü', 'Attacking foul'], handball: ['El ile oynama', 'Handball'], clean: ['Pozisyon kontrolü', 'Incident check'], foul_outside_box: ['Faul ceza alanı dışında', 'Foul outside the box'], foul_in_box: ['Ceza alanı içi faul', 'Foul inside the box'], not_serious_enough: ['Kart sertliği', 'Severity of challenge'], wrong_player: ['Yanlış oyuncuya kart', 'Card to wrong player'] };
export const reasonText = (r: string | undefined, tr: boolean) => (r && REASON[r] ? REASON[r][tr ? 0 : 1] : '');
const iconOf = (subject: string, reason?: string): VarView['reasonIcon'] => reason === 'offside' ? 'offside' : reason === 'foul' ? 'foul' : reason === 'handball' ? 'hand' : subject === 'penalty' ? 'penalty' : subject === 'red' ? 'card' : subject === 'wrongPlayer' ? 'id' : 'goal';
/** Karar sonucu: etiket + renk (gol geçerli yeşil, gol iptal kırmızı, penaltı altın, penaltı iptal gri, kırmızı kırmızı, sarı sarı, kart iptal gri, oyun devam mavi). */
export function decisionOf(subject: string, initial: string, final: string, tr: boolean): { label: string; tone: VarTone } {
  if (subject === 'goal') return final === 'goal' ? { label: T(tr, 'Gol geçerli', 'Goal stands'), tone: 'good' } : { label: T(tr, 'Gol iptal', 'Goal cancelled'), tone: 'bad' };
  if (subject === 'penalty') return final === 'penalty' ? { label: T(tr, 'Penaltı verildi', 'Penalty awarded'), tone: 'gold' } : initial === 'penalty' ? { label: T(tr, 'Penaltı iptal', 'Penalty cancelled'), tone: 'gray' } : { label: T(tr, 'Oyun devam', 'Play continues'), tone: 'blue' };
  if (subject === 'red') return final === 'red' ? { label: T(tr, 'Kırmızı kart verildi', 'Red card given'), tone: 'red' } : final === 'yellow' ? { label: T(tr, 'Kırmızı iptal · sarı kart', 'Red cancelled · yellow'), tone: 'yellow' } : { label: T(tr, 'Kart iptal', 'Card cancelled'), tone: 'gray' };
  return { label: T(tr, 'Kart doğru oyuncuya verildi', 'Card moved to the right player'), tone: 'yellow' };
}
export function varView(e: { type: string; data?: Record<string, any> }, tr: boolean): VarView | null {
  const d = e.data || {}; if (e.type !== 'varReview' && e.type !== 'varDecision') return null; const subject = String(d.subject || 'goal');
  if (e.type === 'varReview') return { phase: 'review', subject, title: SUBJECT_TITLE(subject, tr), reasonIcon: iconOf(subject), tone: 'review', incidentId: String(d.incidentId || ''), decision: T(tr, 'Hakem pozisyonu inceliyor', 'Referee is reviewing') };
  const init = String(d.initial || (subject === 'goal' ? 'goal' : '')), fin = String(d.final || (d.status === 'confirmed' ? init : ''));
  const dec = decisionOf(subject, init, fin, tr);
  return { phase: 'decision', subject, title: SUBJECT_TITLE(subject, tr), reasonIcon: iconOf(subject, String(d.reason || '')), reason: reasonText(String(d.reason || ''), tr), decision: dec.label, tone: dec.tone, incidentId: String(d.incidentId || '') };
}
/** Maç Merkezi satırı: "62' — VAR: Potansiyel penaltı" / "63' — VAR kararı: Penaltı verildi". */
export function varLine(e: { type: string; minute: number; extra?: number; data?: Record<string, any> }, tr: boolean): string | null {
  const v = varView(e, tr); if (!v) return null; const m = `${e.minute}${e.extra ? '+' + e.extra : ''}'`;
  return v.phase === 'review' ? `${m} — VAR: ${v.title}` : `${m} — ${T(tr, 'VAR kararı', 'VAR decision')}: ${v.decision}`;
}
/** Bekleyen (kararı henüz çıkmamış) inceleme var mı. */
export function varPending(events: { type: string; data?: Record<string, any> }[], done = false): boolean {
  if (done) return false; const decided = new Set(events.filter((e) => e.type === 'varDecision').map((e) => e.data?.reviewId)); return events.some((e) => e.type === 'varReview' && !decided.has(e.data?.reviewId));
}
