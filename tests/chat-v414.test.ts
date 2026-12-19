import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ChatGate } from '../server/src/chatGate';
const f = (p: string) => readFileSync(p, 'utf8');
describe('Aşama 85: sohbet kapısı', () => {
  it('seviye, uzunluk, bekleme (kanallar arası ortak), başarısızlıkta bekleme yok', async () => {
    const s = new MemoryStore(); let t = 1_000_000; const g = new ChatGate(s, () => t);
    await s.kvPut('level:1', 4); expect(await g.reserve(1, 'global', 'merhaba')).toMatchObject({ ok: false, error: 'level_too_low', minLevel: 5 });
    await s.kvPut('level:1', 5); expect(await g.reserve(1, 'global', 'x'.repeat(301))).toMatchObject({ ok: false, error: 'too_long' });
    const a = await g.reserve(1, 'global', 'selam'); expect(a.ok).toBe(true);
    const b = await g.reserve(1, 'clan', 'selam'); expect(b).toMatchObject({ ok: false, error: 'cooldown' }); expect((b as any).retryMs).toBeGreaterThan(9000);
    t += 4000; const c = await g.reserve(1, 'dm', 'selam'); expect((c as any).retryMs).toBeLessThanOrEqual(6000);
    t += 7000; if (a.ok) { /* gönderim başarısız → bekleme geri alınır */ const d = await g.reserve(1, 'global', 'yeni'); expect(d.ok).toBe(true); if (d.ok) { await g.release(1, d.prev); expect((await g.reserve(1, 'global', 'tekrar')).ok).toBe(true); } }
  });
  it('kapalı ve salt okunur modlar; admin ayarı doğrulaması', async () => {
    const s = new MemoryStore(); const g = new ChatGate(s, () => 5); await s.kvPut('level:2', 10);
    expect((await g.setCfg({ readOnly: true }, 'x')).ok).toBe(false);
    expect((await g.setCfg({ readOnly: true, reason: 'bakım' }, 'x')).ok).toBe(true); expect(await g.reserve(2, 'global', 'a')).toMatchObject({ error: 'read_only' });
    await g.setCfg({ readOnly: false, enabled: false, reason: 'kapat' }, 'x'); expect(await g.reserve(2, 'global', 'a')).toMatchObject({ error: 'chat_off' });
    await g.setCfg({ enabled: true, cooldownSec: { global: 3 }, reason: 'süre' }, 'x'); expect((await g.cfg()).cooldownSec.global).toBe(3);
    expect((await g.setCfg({ cooldownSec: { global: -1 }, reason: 'geçersiz' }, 'x')).ok).toBe(false);
  });
  it('eş zamanlı iki istekten yalnız biri geçer', async () => {
    const s = new MemoryStore(); const g = new ChatGate(s, () => 9); await s.kvPut('level:3', 9);
    const r = await Promise.all([g.reserve(3, 'global', 'a'), g.reserve(3, 'clan', 'b')]); expect(r.filter((x) => x.ok).length).toBe(1);
  });
  it('istemci: üst orta uyarı, gönder butonunda geri sayım yok, metin korunur; rozet renkleri', () => {
    const p = f('web-app/src/screens/chat.tsx'); expect(p).toContain("key: 'chat:wait'"); expect(p).toContain('saniye sonra tekrar dene'); expect(p).toContain('metin silinmez'); expect(p).not.toMatch(/Gönder.*retry/);
    expect(f('web-app/src/game/chat.ts')).toContain('99+'.length ? "'99+'" : '');
    const r = f('web-app/src/ui/RoleTag.tsx'); for (const c of ['#FFD15C', '#FF7272', '#C595FF', '#60BFFF', '#5DDC92', '#DFE6F0']) expect(r).toContain(c);
    expect(f('server/src/roles.ts')).toContain("'#FFD15C'");
  });
});
