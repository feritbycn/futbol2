import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { PlayerOps, cleanPatch } from '../server/src/adminOps';
import { screen, setBannedWords } from '../server/src/chatSafety';

const mk = async () => { const st = new MemoryStore(); const clock = { t: Date.UTC(2026, 0, 5, 12) }; const ops = new PlayerOps(st, () => clock.t); const a = (await st.createUser({ username: 'Eski', passHash: 'x', guest: true }) as any).id as number; const b = (await st.createUser({ username: 'Yeni', passHash: 'x', guest: true }) as any).id as number; return { st, clock, ops, a, b }; };
const save = (o: any) => JSON.stringify({ money: 1000, diamonds: 5, gold: 2, managerLevel: 7, xp: 10, players: [1, 2], club: { name: 'Test FK' }, ...o });

describe('admin operasyonları', () => {
  it('profil eşitleme: son durum, günlük geçmiş, cihaz ve isim geçmişi tutulur; kayıtta olmayan alan reddedilmez', async () => {
    const { ops, a, clock } = await mk(); await ops.sync(a, '1.2.3.4', { deviceId: 'dev-AAAA1111', username: 'Eski', club: 'A FK', money: 1000, level: 3 }); clock.t += 3_600_000;
    await ops.sync(a, '1.2.3.4', { deviceId: 'dev-AAAA1111', username: 'Eski', club: 'B FK', money: 1500, level: 3 });
    const p: any = await ops.profile(a); expect(p.profile.money).toBe(1500); expect(p.devices).toHaveLength(1); expect(p.devices[0].ip).toBe('1.2.x.x'); expect(p.names.filter((x: any) => x.kind === 'club').map((x: any) => x.value)).toEqual(['A FK', 'B FK']);
    expect(p.history[0].min.money).toBe(1000); expect(p.history[0].max.money).toBe(1500);
  });
  it('şüpheli: tek eşitlemede üst sınırı aşan artış, mutlak sınır, bütünlük işareti, kaynak üst sınırı', async () => {
    const { ops, a, clock } = await mk(); await ops.setCfg({ maxGainMoney: 10_000 }); await ops.setSourceMax('ad', 150);
    await ops.sync(a, undefined, { money: 1000, level: 3 }); clock.t += 60_000; const r: any = await ops.sync(a, undefined, { money: 20_000, level: 3, earn: { ad: 900 } });
    expect(r.flagged).toBe(3); const s = await ops.suspects({ uid: a }); expect(s.map((x) => x.kind).sort()).toEqual(['gold_quarantine', 'gold_quarantine', 'money_jump', 'source_over']); /* V4.3.130: doğrulanmamış artış her eşitlemede karantina kaydı üretir; */ /* V4.3.125: şüpheli artış artık ayrıca karantinaya alınır */ expect(s.find((x) => x.kind === 'money_jump')!.delta).toBe(19_000);
    await ops.sync(a, undefined, { money: 20_100, flags: ['root'] }); expect((await ops.suspects({ uid: a })).some((x) => x.kind === 'integrity')).toBe(true);
    const c = await ops.cfg(); await ops.setCfg({ maxMoneyAbs: 100 }); await ops.sync(a, undefined, { money: 20_200 }); expect((await ops.suspects({ uid: a })).some((x) => x.kind === 'money_abs')).toBe(true); void c;
    const id = (await ops.suspects({ uid: a }))[0].id; expect(await ops.setSuspect(id, 'confirmed', 'doğrulandı', 'adm')).toBe(true); expect((await ops.suspects({ status: 'confirmed' }))).toHaveLength(1);
  });
  it('bütünlük: APK imzası beklenenden farklıysa vaka açılır; kök/patcher işareti vaka açar; imza öğrenme listesi tutulur', async () => {
    const { ops, a } = await mk(); await ops.sync(a, undefined, { flags: ['sig:aaaabbbbccccdddd'] }); expect((await ops.suspects({ uid: a }))).toHaveLength(0); expect(await ops.seenSigs()).toEqual(['aaaabbbbccccdddd']);
    await ops.setCfg({ allowedSigs: ['AAAABBBBCCCCDDDD', 'zz'] }); await ops.sync(a, undefined, { flags: ['sig:aaaabbbbccccdddd'] }); expect((await ops.suspects({ uid: a }))).toHaveLength(0);
    await ops.sync(a, undefined, { flags: ['sig:1111222233334444', 'patcher:luckypatcher'] }); expect((await ops.suspects({ uid: a })).map((x) => x.kind).sort()).toEqual(['apk_signature', 'integrity']);
  });
  it('normal artış şüpheli sayılmaz', async () => { const { ops, a, clock } = await mk(); await ops.sync(a, undefined, { money: 1000, level: 3 }); clock.t += 60_000; const r: any = await ops.sync(a, undefined, { money: 3000, level: 4, earn: { match: 2000 } } as any); const ks = (await ops.suspects({ uid: a })).map((x) => x.kind); expect(ks.every((k) => k === 'gold_quarantine')).toBe(true); /* V4.3.130: doğrulanmamış artış yalnız karantinaya alınır; sıçrama/kaynak aşımı şüphesi yok */ expect(r).toBeTruthy(); });
  it('yedek: günde bir kopya + gün içi sınırı; aynı içerik tekrarlanmaz; bozuk JSON reddedilir; yönetici yedeği silinmez', async () => {
    const { ops, a, clock } = await mk(); expect(await ops.backup(a, save({}))).toMatchObject({ ok: true }); expect(await ops.backup(a, save({ money: 2 }))).toMatchObject({ error: 'too_soon' });
    clock.t += 30 * 60_000; expect(await ops.backup(a, save({ money: 2 }))).toMatchObject({ ok: true }); expect(await ops.backup(a, 'not json')).toMatchObject({ error: 'bad_json' });
    const first = (await ops.snapshots(a)).length; expect(first).toBe(2); await ops.backup(a, save({ money: 3 }), 'admin');
    for (let d = 0; d < 60; d++) { clock.t += 86_400_000; await ops.backup(a, save({ money: 1000 + d })); } const sn = await ops.snapshots(a); expect(sn.some((x) => x.by === 'admin')).toBe(true); expect(sn.length).toBeLessThanOrEqual(30 + 6 + 1);
  });
  it('yönerge: yama beyaz listeyle; sunucu seviyesi ve klan kilidi hemen; uygulama tek sefer onaylanır', async () => {
    const { ops, a, st } = await mk(); expect(cleanPatch({ set: { hack: 1 } })).toBeNull(); expect(cleanPatch({ set: { managerLevel: 0 } })).toBeNull(); expect(cleanPatch({ add: { managerLevel: 2 } })).toBeNull(); expect(cleanPatch({ set: { money: -5 } })).toBeNull();
    expect((await ops.queue(a, 'patch', { set: { money: 500 } }, '', 'adm') as any).error).toBe('reason_required'); const r: any = await ops.queue(a, 'patch', { set: { managerLevel: 3, money: 500 }, clear: ['cards', 'evil'], clanUnlock: true }, 'hile', 'adm'); expect(r.ok).toBe(true);
    expect(await st.kvGet(`level:${a}`)).toBe(3); expect(await ops.clanUnlocked(a)).toBe(true); const p = await ops.pending(a); expect(p).toHaveLength(1); expect((p[0] as any).params.clear).toEqual(['cards']); expect((p[0] as any).by).toBeUndefined();
    expect(await ops.ack(a, r.id, true, 'ok')).toBe(true); expect(await ops.ack(a, r.id, true)).toBe(false); expect(await ops.pending(a)).toHaveLength(0);
  });
  it('klan kapısı: seviye < 5 ise reddedilir; yönetici kilidi açınca geçer; kayıt yoksa engellenmez', async () => {
    const { ops, a, st } = await mk(); expect(await ops.clanGate(a)).toBe('ok'); await st.kvPut(`level:${a}`, 3); expect(await ops.clanGate(a)).toBe('level'); await ops.queue(a, 'patch', { clanUnlock: true }, 'destek', 'adm'); expect(await ops.clanGate(a)).toBe('ok');
    await ops.queue(a, 'patch', { clanUnlock: false }, 'geri al', 'adm'); expect(await ops.clanGate(a)).toBe('level'); await ops.setCfg({ clanMinLevel: 2 }); expect(await ops.clanGate(a)).toBe('ok');
  });
  it('geri yükleme: seçilen güne ait yedek yönergeye döner, içerik yalnız sahibine açılır', async () => {
    const { ops, a, b, clock } = await mk(); await ops.backup(a, save({ money: 777, managerLevel: 9 })); const ts = (await ops.snapshots(a))[0].ts; clock.t += 1000;
    const r: any = await ops.queue(a, 'restore', { ts }, 'geri yükleme', 'adm'); expect(r.ok).toBe(true); expect((await ops.queue(a, 'restore', { ts: 1 }, 'x yy', 'adm') as any).error).toBe('no_snapshot'); expect((await ops.snapshot(a, ts))!.data).toContain('777');
    expect(await ops.snapshot(b, ts)).toBeUndefined();
  });
  it('profil taşıma: düzenli yedek yoksa bulut kaydı yedek olur; hiç kayıt yoksa uyarı verir', async () => {
    const { ops, a, b, st } = await mk(); await st.kvPut(`cloud:${a}:main`, { meta: { savedAt: 99 }, env: { data: save({ money: 500, managerLevel: 7 }) } });
    const r: any = await ops.transfer(a, b, 'bulut testi', 'adm'); expect(r.ok).toBe(true); expect(r.moved).toContain('bulut kaydı yedeğe alındı'); expect(r.moved).toContain('kayıt (yedek)'); expect(r.moved.join()).not.toContain('UYARI');
    const m2 = await mk(); await m2.st.kvPut(`gold:${m2.a}`, { real: 50, test: 0 }); const r2: any = await m2.ops.transfer(m2.a, m2.b, 'kayıt yok', 'adm'); expect(r2.error).toBe('no_save');
    expect(await m2.st.kvGet(`gold:${m2.a}`)).toEqual({ real: 50, test: 0 }); expect((await m2.ops.directives(m2.a)).filter((d: any) => d.type === 'backup' && d.status === 'pending')).toHaveLength(1); expect((await m2.ops.directives(m2.a)).some((d: any) => d.type === 'patch')).toBe(false);
    await m2.ops.transfer(m2.a, m2.b, 'tekrar', 'adm'); expect((await m2.ops.directives(m2.a)).filter((d: any) => d.type === 'backup')).toHaveLength(1); /* aynı istek yinelenmez */
    // eski hatalı boşaltma talimatı: veri taşınmadığı için uygulanmaz
    await m2.ops.queue(m2.a, 'patch', { set: { money: 0 } }, `Taşıma sonrası boşaltma (#${m2.a}→#${m2.b}): x`, 'adm'); expect((await m2.ops.pending(m2.a)).some((d: any) => d.type === 'patch')).toBe(false);
  });
  it('profil taşıma: yedek yönergesi + altın + satın alma + seviye + isim geçmişi hedefe gider, kaynak yasaklanmaz ama boşaltılır, sebep zorunlu', async () => {
    const { ops, a, b, st } = await mk(); await ops.backup(a, save({ money: 900, managerLevel: 12 })); await st.kvPut(`gold:${a}`, { real: 300, test: 0 }); await st.kvPut('pur:tokenAAAA1', { token: 'tokenAAAA1', userId: String(a), sku: 'gold_300', gold: 300, state: 'granted', test: false, at: 5 }); await st.kvPut(`level:${a}`, 12); await ops.sync(a, undefined, { username: 'Eski', club: 'Eski FK' });
    expect(((await ops.transfer(a, b, '', 'adm')) as any).error).toBe('reason_required'); expect(((await ops.transfer(a, a, 'x yy', 'adm')) as any).error).toBe('same_user');
    const r: any = await ops.transfer(a, b, 'telefon değişikliği', 'adm'); expect(r.ok).toBe(true); expect(r.moved).toEqual(expect.arrayContaining(['kayıt (yedek)', 'altın bakiyesi', '1 satın alma kaydı', 'sunucu seviyesi', 'isim geçmişi']));
    expect(await st.kvGet(`gold:${b}`)).toEqual({ real: 300, test: 0 }); expect(await st.kvGet(`gold:${a}`)).toEqual({ real: 0, test: 0 }); expect((await st.kvGet('pur:tokenAAAA1')).userId).toBe(String(b)); expect(await st.kvGet(`level:${b}`)).toBe(12); expect((await st.byId(a))!.banned).toBeFalsy(); expect(await st.kvGet(`level:${a}`)).toBe(1);
    expect((await ops.pending(b))[0].type).toBe('restore'); expect((await ops.transfers())[0]).toMatchObject({ from: a, to: b, reason: 'telefon değişikliği' });
  });
  it('cihaz taşıma: kimlik yeni hesaba bağlanır; eski sahipten düşer; sebep ve biçim zorunlu; aynı cihazdaki hesaplar görünür', async () => {
    const { ops, a, b } = await mk(); await ops.sync(a, undefined, { deviceId: 'DEVICE-ONE-111' }); await ops.sync(b, undefined, { deviceId: 'DEVICE-ONE-111' }); expect(((await ops.profile(a)) as any).linkedAccounts).toEqual([b]);
    expect(((await ops.moveDevice('x', b, 'yy yy', 'adm')) as any).error).toBe('bad_device'); expect(((await ops.moveDevice('DEVICE-ONE-111', b, '', 'adm')) as any).error).toBe('reason_required');
    const r: any = await ops.moveDevice('DEVICE-ONE-111', b, 'müşteri talebi', 'adm'); expect(r.ok).toBe(true); expect(((await ops.profile(a)) as any).devices).toHaveLength(0); expect(((await ops.profile(b)) as any).devices.some((d: any) => d.deviceId === 'DEVICE-ONE-111')).toBe(true);
  });
  it('oyuncu listesi: arama (ad/kimlik/cihaz), şüpheli süzgeci, sıralama', async () => {
    const { ops, a, b, clock } = await mk(); await ops.sync(a, undefined, { deviceId: 'DEVICE-AAA-111', money: 5, level: 2 }); clock.t += 1000; await ops.sync(b, undefined, { money: 9_000_000, level: 9 }); await ops.setCfg({ maxMoneyAbs: 1000 }); await ops.sync(b, undefined, { money: 9_000_001 });
    expect((await ops.players({ search: 'DEVICE-AAA' })).map((x) => x.id)).toEqual([a]); expect((await ops.players({ flagged: true })).map((x) => x.id)).toContain(b); /* V4.3.130: doğrulanmamış artış yapan her oyuncu işaretlenir */ expect((await ops.players({ sort: 'money' }))[0].id).toBe(b); expect((await ops.players({ search: String(a) }))[0].username).toBe('Eski');
  });
  it('satın alımlar: Play doğrulaması, test işareti ve iade görünür; jeton kısaltılır', async () => {
    const { ops, a, st } = await mk(); await st.kvPut('pur:tok1234567890ABC', { token: 'tok1234567890ABC', userId: String(a), sku: 'gold_100', gold: 100, state: 'granted', test: false, at: 1 }); await st.kvPut('pur:test_aaaaaaaa', { token: 'test_aaaaaaaa', userId: String(a), sku: 'gold_100', gold: 100, state: 'granted', test: true, at: 2 }); await st.kvPut('pur:refund_xxxxx', { token: 'refund_xxxxx', userId: String(a), sku: 'gold_300', gold: 300, state: 'refunded', test: false, at: 3 });
    const l = await ops.purchases({ uid: a }); expect(l.find((x) => x.test)!.playVerified).toBe(false); expect(l.find((x) => x.refunded)!.refunded).toBe(true); expect(l.find((x) => x.sku === 'gold_100' && !x.test)!.playVerified).toBe(true); expect(JSON.stringify(l)).not.toContain('tok1234567890ABC');
  });
  it('yasaklı kelime: aksan/boşluk/noktalama gizlemesine rağmen yakalanır; liste değişince anında etkili', async () => {
    const { ops } = await mk(); expect(screen('merhaba kötükelime').ok).toBe(true); await ops.setWords(['Kötükelime', 'x']); expect((await ops.words())).toEqual(['kötükelime']);
    for (const t of ['merhaba KÖTÜKELİME', 'k.ö.t.ü k e l i m e', 'kotukelime!!']) expect(screen(t)).toMatchObject({ ok: false, error: 'banned_word' }); expect(screen('merhaba dünya').ok).toBe(true); await ops.setWords([]); expect(screen('kötükelime').ok).toBe(true); setBannedWords([]);
  });
});

