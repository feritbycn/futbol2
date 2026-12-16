// Aşama 85: sohbet kapısı. Global/klan/özel mesaj için ortak ayar, seviye, uzunluk ve bekleme sınırı SUNUCUDA uygulanır.
// Bekleme tek anahtardadır (kullanıcı başına): sayfa yenileme, cihaz değiştirme veya kanal değiştirme ile aşılamaz. Başarısız gönderim bekleme başlatmaz.
import type { Store } from './store';
export type Chan = 'global' | 'clan' | 'dm';
export interface ChatCfg { enabled: boolean; readOnly: boolean; channels: Record<Chan, boolean>; minLevel: Record<Chan, number>; maxLen: Record<Chan, number>; cooldownSec: Record<Chan, number>; spam: boolean; filter: boolean; ai: { enabled: boolean; everySec: number; dailyMax: number; actives: number; clanSim?: boolean }; version: number }
export const CHAT_DEFAULTS: ChatCfg = { enabled: true, readOnly: false, channels: { global: true, clan: true, dm: true }, minLevel: { global: 5, clan: 1, dm: 1 }, maxLen: { global: 300, clan: 300, dm: 300 }, cooldownSec: { global: 10, clan: 10, dm: 10 }, spam: true, filter: true, ai: { enabled: true, everySec: 180, dailyMax: 200, actives: 12, clanSim: false }, version: 1 };
const CH: Chan[] = ['global', 'clan', 'dm'];
export class ChatGate {
  audit: (e: any) => void = () => undefined;
  constructor(private store: Store, private now: () => number = Date.now) {}
  async cfg(): Promise<ChatCfg> { const c = ((await this.store.kvGet('chat:cfg')) as Partial<ChatCfg>) || {}; return { ...CHAT_DEFAULTS, ...c, channels: { ...CHAT_DEFAULTS.channels, ...(c.channels || {}) }, minLevel: { ...CHAT_DEFAULTS.minLevel, ...(c.minLevel || {}) }, maxLen: { ...CHAT_DEFAULTS.maxLen, ...(c.maxLen || {}) }, cooldownSec: { ...CHAT_DEFAULTS.cooldownSec, ...(c.cooldownSec || {}) }, ai: { ...CHAT_DEFAULTS.ai, ...(c.ai || {}) } }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: ChatCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: ChatCfg = JSON.parse(JSON.stringify(b)); const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    for (const k of ['enabled', 'readOnly', 'spam', 'filter'] as const) if (p[k] !== undefined) { if (typeof p[k] !== 'boolean') return { ok: false, err: `invalid:${k}` }; n[k] = p[k]; }
    for (const c of CH) { if (p.channels?.[c] !== undefined) { if (typeof p.channels[c] !== 'boolean') return { ok: false, err: 'invalid:channels' }; n.channels[c] = p.channels[c]; }
      if (p.minLevel?.[c] !== undefined) { if (!int(p.minLevel[c], 1, 100)) return { ok: false, err: 'invalid:minLevel' }; n.minLevel[c] = p.minLevel[c]; }
      if (p.maxLen?.[c] !== undefined) { if (!int(p.maxLen[c], 20, 1000)) return { ok: false, err: 'invalid:maxLen' }; n.maxLen[c] = p.maxLen[c]; }
      if (p.cooldownSec?.[c] !== undefined) { if (!int(p.cooldownSec[c], 0, 600)) return { ok: false, err: 'invalid:cooldownSec' }; n.cooldownSec[c] = p.cooldownSec[c]; } }
    if (p.ai) { if (p.ai.clanSim !== undefined) { if (typeof p.ai.clanSim !== 'boolean') return { ok: false, err: 'invalid:ai.clanSim' }; n.ai.clanSim = p.ai.clanSim; } if (p.ai.enabled !== undefined) { if (typeof p.ai.enabled !== 'boolean') return { ok: false, err: 'invalid:ai' }; n.ai.enabled = p.ai.enabled; } if (p.ai.everySec !== undefined) { if (!int(p.ai.everySec, 30, 3600)) return { ok: false, err: 'invalid:ai.everySec' }; n.ai.everySec = p.ai.everySec; } if (p.ai.dailyMax !== undefined) { if (!int(p.ai.dailyMax, 0, 5000)) return { ok: false, err: 'invalid:ai.dailyMax' }; n.ai.dailyMax = p.ai.dailyMax; } if (p.ai.actives !== undefined) { if (!int(p.ai.actives, 0, 100)) return { ok: false, err: 'invalid:ai.actives' }; n.ai.actives = p.ai.actives; } }
    n.version = b.version + 1; await this.store.kvPut('chat:cfg', n); this.audit({ method: 'GAME', path: 'chat.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  /** Gönderim izni: kapalı/salt okunur/seviye/uzunluk/bekleme. Bekleme atomik ayrılır (eş zamanlı iki istek geçemez); başarısızlıkta release çağrılmalıdır. */
  async reserve(uid: number, ch: Chan, body: unknown): Promise<{ ok: true; prev: number | null } | { ok: false; error: string; retryMs?: number; minLevel?: number; max?: number }> {
    const c = await this.cfg(); if (!c.enabled) return { ok: false, error: 'chat_off' }; if (!c.channels[ch]) return { ok: false, error: 'channel_off' }; if (c.readOnly) return { ok: false, error: 'read_only' };
    const lvl = Number(await this.store.kvGet(`level:${uid}`)) || 1; if (lvl < c.minLevel[ch]) return { ok: false, error: 'level_too_low', minLevel: c.minLevel[ch] };
    const text = typeof body === 'string' ? body : ''; if (!text.trim()) return { ok: false, error: 'empty' }; if ([...text].length > c.maxLen[ch]) return { ok: false, error: 'too_long', max: c.maxLen[ch] };
    if (await this.store.kvGet(`chat:mute:${uid}`)) { const m: any = await this.store.kvGet(`chat:mute:${uid}`); if (!m.until || m.until > this.now()) return { ok: false, error: 'muted' }; }
    const cd = c.cooldownSec[ch] * 1000; const key = `chat:last:${uid}`; let prev: number | null = null; let wait = 0;
    await this.store.kvUpdate<number>(key, (cur) => { const t = this.now(); if (cur && cd > 0 && t - cur < cd) { wait = cd - (t - cur); return undefined; } prev = cur ?? null; return t; });
    if (wait > 0) return { ok: false, error: 'cooldown', retryMs: wait }; return { ok: true, prev };
  }
  async release(uid: number, prev: number | null) { const key = `chat:last:${uid}`; if (prev == null) await this.store.kvDel(key); else await this.store.kvPut(key, prev); }
  async setMute(uid: number, until: number | null, reason: string, by: string) { if (until === null) await this.store.kvDel(`chat:mute:${uid}`); else await this.store.kvPut(`chat:mute:${uid}`, { until, reason: String(reason).slice(0, 200), by, at: this.now() }); this.audit({ method: 'GAME', path: until === null ? 'chat.unmute' : 'chat.mute', admin: by, target: uid, reason: String(reason).slice(0, 200), status: 200 }); }
  async mutes() { return (await this.store.kvList('chat:mute:')).map((r) => ({ uid: Number(r.key.split(':').pop()), ...(r.value as any) })); }
  /** Okunmamış sayaçları: global (son okunan id'den büyük, kendi mesajı hariç) + klan. */
  async markRead(uid: number, ch: Chan, upTo: number) { await this.store.kvUpdate<any>(`chat:read:${uid}`, (c) => ({ ...(c || {}), [ch]: Math.max(upTo, (c || {})[ch] || 0) })); }
  async readState(uid: number) { return ((await this.store.kvGet(`chat:read:${uid}`)) as Record<string, number> | undefined) || {}; }
}
