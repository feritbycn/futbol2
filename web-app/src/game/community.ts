import { hintGain } from './earnLog';
import type { Save } from './state';
import * as P from './packs';

/** 42: tanışma hediyesini kayda uygula. Sunucu hesap başına bir kez onaylar; yerel kayıt ikinci uygulamayı da engeller (cihaz/klan/takım değişimiyle tekrarlanmaz). */
export interface Gift { kind: 'bronze_pack' | 'gold'; amount: number }
export const HOSTS: Record<string, string[]> = { instagram: ['instagram.com', 'www.instagram.com'], x: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'], telegram: ['t.me', 'telegram.me'], discord: ['discord.gg', 'discord.com', 'www.discord.com'], youtube: ['youtube.com', 'www.youtube.com', 'youtu.be'] };
/** İstemci tarafı ikinci doğrulama: HTTPS + allowlist; aksi halde açılmaz. */
export function safeLink(id: string, url: string): boolean { try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && !u.port && (HOSTS[id] || []).includes(u.hostname.toLowerCase()); } catch { return false; } }
export function applyGift(s: Save, g: Gift): { ok: boolean; err?: string } {
  const a = s as any; if (a.commGift) return { ok: false, err: 'already_claimed' }; a.commGift = { at: Date.now(), kind: g.kind, amount: g.amount };
  if (g.kind === 'gold') { const d0 = s.diamonds ?? 0; P.addGold(s, g.amount); hintGain('gift', 0, s.diamonds - d0); } else P.grantPack(s, 'bronze', 'community_welcome'); return { ok: true };
}
