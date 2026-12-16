// Aşama 15: oyuncu/yönetim günlüklerini YORUMLAYAN katman. Ham teknik kayıt (yöntem, yol, HTTP durumu) asıl kayıt olarak kalır;
// burada insan okuyabilir "açıklayıcı işlem", "sonuç" ve "ayrıntı" üretilir. Kural: kayıtta olmayan neden/ürün/aktör UYDURULMAZ; yoksa açıkça "kaydedilmemiş" denir.
// HTTP 200 tek başına iş başarısı sayılmaz (sonuç = "İstek alındı"); yalnızca açık iş olayı (ekonomi hareketi vb.) iş sonucu taşır.
import { createHash } from 'node:crypto';
export type Tone = 'ok' | 'bad' | 'warn' | 'info';
export interface Explained { eventId: string; type: string; actor: 'player' | 'admin' | 'legacy_admin' | 'system'; action: string; note: string; outcome: { label: string; tone: Tone }; tech: { method?: string; path?: string; status?: number; ip?: string }; reason?: string; before?: unknown; after?: unknown; correlationId?: string | null; transactionId?: string | null; source?: string; currency?: string; actorRole?: string; istDate?: string; searchText: string }
export const LEGACY_NOTE = 'Eski yönetim oturumu — işlem ayrıntısı/aktör kaydedilmemiş';
const NOREC = 'Gerçek neden/iş sonucu bu kayıtta yok';
type Rule = [RegExp, string, string, string?]; // [yöntem+yol, tür, açıklayıcı işlem, alt açıklama]
/** Oyuncu API kuralları (sıralı; ilk eşleşen kazanır). Eşleşmeyen yol "Bilinmeyen istek" olarak işaretlenir ve kapsam raporunda listelenir. */
export const API_RULES: Rule[] = [
  [/^POST \/api\/register/, 'auth.register', 'Hesap oluşturuldu'], [/^POST \/api\/login/, 'auth.login', 'Giriş isteği'], [/^POST \/api\/refresh/, 'auth.refresh', 'Oturum yenilendi'], [/^POST \/api\/logout-all/, 'auth.logout_all', 'Tüm oturumlar kapatıldı'],
  [/^POST \/api\/recover/, 'auth.recover', 'Hesap kurtarma isteği'], [/^POST \/api\/password/, 'auth.password', 'Parola değiştirme isteği'], [/^(GET|POST) \/api\/oauth\//, 'auth.oauth', 'Google/Facebook giriş isteği'],
  [/^GET \/api\/me\/test-access/, 'test.status', 'Test yetkisi sorgulandı'], [/^POST \/api\/me\/test-access\/use/, 'test.skip', 'Sonraki maça geçme (test) isteği', 'Yalnız yetkili test hesaplarında çalışır'],
  [/^POST \/api\/me\/td\/sale/, 'td.sale', 'Teknik direktör satışı bildirildi', 'Net gelir ve fiyat aralığı sunucuda denetlenir'], [/^(GET|POST|PUT|DELETE) \/api\/me\/td/, 'td.me', 'Teknik direktör işlemi'],
  [/^POST \/api\/me\/scout\/ad/, 'scout.ad', 'Gözlemci reklamıyla süre kısaltma isteği', 'Kalan süre sunucuda hesaplanır'], [/^POST \/api\/me\/ops\//, 'sync.ops', 'Oyun olayları eşitlendi'], [/^POST \/api\/club/, 'club.sync', 'Kulüp bilgisi eşitlendi'],
  [/^(GET|POST) \/api\/me\/identities/, 'auth.identities', 'Bağlı hesaplar'], [/^(GET|POST) \/api\/me\/crest/, 'club.crest', 'Takım arması işlemi'], [/^(GET|PUT|POST) \/api\/me$/, 'profile.me', 'Profil bilgisi'], [/^GET \/api\/me\//, 'profile.me', 'Profil bilgisi okundu'],
  [/^(GET|POST) \/api\/profile\//, 'profile.edit', 'Profil/takım adı işlemi'], [/^POST \/api\/skorx\/predict/, 'skorx.predict', 'SkorX tahmini gönderildi'], [/^POST \/api\/skorx\/(buy|equip)/, 'skorx.shop', 'SkorX ürün işlemi'], [/^GET \/api\/skorx\//, 'skorx.read', 'SkorX verisi okundu'],
  [/^(GET|POST) \/api\/gm\//, 'market.global', 'Global pazar işlemi'], [/^(GET|POST|PUT|DELETE) \/api\/td\/(offer|swap|loan|auction|pre|withdraw)/, 'transfer.deal', 'Transfer/takas teklifi işlemi'], [/^(GET) \/api\/td\//, 'transfer.read', 'Transfer verisi okundu'],
  [/^(GET|POST|PUT|DELETE) \/api\/vd\//, 'vd', 'Sözlü ön anlaşma / takip listesi işlemi'],
  [/^(GET|POST|PUT|DELETE) \/api\/ct\//, 'clan.transfer', 'Klan transfer işlemi'], [/^(GET|POST|PUT|DELETE|PATCH) \/api\/clan/, 'clan', 'Klan işlemi'], [/^(GET|POST|PUT|DELETE) \/api\/(social|friends?|msg|chat)/, 'social', 'Arkadaş/sohbet işlemi'],
  [/^POST \/api\/purchases\/redeem/, 'store.redeem', 'Hediye/ödül kodu kullanma isteği'], [/^(GET|POST) \/api\/purchases\//, 'store', 'Satın alma/bakiye isteği', 'Gerçek ödeme bu sürümde bağlı değil'], [/^(GET|POST) \/api\/(promo|gift)/, 'store.promo', 'Promosyon isteği'],
  [/^(GET|POST) \/api\/eco2\//, 'eco2', 'Ekonomi geçişi'], [/^(GET|POST) \/api\/complaints\//, 'complaint', 'Şikayet takibi'], [/^(GET|POST) \/api\/sponsors\//, 'sponsor', 'Gerçek sponsor gösterimi'], [/^(GET|POST) \/api\/np\//, 'np', 'Yeni menajer koruması'], [/^(GET|POST) \/api\/events\//, 'events', 'Günlük kariyer olayı'], [/^(GET|POST) \/api\/academy\//, 'academy', 'Akademi ayarı'], [/^(GET|POST) \/api\/starter\//, 'starter', 'Yeni menajer takvimi/hediye'], [/^(GET|POST) \/api\/rental\//, 'rental', 'Maç kiralama işlemi'], [/^(GET|POST) \/api\/support\//, 'support', 'Destek isteği'], [/^(GET|POST|PUT) \/api\/(notif|push)/, 'notif', 'Bildirim ayarı/kaydı'], [/^(GET|POST) \/api\/rank/, 'rank', 'Sıralama verisi okundu'], [/^(GET|POST) \/api\/(lf|live-score)/, 'live', 'Canlı skor verisi'],
  [/^GET \/api\/(eco|train|var|stadium|season|time|transfer|real-teams|rankfx|invite|career)/, 'config.read', 'Oyun ayarı okundu'], [/^POST \/api\/career\//, 'career', 'Kariyer işlemi'], [/^POST \/api\/disc\//, 'ad', 'Reklam/ödül işlemi', 'Ödül yalnız doğrulanmış reklamdan sonra verilir'],
  [/^DELETE \/api\/account/, 'auth.delete', 'Hesap silme isteği'], [/^(GET|PUT) \/api\/assistant\//, 'assistant', 'Asistan kuralı işlemi'], [/^PUT \/api\/lf\//, 'live', 'Canlı skor tercihi'], [/^POST \/api\/fdk\//, 'export', 'Belge/PDF oluşturma isteği'],
  [/^(GET|POST) \/api\/clock/, 'time', 'Oyun saati eşitleme'], [/^(GET|POST) \/api\/community/, 'community', 'Topluluk işlemi'], [/^GET \/api\/players\//, 'profile.card', 'Oyuncu kartı görüntülendi'], [/^POST \/api\/chat\/report/, 'chat.report', 'Sohbet mesajı raporlandı', 'Mesaj kanıtı sunucudan alınır'], [/^(GET|POST|DELETE) \/api\/feedback/, 'feedback', 'Hata/öneri işlemi', 'Ödül yalnız yetkili onayıyla ve sunucuda verilir'], [/^GET \/api\/(flags|club-config)/, 'config.read', 'Oyun ayarı okundu'], [/^(GET|POST) \/api\/ads\//, 'ad', 'Reklam ödülü doğrulama/talep', 'Ödül yalnız doğrulanmış reklamdan sonra verilir'],
];
export function explainApi(method: string, path: string): { type: string; action: string; note: string; known: boolean } {
  const p = (path || '').split('?')[0]; const key = `${method.toUpperCase()} ${p}`; for (const [re, type, action, note] of API_RULES) if (re.test(key)) return { type, action, note: note || NOREC, known: true };
  return { type: 'api.unknown', action: 'Bilinmeyen istek', note: `${method.toUpperCase()} ${p} — açıklama eşlemesi yok`, known: false };
}
/** HTTP durumunu İŞ SONUCU olarak yorumlamaz: 2xx = "İstek alındı"; 4xx/5xx kısa Türkçe karşılığıyla. */
export function outcomeOf(status?: number): { label: string; tone: Tone } {
  const s = Number(status); if (!Number.isFinite(s) || s <= 0) return { label: 'Bilinmiyor', tone: 'info' }; if (s >= 200 && s < 300) return { label: `HTTP ${s}`, tone: 'info' }; if (s === 401) return { label: 'Yetkisiz (401)', tone: 'bad' }; if (s === 403) return { label: 'Reddedildi (403)', tone: 'bad' };
  if (s === 409) return { label: 'Reddedildi (409)', tone: 'bad' }; if (s === 429) return { label: 'Hız sınırı (429)', tone: 'warn' }; if (s >= 400 && s < 500) return { label: `Reddedildi (${s})`, tone: 'bad' }; if (s >= 500) return { label: `Sunucu hatası (${s})`, tone: 'bad' }; return { label: `HTTP ${s}`, tone: 'info' };
}
const rejNote = (s?: number) => (s === 409 ? 'Çakışma (409); gerçek neden kaydedilmemiş' : s === 403 || s === 401 ? `Yetki/oturum nedeniyle reddedildi (${s})` : s === 429 ? 'Kısa sürede çok istek (429)' : s && s >= 400 && s < 500 ? `İstek reddedildi (${s}); gerçek neden kaydedilmemiş` : s && s >= 500 ? `Sunucu hatası (${s})` : '');
const id = (...p: unknown[]) => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12);
const nf = (n: number) => Math.abs(Math.round(n)).toLocaleString('tr-TR');
/** Ekonomi hareketi: kaynak yoksa açıkça "nedeni eski kayıtta yok". Eski (geçiş öncesi) para TL, sonrası $ etiketiyle. */
export function explainEco(e: { k: 'money' | 'diamond' | 'gold' | 'level'; d: number; from: number; to: number; src?: string; at: number }, sinceUsd: number): Pick<Explained, 'type' | 'action' | 'note' | 'outcome'> & { detail: string } {
  const up = e.d > 0; const det = `${nf(e.from)} → ${nf(e.to)}`; const why = e.src ? `Kaynak: ${e.src}` : up ? 'Gelir nedeni eski kayıtta yok' : 'Harcama nedeni eski kayıtta yok'; const out = { label: 'Hareket', tone: (up ? 'ok' : 'bad') as Tone };
  if (e.k === 'money') { const cur = e.at >= sinceUsd ? '$' : 'TL'; return { type: up ? 'eco.money_in' : 'eco.money_out', action: `Kulüp bakiyesine ${cur === '$' ? '$' : ''}${nf(e.d)}${cur === 'TL' ? ' TL' : ''} ${up ? 'eklendi' : 'düşüldü'}`.replace('bakiyesine', up ? 'bakiyesine' : 'bakiyesinden'), note: why, outcome: out, detail: det }; }
  if (e.k === 'diamond') return { type: up ? 'eco.diamond_in' : 'eco.diamond_out', action: `${nf(e.d)} elmas ${up ? 'eklendi' : 'harcandı'}`, note: e.src ? why : up ? 'Kaynak eski kayıtta belirtilmemiş' : 'İlişkili ürün eski kayıtta belirtilmemiş', outcome: out, detail: det };
  if (e.k === 'gold') return { type: up ? 'eco.gold_in' : 'eco.gold_out', action: `${nf(e.d)} altın ${up ? 'eklendi' : 'harcandı'}`, note: e.src ? why : 'İlişkili ürün/ödül eski kayıtta belirtilmemiş', outcome: out, detail: det };
  return { type: 'player.level', action: `Yönetici seviyesi ${nf(e.from)} → ${nf(e.to)}`, note: e.src ? why : 'Seviye değişim nedeni kaydedilmemiş', outcome: { label: 'Hareket', tone: 'info' }, detail: det };
}
export const ADMIN_RULES: Rule[] = [
  [/\/ban\//, 'admin.ban', 'Yönetici yasak işlemi'], [/\/punish\//, 'admin.punish', 'Yönetici ceza işlemi'], [/\/directive\//, 'admin.directive', 'Yönetici oyuncu verisi yönergesi'], [/\/snapshot|\/backup/, 'admin.backup', 'Yedekleme isteği', 'Sonuç için iş olayının kaydı gerekli'],
  [/\/profile\//, 'admin.profile', 'Profil değiştirme isteği', 'Değişen alan eski kayıtta belirtilmemiş'], [/\/earnings\//, 'admin.earnings', 'Kazanç/bakiye düzeltme'], [/\/test-access\//, 'admin.test_access', 'Test yetkisi işlemi'], [/\/eco\//, 'admin.eco', 'Ekonomi ayarı işlemi'], [/\/rank/, 'admin.rank', 'Sıralama ayarı işlemi'],
];
export function explainAdmin(a: { at: number; admin?: string; method: string; path: string; status?: number; legacy?: boolean; reason?: string; before?: unknown; after?: unknown; ip?: string }): Explained {
  const key = `${a.method} ${a.path}`; const r = ADMIN_RULES.find(([re]) => re.test(a.path)); const legacy = !!a.legacy || a.admin === 'legacy' || a.admin === 'adm-token'; const o = outcomeOf(a.status);
  const action = r ? r[2] : 'Yönetim işlem isteği'; const note = legacy ? LEGACY_NOTE : a.reason ? `Gerekçe: ${a.reason}` : r?.[3] || `${a.admin || 'Yönetici'}; gerekçe kaydedilmemiş`;
  return { eventId: id('adm', a.at, key), type: r ? r[1] : 'admin.request', actor: legacy ? 'legacy_admin' : 'admin', action: legacy ? `${action.replace(/ işlemi$/, '')} — ${a.method}` : action, note, outcome: o, tech: { method: a.method, path: a.path, status: a.status, ip: a.ip }, reason: a.reason, before: a.before, after: a.after, correlationId: null, searchText: `${action} ${note} ${a.admin || ''} ${a.path}`.toLowerCase() };
}
export function explainPlayerApi(e: { at: number; m?: string; path?: string; status?: number; ip?: string }, uid: number): Explained {
  const x = explainApi(e.m || 'GET', e.path || ''); const o = outcomeOf(e.status); const note = (e.status && e.status >= 400 ? rejNote(e.status) : '') || x.note;
  return { eventId: id('api', uid, e.at, e.m, e.path), type: x.type, actor: 'player', action: x.action, note, outcome: o, tech: { method: e.m, path: (e.path || '').split('?')[0], status: e.status, ip: e.ip }, correlationId: null, searchText: `${x.action} ${note} ${(e.path || '').split('?')[0]}`.toLowerCase() };
}
/** Kapsam raporu: verilen yol listesinden açıklama eşlemesi OLMAYANLAR (kullanıcıya açıkça gösterilir). */
export function coverage(routes: { method: string; path: string }[]) { const un = routes.filter((r) => !explainApi(r.method, r.path).known); return { total: routes.length, matched: routes.length - un.length, unmatched: un.map((r) => `${r.method} ${r.path}`) }; }
/** CSV güvenliği: formül enjeksiyonu (=,+,-,@, sekme/CR) başına kesme işareti eklenir; tırnaklar kaçışlanır; gizli değerler maskelenir. */
export const mask = (s: unknown): string => String(s ?? '').replace(/(Bearer\s+)[\w.\-]+/gi, '$1***').replace(/((?:password|parola|token|secret|authorization|api[_-]?key)["'\s:=]+)[^\s"',;&]+/gi, '$1***').replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}\b/g, '$1.***');
export const csvCell = (v: unknown): string => { let s = mask(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
export const CSV_HEAD = ['Zaman (ISO)', 'Oyuncu', 'Oyuncu ID', 'Tür', 'Açıklayıcı işlem', 'Açıklama', 'Sonuç', 'Ayrıntı', 'Olay ID', 'İşlem ID', 'Korelasyon ID', 'Kaynak', 'Para birimi', 'Aktör rolü', 'Tarih (İstanbul)'];

const AUTH: Record<string, [string, string, Tone, string]> = { register: ['auth.register', 'Hesap oluşturuldu', 'ok', 'Tamamlandı'], login: ['auth.login', 'Giriş yapıldı', 'ok', 'Tamamlandı'], login_failed: ['auth.login_failed', 'Hatalı giriş denemesi', 'bad', 'Reddedildi'], login_banned: ['auth.login_banned', 'Yasaklı hesap giriş denemesi', 'bad', 'Reddedildi'] };
export function explainAuth(ev: string, at: number, uid: number, ip?: string): Explained {
  const a = AUTH[ev] || ['auth.other', `Hesap olayı: ${ev}`, 'info' as Tone, 'Bilgi']; return { eventId: id('auth', uid, at, ev), type: a[0], actor: 'player', action: a[1], note: ev === 'login_failed' ? 'Parola/kimlik doğrulanamadı' : 'Oyuncu kimlik doğrulama olayı', outcome: { label: a[3], tone: a[2] }, tech: { ip }, correlationId: null, searchText: a[1].toLowerCase() };
}
export function explainSuspect(kind: string, detail: string, at: number, uid: number): Explained {
  return { eventId: id('sus', uid, at, kind), type: 'security.suspect', actor: 'system', action: `Şüpheli hareket: ${kind}`, note: detail || 'Ayrıntı kaydedilmemiş', outcome: { label: 'İnceleme bekliyor', tone: 'warn' }, tech: {}, correlationId: null, searchText: `${kind} ${detail}`.toLowerCase() };
}

// ───────── V4.0.7 · Aşama 15: kimlik / kaynak / para birimi / aktör rolü / İstanbul tarihi zenginleştirmesi ─────────
/** Europe/Istanbul takvim günü (YYYY-MM-DD). Türkiye kalıcı UTC+3 (DST yok). */
export const istDate = (at: number): string => new Date(at + 3 * 3600_000).toISOString().slice(0, 10);
/** "YYYY-MM-DD" (İstanbul) → [başlangıç, bitiş] ms (UTC). Geçersiz → null. */
export function istRange(from?: string, to?: string): { from?: number; to?: number } {
  const ok = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + 'T00:00:00Z'));
  return { from: ok(from) ? Date.parse(from + 'T00:00:00Z') - 3 * 3600_000 : undefined, to: ok(to) ? Date.parse(to + 'T23:59:59.999Z') - 3 * 3600_000 : undefined };
}
const SRC_OF: [RegExp, string][] = [[/gözlemci|scout/i, 'Gözlemci'], [/reklam|ad[_ ]|ads/i, 'Reklam'], [/paket|pack/i, 'Paket'], [/market|pazar|transfer|kiral/i, 'Pazar'], [/klan|clan/i, 'Klan'], [/antrenman|train/i, 'Antrenman'], [/maç|match|ödül|reward/i, 'Maç'], [/satın|purchase|iap|billing/i, 'Mağaza'], [/yönetici|admin/i, 'Yönetici']];
/** Satır için kaynak (kullanıcıya anlamlı), para birimi, aktör rolü, işlem/korelasyon kimliği. correlationId: aynı oyuncu + aynı saniyedeki olaylar (türetilmiş; hizmet katmanı henüz kimlik üretmiyor). */
export function enrichRow(r: { at: number; uid: number; cat: string; title: string; detail?: string; ex?: Explained }): void {
  const ex = r.ex; if (!ex) return; const txt = `${ex.type} ${ex.action} ${ex.note} ${r.title} ${r.detail || ''}`;
  ex.source = ex.source || SRC_OF.find(([re]) => re.test(txt))?.[1] || (ex.actor === 'admin' || ex.actor === 'legacy_admin' ? 'Yönetici' : ex.actor === 'system' ? 'Sistem' : 'Oyuncu');
  ex.currency = ex.currency || (/^eco\.money/.test(ex.type) ? (/TL/.test(ex.action) ? 'TL' : '$') : /^eco\.diamond/.test(ex.type) ? 'Elmas' : /^eco\.gold/.test(ex.type) ? 'Altın' : '');
  ex.actorRole = ex.actorRole || (ex.actor === 'player' ? 'Oyuncu' : ex.actor === 'system' ? 'Sistem' : ex.actor === 'legacy_admin' ? 'Eski yönetici' : 'Yönetici');
  ex.istDate = istDate(r.at); ex.transactionId = ex.transactionId ?? (/^eco\./.test(ex.type) ? ex.eventId : null);
  ex.correlationId = ex.correlationId ?? `c-${r.uid}-${Math.floor(r.at / 1000)}`;
}
/** Ham veri (IP, önce/sonra, teknik ayrıntı) yalnız ham-log iznine sahip yöneticiye; diğerlerine maskelenir. */
export function stripRaw<T extends { ex?: Explained }>(r: T): T { if (!r.ex) return r; const { tech, before, after, ...rest } = r.ex as any; return { ...r, ex: { ...rest, tech: { method: tech?.method, path: tech?.path, status: tech?.status }, rawHidden: true } } as T; }
