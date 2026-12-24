import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AutoWar, AW_DEFAULTS } from '../server/src/autoWar';
import { PlayerOps } from '../server/src/adminOps';

type St = 'done' | 'live' | 'none';
/** Birim düzenek: gerçek depo + AutoWar; savaş kayıtları tabloda. crash(k): anahtarı k ile başlayan sıradaki yazmadan HEMEN ÖNCE sunucu ölür. */
const mkUnit = async (o: { diamonds?: number; pack?: string; max?: number; clans?: number[]; renew?: boolean } = {}) => {
  const store = new MemoryStore(); const clock = { t: 1_760_000_000_000 }; const wars: Record<string, St> = {}; const live: { id: string; clans: number[] }[] = []; const sent: string[] = []; let kicks = 0; const gone = new Set<number>(); let die = '';
  const wrap = (m: 'kvPut' | 'kvUpdate' | 'kvPutIfAbsent') => { const f = (store as any)[m].bind(store); (store as any)[m] = async (k: string, ...a: any[]) => { if (die && k.startsWith(die)) { die = ''; throw new Error('ÇÖKME'); } return f(k, ...a); }; }; (['kvPut', 'kvUpdate', 'kvPutIfAbsent'] as const).forEach(wrap);
  const ids = o.clans || [5]; const clanOf = (id: number): any => ({ id, name: `K${id}`, tag: 'K', members: { [id * 10]: { userId: id * 10 } } });
  const boot = () => { const a = new AutoWar(store, { can: () => true, getClan: async (id) => (ids.includes(id) && !gone.has(id) ? clanOf(id) : undefined), clanOf: async (u) => clanOf(u / 10) }, () => clock.t); a.warOf = async (_c, id) => wars[id] || 'none'; a.liveWars = async () => live; a.notify = async (_u, _k, t) => { sent.push(t); }; a.kick = () => { kicks++; }; return a; };
  const aw = boot(); for (const id of ids) { await store.kvPut(`prof:${id * 10}`, { diamonds: o.diamonds ?? 100_000, at: 1 }); expect((await aw.buy(id * 10, { packId: o.pack || 'p1', opId: `opopopop${id}`, renew: o.renew ?? true, maxRenew: o.max ?? 0 })).ok).toBe(true); }
  const st = async (id = 5) => (await store.kvGet(`autowar:c:${id}`)) as any; const bal = async (id = 5) => (await boot().available(id * 10)).balance; let seq = 0;
  const war = async (a: AutoWar, id = 5, end = true) => { const w = `W${++seq}`; wars[w] = 'live'; await a.consume(id, w); if (end) { wars[w] = 'done'; await a.complete(id, w); } return w; };
  return { store, clock, wars, live, sent, gone, boot, aw, st, bal, war, crash: (k: string) => { die = k; }, kicks: () => kicks };
};
const quiet = async <T,>(f: () => Promise<T>) => { const e = console.error; console.error = () => undefined; try { return await f(); } finally { console.error = e; } };

