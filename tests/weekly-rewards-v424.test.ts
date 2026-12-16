import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import * as S from '@fi/shared';
import { WeeklyRewards, WR_DEFAULTS } from '../server/src/weeklyRewards';
import { readFileSync } from 'node:fs';

describe('Aşama 93: haftalık sıralama ödülleri', () => {
  it('ilk 3 bireysel ve klan ödülü: tutarlar şartnameye uygun, tek seferlik, atomik alma, kapalıyken dağıtım yok', async () => {
    const st = new MemoryStore(); let t = Date.UTC(2026, 0, 12); const svc = new ClanService(st, () => t); const us: number[] = [];
    for (let i = 0; i < 5; i++) { const u: any = await st.createUser({ username: `w${i}`, passHash: 'x', guest: false }); us.push(u.id); }
    const c: any = await svc.createClan(us[0], 'w0', { name: 'OdulKlan', tag: 'ODK', joinMode: 'open' }); await svc.join(us[1], 'w1', c.id);
    const grank: any = { weekTop: async (sc: string) => (sc === 'user' ? [{ rank: 1, id: us[0], score: 9 }, { rank: 2, id: us[1], score: 8 }, { rank: 3, id: us[2], score: 7 }] : [{ rank: 1, id: c.id, score: 9 }]), activeMembers: async () => [us[0], us[1]] };
    const w = new WeeklyRewards(st, grank, svc, () => t); const sent: number[] = []; w.notify = (u) => { sent.push(u); };
    expect(WR_DEFAULTS.user.map((x) => [x.gold, x.diamonds, x.pack])).toEqual([[250000, 100, 'premium'], [150000, 60, 'gold'], [75000, 30, 'silver']]);
    expect(WR_DEFAULTS.clan.map((x) => [x.treasury, x.diamondsPerMember])).toEqual([[1000000, 30], [500000, 20], [250000, 10]]);
    const WK = S.weekKey(t); t += 7 * 86_400_000; await w.setCfg({ minDays: 0, minWars: 0, reason: 'şartsız' }, 'a'); const r = await w.settle(WK); expect(r).toMatchObject({ users: 3, clans: 2 }); expect((await w.settle(WK)).skipped).toBe('done');
    const l0 = await w.list(us[0]); expect(l0.length).toBe(2); expect(l0.find((x) => x.scope === 'user')).toMatchObject({ gold: 250000, diamonds: 100, pack: 'premium', state: 'granted' }); expect(l0.find((x) => x.scope === 'clan')).toMatchObject({ diamonds: 30 });
    expect((await w.list(us[2]))[0]).toMatchObject({ gold: 75000, diamonds: 30, pack: 'silver' }); expect(await w.list(us[3])).toEqual([]);
    const bal = ((await st.kvGet(`clan:${c.id}`)) as any).balance; expect(bal).toBeGreaterThanOrEqual(1_000_000);
    const id = l0[0].id; expect(await w.claim(us[0], id)).toMatchObject({ ok: true }); expect(await w.claim(us[0], id)).toEqual({ error: 'already_claimed' }); expect(await w.claim(us[1], id)).toEqual({ error: 'unknown' });
    await w.settle(WK); expect(((await st.kvGet(`clan:${c.id}`)) as any).balance).toBe(bal); expect(sent.length).toBe(5);
    expect(await w.setCfg({ enabled: false, reason: 'x' }, 'a')).toMatchObject({ ok: false }); expect(await w.setCfg({ enabled: false, reason: 'test kapat' }, 'a')).toMatchObject({ ok: true });
    expect((await w.settle(11)).skipped).toBe('disabled'); expect(await w.setCfg({ user: [{ gold: -1 }], reason: 'abc' }, 'a')).toMatchObject({ ok: false });
  });
  it('arayüz ve sunucu bağlantıları', () => {
    expect(readFileSync(new URL('../web-app/src/ui/WeeklyReward.tsx', import.meta.url), 'utf8')).toContain('wkApplied');
    expect(readFileSync(new URL('../server/src/app.ts', import.meta.url), 'utf8')).toContain('/api/rankings/rewards/claim/:id');
  });
});
