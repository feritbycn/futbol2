import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 1) - S.TZ_OFFSET_MS;
async function sim(n: number, days: number, adOn: boolean) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(((await st.createUser({ username: `s${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 's0', { name: 'Sim', tag: 'SM', joinMode: 'open' }); const cl = await st.kvGet(`clan:${c.id}`); cl.centerLevel = 20; await st.kvPut(`clan:${c.id}`, cl);
  for (let i = 1; i < n; i++) await svc.join(ids[i], `s${i}`, c.id); if (adOn) await svc.setCfg({ ad: { enabled: true } }, 'sim');
  const rng = S.createRng(`sim-${n}-${days}`); let ad = 0, task = 0;
  for (let d = 0; d < days; d++) { clock.t += DAY; for (const u of ids) { if (rng.next() < 0.8) { await svc.checkin(u); if (rng.next() < 0.7) await svc.practice(u); if (rng.next() < 0.5) await svc.recordWin(u, `m${d}-${u}-${rng.int(0, 1e6)}`); if (adOn && rng.next() < 0.6) { const s: any = await svc.adStart(u); if (s.nonce) await svc.adCommit(`t${d}-${u}`, String(u), s.nonce, 'u', 'u'); } } } }
  const led = await st.kvGet(`clanledger:${c.id}`); for (const e of led.entries) { if (e.source === 'ad') ad += e.amount; if (e.source === 'task') task += e.amount; }
  return { ad, task, balance: (await st.kvGet(`clan:${c.id}`)).balance as number, verify: await svc.verifyLedger(c.id) };
}
describe('klan ekonomisi simülasyonu (63): 30/90/365 gün, küçük/orta/büyük klan', () => {
  for (const [n, label] of [[8, 'küçük'], [20, 'orta'], [50, 'büyük']] as [number, string][]) for (const days of [30, 90, 365]) {
    it(`${label} klan (${n} üye) ${days} gün: sınırlar korunur, defter tutarlı`, async () => {
      const off = await sim(n, days, false); const on = await sim(n, days, true);
      expect(off.ad).toBe(0); expect(on.ad).toBeLessThanOrEqual(100_000 * Math.ceil(days / 28)); expect(off.task).toBeLessThanOrEqual(8000 * Math.ceil((days + 6) / 7)); expect(on.task).toBeLessThanOrEqual(8000 * Math.ceil((days + 6) / 7));
      expect(off.verify).toMatchObject({ ok: true, balanceOk: true }); expect(on.verify).toMatchObject({ ok: true, balanceOk: true }); expect(off.balance).toBe(off.task); expect(on.balance).toBe(on.task + on.ad);
      console.log(`[${label} ${n}u ${days}g] görev geliri ${off.task} | reklam KAPALI klan reklam geliri ${off.ad} | reklam AÇIK reklam ${on.ad}`);
    });
  }
});
