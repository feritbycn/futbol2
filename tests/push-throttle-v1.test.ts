import { describe, it, expect } from 'vitest';
import { PushService, PUSH_HOURLY, TPL } from '../server/src/push';
import { MemoryStore } from '../server/src/store';

describe('telefon bildirimi: saatlik sınır ve yeni şablonlar', () => {
  it('saatte en çok PUSH_HOURLY anlık bildirim; fazlası gelen kutusuna yazılır ama telefona gitmez; saat dönünce sıfırlanır', async () => {
    let now = 1_800_000_000_000; const sent: any[] = []; const p = new PushService(new MemoryStore(), () => now, { send: async (_t: string, m: any) => { sent.push(m); return 'ok' as const; } } as any, new Set());
    await p.register(1, { token: 'x'.repeat(30), platform: 'android', lang: 'tr' } as any);
    const res: string[] = []; for (let i = 0; i < PUSH_HOURLY + 3; i++) { const r: any = await p.notify(1, `k${i}`, { tpl: 'trainDone', go: 'training', params: { name: `Oyuncu${i}` } }); res.push(r.push); }
    expect(sent.length).toBe(PUSH_HOURLY); expect(res.slice(PUSH_HOURLY)).toEqual(['throttled', 'throttled', 'throttled']); expect((await p.inbox(1)).length).toBe(PUSH_HOURLY + 3);
    now += 3600_000; const r: any = await p.notify(1, 'next', { tpl: 'genUp', go: 'training', params: { name: 'A' } }); expect(r.push).toBe('sent'); expect(sent.length).toBe(PUSH_HOURLY + 1);
  });
  it('kapalı kategori (develop) telefona gitmez; oyun içi kayıt ayrıdır', async () => {
    const sent: any[] = []; const p = new PushService(new MemoryStore(), () => 1_800_000_000_000, { send: async (_t: string, m: any) => { sent.push(m); return 'ok' as const; } } as any, new Set());
    await p.register(2, { token: 'y'.repeat(30), platform: 'android' } as any); await p.setPrefs(2, { cats: { develop: false } } as any);
    const r: any = await p.notify(2, 'e1', { tpl: 'trainDone', go: 'training', params: { name: 'B' } }); expect(r.push).toBe('skipped_pref'); expect(sent.length).toBe(0); expect(TPL.genUp.cat).toBe('develop'); expect(TPL.clanApply.cat).toBe('system');
  });
});
