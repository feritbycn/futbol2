// V4.3.12: Gelişmiş otomatik sohbet moderasyonu. Tüm kontroller sunucudadır (global, klan ve özel mesaj).
// Orijinal metin bozulmaz; normalize edilmiş bir kopya taranır. Ceza/uyarı durumu depoda tutulur (yeniden başlatma/cihaz değişimi sıfırlamaz).
import type { Store } from './store';
import { HOSTS } from './community';
export type Cat = 'profanity' | 'insult' | 'phone' | 'link' | 'ad' | 'spam' | 'threat' | 'scam' | 'impersonation' | 'harassment';
export type Act = 'block' | 'warn' | 'review' | 'ladder';
export interface Word { w: string; cat: 'profanity' | 'insult' | 'harassment' | 'threat'; act: Act; ambiguous?: boolean; raw?: boolean; sev?: number; custom?: boolean }
export interface Exc { id: string; kind: 'word' | 'phrase' | 'rule'; value: string; rule?: string; by?: string; at?: number }
export interface AmCfg { enabled: boolean; profanity: boolean; insult: boolean; phone: boolean; link: boolean; ad: boolean; spam: boolean; notices: boolean; autoMute: boolean; ladderOn: boolean; violNotice: boolean; warnLimit: number; muteMin: number[]; resetDays: number; retainDays: number; floodMax: number; floodSec: number }
export const AM_DEFAULTS: AmCfg = { enabled: true, profanity: true, insult: true, phone: true, link: true, ad: true, spam: true, notices: true, autoMute: true, ladderOn: true, violNotice: true, warnLimit: 3, muteMin: [60, 360, 1440, 4320, 10080], resetDays: 30, retainDays: 90, floodMax: 6, floodSec: 10 };
const W = (w: string, cat: Word['cat'], o: Partial<Word> = {}): Word => ({ w, cat, act: 'ladder', ...o });
const HEAVY = ['amk', 'aq', 'amq', 'amına koyayım', 'amına koyduğum', 'orospu', 'orospu çocuğu', 'piç', 'piç kurusu', 'siktir', 'siktir git', 'sikerim', 'sikik', 'siktiğimin', 'götveren', 'göt herif', 'yarrak', 'yarak', 'ananı sikerim', 'ananı avradını', 'bacını sikerim', 'götüne sok', 'şerefsiz'];
const INSULT = ['salak', 'aptal', 'gerizekalı', 'beyinsiz', 'embesil', 'dallama', 'haysiyetsiz', 'karaktersiz', 'puşt', 'ezik', 'dangalak', 'ahmak', 'zibidi', 'hıyar', 'angut'];
const AMBIG = ['mal', 'it', 'köpek', 'mk', 'oc'];
export const DEFAULT_WORDS: Word[] = [...HEAVY.map((w) => W(w, 'profanity')), W('oç', 'profanity', { raw: true }), W('oçs', 'profanity'), ...INSULT.map((w) => W(w, 'insult')), ...AMBIG.map((w) => W(w, 'insult', { ambiguous: true })), W('sikişelim', 'harassment', { act: 'review' }), W('öldürürüm', 'threat', { act: 'review' }), W('geberteceğim', 'threat', { act: 'review' }), W('seni bulurum', 'threat', { act: 'review' }), W('evini bilirim', 'threat', { act: 'review' })];
const BAD_ICON = '[\u0000-\u0008\u000b\u000c\u000e-\u001f​-‏‪-‮⁠-⁤⁦-⁩﻿­]';
const LOOK: Record<string, string> = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ѕ': 's', 'ο': 'o', 'α': 'a', 'ε': 'e', 'ι': 'i', 'ν': 'v', 'κ': 'k', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'ａ': 'a' };
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '€': 'e' };
const tlow = (s: string) => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
const fold = (s: string) => s.replace(/ç/g, 'c').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o');
const collapse = (s: string) => s.replace(/(.)\1+/g, '$1');
/** Normalize: görünmezleri sil, benzer unicode → latin, harfe bitişik rakam/@$! → harf, ayraçlar → boşluk, tek harfleri birleştir. */
export function normalize(raw: string): { text: string; tokens: string[]; rawTokens: string[] } {
  let s = tlow(raw.normalize('NFKC').replace(new RegExp(BAD_ICON, 'g'), '')); s = [...s].map((c) => LOOK[c] || c).join('');
  s = s.replace(/[\p{Extended_Pictographic}‍️]/gu, ' ');
  const toks0 = s.split(/[\s.,;:\-_*+~|\\/'"`^()[\]{}<>=?#%&]+/).filter(Boolean);
  const mapTok = (t: string) => (/[a-zçşğüöı]/.test(t) ? [...t].map((c) => LEET[c] || c).join('') : t);
  const toks = toks0.map(mapTok);
  const merged: string[] = []; let run = ''; for (const t of toks) { if (t.length === 1 && /[a-zçşğüöı]/.test(t)) run += t; else { if (run) { merged.push(run); run = ''; } merged.push(t); } } if (run) merged.push(run);
  return { text: merged.join(' '), tokens: merged, rawTokens: toks0 };
}
const NUMW: Record<string, string> = { sıfır: '0', sifir: '0', bir: '1', iki: '2', üç: '3', uc: '3', dört: '4', dort: '4', beş: '5', bes: '5', altı: '6', alti: '6', yedi: '7', sekiz: '8', dokuz: '9', on: '10', yirmi: '20', otuz: '30', kırk: '40', kirk: '40', elli: '50', altmış: '60', altmis: '60', yetmiş: '70', yetmis: '70', seksen: '80', doksan: '90', yüz: '100', yuz: '100' };
const NUMRE = new RegExp(`^(?:${Object.keys(NUMW).sort((a, b) => b.length - a.length).join('|')})+$`);
/** Telefon: rakam + Türkçe sayı sözcüklerinden en uzun dizi (ayraç/emoji arası serbest). */
export function phoneScan(raw: string): { hit: boolean; conf: 'high' | 'medium' | 'none'; digits: string } {
  const s = tlow(raw.normalize('NFKC').replace(new RegExp(BAD_ICON, 'g'), '')).replace(/[\p{Extended_Pictographic}‍️]/gu, ' ');
  const atoms = s.match(/\d+|[a-zçşğüöı]+|[^\s\da-zçşğüöı]+|\s+/g) || []; let best = ''; let cur = ''; let thousands = true; let curRaw = '';
  const flush = () => { if (cur.length > best.length && !(thousands && /^\d{1,3}(\.\d{3})+$/.test(curRaw.trim()))) best = cur; cur = ''; curRaw = ''; thousands = true; };
  for (const a of atoms) {
    if (/^\d+$/.test(a)) { cur += a; curRaw += a; if (a.length > 3 || cur.length > 0) thousands = thousands && true; continue; }
    if (/^[a-zçşğüöı]+$/.test(a)) { let rest = a; let d = ''; let ok = NUMRE.test(a); if (ok) { while (rest) { const k = Object.keys(NUMW).sort((x, y) => y.length - x.length).find((w) => rest.startsWith(w)); if (!k) break; d += NUMW[k]; rest = rest.slice(k.length); } cur += d; curRaw += 'x'; thousands = false; continue; } if (/^[a-zçşğüöı]+$/.test(a)) { flush(); continue; } }
    if (/^[\s.\-_()+/*,|~]+$/.test(a)) { curRaw += a; if (a !== '.' ) thousands = thousands && !/[^\s.]/.test(a) ? thousands : false; continue; }
    flush();
  } flush();
  const d = best; if (d.length < 10) return { hit: false, conf: 'none', digits: d };
  // V4.3.17: maç skoru listeleri ("3-2 4-1 2-0 …"), oyuncu kimliği (#123…) ve binlik ayraçlı istatistikler telefon sayılmaz
  const sc = s.match(/(?:\d{1,3}\s?[-:]\s?\d{1,3}\s+){2,}\d{1,3}\s?[-:]\s?\d{1,3}/); if (sc && sc[0].replace(/\D/g, '') === d) return { hit: false, conf: 'none', digits: d };
  if (new RegExp(`(?:#|\\bid\\s*:?\\s*)${d.split('').join('\\s*')}`).test(s)) return { hit: false, conf: 'none', digits: d };
  if (/^(?:0090|90|0)?5\d{9}$/.test(d)) return { hit: true, conf: 'high', digits: d };
  if (/^0?[2-4]\d{9}$/.test(d)) return { hit: true, conf: 'high', digits: d };
  if (/^05\d{8}$/.test(d) || /^0[2-4]\d{8}$/.test(d)) return { hit: true, conf: 'high', digits: d }; // bir hanesi eksik yazılmış cep/sabit numara (0555555555) de engellenir
  return { hit: true, conf: 'medium', digits: d };
}
const DOMS = 't\\.me|wa\\.me|discord\\.gg|discord\\.com|youtube\\.com|youtu\\.be|instagram\\.com|tiktok\\.com|facebook\\.com|bit\\.ly|tinyurl\\.com|telegram\\.me|whatsapp\\.com|twitter\\.com|x\\.com';
const TLDS = 'com|net|org|io|me|xyz|top|click|link|ru|tk|ly|gl|cc|info|biz|co|app|gg|tv|shop|site|online|store|tr';
const okHost = (h: string) => Object.values(HOSTS).some((l) => l.includes(h.toLowerCase()));
export function linkScan(raw: string): boolean {
  let s = tlow(raw.normalize('NFKC').replace(new RegExp(BAD_ICON, 'g'), '')).replace(/\s+(nokta|dot)\s+/g, '.').replace(/\s*\.\s*/g, '.');
  s = s.replace(/\b(?:[a-z]\s){1,}[a-z]\b/g, (m) => m.replace(/\s/g, '')); s = s.replace(/\bh\s*t\s*t\s*p\s*s?\s*:?\s*\/\s*\/?/g, 'http://');
  const m = s.match(/(?:https?:\/\/|www\.)[^\s]+/g) || []; for (const x of m) { let h = ''; try { h = new URL(/^https?:/.test(x) ? x : `https://${x}`).hostname; } catch { return true; } if (!okHost(h)) return true; }
  if (new RegExp(`(?:^|[^a-z0-9])(?:${DOMS})(?:[^a-z0-9]|$)`).test(s)) return true;
  const g = s.match(new RegExp(`[a-z0-9-]{2,}\\.(?:${TLDS})(?:/[^\\s]*)?(?![a-z0-9])`, 'g')) || []; return g.some((x) => !okHost(x.split('/')[0]));
}
const SALE = /(satılık|satilik|satıyorum|satiyorum|satarım|devrediyorum|alırım|alirim|alıyorum)[^.]{0,30}(hesap|kart|oyuncu|altın|altin|elmas|coin|takım|takim)|(hesap|kart|altın|altin|elmas)[^.]{0,20}(satılık|satilik|satıyorum)|\b(iban|papara|ininal|paypal|western ?union|btc|usdt|bitcoin|havale|eft)\b|gerçek para|gercek para|tl karşılığı|tl karsiligi/i;
const OTHERGAME = /\b(pubg|free ?fire|clash of clans|brawl stars|efootball|fifa mobile|fc mobile|dream league|top eleven|football manager)\b[^.]{0,40}(indir|oyna|gel|hesap|davet|kod|link)/i;
const SCAM = /(hediye|bedava|ücretsiz)[^.]{0,25}(elmas|altın|altin)[^.]{0,25}(tıkla|giriş|giris|şifre|sifre|gir)|(şifre|sifre|parola)[^.]{0,15}(ver|yaz|gönder|gonder|söyle)/i;
const IMPERS = /\[?\s*(admin|yönetici|moderatör|moderator|yetkili|sistem moderatörü|destek ekibi)\s*\]?\s*[:：]|\b(ben|biz)\s+(bir\s+)?(admin|yönetici|moderatör|yetkili|oyun yetkilisiyim)|resmi (yetkili|hesap)/i;
export interface Hit { cat: Cat; rule: string; phrase: string; conf: 'high' | 'medium'; act: Act; sev: 'normal' | 'severe' }
const DIR = new Set(['sen', 'siz', 'lan', 'ulan', 'be', 'oğlum', 'oglum', 'bu', 'şu', 'su', 'ne', 'tam', 'koca', 'koskoca', 'herif', 'adam', 'gibi', 'misin', 'mısın', 'musun', 'müsün', 'sin', 'sın', 'sun']);
export function scanText(raw: string, words: Word[], exc: Exc[], cfg: AmCfg, ctx: { hosts?: boolean } = {}): Hit[] {
  const hits: Hit[] = []; const N = normalize(raw); const rawLow = tlow(raw); const excW = new Set(exc.filter((e) => e.kind === 'word').map((e) => fold(tlow(e.value)))); const excP = exc.filter((e) => e.kind === 'phrase').map((e) => tlow(e.value));
  if (excP.some((p) => p && rawLow.includes(p))) { /* ifade istisnası yalnız ilgili ifadeyi etkisiz kılar */ }
  const excRule = (rule: string, phrase: string) => exc.some((e) => e.kind === 'rule' && e.rule === rule && (!e.value || tlow(phrase).includes(tlow(e.value)))) || excP.some((p) => p && tlow(phrase).includes(p));
  const toks = N.tokens; const ftoks = toks.map(fold); const col = ftoks.map(collapse);
  if (cfg.profanity || cfg.insult) for (const w of words) {
    if ((w.cat === 'profanity' || w.cat === 'harassment') && !cfg.profanity) continue; if (w.cat === 'insult' && !cfg.insult) continue; const fw = fold(tlow(w.w)); if (excW.has(fw)) continue; const wt = fw.split(/\s+/).filter(Boolean); let found = ''; let at = -1;
    if (wt.length > 1) { const j = ` ${ftoks.join(' ')} `; const jc = ` ${col.join(' ')} `; if (j.includes(` ${fw} `) || jc.includes(` ${collapse(fw)} `) || j.replace(/ /g, '').includes(wt.join(''))) { found = w.w; at = 0; } }
    else { for (let i = 0; i < ftoks.length; i++) { const t = ftoks[i]; const ct = col[i]; const raw1 = toks[i];
      if (w.raw) { if (raw1 === w.w || collapse(raw1) === collapse(w.w)) { found = w.w; at = i; break; } continue; }
      if (t === fw || ct === collapse(fw) || (fw.length >= 6 && (t.includes(fw) || ct.includes(collapse(fw))))) { if (collapse(fw) === 'yarak' && /^[a-zçğıöşü]*[aıou]yarak$/.test(t)) continue; /* 'oynayarak', 'zorlayarak' gibi -yarak ulaç ekli sözcükler küfür sayılmaz */ found = w.w; at = i; break; } } }
    if (!found) continue;
    if (w.ambiguous && at >= 0) { const near = [toks[at - 1], toks[at - 2], toks[at + 1], toks[at + 2]].filter(Boolean).map((x) => fold(x)); if (!near.some((x) => DIR.has(x))) continue; }
    const rule = `word:${w.w}`; if (excRule(rule, found)) continue;
    hits.push({ cat: w.cat === 'harassment' ? 'harassment' : w.cat === 'threat' ? 'threat' : w.cat, rule, phrase: found, conf: 'high', act: w.act, sev: w.cat === 'threat' || w.cat === 'harassment' ? 'severe' : 'normal' }); }
  if (cfg.phone) { const p = phoneScan(raw); if (p.hit && !excRule('phone', p.digits)) hits.push({ cat: 'phone', rule: 'phone', phrase: p.digits, conf: p.conf === 'high' ? 'high' : 'medium', act: p.conf === 'high' ? 'ladder' : 'review', sev: 'normal' }); }
  if (cfg.link && linkScan(raw) && !excRule('link', raw)) hits.push({ cat: 'link', rule: 'link', phrase: (raw.match(/\S*(?:\.|nokta|http|www|t\s?\.\s?me)\S*/i) || [''])[0].slice(0, 60), conf: 'high', act: 'ladder', sev: 'normal' });
  if (cfg.ad) { const t = raw; let m: RegExpMatchArray | null;
    if ((m = t.match(SALE)) && !excRule('ad', m[0])) hits.push({ cat: 'ad', rule: 'ad:sale', phrase: m[0].slice(0, 60), conf: 'high', act: 'ladder', sev: 'normal' });
    else if ((m = t.match(OTHERGAME)) && !excRule('ad', m[0])) hits.push({ cat: 'ad', rule: 'ad:othergame', phrase: m[0].slice(0, 60), conf: 'high', act: 'ladder', sev: 'normal' });
    if ((m = t.match(SCAM)) && !excRule('scam', m[0])) hits.push({ cat: 'scam', rule: 'scam', phrase: m[0].slice(0, 60), conf: 'high', act: 'review', sev: 'severe' });
    if ((m = t.match(IMPERS)) && !excRule('impersonation', m[0])) hits.push({ cat: 'impersonation', rule: 'impersonation', phrase: m[0].slice(0, 60), conf: 'high', act: 'ladder', sev: 'normal' }); }
  return hits;
}
const ORDER: Cat[] = ['threat', 'scam', 'harassment', 'profanity', 'phone', 'link', 'ad', 'impersonation', 'insult', 'spam'];
const NOTE: Record<Cat, string> = { profanity: 'Sohbette küfür ve hakaret yasaktır.', insult: 'Sohbette küfür ve hakaret yasaktır.', phone: 'Telefon numarası paylaşmak yasaktır.', link: 'Sohbette bağlantı paylaşmak yasaktır.', ad: 'Sohbette reklam ve satış ilanı yasaktır.', spam: 'Tekrarlayan veya çok hızlı mesaj göndermek yasaktır.', threat: 'Tehdit içeren mesajlar yasaktır.', scam: 'Dolandırıcılık amaçlı yönlendirmeler yasaktır.', impersonation: 'Yetkili taklidi yapmak yasaktır.', harassment: 'Taciz içeren mesajlar yasaktır.' };
export interface LogRec { id: number; at: number; uid: number; team: string; logo?: string; clan?: string; channel: string; original: string; normalized: string; phrase: string; cat: Cat; rule: string; conf: string; action: string; warn: number; warnMax: number; muteFrom?: number; muteUntil?: number; actor: string; source: string; status: 'active' | 'false_positive' | 'review' | 'cleared'; note?: string; by?: string; fpAt?: number; reason?: string; hits?: number }
interface St { warns: number; muteIdx: number; last: number; total: number }
export interface GateResult { error: 'automod'; notice: string; cat: Cat; warn?: number; warnMax?: number; muteUntil?: number; logId: number; blocked: true }
export class AutoMod {
  constructor(private store: Store, private now: () => number = Date.now, private lookup: (uid: number) => Promise<{ team: string; logo?: string; clan?: string }> = async () => ({ team: '' })) {}
  notify?: (uid: number, text: string, extra?: any) => Promise<void>;
  audit: (e: any) => void = () => undefined;
  private chain: Promise<unknown> = Promise.resolve();
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<AmCfg> { const c = ((await this.store.kvGet('amod:cfg')) as Partial<AmCfg>) || {}; return { ...AM_DEFAULTS, ...c, muteMin: Array.isArray(c.muteMin) && c.muteMin.length ? c.muteMin : AM_DEFAULTS.muteMin }; }
  async setCfg(p: Partial<AmCfg>, by: string, reason: string): Promise<{ ok: true; cfg: AmCfg } | { error: string }> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; const c = { ...(await this.cfg()) }; const B = ['enabled', 'profanity', 'insult', 'phone', 'link', 'ad', 'spam', 'notices', 'autoMute', 'ladderOn', 'violNotice'] as const; for (const k of B) if (typeof (p as any)[k] === 'boolean') (c as any)[k] = (p as any)[k];
    const N = (v: any, lo: number, hi: number) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Math.floor(Number(v)) : undefined);
    const wl = N(p.warnLimit, 1, 10); if (p.warnLimit !== undefined && wl === undefined) return { error: 'bad_warn_limit' }; if (wl) c.warnLimit = wl; const rd = N(p.resetDays, 1, 365); if (p.resetDays !== undefined && rd === undefined) return { error: 'bad_reset' }; if (rd) c.resetDays = rd; const rt = N(p.retainDays, 7, 3650); if (p.retainDays !== undefined && rt === undefined) return { error: 'bad_retain' }; if (rt) c.retainDays = rt;
    const fm = N(p.floodMax, 2, 50); if (fm) c.floodMax = fm; const fs = N(p.floodSec, 2, 120); if (fs) c.floodSec = fs;
    if (p.muteMin) { if (!Array.isArray(p.muteMin) || !p.muteMin.length || p.muteMin.length > 10 || p.muteMin.some((x) => !(Number(x) >= 1 && Number(x) <= 525600))) return { error: 'bad_ladder' }; c.muteMin = p.muteMin.map((x) => Math.floor(Number(x))); }
    await this.store.kvPut('amod:cfg', c); this.audit({ admin: by, action: 'automod.cfg', reason }); return { ok: true, cfg: c };
  }
  async words(): Promise<Word[]> { const w = (await this.store.kvGet('amod:words')) as Word[] | undefined; return w || DEFAULT_WORDS; }
  async setWords(list: Word[], by: string, reason: string): Promise<{ ok: true; n: number } | { error: string }> { if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; if (!Array.isArray(list) || list.length > 3000) return { error: 'bad_list' }; const seen = new Set<string>(); const out: Word[] = []; for (const x of list) { const w = String(x?.w || '').trim().toLowerCase().slice(0, 40); if (w.length < 2 || seen.has(w)) continue; seen.add(w); const act: Act = (['block', 'warn', 'review', 'ladder'] as Act[]).includes(x.act) ? x.act : 'ladder'; const cat = (['profanity', 'insult', 'harassment', 'threat'] as const).includes(x.cat as any) ? x.cat : 'profanity'; out.push({ w, cat, act, ambiguous: !!x.ambiguous, raw: !!x.raw, custom: x.custom !== false && !DEFAULT_WORDS.some((d) => d.w === w) }); } await this.store.kvPut('amod:words', out); this.audit({ admin: by, action: 'automod.words', reason, n: out.length }); return { ok: true, n: out.length }; }
  async excs(): Promise<Exc[]> { return ((await this.store.kvGet('amod:exc')) as Exc[]) || []; }
  async addExc(e: { kind: Exc['kind']; value: string; rule?: string }, by: string, reason: string): Promise<{ ok: true; id: string } | { error: string }> { if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; if (!['word', 'phrase', 'rule'].includes(e.kind)) return { error: 'bad_kind' }; const v = String(e.value || '').trim().slice(0, 60); if (e.kind !== 'rule' && v.length < 2) return { error: 'bad_value' }; if (e.kind === 'rule' && (!e.rule || !v)) return { error: 'rule_needs_scope' }; /* genel istisna yok: kural istisnası mutlaka belirli bir ifadeye bağlı */ const id = `E${this.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`; await this.store.kvUpdate<Exc[]>('amod:exc', (c) => [...(c || []), { id, kind: e.kind, value: v, rule: e.rule, by, at: this.now() }]); this.audit({ admin: by, action: 'automod.exc', reason, value: v }); return { ok: true, id }; }
  async delExc(id: string, by: string, reason: string) { if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; await this.store.kvUpdate<Exc[]>('amod:exc', (c) => (c || []).filter((x) => x.id !== id)); this.audit({ admin: by, action: 'automod.exc.del', reason, id }); return { ok: true as const }; }
  private async state(uid: number, cfg: AmCfg): Promise<St> { const s = ((await this.store.kvGet(`amod:st:${uid}`)) as St | undefined) || { warns: 0, muteIdx: 0, last: 0, total: 0 }; if (s.last && this.now() - s.last > cfg.resetDays * 86_400_000) return { warns: 0, muteIdx: 0, last: 0, total: s.total }; return s; }
  async stateOf(uid: number) { return this.state(uid, await this.cfg()); }
  async muteOf(uid: number): Promise<{ until: number; reason: string; from: number; remainingMs: number; logId?: number } | null> { const m = (await this.store.kvGet(`amod:mute:${uid}`)) as any; const sm = Number((await this.store.kvGet(`soc:mute:${uid}`)) || 0); const until = Math.max(sm, m?.until || 0); if (until <= this.now()) return null; return { until, reason: m?.reason || 'Sohbet kuralı ihlali', from: m?.from || 0, remainingMs: until - this.now(), logId: m?.logId }; }
  /** Salt tarama (ceza yok): NPC/otomatik mesajlar ve test ekranı için. */
  async scan(text: string) { const [cfg, words, exc] = await Promise.all([this.cfg(), this.words(), this.excs()]); if (!cfg.enabled) return { hits: [] as Hit[], normalized: normalize(text).text }; return { hits: scanText(text, words, exc, cfg), normalized: normalize(text).text }; }
  async test(text: string) { const r = await this.scan(text); return { normalized: r.normalized, hits: r.hits, wouldBlock: r.hits.some((h) => h.act !== 'review' || h.sev === 'severe') }; }
  /** Bir mesajı yayından önce denetler. ok=null → yayınlanabilir. Aynı mesaj için tek ceza. */
  async gate(uid: number, channel: string, body: string): Promise<GateResult | { error: 'muted'; until: number; reason: string } | null> {
    const cfg = await this.cfg(); if (!cfg.enabled || uid <= 0) return null; const mu = await this.muteOf(uid); if (mu) return { error: 'muted', until: mu.until, reason: mu.reason };
    const [words, exc] = [await this.words(), await this.excs()]; let hits = scanText(body, words, exc, cfg);
    if (cfg.spam) { const f = await this.flood(uid, body, cfg); if (f) hits.push({ cat: 'spam', rule: 'spam', phrase: f, conf: 'high', act: 'block', sev: 'normal' }); }
    if (!hits.length) return null; hits = hits.sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat)); const top = hits[0];
    const reviewOnly = hits.every((h) => h.act === 'review' && h.sev !== 'severe'); const severe = hits.some((h) => h.sev === 'severe');
    return this.lock(async () => {
      const who = await this.lookup(uid).catch(() => ({ team: '' } as any)); const team = who.team || `#${uid}`; const rec: LogRec = { id: 0, at: this.now(), uid, team, logo: who.logo, clan: who.clan, channel, original: body.slice(0, 500), normalized: normalize(body).text.slice(0, 500), phrase: top.phrase, cat: top.cat, rule: top.rule, conf: top.conf, action: 'block', warn: 0, warnMax: cfg.warnLimit, actor: 'SİSTEM MODERATÖRÜ', source: 'Otomatik Moderasyon', status: 'active', hits: hits.length };
      if (reviewOnly) { rec.action = 'review'; rec.status = 'review'; rec.id = await this.nextId(); await this.store.kvPut(`amod:log:${rec.id}`, rec); return null; } // kesin olmayan tespit: ceza yok, kuyruğa
      const st = await this.state(uid, cfg); let notice = ''; const actTop = hits.find((h) => h.act !== 'review') || top;
      if (severe) { rec.action = 'block+review'; rec.status = 'review'; notice = `@${team} ${NOTE[top.cat]} Mesajınız kaldırıldı ve yönetici incelemesine gönderildi.`; }
      else if (actTop.act === 'block' || !cfg.ladderOn) { rec.action = 'block'; notice = `@${team} ${NOTE[top.cat]} Mesajınız kaldırıldı.`; }
      else if (actTop.act === 'warn' || st.warns < cfg.warnLimit - 1) { st.warns = Math.min(st.warns + 1, cfg.warnLimit); rec.action = 'warn'; rec.warn = st.warns; notice = `@${team} ${NOTE[top.cat]} Mesajınız kaldırıldı. Uyarı: ${st.warns}/${cfg.warnLimit}`; }
      else if (cfg.autoMute) { const idx = Math.min(st.muteIdx, cfg.muteMin.length - 1); const mins = cfg.muteMin[idx]; const until = this.now() + mins * 60_000; st.muteIdx++; st.warns = cfg.warnLimit; rec.action = 'mute'; rec.warn = cfg.warnLimit; rec.muteFrom = this.now(); rec.muteUntil = until; if (st.muteIdx >= cfg.muteMin.length) rec.status = 'review'; await this.store.kvPut(`soc:mute:${uid}`, until); const dur = mins % 1440 === 0 ? `${mins / 1440} gün` : mins % 60 === 0 ? `${mins / 60} saat` : `${mins} dakika`; notice = `@${team} Tekrarlanan sohbet kuralı ihlalleri nedeniyle ${dur} boyunca susturuldunuz.`; }
      else { st.warns = Math.min(st.warns + 1, cfg.warnLimit); rec.action = 'warn'; rec.warn = st.warns; notice = `@${team} ${NOTE[top.cat]} Mesajınız kaldırıldı. Uyarı: ${st.warns}/${cfg.warnLimit}`; }
      st.last = this.now(); st.total = (st.total || 0) + 1; await this.store.kvPut(`amod:st:${uid}`, st); rec.id = await this.nextId(); if (rec.muteUntil) await this.store.kvPut(`amod:mute:${uid}`, { until: rec.muteUntil, from: rec.muteFrom, reason: `${NOTE[top.cat]}`, logId: rec.id }); await this.store.kvPut(`amod:log:${rec.id}`, rec); void this.purge(cfg);
      if (!cfg.notices || !cfg.violNotice) notice = notice.split('.')[0] + '.'; return { error: 'automod', notice, cat: top.cat, warn: rec.warn || undefined, warnMax: cfg.warnLimit, muteUntil: rec.muteUntil, logId: rec.id, blocked: true } as GateResult; });
  }
  private async nextId() { return (await this.store.kvUpdate<number>('amod:seq', (c) => (c ?? 0) + 1)) as number; }
  private async flood(uid: number, body: string, cfg: AmCfg): Promise<string | null> { const k = `amod:fl:${uid}`; const t = this.now(); const norm = normalize(body).text; let bad: string | null = null; await this.store.kvUpdate<{ t: number; n: string }[]>(k, (c) => { const l = (c || []).filter((x) => t - x.t < 60_000); const recent = l.filter((x) => t - x.t < cfg.floodSec * 1000); if (recent.length >= cfg.floodMax) bad = 'flood'; else if (norm.length > 3 && l.filter((x) => x.n === norm).length >= 2) bad = 'tekrar'; if (!bad) l.push({ t, n: norm }); return l.slice(-20); }); return bad; }
  private async purge(cfg: AmCfg) { const last = Number((await this.store.kvGet('amod:purged')) || 0); if (this.now() - last < 3_600_000) return; await this.store.kvPut('amod:purged', this.now()); const cut = this.now() - cfg.retainDays * 86_400_000; for (const x of await this.store.kvList('amod:log:')) { const r = x.value as LogRec; if (r && r.at < cut && r.status !== 'review') await this.store.kvDel(x.key); } }
  async logs(): Promise<LogRec[]> { return (await this.store.kvList('amod:log:')).map((x) => x.value as LogRec).filter(Boolean).sort((a, b) => b.id - a.id); }
  async stats() { const l = await this.logs(); const d0 = new Date(this.now()); d0.setHours(0, 0, 0, 0); const today = l.filter((x) => x.at >= d0.getTime()); let mutes = 0; for (const x of l) if (x.muteUntil && x.muteUntil > this.now() && x.status === 'active') mutes++; const ap = await this.appeals();
    return { today: today.length, warns: today.filter((x) => x.action === 'warn').length, deleted: today.filter((x) => x.action !== 'review').length, activeMutes: mutes, profanity: today.filter((x) => x.cat === 'profanity' || x.cat === 'insult').length, phone: today.filter((x) => x.cat === 'phone').length, link: today.filter((x) => x.cat === 'link').length, review: l.filter((x) => x.status === 'review').length, falsePositive: l.filter((x) => x.status === 'false_positive').length, appeals: ap.filter((a) => a.status === 'open').length }; }
  /** Yanlış tespit: uyarı/ceza geri alınır, seviye yeniden hesaplanır, geçmiş silinmez. */
  async falsePositive(id: number, by: string, note: string, exc?: { kind: Exc['kind']; value: string; rule?: string }) {
    if (!note || note.trim().length < 3) return { error: 'reason_required' } as const; return this.lock(async () => { const r = (await this.store.kvGet(`amod:log:${id}`)) as LogRec | undefined; if (!r) return { error: 'not_found' } as const; if (r.status === 'false_positive') return { error: 'already' } as const; const cfg = await this.cfg();
      const logs = (await this.logs()).filter((x) => x.uid === r.uid && x.id !== r.id && x.status === 'active' && x.action !== 'review' && x.at > this.now() - cfg.resetDays * 86_400_000).sort((a, b) => a.id - b.id);
      const st: St = { warns: 0, muteIdx: 0, last: logs.length ? logs[logs.length - 1].at : 0, total: logs.length }; for (const x of logs) { if (x.action === 'mute') { st.muteIdx++; st.warns = cfg.warnLimit; } else if (x.action === 'warn') st.warns = Math.min(st.warns + 1, cfg.warnLimit); }
      await this.store.kvPut(`amod:st:${r.uid}`, st); if (r.muteUntil) { const cur = Number((await this.store.kvGet(`soc:mute:${r.uid}`)) || 0); if (cur === r.muteUntil) await this.store.kvDel(`soc:mute:${r.uid}`); await this.store.kvDel(`amod:mute:${r.uid}`); }
      r.status = 'false_positive'; r.note = note.slice(0, 300); r.by = by; r.fpAt = this.now(); await this.store.kvPut(`amod:log:${id}`, r); let excId: string | undefined; if (exc) { const e: any = await this.addExc(exc, by, note); if (e.error) return e as { error: string }; excId = e.id; }
      this.audit({ admin: by, action: 'automod.false_positive', id, uid: r.uid, reason: note }); await this.notify?.(r.uid, 'Önceki sohbet moderasyonu işleminiz yanlış tespit olarak düzeltildi. Uyarı/ceza geri alındı.', { logId: id }); return { ok: true as const, excId }; });
  }
  /** Yönetici ceza işlemleri; her işlem gerekçeli ve denetim kayıtlı. */
  async adminAct(uid: number, a: { action: 'clear_mute' | 'extend' | 'reduce' | 'mute' | 'set_warns' | 'reset_level' | 'notify'; minutes?: number; warns?: number; text?: string }, by: string, reason: string) {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' } as const; const cfg = await this.cfg(); const st = await this.state(uid, cfg); const cur = Number((await this.store.kvGet(`soc:mute:${uid}`)) || 0); const t = this.now(); const mins = Math.floor(Number(a.minutes || 0)); const okm = mins >= 1 && mins <= 525600;
    switch (a.action) {
      case 'clear_mute': await this.store.kvDel(`soc:mute:${uid}`); await this.store.kvDel(`amod:mute:${uid}`); await this.notify?.(uid, 'Sohbet cezanız yönetim tarafından kaldırıldı.'); break;
      case 'extend': if (!okm) return { error: 'bad_minutes' } as const; await this.store.kvPut(`soc:mute:${uid}`, Math.max(cur, t) + mins * 60_000); break;
      case 'reduce': if (!okm) return { error: 'bad_minutes' } as const; if (cur <= t) return { error: 'not_muted' } as const; { const n = cur - mins * 60_000; if (n <= t) await this.store.kvDel(`soc:mute:${uid}`); else await this.store.kvPut(`soc:mute:${uid}`, n); } break;
      case 'mute': if (!okm) return { error: 'bad_minutes' } as const; await this.store.kvPut(`soc:mute:${uid}`, t + mins * 60_000); await this.store.kvPut(`amod:mute:${uid}`, { until: t + mins * 60_000, from: t, reason: reason.slice(0, 120) }); await this.notify?.(uid, `Sohbetten ${mins} dakika susturuldunuz: ${reason.slice(0, 120)}`); break;
      case 'set_warns': { const w = Math.floor(Number(a.warns)); if (!(w >= 0 && w <= cfg.warnLimit)) return { error: 'bad_warns' } as const; st.warns = w; await this.store.kvPut(`amod:st:${uid}`, st); break; }
      case 'reset_level': await this.store.kvPut(`amod:st:${uid}`, { warns: 0, muteIdx: 0, last: 0, total: st.total }); break;
      case 'notify': if (!a.text || a.text.trim().length < 3) return { error: 'bad_text' } as const; await this.notify?.(uid, String(a.text).slice(0, 300)); break;
      default: return { error: 'bad_action' } as const;
    } this.audit({ admin: by, action: `automod.user.${a.action}`, uid, reason, minutes: a.minutes, warns: a.warns }); return { ok: true as const, state: await this.state(uid, cfg), mute: await this.muteOf(uid) };
  }
  async userHistory(uid: number) { return { state: await this.state(uid, await this.cfg()), mute: await this.muteOf(uid), logs: (await this.logs()).filter((x) => x.uid === uid) }; }
  async appeal(uid: number, logId: number | undefined, text: string) { const t = String(text || '').trim(); if (t.length < 5 || t.length > 500) return { error: 'bad_text' } as const; const mine = (await this.appeals()).filter((a) => a.uid === uid && a.status === 'open'); if (mine.length >= 3) return { error: 'too_many' } as const; const id = (await this.store.kvUpdate<number>('amod:aseq', (c) => (c ?? 0) + 1)) as number; await this.store.kvPut(`amod:appeal:${id}`, { id, uid, logId, text: t, at: this.now(), status: 'open' }); return { ok: true as const, id }; }
  async appeals(): Promise<{ id: number; uid: number; logId?: number; text: string; at: number; status: string; reply?: string; by?: string }[]> { return (await this.store.kvList('amod:appeal:')).map((x) => x.value as any).sort((a: any, b: any) => b.id - a.id); }
  async replyAppeal(id: number, reply: string, by: string) { if (!reply || reply.trim().length < 3) return { error: 'reason_required' } as const; const a: any = await this.store.kvGet(`amod:appeal:${id}`); if (!a) return { error: 'not_found' } as const; a.status = 'answered'; a.reply = reply.slice(0, 400); a.by = by; a.repliedAt = this.now(); await this.store.kvPut(`amod:appeal:${id}`, a); this.audit({ admin: by, action: 'automod.appeal', id, reason: reply }); await this.notify?.(a.uid, `İtirazınıza yanıt: ${reply.slice(0, 300)}`); return { ok: true as const }; }
}
