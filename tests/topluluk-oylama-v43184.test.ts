import { describe, it, expect } from 'vitest';
import { CommunityVote } from '../server/src/communityVote';
import { MemoryStore } from '../server/src/store';
const mk = () => { let t = 1_000_000; const cv = new CommunityVote(new MemoryStore() as any, () => t); cv.levelOf = async () => 10; cv.notify = async () => {}; cv.announceWinner = async () => {}; return { cv, adv: (ms: number) => { t += ms; }, now: () => t }; };
describe('V4.3.184 ileri tarihli oylama', () => {
  it('ileri başlangıç planlanır, görünmez, zamanı gelince aktifleşir; seçenekler kilitli', async () => {
    const { cv, adv, now } = mk(); await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = [];
    for (const n of ['Birinci öneri', 'İkinci öneri']) { const r: any = await cv.submit(1, 'u', { title: n, desc: n + ' açıklaması var' }); ids.push(r.sug.id); await cv.moderate(r.sug.id, { state: 'approved' }, 'a'); }
    const p: any = await cv.create({ title: 'Planlı oylama', desc: 'açıklama', options: ids, startAt: now() + 3_600_000, days: 2 }, 'a'); expect(p.ok).toBe(true); expect(p.poll.state).toBe('scheduled');
    expect(((await cv.me(1)) as any).active).toBeNull(); expect(((await cv.vote(1, p.poll.id, ids[0])) as any).error).toBe('not_active');
    expect(((await cv.create({ title: 'İkinci', desc: 'açıklama', options: ids, days: 1 }, 'a')) as any).error).toBe('poll_active');
    adv(3_600_001); await cv.settle(); const a: any = (await cv.me(1)).active; expect(a?.id).toBe(p.poll.id); expect(((await cv.vote(1, p.poll.id, ids[0])) as any).ok).toBe(true);
  });
  it('planlı oylama gerekçeyle iptal edilebilir', async () => {
    const { cv, now } = mk(); await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = [];
    for (const n of ['Birinci öneri', 'İkinci öneri']) { const r: any = await cv.submit(1, 'u', { title: n, desc: n + ' açıklaması var' }); ids.push(r.sug.id); await cv.moderate(r.sug.id, { state: 'approved' }, 'a'); }
    const p: any = await cv.create({ title: 'Planlı oylama', desc: 'açıklama', options: ids, startAt: now() + 3_600_000 }, 'a'); expect(((await cv.cancel(p.poll.id, 'Vazgeçildi', 'a')) as any).ok).toBe(true);
  });
});