describe('süreli yasak', () => {
  it('süre dolunca otomatik kalkar, kalıcı yasak kalkmaz, elle kaldırma kaydı siler', async () => {
    const st = new MemoryStore(); let t = 1_000_000; const ops = new PlayerOps(st, () => t);
    const a = (await st.createUser({ username: 'Sureli1', passHash: 'x', guest: true }) as any); const b = (await st.createUser({ username: 'Kalici1', passHash: 'x', guest: true }) as any);
    await ops.setBan(a.id, true, { minutes: 10, reason: 'hile', by: 'ben' }); await ops.setBan(b.id, true, { reason: 'hile2', by: 'ben' });
    expect((await st.byId(a.id))!.banned).toBe(true); t += 9 * 60000; expect(await ops.sweepBans()).toBe(0);
    t += 2 * 60000; expect(await ops.sweepBans()).toBe(1); expect((await st.byId(a.id))!.banned).toBe(false); expect((await st.byId(b.id))!.banned).toBe(true);
    expect((await ops.banInfo(b.id))!.until).toBeNull(); await ops.setBan(b.id, false); expect((await st.byId(b.id))!.banned).toBe(false); expect(await ops.banInfo(b.id)).toBeNull();
  });
});

describe('V4.3.52 kısmi taşıma', () => {
  it('oyun kaydı yoksa kısmi taşıma: Altın/satın alma/seviye gider, kaynak boşaltılmaz', async () => {
    const { ops, a, b, st } = await mk(); await st.kvPut(`gold:${a}`, { real: 300, test: 0 }); await st.kvPut(`level:${a}`, 12);
    expect(((await ops.transfer(a, b, 'kısmi test', 'adm')) as any).error).toBe('no_save');
    const r: any = await ops.transfer(a, b, 'kısmi test', 'adm', true); expect(r.ok).toBe(true); expect(r.moved.join()).toContain('KISMİ');
    expect((await ops.directives(a)).some((d: any) => d.type === 'patch')).toBe(false); expect(await st.kvGet(`level:${a}`)).toBe(12);
    await ops.sync(a, undefined, { money: 5000, diamonds: 40, level: 9 } as any); const r2: any = await ops.transfer(a, b, 'özet testi', 'adm', true); expect(r2.moved.join()).toContain('özet değerler'); const pd = (await ops.directives(b)).find((d: any) => d.type === 'patch'); expect(pd?.params.set).toMatchObject({ money: 5000, diamonds: 40, managerLevel: 9 });
  });
});
