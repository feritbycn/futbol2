/** 25: Kurgusal Futbol Disiplin Kurulu (FDK). Gerçek kurum adı/logosu yok. Cezalar kurgusal denge değerleridir. */
export type FdkClass = 'refAbuse' | 'unsportsmanlike' | 'dispute' | 'brawl' | 'severeFoul' | 'coachDissent' | 'stands';
export const FDK_RANGE: Record<FdkClass, { min: number; max: number; severe: boolean; target: 'player' | 'coach' | 'club' }> = {
  refAbuse: { min: 1, max: 1, severe: false, target: 'player' }, unsportsmanlike: { min: 1, max: 2, severe: false, target: 'player' }, dispute: { min: 1, max: 3, severe: false, target: 'player' },
  brawl: { min: 3, max: 5, severe: true, target: 'player' }, severeFoul: { min: 3, max: 6, severe: true, target: 'player' }, coachDissent: { min: 1, max: 2, severe: false, target: 'coach' }, stands: { min: 1, max: 2, severe: true, target: 'club' } };
export const FDK_NAME: Record<FdkClass, [string, string]> = { refAbuse: ['Hakeme itiraz', 'Dissent towards referee'], unsportsmanlike: ['Sportmenlik dışı davranış', 'Unsporting conduct'], dispute: ['Tartışma', 'Altercation'], brawl: ['Kavga', 'Brawl'], severeFoul: ['Ağır faul', 'Serious foul play'], coachDissent: ['Teknik direktör itirazı', 'Coach dissent'], stands: ['Tribün olayı', 'Stand incident'] };
export const STANDS_FINE = 50_000;
/** Karar: aralıkta, olay şiddeti (0..1) ve geçmiş tekrar sayısı ile (tekrar = üst sınıra yaklaşır). Aynı girdi → aynı karar. */
export function decideMatches(cls: FdkClass, u: number, repeat: number): number { const r = FDK_RANGE[cls]; const span = r.max - r.min; const x = Math.min(0.999, Math.max(0, u * 0.7 + Math.min(0.3, repeat * 0.1))); return r.min + Math.floor(x * (span + 1)); }
/** Mevcut (maç içi) cezayla çakışma: 'total' ise FDK toplamı verir, yalnız fark eklenir; 'additional' ise doğrudan eklenir. Çifte ceza yok. */
export const extraSuspension = (decided: number, existing: number, mode: 'total' | 'additional') => (mode === 'total' ? Math.max(0, decided - Math.max(0, existing)) : decided);
/** İtiraz: kesin kabul yok, ücretle şans artışı yok. Hafif: kabul %20 / 1 maç azaltma %40 / ret %40. Ağır: kabul yok; azaltma %30 / ret %70. */
export function appealOutcome(severe: boolean, u: number): 'accepted' | 'reduced' | 'rejected' { if (severe) return u < 0.3 ? 'reduced' : 'rejected'; return u < 0.2 ? 'accepted' : u < 0.6 ? 'reduced' : 'rejected'; }
export const FDK_DAYS = { defense: 2, decision: 3, appeal: 3 } as const;