describe('V4.3.224 sınırsız yenileme ve sayaçlar', () => {
  for (const n of [5, 10, 50, 100]) it(`arka arkaya ${n} yenileme: durmaz, her paket bir kez ödenir`, async () => {
    const x = await mkUnit(); for (let i = 0; i < n; i++) { const w = await x.war(x.boot()); await x.boot().consume(5, w); await x.boot().complete(5, w); } // her olay iki kez gelir
    const s = await x.st(); expect(s).toMatchObject({ renewals: n, left: 1, completed: n, spent: (n + 1) * 3 }); expect(s.renew).toMatchObject({ on: true, status: 'ok', count: n }); expect(await x.bal()).toBe(100_000 - (n + 1) * 3); expect(x.kicks()).toBeGreaterThanOrEqual(n);
  });
  it('100 × 50 savaşlık paket (5.000 savaş): sayaçlar tam; süren savaş hiç silinmez; eski savaş yeniden gelirse hak düşmez', async () => {
    const x = await mkUnit({ pack: 'p50', diamonds: 1_000_000 }); const long = await x.war(x.aw, 5, false); // baştan sona süren savaş
    for (let i = 1; i < 5000; i++) { await x.war(x.aw); if (i === 400) { const s = await x.st(); expect(s).toMatchObject({ completed: 400, bought: 450, left: 49 }); expect(s.started).toContain(long); } }
    let s = await x.st(); expect(s).toMatchObject({ completed: 4999, renewals: 100, left: 50, bought: 5050 }); expect(s.started).toContain(long); expect((await x.aw.view(50) as any).state.inflight).toBe(1); expect(s.done.length).toBeLessThanOrEqual(400);
    await x.aw.consume(5, 'W2'); await x.aw.complete(5, 'W2'); x.wars[long] = 'done'; await x.aw.complete(5, long); s = await x.st(); expect(s).toMatchObject({ completed: 5000, left: 50 }); expect((await x.aw.view(50) as any).state.inflight).toBe(0); expect(await x.bal()).toBe(1_000_000 - 101 * 100);
  }, 120_000);
  it('son hak kullanılınca süren savaşlar beklenmez; hak varken fazladan paket alınmaz', async () => {
    const x = await mkUnit({ pack: 'p5' }); for (let i = 0; i < 4; i++) await x.war(x.aw, 5, false); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 1, renewals: 0 }); await x.war(x.aw, 5, false); expect(await x.st()).toMatchObject({ left: 5, renewals: 1, completed: 0 });
  });
  it('kullanıcı limiti: dolunca biter ve nedeni görünür; yeniden açılınca sayaç sıfırdan; yönetici sınırı da korunur', async () => {
    const x = await mkUnit({ max: 2 }); for (let i = 0; i < 3; i++) await x.war(x.aw); let s = await x.st(); expect(s).toMatchObject({ left: 0, renewals: 2 }); expect(s.renew).toMatchObject({ on: false, end: 'max' }); expect(((await x.aw.view(50)) as any).why.text).toBe('Yenileme limiti doldu.');
    expect((await x.aw.setRenew(50, { on: true, maxRenew: 0 })).ok).toBe(true); expect(await x.st()).toMatchObject({ left: 1, renewals: 3 }); await x.aw.setCfg({ maxRenewCap: 2 }, 'a'); await x.war(x.aw); await x.war(x.aw); s = await x.st(); expect(s.renew.end).toBe('cap'); expect(s.left).toBe(0);
  });
  it('yenileme kapatılınca satın alma durur; duraklatmada almaz, devam edince sürer', async () => {
    const x = await mkUnit(); await x.aw.setRenew(50, { on: false }); await x.war(x.aw); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 0, renewals: 0 }); await x.aw.setRenew(50, { on: true }); expect(await x.st()).toMatchObject({ left: 1, renewals: 1 });
    await x.aw.setPaused(50, true); await x.war(x.aw); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 0, renewals: 1 }); expect(((await x.aw.view(50)) as any).why.code).toBe('paused'); await x.aw.setPaused(50, false); expect(await x.st()).toMatchObject({ left: 1, renewals: 2 });
  });
  it('fiyat değişince onay mekanizması korunur', async () => {
    const x = await mkUnit(); await x.aw.setCfg({ packs: AW_DEFAULTS.packs.map((p) => (p.id === 'p1' ? { ...p, diamonds: 9 } : p)) }, 'a'); await x.war(x.aw); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 0, renewals: 0 }); expect(((await x.aw.view(50)) as any).why.code).toBe('confirm');
    expect((await x.aw.setRenew(50, { on: true })).error).toBe('confirm_required'); await x.aw.setRenew(50, { on: true, confirm: true }); expect(await x.st()).toMatchObject({ left: 1, renewals: 1, spent: 12 });
  });
});

