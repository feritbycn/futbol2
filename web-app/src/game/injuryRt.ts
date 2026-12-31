// V3.5: gerçek zamanlı sakatlık tedavisi. Bitiş zamanı (endAt) tek otorite; matchesLeft yalnız eski kodlar için türetilmiş göstergedir.
import { injMin } from '@fi/shared';
import type { Player } from '@fi/shared';
import type { Save } from './state';
import * as NL from './notifLog';

/** V4.3.258: tedavi bu sakatlığı daha kısaltabilir mi? (kural injMin'dedir, burada değiştirilmez) Kısaltamıyorsa reklam/ürün hiç başlatılmaz. */
export const canTreat = (p: Pick<Player, 'injury'>): boolean => !!p.injury && !(p.injury.matchesLeft <= injMin(p.injury.type));
export const noTreatMsg = (tr = true) => (tr ? 'Tedaviyle daha fazla kısaltılamaz; kalan süre kendiliğinden iyileşir.' : 'Treatment cannot shorten it further; it heals on its own.');
export const MATCH_MIN = 120; // matchesLeft göstergesi: ~2 saat = 1 maç
export const leftMs = (p: Player, at: number) => (p.injury?.endAt ? Math.max(0, p.injury.endAt - at) : 0);
const matchesOf = (ms: number) => Math.max(1, Math.ceil(ms / 60000 / MATCH_MIN));
/** Maç sonucundaki sakatlığı oyuncuya yazar (zaten sakatsa yeni sakatlık yazılmaz: tekrar sakatlanma yok). */
export function apply(s: Save, p: Player, inj: { type: string; matches: number; minutes?: number; kind?: string }, at: number) {
  if (p.injury) return false; const minutes = inj.minutes ?? Math.max(15, inj.matches * 45);
  p.injury = { type: inj.type as any, matchesLeft: Math.max(1, inj.matches), startAt: at, endAt: at + minutes * 60_000, minutes, kind: inj.kind }; return true;
}
/** Tedavi (ör. yoğun tedavi/ürün) matchesLeft'i düşürdüğünde kalan gerçek süreyi aynı oranda kısaltır. */
export function rescale(p: Player, before: number, after: number, at: number) {
  const i = p.injury; if (!i?.endAt || before <= 0) return; if (after <= 0) { i.endAt = at; return; } const left = Math.max(0, i.endAt - at); i.endAt = at + Math.round(left * (after / before)); i.matchesLeft = Math.max(1, after);
}
/** Eski kayıtları göç ettirir, süresi dolanları iyileştirir (tek bildirim), matchesLeft'i türetir. */
export function sync(s: Save, at: number): number {
  let healed = 0; const tr = s.lang !== 'en';
  for (const p of s.players) { const i = p.injury; if (!i) continue;
    if (!i.endAt) { const minutes = Math.min(4320, Math.max(15, (i.matchesLeft || 1) * 45)); i.startAt = at; i.minutes = minutes; i.endAt = at + minutes * 60_000; }
    if (i.endAt <= at) { p.injury = null; healed++; NL.addEntry(s, { id: `inj:${p.id}:${i.endAt}`, cat: 'team', icon: 'heart', tone: 'pos', title: tr ? 'SAKATLIK BİTTİ' : 'INJURY OVER', body: tr ? `${p.name} yeniden oynayabilir.` : `${p.name} is available again.`, go: 'health', params: { pid: p.id } }, at); continue; }
    i.matchesLeft = matchesOf(i.endAt - at); }
  return healed;
}
const KIND_TR: Record<string, string> = { precaution: 'Önlem amaçlı', knock: 'Hafif darbe', cramp: 'Kramp', spasm: 'Kas spazmı', strain: 'Kas zorlanması', ankle: 'Ayak bileği', shoulder: 'Omuz', tear: 'Kas yırtığı', meniscus: 'Menisküs', ligament: 'Bağ yaralanması', fracture: 'Kırık', acl: 'Çapraz bağ' };
const KIND_EN: Record<string, string> = { precaution: 'Precaution', knock: 'Light knock', cramp: 'Cramp', spasm: 'Muscle spasm', strain: 'Muscle strain', ankle: 'Ankle', shoulder: 'Shoulder', tear: 'Muscle tear', meniscus: 'Meniscus', ligament: 'Ligament', fracture: 'Fracture', acl: 'ACL' };
export const kindName = (p: Player, tr = true) => { const k = p.injury?.kind; return k ? (tr ? KIND_TR : KIND_EN)[k] || k : ''; };
export const sevOf = (minutes: number): 'light' | 'medium' | 'serious' | 'veryserious' => (minutes <= 120 ? 'light' : minutes <= 480 ? 'medium' : minutes <= 1440 ? 'serious' : 'veryserious');
export const fmtLeft = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), q = s % 60; const f = (x: number) => String(x).padStart(2, '0'); return `${d ? d + 'g ' : ''}${f(h)}:${f(m)}:${f(q)}`; };
