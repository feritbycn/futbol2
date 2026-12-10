// 62/64 Destek kayıtlarında hassas veri sızıntısını önleme: sunucu VE istemci aynı kuralı uygular. Metinden jeton, parola, e-posta, telefon, kart/uzun sayı ve
// uzun rastgele dizgiler ayıklanır; kurtarma kodu/Bearer/JWT desenleri yakalanır. Amaç "açıklamaya yanlışlıkla yapıştırılan" sırları tutmamak.
const RULES: [RegExp, string][] = [
  [/\bBearer\s+[A-Za-z0-9._~+\/=-]{8,}/gi, 'Bearer [gizlendi]'],
  [/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{4,}/g, '[jeton]'],
  [/(?<![\p{L}\p{N}_])(parola|şifre|sifre|password|passwd|pwd|token|jeton|secret|api[-_ ]?key|kurtarma ?kodu|recovery ?code)(?![\p{L}\p{N}_])\s*[:=]\s*\S+/giu, '$1: [gizlendi]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-posta]'],
  [/\b(?:\d[ -]?){13,19}\b/g, '[numara]'],
  [/(?:\+?\d{1,3}[ .-]?)?(?:\(?\d{3}\)?[ .-]?)\d{3}[ .-]?\d{2}[ .-]?\d{2}\b/g, '[telefon]'],
  [/\b[A-Za-z0-9_-]{32,}\b/g, '[gizlendi]'],
];
export function redact(text: string): string { let t = String(text ?? ''); for (const [re, to] of RULES) t = t.replace(re, to); return t; }
export const hasSecret = (text: string) => redact(text) !== String(text ?? '');
