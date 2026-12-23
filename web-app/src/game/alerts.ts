// V4.0.3 (20): Tüm oyunda ONAYLI uyarı sistemi. Uyarı niteliğindeki geçici toast'ların yerine tek ortak kuyruk: aynı anda tek pencere, yalnız "Tamam" ile kapanır.
// "Tamam" yalnız görüldü/onaylandı kaydıdır: hiçbir işlemi (para, transfer, antrenman…) tetiklemez. Para/silme/iptal kararları ayrı onay (askConfirm) diyaloglarıyla kalır.
// Maç anlatımı/gol/VAR animasyonları uyarı DEĞİLDİR (MatchToast ayrı kalır). Canlı maçta güvenlik dışı uyarılar sıraya alınır, maç çıkışında gösterilir.
import { create } from 'zustand';

export type Sev = 'security' | 'blocking' | 'time' | 'info';
export type ACat = 'transfer' | 'league' | 'clan' | 'training' | 'contract' | 'security' | 'balance' | 'connection' | 'general';
export interface Alert { id: string; key: string; sev: Sev; cat: ACat; title: string; msg: string; go?: string; params?: any; at: number; until?: number; count: number; serverId?: string; tone: 'gold' | 'red' | 'green' | 'blue'; snoozed?: boolean; /** V4.3.21: bildirimde logo (moderatör kabulü). */ logo?: 'mod' }
const RANK: Record<Sev, number> = { security: 0, blocking: 1, time: 2, info: 3 };
const MAX_PENDING = 50, HIST_MAX = 100;
const now = () => Date.now();

// ---- sınıflandırma: notify(m) metninden toast mı uyarı mı
const MICRO = /kopyaland|copied|panoya|kaydedildi|saved\b|seçildi|selected\b|favori|favorite|güncellendi|updated\b|paylaşıldı|shared/i;
const SECURITY = /güvenlik|security|şüpheli|suspicious|hesab.*(askı|kilit)|account.*(suspend|lock)|doğrulama kodu|verification/i;
const BLOCK = /hata|error|başarısız|failed|yetersiz|insufficient|kapalı|closed|reddedil|rejected|geçersiz|invalid|yetkin yok|yetki|not authorized|unauthorized|izin ver|limit|dolu\b|full\b|bulunamad|not found|çevrimdışı|offline|bağlan|connection|zaman aşım|timeout|expired|süresi doldu|olamaz|cannot|can't|gerekli|required|yapılamaz|engel|blocked|yasak|ban\b|sakat|injur|ceza|suspend|sözleşme.*(bit|doldu)|contract.*(end|expir)|kadro.*(eksik|uygun değil)|lineup/i;
const BUSINESS = /transfer|teklif|offer|satın|satıl|bought|sold|purchase|kirala|loan|takas|swap|klan|clan|başvuru|appl|davet|invite|turnuva|tournament|kupa|cup|antrenman|train|ön anlaşma|pre-agree|ödül|prize/i;
export function classify(msg: string): { mode: 'toast' | 'alert'; sev: Sev; cat: ACat; tone: Alert['tone']; title: [string, string] } {
  const m = String(msg || ''); let cat: ACat = 'general';
  if (/transfer|teklif|offer|pazar|market|kirala|loan|takas|swap|ön anlaşma|pre-agree|satın|satıl|bought|sold/i.test(m)) cat = 'transfer'; else if (/klan|clan/i.test(m)) cat = 'clan'; else if (/antrenman|train|sakat|injur/i.test(m)) cat = 'training'; else if (/kupa|cup|lig\b|league|turnuva|tournament|maç|match/i.test(m)) cat = 'league'; else if (/sözleşme|contract/i.test(m)) cat = 'contract'; else if (/bakiye|balance|yetersiz|insufficient|para\b|funds/i.test(m)) cat = 'balance'; else if (/bağlan|connection|çevrimdışı|offline|senkron|sync/i.test(m)) cat = 'connection';
  const T: Record<ACat, [string, string]> = { transfer: ['Transfer uyarısı', 'Transfer alert'], league: ['Lig / Kupa uyarısı', 'League / Cup alert'], clan: ['Klan uyarısı', 'Clan alert'], training: ['Antrenman uyarısı', 'Training alert'], contract: ['Sözleşme uyarısı', 'Contract alert'], security: ['Güvenlik uyarısı', 'Security alert'], balance: ['Bakiye uyarısı', 'Balance alert'], connection: ['Bağlantı uyarısı', 'Connection alert'], general: ['Uyarı', 'Notice'] };
  if (MICRO.test(m) && !BLOCK.test(m)) return { mode: 'toast', sev: 'info', cat, tone: 'blue', title: T[cat] };
  if (SECURITY.test(m)) return { mode: 'alert', sev: 'security', cat: 'security', tone: 'red', title: T.security };
  if (BLOCK.test(m)) return { mode: 'alert', sev: 'blocking', cat, tone: 'red', title: T[cat] };
  if (BUSINESS.test(m)) return { mode: 'alert', sev: 'info', cat, tone: cat === 'transfer' || cat === 'clan' ? 'gold' : 'green', title: T[cat] };
  return { mode: 'toast', sev: 'info', cat, tone: 'blue', title: T[cat] };
}

