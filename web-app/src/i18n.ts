// Dil dosyaları kaynak koddan ayrıdır: /localization/*.json
const files = import.meta.glob('../../localization/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, any>>;
export const LANGS: { code: string; name: string; rtl?: boolean }[] = [
  { code: 'tr', name: 'Türkçe' }, { code: 'en', name: 'English' }, { code: 'de', name: 'Deutsch' }, { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' }, { code: 'pt', name: 'Português' }, { code: 'it', name: 'Italiano' }, { code: 'ar', name: 'العربية', rtl: true },
  { code: 'ru', name: 'Русский' }, { code: 'nl', name: 'Nederlands' }, { code: 'pl', name: 'Polski' }, { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' }, { code: 'zh', name: '中文' }, { code: 'id', name: 'Bahasa Indonesia' }, { code: 'hi', name: 'हिन्दी' },
];
const dict: Record<string, Record<string, any>> = {};
for (const [p, v] of Object.entries(files)) { const m = p.match(/\/([a-z]{2})\.json$/); if (m) dict[m[1]] = v; }

let current = 'tr';
const listeners = new Set<() => void>();
export const detectLanguage = (): string => {
  const nav = (typeof navigator !== 'undefined' ? navigator.languages?.[0] || navigator.language : 'en') || 'en';
  const c = nav.slice(0, 2).toLowerCase();
  return LANGS.some((l) => l.code === c) ? c : 'en';
};
export function setLang(code: string) {
  current = LANGS.some((l) => l.code === code) ? code : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current;
    document.documentElement.dir = LANGS.find((l) => l.code === current)?.rtl ? 'rtl' : 'ltr';
  }
  listeners.forEach((f) => f());
}
export const getLang = () => current;
export const onLangChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const isRtl = () => !!LANGS.find((l) => l.code === current)?.rtl;

function raw(key: string): any {
  return dict[current]?.[key] ?? dict.en?.[key] ?? undefined;
}
function fill(s: string, p?: Record<string, string | number>) {
  return p ? s.replace(/\{(\w+)\}/g, (_, k) => (p[k] !== undefined ? String(p[k]) : `{${k}}`)) : s;
}
export function t(key: string, p?: Record<string, string | number>): string {
  const v = raw(key);
  if (v === undefined) return key;
  return fill(Array.isArray(v) ? v[0] : String(v), p);
}
/** Birden çok şablonu olan metinlerde (maç anlatımı) varyant seç. Aynı cümleler sürekli tekrarlanmaz. */
export function tv(key: string, variant: number, p?: Record<string, string | number>): string {
  const v = raw(key);
  if (v === undefined) return key;
  if (!Array.isArray(v)) return fill(String(v), p);
  return fill(v[Math.abs(variant) % v.length], p);
}
export const tCount = (key: string) => { const v = raw(key); return Array.isArray(v) ? v.length : v ? 1 : 0; };
export const fmt = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1_000_000_000) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (a >= 1_000_000) return (n / 1e6).toFixed(2).replace(/0$/, '').replace(/\.0$/, '') + 'M';
  if (a >= 10_000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return Math.round(n).toLocaleString(current === 'tr' ? 'tr-TR' : undefined);
};
