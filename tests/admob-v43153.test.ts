// V4.3.153: AdMob gerçek kimliklerle bağlandı. Sunucu: SSV'deki sayısal ad_unit, .env'deki tam kimlikle eşleşir. İstemci: kimlikler, test/üretim ayrımı, ödül/kapanış akışı.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateKeyPairSync, createSign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { StaticKeys } from '../server/src/ssv';

const calls: string[] = []; let statusState = 'done';
vi.mock('../web-app/src/game/online', () => ({
  getSess: () => ({ id: 7 }),
  api: async (m: string, p: string) => { calls.push(`${m} ${p.split('?')[0]}`); if (p === '/api/disc/ad/start') return { ok: true, data: { nonce: 'd' + 'a'.repeat(32) } }; if (p.startsWith('/api/disc/ad/status')) return { ok: true, data: { state: statusState } }; return { ok: true, data: { ok: true } }; },
}));
import * as A from '../web-app/src/game/ads';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const signed = (q: string) => { const sg = createSign('SHA256'); sg.update(q); return `${q}&signature=${sg.sign(privateKey).toString('base64').replace(/\+/g, '-').replace(/\//g, '_')}&key_id=42`; };
const realFetch = globalThis.fetch;

describe('V4.3.153 sunucu: AdMob SSV ad_unit karşılaştırması', () => {
  it('AdMob yalnız sayısal birim gönderir (1309670944); .env tam kimlikse de eşleşir, başka birim reddedilir', async () => {
    const FULL = 'ca-app-pub-4446596500153010/1309670944';
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', ssvKeys: new StaticKeys({ '42': pem }), adUnit: FULL }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (p: string, b?: any, h: any = {}) => realFetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    const reg: any = await (await j('/api/register', { username: 'ada', password: 'secret1' })).json(); const h = { authorization: `Bearer ${reg.token}` }; const uid = reg.user.id as number;
    await realFetch(base + '/admin/disc-cfg', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ adsEnabled: true }) });
    const st: any = await (await j('/api/disc/ad/start', { cat: 'health', pid: 'p1' }, h)).json(); expect(st.nonce).toBeTruthy();
    const q = (unit: string, tx: string) => `ad_network=5450213213286189855&ad_unit=${unit}&custom_data=${st.nonce}&reward_amount=1&reward_item=Reward&timestamp=1&transaction_id=${tx}&user_id=${uid}`;
    expect((await j('/api/ads/ssv?' + signed(q('1309670945', 'T1')))).status).toBe(400); // başka birim → reddedilir
    expect(((await (await j('/api/disc/ad/status?nonce=' + st.nonce, undefined, h)).json()) as any).state).toBe('pending');
    expect((await j('/api/ads/ssv?' + signed(q('1309670944', 'T2')))).status).toBe(200); // doğru sayısal birim
    expect(((await (await j('/api/disc/ad/status?nonce=' + st.nonce, undefined, h)).json()) as any).state).toBe('done');
    server.close();
  });
});

const mkPlugin = (script: (emit: (ev: string) => void, resolve: (v: any) => void) => void) => {
  const hs: Record<string, Array<() => void>> = {}; const removed: string[] = [];
  const p = { initialize: vi.fn(async () => {}), prepareRewardVideoAd: vi.fn(async () => ({})), addListener: vi.fn(async (ev: string, f: () => void) => { (hs[ev] ||= []).push(f); return { remove: () => { removed.push(ev); } }; }),
    showRewardVideoAd: vi.fn(() => new Promise((res) => { script((ev) => (hs[ev] || []).forEach((f) => f()), res); })) };
  return { p, removed };
};
const setup = (p: any, env: any) => { (globalThis as any).window = { Capacitor: { Plugins: { AdMob: p } } }; (globalThis as any).__fiEnv = env; calls.length = 0; statusState = 'done'; };

