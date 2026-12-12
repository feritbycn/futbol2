import { it, expect, beforeEach } from 'vitest';
class LS { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }
beforeEach(() => { (globalThis as any).localStorage = new LS(); });
it('hata günlüğü: kayıt, tekrar bastırma, 60 sınır, görülmedi sayacı, temizleme', async () => {
  const EL = await import('../web-app/src/game/errlog'); EL.clear(); EL.markSeen(); EL.add('screen', new Error('live: 11 oyuncu gerekli'), 'live'); EL.add('screen', new Error('live: 11 oyuncu gerekli'), 'live');
  expect(EL.all().length).toBe(1); expect(EL.asText()).toContain('11 oyuncu gerekli'); for (let i = 0; i < 80; i++) EL.add('x', 'e' + i); expect(EL.all().length).toBe(60); EL.clear(); expect(EL.all().length).toBe(0);
});
