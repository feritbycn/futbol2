import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { TransferWindows } from '../server/src/transferWindows';
import { PushService } from '../server/src/push';
import { TransferAlerts, eventsFor, compose } from '../server/src/transferAlerts';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const ist = (y: number, m: number, d: number, h = 0, mi = 0, sec = 0) => S.localToUtc(y, m - 1, d, h) + mi * 60_000 + sec * 1000;
async function mk(t0: number) {
  let t = t0; const st = new MemoryStore() as any; const tw = new TransferWindows(st, () => t); const push = new PushService(st, () => t, undefined, new Set(['gmarket', 'clan']));
  const u1: any = await st.createUser({ username: 'a', passHash: 'x', guest: false }); const u2: any = await st.createUser({ username: 'b', passHash: 'x', guest: false });
  const al = new TransferAlerts({ store: st, now: () => t, win: tw, push: () => push, enabled: async () => true, recipients: async () => [u1.id, u2.id], pending: async (_s, uid) => (uid === u1.id ? 2 : 0) });
  return { st, push, al, u1: u1.id as number, u2: u2.id as number, set: (x: number) => { t = x; } };
}
describe('V4.0.3 transfer dönemi uyarı olayları (sunucu)', () => {
  it('eşikler dönem süresinden türetilir: 72 saatte 5 gün yok, 3 gün açılışla birleşir', () => {
    const ev = eventsFor(ist(2026, 12, 21), ist(2026, 12, 24)); expect(ev.map((e) => (e.thr ? e.thr : e.type))).toEqual(['open', '2d', '1d', '1h', '10m', 'closed']);
    const long = eventsFor(0, 7 * S.DAY).map((e) => e.thr || e.type); expect(long).toEqual(['open', '5d', '3d', '2d', '1d', '1h', '10m', 'closed']);
    expect(compose('online', 'p', ev[0], ist(2026, 12, 24), 2).tr).toContain('3 gün'); expect(compose('clan', 'p', ev[2], ist(2026, 12, 24), 0).tr).toContain('1 gün');
  });
  it('açılış tek birleşik bildirim; tekrar çalıştırma/yeniden başlatma çift üretmez; kimlikli ve onay gerektirir; bekleyen teklif sayısı gerçek veriden', async () => {
    const w = await mk(ist(2026, 12, 21, 0, 0, 20)); const r1 = await w.al.run(); expect(r1.sent.length).toBe(2); // online + clan
    await w.al.run(); await new TransferAlerts({ store: w.st, now: () => ist(2026, 12, 21, 0, 0, 40), win: new TransferWindows(w.st, () => ist(2026, 12, 21, 0, 0, 40)), push: () => w.push, enabled: async () => true, recipients: async () => [w.u1], pending: async () => 2 }).run();
    const inbox = await w.push.inbox(w.u1); const win = inbox.filter((i) => i.tpl === 'transferWin'); expect(win.length).toBe(2); expect(win[0].requiresAck).toBe(true); expect(JSON.stringify(win)).toContain('3 gün'); expect(JSON.stringify(inbox)).toContain('Bekleyen teklif: 2');
    expect((await w.push.inbox(w.u2)).filter((i) => i.tpl === 'transferWin').length).toBe(2); expect(JSON.stringify(await w.push.inbox(w.u2))).not.toContain('Bekleyen');
  });
  it('geç kalınırsa (tarih atlama/kesinti) bayat eşik gönderilmez, yalnız güncel olay; kapandı olayı; kapanmış döneme "kaldı" denmez', async () => {
    const w = await mk(ist(2026, 12, 22, 12)); expect((await w.al.run()).sent).toEqual([]); // 1 gün eşiği 12 saat önceydi → bayat
    w.set(ist(2026, 12, 23, 23, 0, 30)); expect((await w.al.run()).sent.some((k) => k.includes('1h'))).toBe(true);
    w.set(ist(2026, 12, 23, 23, 50, 10)); expect((await w.al.run()).sent.some((k) => k.includes('10m'))).toBe(true);
    w.set(ist(2026, 12, 24, 0, 0, 30)); expect((await w.al.run()).sent.some((k) => k.includes('closed'))).toBe(true); const txt = JSON.stringify((await w.push.inbox(w.u1)).map((i) => i.body));
    expect(txt).toContain('kapandı'); w.set(ist(2026, 12, 24, 0, 5)); expect((await w.al.run()).sent).toEqual([]);
  });
  it('onay: yalnız kendi gelen kutusu, idempotent; okundu işareti onay yerine geçmez; başkası onaylayamaz', async () => {
    const w = await mk(ist(2026, 12, 21, 0, 0, 20)); await w.al.run(); const it1 = (await w.push.inbox(w.u1))[0]; await w.push.markRead(w.u1, [it1.id]); expect((await w.push.inbox(w.u1))[0].ackAt).toBeUndefined();
    await w.push.ack(w.u2, [it1.id]); expect((await w.push.inbox(w.u1))[0].ackAt).toBeUndefined(); /* başkasının onayı bu kullanıcıyı etkilemez */ const a = await w.push.ack(w.u1, [it1.id]); expect(a.acked).toBe(1); expect((await w.push.ack(w.u1, [it1.id])).acked).toBe(0);
  });
});