describe('V4.3.224 sunucu kapanması ve onarım', () => {
  // Yenilemedeki her yazma adımından hemen önce çökme: işlem kaydı, hak+borç, elmas defteri, işlem kapanışı
  for (const [ad, key] of [['yenileme kaydı oluşturulurken', 'awren:'], ['hak tanımlanırken', 'autowar:c:5'], ['elmas düşümü yazılırken', 'awdeb:'], ['günlük yazılırken', 'autowar:log:5']] as const) it(`${ad} kapanırsa: takılmaz, tek hak, tek düşüm`, async () => quiet(async () => {
    const x = await mkUnit(); const s0 = await x.st(); s0.left = 0; s0.started = ['WA']; x.wars.WA = 'live'; await x.store.kvPut('autowar:c:5', s0); x.crash(key); await x.aw.tick(); // çöktü
    for (let i = 0; i < 4; i++) await x.boot().tick(); expect(await x.st()).toMatchObject({ left: 1, renewals: 1, spent: 6 }); expect((await x.st()).owed).toBeUndefined(); expect(await x.bal()).toBe(100_000 - 6); expect(((await x.store.kvGet('awdeb:50')) as any[]).length).toBe(2);
  }));
  it('eski sürüm kalıntısı: yenileme anahtarı var, elmas düşmemiş → yenilenir; düşmüşse yalnız hak verilir', async () => {
    for (const paid of [false, true]) { const x = await mkUnit(); const s = await x.st(); s.left = 0; await x.store.kvPut('autowar:c:5', s); await x.store.kvPut('awren:5:0', { at: 1, by: 50 }); if (paid) await x.store.kvUpdate<any[]>('awdeb:50', (c) => [...(c || []), { id: 'renew:5:0', uid: 50, clanId: 5, amount: 3, kind: 'renew', at: 1 }]);
      await x.boot().tick(); await x.boot().tick(); expect(await x.st()).toMatchObject({ left: 1, renewals: 1 }); expect(await x.bal()).toBe(100_000 - 6); expect((await x.aw.logOf(5)).some((l) => l.kind === 'renew_repair')).toBe(true); }
  });
  it('elmas düşmüş ama klan kapanmışsa: elmas bir kez iade edilir', async () => {
    const x = await mkUnit(); const ops = new PlayerOps(x.store, () => x.clock.t); const s = await x.st(); s.left = 0; await x.store.kvPut('autowar:c:5', s); await x.store.kvPut('awren:5:0', { at: 1, by: 50 }); await x.store.kvUpdate<any[]>('awdeb:50', (c) => [...(c || []), { id: 'renew:5:0', uid: 50, clanId: 5, amount: 3, kind: 'renew', at: 1 }]); x.gone.add(5);
    for (let i = 0; i < 3; i++) { const a = x.boot(); a.credit = (u, id, n, w) => ops.refundDiamonds(u, id, n, w); await a.tick(); } const d = await ops.pending(50); expect(d.length).toBe(1); expect(d[0].params).toEqual({ add: { diamonds: 3 } }); expect((await x.st()).left).toBe(0);
  });
  it('V4.3.222 takılması: 0/50, bildirimi kaybolmuş savaşlar → kendiliğinden kurtulur, talimat ve haklar korunur', async () => {
    const x = await mkUnit({ pack: 'p50' }); const s = await x.st(); s.left = 0; s.started = Array.from({ length: 50 }, (_, i) => `E${i}`); s.done = s.started.slice(0, 47); s.completed = 47; s.started.forEach((w: string) => { x.wars[w] = 'done'; }); await x.store.kvPut('autowar:c:5', s);
    const a = x.boot(); await a.tick(); expect(await x.st()).toMatchObject({ left: 50, renewals: 1, completed: 50 }); expect((await x.st()).renew.on).toBe(true); await a.tick(); expect(await x.st()).toMatchObject({ left: 50, renewals: 1, completed: 50 }); expect(x.kicks()).toBeGreaterThan(0);
  });
  it('hak düşümü kaydı kaybolan savaş onarılır; kaydı olmayan savaşın hakkı iade edilir', async () => {
    const x = await mkUnit({ pack: 'p5' }); x.live.push({ id: 'K1', clans: [5] }); x.wars.K1 = 'live'; await x.aw.tick(); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 4, started: ['K1'] }); await x.aw.consume(5, 'YOK'); expect((await x.st()).left).toBe(3); await x.aw.tick(); await x.aw.tick(); expect((await x.st()).left).toBe(4); await x.aw.consume(5, 'YOK'); expect((await x.st()).left).toBe(4);
  });
  it('satın alma yanıtı kaybolur / yarıda kapanırsa aynı işlem ikinci kez işlenmez', async () => quiet(async () => {
    for (const k of ['awdeb:', 'awop:']) { const x = await mkUnit({ renew: false }); x.crash(k); await expect(x.aw.buy(50, { packId: 'p5', opId: 'kayip12345' })).rejects.toThrow(); const r = await x.boot().buy(50, { packId: 'p5', opId: 'kayip12345' }); expect(r).toMatchObject({ ok: true, replay: true }); expect(await x.st()).toMatchObject({ left: 6, spent: 16 }); expect(await x.bal()).toBe(100_000 - 16); }
  }));
});