// ---- kalıcılık (hesap bazlı)
interface Persist { pending: Alert[]; hist: Alert[]; fired: Record<string, number>; ackq: string[] }
let owner = 'local';
const K = () => `fi.alerts.v1:${owner}`;
const load = (): Persist => { try { const v = JSON.parse(localStorage.getItem(K()) || 'null'); if (v && Array.isArray(v.pending)) return { pending: v.pending.filter((x: Alert) => !String(x?.key).startsWith('n:')) /* eski sürümün onay bekleyen geçici iletileri yeniden açılmasın */, hist: v.hist || [], fired: v.fired || {}, ackq: v.ackq || [] }; } catch { /* */ } return { pending: [], hist: [], fired: {}, ackq: [] }; };
const save = (p: Persist) => { try { localStorage.setItem(K(), JSON.stringify({ ...p, pending: p.pending.slice(0, MAX_PENDING), hist: p.hist.slice(0, HIST_MAX) })); } catch { /* */ } };

interface St extends Persist { owner: string }
export const useAlerts = create<St>(() => ({ owner, ...load() }));
const upd = (fn: (s: Persist) => Persist) => { const s = useAlerts.getState(); const n = fn({ pending: s.pending, hist: s.hist, fired: s.fired, ackq: s.ackq }); save(n); useAlerts.setState({ ...n, owner }); };
/** Hesap değişince (çıkış/giriş) başka hesabın uyarısı görünmesin. */
export function setOwner(o: string) { if (o === owner) return; owner = o; const p = load(); useAlerts.setState({ owner, ...p }); }
export function expire() { const t = now(); const dead = useAlerts.getState().pending.filter((a) => a.until && a.until < t); if (!dead.length) return; upd((s) => ({ ...s, pending: s.pending.filter((a) => !dead.includes(a)), hist: [...dead.map((d) => ({ ...d })), ...s.hist] })); }

