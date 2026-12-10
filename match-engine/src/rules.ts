// Kural sürümü, hakem profili ve VAR/penaltı ihlal olasılıkları (şartname 61–66). KURGUSAL organizasyon kuralları: IFAB metni/markası kopyalanmaz.
// Hakem/VAR kararları AYRI bir rastgelelik akışından (arng) gelir: ana maç akışını bozmaz, tek otorite sunucudur, ücret/reklam/tesis seviyesi kararı etkilemez.
export const RULE_VERSION = 'fi-2026.27-r1';
export interface Referee { id: string; name: string; experience: number; strictness: number; flow: number; assistants: [string, string] }
const FIRST = ['Murat', 'Emre', 'Selim', 'Kerem', 'Tarık', 'Onur', 'Burak', 'Arda', 'Cem', 'Volkan', 'Deniz', 'Levent'];
const LAST = ['Kaya', 'Demir', 'Yalçın', 'Aydın', 'Tan', 'Erdem', 'Sezer', 'Akın', 'Polat', 'Çınar', 'Güneş', 'Özkan'];
export function makeReferee(r: { next(): number; int(a: number, b: number): number }, id: string): Referee {
  const nm = () => `${FIRST[r.int(0, FIRST.length - 1)]} ${LAST[r.int(0, LAST.length - 1)]}`;
  return { id, name: nm(), experience: r.int(3, 20), strictness: 0.85 + r.next() * 0.35, flow: 0.7 + r.next() * 0.6, assistants: [nm(), nm()] };
}
/** İnceleme olasılıkları. VAR yokken saha hakemi hataları düzeltilmez. */
export const REF = {
  goalInfringe: 0.06,        // golden önce ihlal (ofsayt/faul/el) gerçekten vardı
  goalSeenNoVar: 0.5,        // VAR yokken hakem fark etme
  goalSeenVar: 0.96,         // VAR ile
  goalQuickCheck: 0.22,      // temiz golde kısa kontrol
  penOutside: 0.1,           // verilen penaltıda temas aslında alan dışı
  penFixVar: 0.92,
  handballShare: 0.13,       // alan içi ihlallerin eli
  redWrong: 0.1,             // kırmızı aslında sarı
  redFixVar: 0.92,
  wrongPlayer: 0.035,        // kart yanlış oyuncuya
  wrongPlayerFixVar: 0.94,
  penVarGive: 0.025,         // alan içi faulde hakem penaltı vermedi; VAR verdirir
  penCheckClear: 0.03,       // alan içi faulde kısa penaltı kontrolü: oyun devam
  redCheckClear: 0.12,       // kırmızıda kısa kontrol: karar geçerli
  advantage: 0.16,
  penGkOff: 0.045, penEnc: 0.03, penDouble: 0.012,
  reviewTicks: 16,           // gerçek duraklama (1,6 dk) → uzatma süresine eklenir
  quickTicks: 6,
};
export type IncidentKind = 'goal' | 'penalty' | 'red' | 'wrongPlayer';
export interface Incident {
  incidentId: string; kind: IncidentKind; minute: number; extra: number; half: number; side: 'home' | 'away';
  initial: string; final: string; status: 'confirmed' | 'overturned'; reason: string; reviewId: string; decisionVersion: number; ruleVersion: string;
  playerId?: string; playerName?: string; var: boolean;
}