describe('V4.3.224 bakiye, bildirim, çoklu klan', () => {
  it('uzun süre çevrimdışı: 150 bekleyen düşüm de korunur, 50’şer onaylanır, bakiye tam', async () => {
    const x = await mkUnit(); for (let i = 0; i < 149; i++) await x.war(x.aw); expect(((await x.store.kvGet('awdeb:50')) as any[]).length).toBe(150); expect(await x.bal()).toBe(100_000 - 450);
    let tot = 0; for (;;) { const l = await x.aw.pendingDebits(50); if (!l.length) break; expect(l.length).toBeLessThanOrEqual(50); tot += (await x.aw.ackDebits(50, l.map((d) => d.id))).acked; } expect(tot).toBe(150); await x.store.kvPut('prof:50', { diamonds: 100_000 - 450, at: x.clock.t + 1 }); expect(await x.bal()).toBe(100_000 - 450);
  });
  it('yetersiz elmas → bekler; elmas gelince kendiliğinden devam eder', async () => {
    const x = await mkUnit({ diamonds: 4 }); await x.war(x.aw); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 0, renewals: 0 }); expect(((await x.aw.view(50)) as any).why.code).toBe('insufficient'); expect(x.sent.filter((t) => t === 'awRenewLow').length).toBe(1); await x.store.kvPut('prof:50', { diamonds: 40, at: 2 }); await x.aw.tick(); expect(await x.st()).toMatchObject({ left: 1, renewals: 1 });
  });
  it('eşitleme elmas alanını göndermezse bilinen bakiye silinmez', async () => { const st = new MemoryStore(); const o = new PlayerOps(st, () => 5); await o.sync(1, undefined, { diamonds: 700, money: 1 } as any); await o.sync(1, undefined, { money: 1 } as any); expect(((await st.kvGet('prof:1')) as any).diamonds).toBe(700); });
  it('takılan veya hata veren bildirim sistemi durdurmaz', async () => { const x = await mkUnit(); for (const f of [() => new Promise(() => undefined), async () => { throw new Error('push'); }, () => { throw new Error('push'); }]) { x.aw.notify = f as any; await x.war(x.aw); } expect(await x.st()).toMatchObject({ renewals: 3, left: 1 }); });
  it('20 klan aynı anda yeniler; birinin hatası diğerlerini durdurmaz, hatalı klan sonra kendiliğinden sürer', async () => quiet(async () => {
    const ids = Array.from({ length: 20 }, (_, i) => i + 5); const x = await mkUnit({ clans: ids }); for (const id of ids) { const s = await x.st(id); s.left = 0; await x.store.kvPut(`autowar:c:${id}`, s); } x.crash('awren:9:'); await x.aw.tick();
    for (const id of ids) if (id !== 9) expect(await x.st(id), `klan ${id}`).toMatchObject({ left: 1, renewals: 1 }); expect(((await x.aw.view(90)) as any).why.code).toBe('server_error'); await x.aw.tick(); expect(await x.st(9)).toMatchObject({ left: 1, renewals: 1 }); expect((await x.st(9)).bad).toBeUndefined();
    const y = await mkUnit({ clans: ids }); await Promise.all(ids.map((id) => y.war(y.aw, id))); for (const id of ids) { expect(await y.st(id)).toMatchObject({ renewals: 1, completed: 1 }); expect(await y.bal(id)).toBe(100_000 - 6); }
  }));
  it('yönetim listesi: bakiye, rezerv, işlem kimliği, son yenileme/hata, bekleyen düşüm, eksik kayıt, sonraki deneme; kayıtlar Türkçe', async () => {
    const x = await mkUnit({ diamonds: 7 }); x.aw.nameOf = async () => 'Ferit'; x.aw.reservedOf = async () => 2; await x.war(x.aw); await x.war(x.aw, 5, false); x.wars.W2 = 'done'; const r = (await x.aw.adminList()).clans[0]; expect(r).toMatchObject({ clanId: 5, byName: 'Ferit', by: 50, balance: 1, reserved: 2, renewals: 1, pendingDebits: 2, pendingSum: 6, missing: 1, opId: 'renew:5:0' }); expect(r.lastRenew.id).toBe('renew:5:0'); expect(r.lastFail.text).toBe('Elmas bakiyesi yetersiz');
    await x.aw.tick(); expect((await x.aw.adminList()).clans[0]).toMatchObject({ missing: 0, nextTryAt: x.clock.t + 15_000 }); const l = (await x.aw.logOf(5)).map(AutoWar.describe); expect(l.every((e) => e.kindText !== e.kind)).toBe(true);
  });
});