/** Uyarı ekle. Aynı anahtar (key) bekliyorsa tek olay olarak gruplanır; daha önce onaylanmış sunucu olayı tekrar gösterilmez. */
export function raise(a: { key: string; sev: Sev; cat: ACat; title: string; msg: string; go?: string; params?: any; ttlMs?: number; serverId?: string; tone?: Alert['tone']; logo?: 'mod' }) {
  const t = now();
  upd((s) => { const ex = s.pending.find((x) => x.key === a.key); if (ex && a.key.startsWith('srv:')) return s; if (ex) { ex.count += 1; ex.msg = a.msg; ex.at = t; return { ...s, pending: [...s.pending] }; }
    if (s.hist.some((h) => h.key === a.key && h.serverId && h.serverId === a.serverId)) return s;
    if ((a.sev === 'info' || a.sev === 'time') && s.hist.some((h) => h.key === a.key)) return s; /* gösterilmiş bilgi bildirimi tekrarlanmaz */
    const n: Alert = { id: `${t.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, key: a.key, sev: a.sev, cat: a.cat, title: a.title, msg: a.msg, go: a.go, params: a.params, at: t, until: a.ttlMs ? t + a.ttlMs : undefined, count: 1, serverId: a.serverId, logo: a.logo, tone: a.tone || (a.sev === 'info' ? 'blue' : a.sev === 'time' ? 'gold' : 'red') };
    return { ...s, pending: [...s.pending, n] }; });
}
/** notify() yönlendirici: kritikse düğmeli üst kart, değilse 4 sn'lik üst bildirim (toastMgr). */
/* V4.3.209: yalnız kullanıcı müdahalesi isteyen güvenlik/kayıt sorunları onay düğmeli kalır; diğer her şey kısa bildirimdir. */
const CRITICAL = /güvenlik (uyarı|ihlal|neden|kodu)|security (alert|breach|code)|şüpheli (giriş|işlem)|suspicious|hesab.*(askı|kilit)|account.*(suspend|lock)|kayıt başarısız|save failed/i;
export function routeNotify(msg: string, lang: 'tr' | 'en' = 'tr'): 'toast' | 'alert' { const c = classify(msg); if (!CRITICAL.test(msg)) return 'toast'; c.sev = 'security'; c.tone = 'red'; raise({ key: `n:${c.cat}:${msg}`, sev: c.sev, cat: c.cat, title: c.title[lang === 'tr' ? 0 : 1], msg, ttlMs: 24 * 3600_000, tone: c.tone }); return 'alert'; }
/** Sıradaki uyarı: güvenlik > engelleyici > zaman > bilgi; eşit önemde en eski. Canlı maçta güvenlik dışı bekletilir. */
export function nextAlert(opts: { live?: boolean } = {}): Alert | undefined { const l = [...useAlerts.getState().pending].filter((a) => !a.snoozed && (!opts.live || a.sev === 'security')).sort((a, b) => RANK[a.sev] - RANK[b.sev] || a.at - b.at); return l[0]; }
/** Kullanıcı müdahalesi gerektiren kritik uyarı (düğmeli). */
export const isCritical = (a: Alert) => a.sev === 'security';
export const nextCritical = (): Alert | undefined => useAlerts.getState().pending.filter((a) => !a.snoozed && isCritical(a)).sort((a, b) => a.at - b.at)[0];
/** Sıradaki kısa bildirim (canlı maçta bekletilir). */
export const nextSoft = (opts: { live?: boolean } = {}): Alert | undefined => (opts.live ? undefined : useAlerts.getState().pending.filter((a) => !isCritical(a)).sort((a, b) => RANK[a.sev] - RANK[b.sev] || a.at - b.at)[0]);
/** Uyarının bildirim rengi/kategorisi: gerçek hata kırmızı, başarı yeşil, kupa/ödül altın, bilgi mavi. */
export function toastCatOf(a: Pick<Alert, 'sev' | 'tone' | 'cat'>): 'error' | 'success' | 'cup' | 'reward' | 'info' { return a.sev === 'blocking' || a.sev === 'security' || a.tone === 'red' ? 'error' : a.tone === 'green' ? 'success' : a.tone === 'gold' ? (a.cat === 'league' ? 'cup' : 'reward') : 'info'; }
export const pendingCount = () => useAlerts.getState().pending.length;
/** Tamam: yalnız onay kaydı. Sunucu kaynaklıysa idempotent ack kuyruğuna yazılır (çevrimdışıysa sonra gönderilir). */
export function ack(id: string) { upd((s) => { const a = s.pending.find((x) => x.id === id); if (!a) return s; return { ...s, pending: s.pending.filter((x) => x !== a), hist: [{ ...a }, ...s.hist], ackq: a.serverId ? [...s.ackq, a.serverId] : s.ackq }; }); }
export function snooze(id: string) { upd((s) => ({ ...s, pending: s.pending.map((a) => (a.id === id ? { ...a, snoozed: true } : a)) })); } // "Detayları Gör": onaylanmış SAYILMAZ, yalnız bu oturumda tekrar açılmaz
export function wake() { upd((s) => ({ ...s, pending: s.pending.map((a) => ({ ...a, snoozed: false })) })); }
export function summary(): { n: number; top: Alert | undefined } { const p = useAlerts.getState().pending; return { n: p.length, top: nextAlert() }; }

// ---- sunucu eşitleme: onay bekleyen gelen kutusu öğeleri → uyarı; bekleyen ack'ler idempotent gönderilir
export async function syncServer(api: (m: string, p: string, b?: any) => Promise<{ ok: boolean; data: any }>, lang: 'tr' | 'en' = 'tr', onInbox?: (l: any[]) => void) {
  const q = useAlerts.getState().ackq; if (q.length) { const r = await api('POST', '/api/push/inbox/ack', { ids: q.map((x) => x.replace(/^srv:/, '')).slice(0, 100) }).catch(() => ({ ok: false } as any)); if (r.ok) upd((s) => ({ ...s, ackq: s.ackq.filter((x) => !q.includes(x)) })); }
  const r = await api('GET', '/api/push/inbox').catch(() => ({ ok: false, data: [] } as any)); if (!r.ok) return; const t = now(); onInbox?.(r.data as any[]);
  const list = (r.data as any[]).filter((x) => x.requiresAck && !x.ackAt); const newest: Record<string, number> = {}; for (const x of list) if (x.tpl === 'roleChange') newest[x.tpl] = Math.max(newest[x.tpl] || 0, x.at);
  const stale = list.filter((x) => x.tpl === 'roleChange' && x.at < newest[x.tpl]).map((x) => x.id); if (stale.length) upd((s) => ({ ...s, ackq: [...new Set([...s.ackq, ...stale])] })); // V4.3.15: eski görev bildirimleri yığılmaz; yalnız en güncel gösterilir, kalanlar sessizce onaylanır
  for (const it of r.data as any[]) { if (!it.requiresAck || it.ackAt || stale.includes(it.id)) continue; const maxAge = it.tpl === 'transferWin' ? 6 * 3600_000 : 24 * 3600_000; if (t - it.at > maxAge) continue; // kapanmış döneme "2 gün kaldı" gösterme: bayat olay yalnız geçmişte
    if (useAlerts.getState().ackq.includes(it.id)) continue;
    raise({ key: `srv:${it.id}`, serverId: it.id, sev: it.tpl === 'transferWin' ? 'time' : 'info', cat: it.cat === 'transfer' ? 'transfer' : 'general', title: it.title, msg: it.body, go: it.go || undefined, ttlMs: maxAge - (t - it.at), tone: it.tpl === 'transferWin' || it.tpl === 'modAccepted' ? 'gold' : 'blue', logo: it.tpl === 'modAccepted' ? 'mod' : undefined }); }
  void lang;
}

// ---- kariyer pazarı eşikleri (oyun içi gün). Cihaz/gerçek takvim kullanılmaz; yalnız gerçekten geçilen eşikler.
export interface CareerWinLite { periodId: string; kind: string; open: boolean; daysLeft: number; label: string; toDate?: string }
export function careerAlerts(w: CareerWinLite, prev?: { periodId: string; open: boolean }): { key: string; msg: [string, string]; sev: Sev }[] {
  const out: { key: string; msg: [string, string]; sev: Sev }[] = []; const fired = useAlerts.getState().fired; const mark = (k: string) => { upd((s) => ({ ...s, fired: { ...s.fired, [k]: now() } })); };
  const kind = w.kind === 'winter' ? ['Kış', 'Winter'] : ['Yaz', 'Summer'];
  if (w.open) { const left = w.daysLeft + 1; const key = (x: string) => `career:${w.periodId}:${x}`; const crossed = [5, 3, 2, 1].filter((x) => left <= x && !fired[key(`d${x}`)]); const isNew = !fired[key('open')];
    for (const x of crossed) mark(key(`d${x}`)); if (isNew) mark(key('open'));
    if (isNew) out.push({ key: key('open'), sev: 'time', msg: [`${kind[0]} transfer dönemi açıldı.${left <= 5 ? ` Kapanmasına ${left} oyun içi gün kaldı.` : ''}`, `The ${kind[1]} transfer window is open.${left <= 5 ? ` ${left} in-game day(s) left.` : ''}`] }); // açılışla aynı anda geçilen eşik tek birleşik bildirim
    else if (crossed.length) out.push({ key: key(`d${Math.min(...crossed)}`), sev: 'time', msg: [`${kind[0]} transfer döneminin kapanmasına ${left} oyun içi gün kaldı.`, `The ${kind[1]} transfer window closes in ${left} in-game day(s).`] }); // atlanan eski eşikler yalnız kayda geçer, en güncel gösterilir
  } else if (prev && prev.open && prev.periodId && !fired[`career:${prev.periodId}:closed`]) { mark(`career:${prev.periodId}:closed`); const kk = prev.periodId.includes('winter') ? ['Kış', 'Winter'] : ['Yaz', 'Summer']; out.push({ key: `career:${prev.periodId}:closed`, sev: 'time', msg: [`${kk[0]} transfer dönemi kapandı.`, `The ${kk[1]} transfer window has closed.`] }); }
  return out;
}
export const _reset = () => { owner = 'local'; try { localStorage.removeItem(K()); } catch { /* */ } useAlerts.setState({ owner, pending: [], hist: [], fired: {}, ackq: [] }); };
