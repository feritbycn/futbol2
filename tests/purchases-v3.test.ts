import { describe, it, expect } from 'vitest';
import { PurchaseService } from '../server/src/purchases';
import { MemoryStore } from '../server/src/store';

const mk = (env: any = {}, verifier?: any) => new PurchaseService(new MemoryStore() as any, env, () => 1000, verifier);
describe('16 satın alma (sunucu doğrulama çerçevesi)', () => {
  it('anahtar/test modu yoksa hiçbir şey verilmez (not_configured); bilinmeyen SKU ve kısa token reddedilir', async () => {
    const s = mk(); expect(await s.redeem('u1', 'gold_100', 'test_12345678')).toMatchObject({ ok: false, err: 'not_configured' }); expect(await s.balance('u1')).toEqual({ real: 0, test: 0 });
    const t = mk({ PLAY_TEST_MODE: '1' }); expect((await t.redeem('u1', 'gold_999', 'test_12345678')).err).toBe('unknown_sku'); expect((await t.redeem('u1', 'gold_100', 'x')).err).toBe('bad_token');
  });
  it('test modu: yalnız test_ jetonları; altın TEST havuzuna yazılır, gerçeğe değil; aynı token ikinci kez altın vermez', async () => {
    const t = mk({ PLAY_TEST_MODE: '1' }); expect((await t.redeem('u1', 'gold_300', 'fake_12345678')).err).toBe('invalid'); expect((await t.redeem('u1', 'gold_300', 'test_12345678')).ok).toBe(true); expect(await t.balance('u1')).toEqual({ real: 0, test: 300 });
    expect((await t.redeem('u1', 'gold_300', 'test_12345678')).err).toBe('already_used'); expect((await t.redeem('u2', 'gold_300', 'test_12345678')).err).toBe('already_used'); expect(await t.balance('u2')).toEqual({ real: 0, test: 0 });
  });
  it('gerçek doğrulayıcı: gerçek bakiye; pending altın vermez, onayda bir kez verir; iade bir kez geri alır; iptal edilen hiçbir şey vermez', async () => {
    let st: any = 'pending'; const s = mk({}, async () => ({ valid: true, state: st })); expect((await s.redeem('u1', 'gold_750', 'real_token_1')).err).toBe('pending'); expect((await s.balance('u1')).real).toBe(0);
    expect(await s.settlePending('real_token_1')).toBe(true); expect(await s.settlePending('real_token_1')).toBe(false); expect(await s.balance('u1')).toEqual({ real: 750, test: 0 });
    expect(await s.refund('real_token_1')).toBe(true); expect(await s.refund('real_token_1')).toBe(false); expect((await s.balance('u1')).real).toBe(0);
    st = 'cancelled'; expect((await s.redeem('u1', 'gold_100', 'real_token_2')).err).toBe('cancelled'); expect((await s.balance('u1')).real).toBe(0);
    st = 'purchased'; expect((await s.redeem('u1', 'gold_100', 'real_token_3')).purchase?.test).toBe(false); expect((await s.restore('u1')).length).toBeGreaterThan(0); expect((await s.balance('u1')).real).toBe(100);
  });
});