describe('V4.3.153 istemci: AdMob akışı', () => {
  beforeEach(() => { delete (globalThis as any).window; delete (globalThis as any).__fiEnv; });
  it('kimlikler: üretimde gerçek birim, geliştirmede Google test birimi; uygulama kimliği manifestte', () => {
    (globalThis as any).__fiEnv = { DEV: false }; expect(A.adUnitId()).toBe('ca-app-pub-4446596500153010/1309670944');
    (globalThis as any).__fiEnv = { DEV: false, VITE_ADMOB_REWARDED_UNIT: 'ca-app-pub-1/2' }; expect(A.adUnitId()).toBe('ca-app-pub-1/2');
    (globalThis as any).__fiEnv = { DEV: true }; expect(A.adUnitId()).toBe('ca-app-pub-3940256099942544/5224354917');
    (globalThis as any).__fiEnv = { DEV: false, VITE_ADS_TEST: '1' }; expect(A.adUnitId()).toBe('ca-app-pub-3940256099942544/5224354917');
    expect(A.ADMOB_APP_ID).toBe('ca-app-pub-4446596500153010~1337591105');
    expect(readFileSync('web-app/android/app/src/main/AndroidManifest.xml', 'utf8')).toContain('android:value="' + A.ADMOB_APP_ID + '"');
    expect(readFileSync('web-app/android/app/src/main/AndroidManifest.xml', 'utf8')).toContain('com.google.android.gms.ads.APPLICATION_ID');
  });
  it('ödül + kapanış: eklenti başlatılır, gerçek birim ve SSV (kullanıcı + nonce) verilir, sunucu doğrulayınca ok; dinleyiciler temizlenir', async () => {
    const m = mkPlugin((emit, resolve) => { emit('onRewardedVideoAdReward'); resolve({ type: 'Reward', amount: 1 }); setTimeout(() => emit('onRewardedVideoAdDismissed'), 10); });
    setup(m.p, { DEV: false });
    const r = await A.playAd({ cat: 'health', pid: 'p' }); expect(r).toEqual({ ok: true, mode: 'native', verified: true });
    expect(m.p.initialize).toHaveBeenCalledTimes(1);
    expect(m.p.prepareRewardVideoAd).toHaveBeenCalledWith({ adId: 'ca-app-pub-4446596500153010/1309670944', isTesting: false, ssv: { userId: '7', customData: 'd' + 'a'.repeat(32) } });
    expect(m.removed.sort()).toEqual(['onRewardedVideoAdDismissed', 'onRewardedVideoAdFailedToShow', 'onRewardedVideoAdReward']);
    expect(calls).toContain('GET /api/disc/ad/status'); expect(calls).not.toContain('POST /api/disc/ad/cancel');
  });
  it('ödül gelmeden kapatılırsa (eklenti söz vermez) takılmaz: no_fill, hak iade edilir (cancel), doğrulama beklenmez', async () => {
    const m = mkPlugin((emit) => { setTimeout(() => emit('onRewardedVideoAdDismissed'), 5); });
    setup(m.p, { DEV: false });
    expect(await A.playAd({ cat: 'health', pid: 'p' })).toEqual({ ok: false, err: 'no_fill' });
    expect(calls).toContain('POST /api/disc/ad/cancel'); expect(calls).not.toContain('GET /api/disc/ad/status');
  });
  it('gösterim hatası: no_fill + iade; test derlemesinde Google test birimi ve isTesting=true', async () => {
    const m = mkPlugin((emit) => { setTimeout(() => emit('onRewardedVideoAdFailedToShow'), 5); });
    setup(m.p, { DEV: true });
    expect(await A.playAd({ cat: 'health', pid: 'p' })).toEqual({ ok: false, err: 'no_fill' });
    expect(m.p.prepareRewardVideoAd).toHaveBeenCalledWith(expect.objectContaining({ adId: 'ca-app-pub-3940256099942544/5224354917', isTesting: true })); expect(calls).toContain('POST /api/disc/ad/cancel');
  });
  it('yükleme (no-fill) hatası: prepare reddedilirse no_fill ve iade', async () => {
    const m = mkPlugin(() => {}); m.p.prepareRewardVideoAd = vi.fn(async () => { throw new Error('no fill'); });
    setup(m.p, { DEV: false });
    expect(await A.playAd({ cat: 'health', pid: 'p' })).toEqual({ ok: false, err: 'no_fill' }); expect(m.p.showRewardVideoAd).not.toHaveBeenCalled(); expect(calls).toContain('POST /api/disc/ad/cancel');
  });
  it('ödül verildi ama sunucu SSV henüz yok: verification_pending (ödül oyuna yazılmaz, bekleyen kuyruğa alınır)', async () => {
    const m = mkPlugin((emit, resolve) => { emit('onRewardedVideoAdReward'); resolve({ type: 'Reward', amount: 1 }); setTimeout(() => emit('onRewardedVideoAdDismissed'), 5); });
    setup(m.p, { DEV: false }); statusState = 'unknown';
    expect(await A.playAd({ cat: 'health', pid: 'p' }, { verifyMs: 50 })).toEqual({ ok: false, err: 'verification_pending' });
  });
});
