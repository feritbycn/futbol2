import type { Store } from './store';
import { HOSTS } from './community';
/** 47: Sohbet içerik güvenliği. Gerçek para satış teklifi, harici dolandırıcılık bağlantısı, aşırı uzunluk reddedilir. Render istemcide düz metin (HTML yok). */
export const MSG_MAX = 300;
let BANNED: string[] = []; export const setBannedWords = (l: string[]) => { BANNED = l.map((x) => x.toLowerCase()); };
const fold = (t: string) => t.toLowerCase().replace(/[ıİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '');
const MONEY = /(satılık|satilik|satıyorum|satiyorum|alırım|alirim)[^.]{0,30}(hesap|kart|oyuncu|altın|altin|elmas|coin)|\b(iban|papara|ininal|paypal|western ?union|btc|usdt|bitcoin|havale|eft)\b|gerçek para|gercek para|real money|\bwts\b|\bwtb\b|ücret karşılığı|ucret karsiligi/i;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(?:com|net|org|io|me|xyz|top|click|link|ru|tk|ly|gl|cc|info)\b[^\s]*/gi;
const okHost = (h: string) => Object.values(HOSTS).some((l) => l.includes(h.toLowerCase()));
export function screen(raw: unknown): { ok: true; text: string } | { ok: false; error: 'empty' | 'too_long' | 'money_offer' | 'external_link' | 'banned_word' } {
  const text = String(raw ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim(); if (!text) return { ok: false, error: 'empty' }; if (text.length > MSG_MAX) return { ok: false, error: 'too_long' };
  if (MONEY.test(text)) return { ok: false, error: 'money_offer' };
  if (BANNED.length) { const f = fold(text); if (BANNED.some((w) => f.includes(fold(w)))) return { ok: false, error: 'banned_word' }; } // boşluk/noktalama/aksan gizlemesine karşı katlanmış karşılaştırma
  for (const m of text.match(URL_RE) || []) { let h = ''; try { h = new URL(/^https?:/i.test(m) ? m : `https://${m}`).hostname; } catch { return { ok: false, error: 'external_link' }; } if (!/^https:/i.test(m) && /^http:/i.test(m)) return { ok: false, error: 'external_link' }; if (!okHost(h)) return { ok: false, error: 'external_link' }; }
  return { ok: true, text };
}
/** Global kanal: sıralı benzersiz ID, yeniden bağlanınca ?after=id ile eksikler, kullanıcı başına hız sınırı, engellenenler filtrelenir. Özel mesajlar buraya ASLA düşmez. */
export class GlobalChat {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  post(uid: number, name: string, body: unknown, emit?: (m: any) => void) {
    const sc = screen(body); if (!sc.ok) return Promise.resolve({ error: sc.error } as { error: string });
    return this.lock(async () => { const rk = `gchat:last:${uid}`; const last = (await this.store.kvGet(rk)) as number | undefined; if (last && this.now() - last < 1500) return { error: 'rate_limit' } as { error: string };
      const seq = (await this.store.kvUpdate<number>('gchat:seq', (cur) => (cur ?? 0) + 1)) as number; const m = { id: seq, ts: this.now(), uid, name: String(name).slice(0, 24), body: sc.text }; await this.store.kvPut(`gchat:m:${String(seq).padStart(10, '0')}`, m); /* Aşama 89: değiştirilemez kanıt arşivi (mesaj sonradan silinse/düzenlense de raporlar için korunur) */ await this.store.kvPut(`chatarc:g${seq}`, { mid: `g${seq}`, channel: 'global', uid, name: m.name, body: m.body, ts: m.ts }); await this.store.kvPut(rk, this.now()); emit?.(m); return { ok: true as const, id: seq }; });
  }
  async list(uid: number, after = 0, limit = 60) { const blocked = ((await this.store.kvGet(`blocks:${uid}`)) as number[] | undefined) || []; const all = (await this.store.kvList('gchat:m:')).map((x: any) => x.value as any).filter((m) => m.id > after && !blocked.includes(m.uid) && !m.hidden).sort((a, b) => a.id - b.id); return all.slice(-limit); }
}