describe('V4.3.224 gerçek savaş motoruyla', () => {
  const MIN = 60_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; const SIMS = Array.from({ length: 6 }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 2, members: 12 }));
  it('13 üye: yenileme anında 2 bağımsız ekip arar, 3 üye bekler; manuel arama aynı anda tetiklense de üye iki yerde olmaz; savaş bitince (bildirim kaybolsa da) sürer', async () => {
    const store = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(store, () => clock.t); const war = new WarService(svc, store, () => clock.t); war.sims = { list: async () => SIMS.slice() }; const aw = new AutoWar(store, svc as any, () => clock.t);
    war.paidHook = { active: () => aw.activeClans(), consume: (c, w) => aw.consume(c, w), rights: (c) => aw.rights(c), status: (c, k, e) => aw.setWhy(c, k, e) }; aw.warOf = async (_c, id) => { const w = await war.log.get(id); return !w ? 'none' : w.status === 'done' ? 'done' : 'live'; }; aw.liveWars = () => war.paidLive(); aw.reservedOf = (c) => war.paidReserved(c); let kicked: Promise<unknown> = Promise.resolve(); aw.kick = () => (kicked = war.paidTick());
    const us: number[] = []; for (let i = 0; i < 13; i++) us.push(((await store.createUser({ username: `kl${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], 'kl0', { name: 'On Üç Klan', tag: 'ONU', joinMode: 'open' }); for (const u of us.slice(1)) await svc.join(u, `kl${us.indexOf(u)}`, c.id); await store.kvPut(`prof:${us[0]}`, { diamonds: 5000, at: clock.t });
    expect((await aw.buy(us[0], { packId: 'p5', opId: 'gercek12345', renew: true, maxRenew: 0 })).ok).toBe(true); const s0 = (await aw.state(c.id))!; s0.left = 0; await store.kvPut(`autowar:c:${c.id}`, s0); // haklar bitmiş
    await aw.tick(); await Promise.all([Promise.resolve().then(() => kicked), war.paidTick(), war.paidTick(), war.queueWar(us[0], 5)]); await kicked;
    expect((await aw.state(c.id))!).toMatchObject({ left: 5, renewals: 1 }); const v: any = await store.kvGet(`warclan:${c.id}`); const r = v.queues.flatMap((q: any) => q.roster); expect(v.queues.length).toBe(2); expect(new Set(r).size).toBe(10); expect(await war.paidReserved(c.id)).toBe(v.queues.filter((q: any) => q.paid).length); expect(await war.paidReserved(c.id)).toBeGreaterThan(0); expect((await war.log.active(c.id)).length).toBe(0); // doğrudan savaş başlamaz
    const check = async () => { const m = (await war.log.active(c.id)).filter((w) => w.status !== 'done').flatMap((w) => (w.a === c.id ? w.rosterA : w.rosterB)); const q: any = await store.kvGet(`warclan:${c.id}`); const all = [...m, ...(q.queues || []).flatMap((x: any) => x.roster)]; expect(new Set(all).size).toBe(all.length); };
    for (let i = 0; i < 900 && (await aw.state(c.id))!.renewals < 3; i++) { clock.t += 2 * MIN; await war.matchmake(); await war.advance(); if (i % 5 === 0) await aw.tick(); await war.paidTick(); await check(); } // onWarDone hiç bağlanmadı: tamamlanmalar yalnız bakımla sayılır
    const s = (await aw.state(c.id))!; expect(s.renewals).toBeGreaterThanOrEqual(3); expect(s.completed).toBeGreaterThan(5); expect(s.bought - s.left - 5 /* deneyde elle silinen 5 hak */).toBe(s.started.length); const pts = (await store.kvGet(`warall:${c.id}`)) as any; const sums = await war.log.sums(c.id); expect(pts.ids.length).toBe(new Set(pts.ids).size); expect(new Set(sums.map((q) => q.i)).size).toBe(sums.length); expect(pts.played).toBe(pts.ids.length); expect(pts.played).toBe(sums.filter((q) => pts.ids.includes(q.i)).length); // puan/galibiyet savaş başına bir kez
  }, 180_000);
});
