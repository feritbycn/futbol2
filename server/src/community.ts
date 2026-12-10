import type { Store } from './store';

/** 42: Topluluk kanalları + tek seferlik tanışma hediyesi. URL'ler yalnız admin panelinden, HTTPS ve platform allowlist'i; boş kanal gizli. Hediye: hesap başına bir kez, sosyal takip/giriş/beğeni şartı YOK. */
export const PLATFORMS = ['instagram', 'x', 'telegram', 'discord', 'youtube'] as const; export type Platform = typeof PLATFORMS[number];
export const HOSTS: Record<Platform, string[]> = { instagram: ['instagram.com', 'www.instagram.com'], x: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'], telegram: ['t.me', 'telegram.me'], discord: ['discord.gg', 'discord.com', 'www.discord.com'], youtube: ['youtube.com', 'www.youtube.com', 'youtu.be'] };
export interface CommCfg { channels: Partial<Record<Platform, string>>; gift: { kind: 'bronze_pack' | 'gold'; amount: number }; giftOn: boolean }
export const DEFAULT_COMM: CommCfg = { channels: {}, gift: { kind: 'bronze_pack', amount: 1 }, giftOn: true };
/** HTTPS + allowlist + kimlik bilgisi/parola/port yok. */
export function safeUrl(p: Platform, raw: string): string | null { try { const u = new URL(String(raw).trim()); if (u.protocol !== 'https:' || u.username || u.password || u.port) return null; if (!HOSTS[p].includes(u.hostname.toLowerCase())) return null; return u.toString(); } catch { return null; } }
export function cleanCfg(b: any): { cfg: CommCfg; rejected: string[] } {
  const channels: CommCfg['channels'] = {}; const rejected: string[] = []; for (const p of PLATFORMS) { const v = b?.channels?.[p]; if (v == null || String(v).trim() === '') continue; const u = safeUrl(p, v); if (u) channels[p] = u; else rejected.push(p); }
  const k = b?.gift?.kind === 'gold' ? 'gold' : 'bronze_pack'; const amount = k === 'gold' ? Math.max(1, Math.min(50, Math.round(Number(b?.gift?.amount) || 5))) : 1;
  return { cfg: { channels, gift: { kind: k, amount }, giftOn: b?.giftOn !== false }, rejected };
}
export class Community {
  constructor(private store: Store, private now: () => number = Date.now) {}
  async cfg(): Promise<CommCfg> { return { ...DEFAULT_COMM, ...(((await this.store.kvGet('community:cfg')) as CommCfg | undefined) || {}) }; }
  async put(b: any) { const { cfg, rejected } = cleanCfg(b); await this.store.kvPut('community:cfg', cfg); return { cfg, rejected }; }
  /** Oyuncuya görünen: yalnız dolu kanallar; kaynak/açıklama dahil. */
  async view(uid?: number) { const c = await this.cfg(); const claimed = uid ? !!(await this.store.kvGet(`commgift:${uid}`)) : false; return { channels: Object.entries(c.channels).filter(([, v]) => !!v).map(([id, url]) => ({ id, url })), gift: c.giftOn ? { ...c.gift, claimed, note: 'Tanışma hediyesi: hesap başına bir kez; takip/üyelik/beğeni gerekmez.' } : null }; }
  async claim(uid: number): Promise<{ ok: true; gift: CommCfg['gift'] } | { error: string }> { const c = await this.cfg(); if (!c.giftOn) return { error: 'gift_off' }; const u = await this.store.byId(uid); if (!u || u.guest || u.banned) return { error: 'account_required' };
    const first = await this.store.kvPutIfAbsent(`commgift:${uid}`, { at: this.now(), gift: c.gift, source: 'community_welcome' }); if (!first) return { error: 'already_claimed' }; return { ok: true, gift: c.gift }; }
}
