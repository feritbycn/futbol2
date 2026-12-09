import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';

const WEEK = 7 * 86_400_000;
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS; // pazartesi 00:00 TR
async function mk(name: string, tag: string, n: number, st: MemoryStore, svc: ClanService, base: number) {
  const ids: number[] = []; for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `${tag}${i}`, passHash: 'x', guest: false }); ids.push(u.id); }
  const c: any = await svc.createClan(ids[0], `${tag}0`, { name, tag, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(ids[i], `${tag}${i}`, c.id); void base; return { ids, cid: c.id as number };
}
describe('haftalık sıralama + efektler', () => {
  it('geçen haftanın ilk 3 klanı/kullanıcısı efekt alır, 1 hafta sonra yeni birinciye geçer, tekrar kapanış çift etki yapmaz', async () => {
    const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t);
    const A = await mk('Aslanlar', 'AS', 2, st, svc, T0), B = await mk('Kartallar', 'KA', 2, st, svc, T0), C = await mk('Kurtlar', 'KU', 2, st, svc, T0);
    clock.t += 2 * 86_400_000;
    let m = 0; const win = async (u: number, n: number) => { for (let i = 0; i < n; i++) await svc.recordWin(u, `m${m++}`, false); };
    await win(A.ids[0], 5); await win(B.ids[0], 3); await win(C.ids[0], 1);
    clock.t = T0 + WEEK + 1000; // yeni hafta
    const r = await svc.closeRankWeek(S.weekKey(clock.t)); expect(r?.clans).toBe(3);
    const board = await svc.weeklyBoard(); expect(board.clans.map((x: any) => x.name)).toEqual(['Aslanlar', 'Kartallar', 'Kurtlar']); expect(board.users[0].userId).toBe(A.ids[0]);
    expect((await svc.userEffect(A.ids[0])).kind).toBe('gold'); expect((await svc.userEffect(A.ids[1])).kind).toBe('gold'); expect((await svc.userEffect(B.ids[1])).kind).toBe('silver'); expect((await svc.userEffect(C.ids[0])).kind).toBe('bronze');
    expect(await svc.closeRankWeek(S.weekKey(clock.t))).toBeNull();
    // sonraki hafta: Kartallar birinci olur → altın ona geçer, Aslanlar efekti kaybeder
    await win(B.ids[0], 6); await win(A.ids[0], 1);
    clock.t += WEEK; await svc.closeRankWeek(S.weekKey(clock.t));
    expect((await svc.userEffect(B.ids[1])).kind).toBe('gold'); expect((await svc.userEffect(A.ids[1])).kind).toBe('silver');
    // 8 günden eski haftalık efekt süresi dolar (iş kaçırılsa bile)
    clock.t += 9 * 86_400_000; expect((await svc.userEffect(B.ids[1])).kind).toBe('none');
  });
});
