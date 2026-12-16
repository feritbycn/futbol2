import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService, type AutoCfg } from '../server/src/war';

const MIN = 60_000, DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; // pazartesi 12:00 İstanbul
const CFG: AutoCfg = { enabled: true, minMin: 10, maxMin: 30, size: 5, perDay: 8, selectReal: true };
const SIMS = Array.from({ length: 8 }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 2 + (i % 3), members: 12 }));
function mk(store = new MemoryStore(), clock = { t: T0 }) { const svc = new ClanService(store, () => clock.t); const war = new WarService(svc, store, () => clock.t); war.sims = { list: async () => SIMS.slice() }; return { store, clock, svc, war }; }
type W = ReturnType<typeof mk>;
/** Gerçek (dönüşmemiş) klan: lider + (n-1) üye; üyelere klan bakiyesi için kazanç verilir. */
async function realClan(w: W, n: number, tag = 'RLK') { const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await w.store.createUser({ username: `r${tag}${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await w.svc.createClan(us[0], `r${tag}0`, { name: `Gerçek ${tag}`, tag, joinMode: 'open' }); for (let i = 1; i < n; i++) await w.svc.join(us[i], `r${tag}${i}`, c.id); return { id: c.id as number, us }; }

describe('Bağış sınırları', () => {
  it('100 altın altı ve 1.000 üstü reddedilir; günlük 3.000, haftalık 21.000 sunucuda denetlenir; gün/hafta değişince sıfırlanır', async () => {
    const w = mk(); const { us } = await realClan(w, 2); const u = us[1]; await w.svc.creditWallet(u, 100_000, 'earned', 'k0');
    expect((await w.svc.donate(u, 99)) as any).toMatchObject({ error: 'invalid_amount' }); expect((await w.svc.donate(u, 1001)) as any).toMatchObject({ error: 'donate_max' });
    for (let i = 0; i < 3; i++) expect((await w.svc.donate(u, 1000, `a${i}`)) as any).toMatchObject({ ok: true });
    expect((await w.svc.donate(u, 100, 'a9')) as any).toMatchObject({ error: 'donate_daily_limit' });
    const tk = await w.svc.tasksView(u); expect((tk as any).donate).toMatchObject({ min: 100, max: 1000, daily: 3000, weekly: 21000, leftDay: 0 });
    for (let d = 1; d <= 6; d++) { w.clock.t += DAY; for (let i = 0; i < 3; i++) expect((await w.svc.donate(u, 1000, `d${d}${i}`)) as any).toMatchObject({ ok: true }); } // pzt..cmt: toplam 21.000
    w.clock.t += 0; expect((await w.svc.donate(u, 100, 'wk')) as any).toMatchObject({ error: expect.stringMatching(/donate_(daily|weekly)_limit/) });
    w.clock.t += DAY; expect((await w.svc.donate(u, 500, 'nextwk')) as any).toMatchObject({ ok: true }); // pazartesi: hem gün hem hafta sıfırlandı
  });
  it('aynı istek anahtarı tekrar gönderilirse çift sayılmaz; yönetim ayarı sınırları değiştirir', async () => {
    const w = mk(); const { us } = await realClan(w, 2); const u = us[1]; await w.svc.creditWallet(u, 50_000, 'earned', 'k1');
    await w.svc.donate(u, 1000, 'same'); const r = (await w.svc.donate(u, 1000, 'same')) as any; expect(r.replay).toBe(true); expect(((await w.svc.tasksView(u)) as any).donate.usedDay).toBe(1000);
    await w.svc.setCfg({ donate: { max: 2000, daily: 4000 } }, 'admin'); expect((await w.svc.donate(u, 2000, 'big')) as any).toMatchObject({ ok: true });
  });
});

describe('Klan yetkileri', () => {
  it('normal üye savaş başlatamaz/ekip kaydedemez; lider yetki verince yapabilir, geri alınca yine yapamaz; yetki /clan/me perms içinde', async () => {
    const w = mk(); const { us } = await realClan(w, 10); const [lead, a] = us;
    expect(await w.war.queueWar(a, 5)).toMatchObject({ error: 'forbidden' }); expect(await w.war.saveDrafts(a, [{ size: 5, roster: [] }])).toMatchObject({ error: 'forbidden' }); expect(await w.war.setAuto(a, { on: true })).toMatchObject({ error: 'forbidden' });
    const me = (await w.war.me(a)) as any; expect(me.canWar).toBe(false); expect(me.drafts).toEqual([]);
    expect(await w.svc.setPerm(a, a, 'war', true)).toMatchObject({ error: 'forbidden' }); // üye kendine yetki veremez
    expect(await w.svc.setPerm(lead, a, 'war', true)).toMatchObject({ ok: true }); expect(w.svc.permsOf((await w.svc.clanOf(a))!, a)).toContain('war');
    expect(await w.war.queueWar(a, 5)).toMatchObject({ ok: true }); expect(((await w.war.me(a)) as any).canWar).toBe(true);
    expect(await w.svc.setPerm(lead, a, 'war', false)).toMatchObject({ ok: true }); expect(await w.war.queueWar(a, 5)).toMatchObject({ error: expect.stringMatching(/forbidden/) });
    expect(await w.svc.setPerm(lead, lead, 'war', false)).toMatchObject({ error: 'bad_target' }); expect(await w.svc.setPerm(lead, a, 'x' as any, true)).toMatchObject({ error: 'bad_perm' });
  });
  it('genel yetkiler klan yetkilerinden bağımsız: başvuru onayı yetkisi verilen üye başvuruları görebilir, kasadan harcama yapamaz', async () => {
    const w = mk(); const { us } = await realClan(w, 3); const [lead, a] = us; await w.svc.setPerm(lead, a, 'approve', true); const c = (await w.svc.clanOf(a))!;
    expect(w.svc.can(c, a, 'approve')).toBe(true); expect(w.svc.can(c, a, 'spend')).toBe(false); expect(w.svc.can(c, a, 'kick')).toBe(false); expect(w.svc.can(c, lead, 'war')).toBe(true);
    await w.svc.setPerm(lead, a, 'approve', false); expect(w.svc.can((await w.svc.clanOf(a))!, a, 'approve')).toBe(false);
  });
});

describe('Manuel savaş modu', () => {
  it('ekip taslağı kaydedilir, savaşa gönderilince kadro kilitlenir; arama iptal edilince düzenlenir; eksik/yabancı kadro reddedilir', async () => {
    const w = mk(); const { us } = await realClan(w, 12); const [lead] = us; const r = (await w.war.saveDrafts(lead, [{ name: 'Ekip 1', size: 5, roster: us.slice(0, 5) }, { name: 'Ekip 2', size: 5, roster: us.slice(5, 10) }])) as any; expect(r.ok).toBe(true); const [t1, t2] = r.teams;
    expect(await w.war.queueWar(lead, 5, us.slice(0, 4), t1.id)).toMatchObject({ error: 'bad_roster' }); expect(await w.war.queueWar(lead, 5, [...us.slice(0, 4), 999999], t1.id)).toMatchObject({ error: 'bad_roster' });
    const q = (await w.war.queueWar(lead, 5, t1.roster, t1.id)) as any; expect(q.ok).toBe(true);
    expect(await w.war.queueWar(lead, 5, t1.roster, t1.id)).toMatchObject({ error: expect.stringMatching(/locked|player_busy/) });
    expect(await w.war.saveDrafts(lead, [{ id: t1.id, name: 'Ekip 1', size: 5, roster: [...us.slice(1, 5), us[10]] }, { id: t2.id, name: 'Ekip 2', size: 5, roster: t2.roster }])).toMatchObject({ error: 'locked' });
    expect(await w.war.saveDrafts(lead, [{ id: t2.id, name: 'Ekip 2', size: 5, roster: t2.roster }])).toMatchObject({ error: 'locked' }); // aramadaki ekip silinemez
    const me = (await w.war.me(lead)) as any; expect(me.drafts.find((d: any) => d.id === t1.id).queued).toBe(true); expect(me.drafts.find((d: any) => d.id === t2.id).queued).toBe(false);
    expect(await w.war.queueWar(lead, 5, t2.roster.slice(0, 4).concat(us[0]), t2.id)).toMatchObject({ error: expect.any(String) }); // aynı oyuncu iki ekipte olamaz
    expect(await w.war.cancelQueue(lead, q.id)).toMatchObject({ ok: true });
    expect(await w.war.saveDrafts(lead, [{ id: t1.id, name: 'Yeni ad', size: 5, roster: [...us.slice(1, 5), us[10]] }, { id: t2.id, name: 'Ekip 2', size: 5, roster: t2.roster }])).toMatchObject({ ok: true });
  });
  it('eşleşme kesinleştikten sonra kadro değiştirilemez (zayıf kadroyla eşleşip güçlü ekleme istismarı)', async () => {
    const w = mk(); const a = await realClan(w, 6, 'AAA'); const b = await realClan(w, 6, 'BBB'); await w.war.queueWar(a.us[0], 5); await w.war.queueWar(b.us[0], 5); const made = await w.war.matchmake(); expect(made.length).toBe(1);
    expect(await w.war.setRoster(a.us[0], made[0], [a.us[1], a.us[2], a.us[3], a.us[4], a.us[5]])).toMatchObject({ error: 'locked' });
  });
  it('otomatik kapalıyken (varsayılan) gerçek klan kendiliğinden savaş açmaz; açılınca ekip kurar, kapanınca eşleşmemiş otomatik ekip dağılır', async () => {
    const w = mk(); const { id, us } = await realClan(w, 12); for (let i = 0; i < 120; i++) { w.clock.t += MIN; await w.war.autoTick({ ...CFG, enabled: false }); } expect(await w.war.drafts(id)).toEqual([]); expect(((await w.store.kvGet(`warclan:${id}`)) as any)?.queues || []).toHaveLength(0);
    expect(await w.war.setAuto(us[0], { on: true, size: 5, waitMin: 5, maxTeams: 1, perDay: 3 })).toMatchObject({ ok: true }); let made = 0; for (let i = 0; i < 90 && !made; i++) { w.clock.t += MIN; made += (await w.war.autoTick({ ...CFG, enabled: false })).length; } expect(made).toBeGreaterThan(0);
    const q = ((await w.store.kvGet(`warclan:${id}`)) as any).queues[0]; expect(q.auto).toBe(true); expect(q.roster).toHaveLength(5); expect(new Set(q.roster).size).toBe(5);
    expect(await w.war.setAuto(us[0], { on: false })).toMatchObject({ ok: true }); expect(((await w.store.kvGet(`warclan:${id}`)) as any).queues).toHaveLength(0);
  }, 60_000);
  it('liderin ayarı yönetim sınırlarını aşamaz; yetkisiz kullanıcı ayar yapamaz; 7 üyeli klan 10v10 kuramaz (eksik kadro yok)', async () => {
    const w = mk(); await w.svc.setCfg({ war: { maxActive: 2, perDay: 6, autoMinWait: 10 } }, 'admin'); const { id, us } = await realClan(w, 7);
    const r = (await w.war.setAuto(us[0], { on: true, size: 10, maxTeams: 9, perDay: 99, waitMin: 1, from: 8, to: 22 })) as any; expect(r.auto).toMatchObject({ maxTeams: 2, perDay: 6, waitMin: 10, from: 8, to: 22 });
    for (let i = 0; i < 200; i++) { w.clock.t += MIN; await w.war.autoTick({ ...CFG, enabled: false }); } expect(((await w.store.kvGet(`warclan:${id}`)) as any).queues || []).toHaveLength(0); // 10v10 istendi ama 7 üye var → savaş yok
    expect(await w.war.setAuto(us[1], { on: false })).toMatchObject({ error: 'forbidden' });
  }, 60_000);
  it('çalışma saatleri dışında otomatik ekip kurulmaz; savaş sonrası bekleme uygulanır; yönetim tek klan için kapatabilir', async () => {
    const w = mk(); const { id, us } = await realClan(w, 12); await w.war.setAuto(us[0], { on: true, size: 5, from: 0, to: 6, waitMin: 5, maxTeams: 2, perDay: 8 }); // T0 = 12:00 → pencere dışı
    let made = 0; for (let i = 0; i < 120; i++) { w.clock.t += MIN; made += (await w.war.autoTick({ ...CFG, enabled: false })).length; } expect(made).toBe(0);
    await w.war.setAuto(us[0], { from: 0, to: 0 }); await w.war.adminSetClanAuto(id, true); for (let i = 0; i < 120; i++) { w.clock.t += MIN; made += (await w.war.autoTick({ ...CFG, enabled: false })).length; } expect(made).toBe(0); // yönetim kapattı
    await w.war.adminSetClanAuto(id, false); for (let i = 0; i < 120 && !made; i++) { w.clock.t += MIN; made += (await w.war.autoTick({ ...CFG, enabled: false })).length; } expect(made).toBeGreaterThan(0);
  }, 60_000);
  it('dengeli rotasyon: 20 uygun üyeli klanda arka arkaya kurulan ekipler aynı üyeleri seçmez; savaşa katılmak istemeyen seçilmez', async () => {
    const w = mk(); const { id, us } = await realClan(w, 20); await w.war.setAutoPick(us[3], false); await w.war.setAuto(us[0], { on: true, size: 5, waitMin: 5, maxTeams: 2, perDay: 8 });
    const rosters: number[][] = []; for (let i = 0; i < 400 && rosters.length < 3; i++) { w.clock.t += MIN; if ((await w.war.autoTick({ ...CFG, enabled: false })).length) { const q = ((await w.store.kvGet(`warclan:${id}`)) as any).queues.filter((x: any) => x.auto).pop(); rosters.push(q.roster); const v = (await w.store.kvGet(`warclan:${id}`)) as any; v.queues = v.queues.filter((x: any) => x.id !== q.id); await w.store.kvPut(`warclan:${id}`, v); for (const u of q.roster) await w.store.kvPut(`warpart:${u}:${S.weekKey(w.clock.t)}`, { ids: ['X'] }); } }
    expect(rosters.length).toBe(3); expect(rosters.flat().includes(us[3])).toBe(false); expect(new Set(rosters[0].concat(rosters[1])).size).toBe(10); // ilk iki ekip kesişmez (rotasyon)
  }, 120_000);
});

describe('Yapay zekâ klanları: başlangıç savaş verisi', () => {
  async function seedAll(w: W) { const p = await w.war.seedPlan(); let guard = 0; while ((await w.war.seedStep(10)).left > 0 && guard++ < 200); return p; }
  it('plan aralıklara uyar, savaşlar kaynak etiketli ve iki klanın geçmişine tutarlı işlenir; istatistikler matematiksel tutarlı; altın/kasa yok', async () => {
    const w = mk(); await w.war.setSeedCfg({ strong: [3, 4], mid: [2, 3], low: [1, 2], days: 14 }); await w.war.seedStep(0); const p = await w.war.seedPlan(); expect(p.wars).toBe(0); // ilk otomatik kurulum zaten planladı
    let g = 0; while ((await w.war.seedStep(10)).left > 0 && g++ < 100);
    let total = 0; for (let n = 1; n <= 8; n++) { const sums = await w.war.log.sums(-n); total += sums.length; expect(sums.length).toBeGreaterThanOrEqual(1); expect(sums.length).toBeLessThanOrEqual(5);
      const wins = sums.filter((x) => x.r === 'W').length, dr = sums.filter((x) => x.r === 'D').length, ls = sums.filter((x) => x.r === 'L').length; expect(wins + dr + ls).toBe(sums.length);
      const doc = (await w.store.kvGet(`simwar:${n}`)) as any; expect(doc.played).toBe(sums.length); expect(doc.w).toBe(wins); expect(doc.gf - doc.ga).toBe(sums.reduce((s, x) => s + x.gf - x.ga, 0)); }
    const wars = (await Promise.all((await w.war.log.sums(-1)).map((x) => w.war.getWar(x.i)))).filter(Boolean) as any[]; for (const x of wars) { expect(x.src).toBe('seed'); expect(x.status).toBe('done'); expect(x.settled).toBe(true); expect(x.paid.a.g + x.paid.b.g).toBe(0); expect(x.matches.length).toBe(x.size); expect(x.endAt).toBeLessThan(w.clock.t);
      const other = x.a === -1 ? x.b : x.a; expect((await w.war.log.sums(other)).some((s) => s.i === x.id)).toBe(true); /* aynı savaş iki klanın geçmişinde */ const a = (await w.war.log.sums(x.a)).find((s) => s.i === x.id)!, b = (await w.war.log.sums(x.b)).find((s) => s.i === x.id)!; expect(a.gf).toBe(b.ga); expect(a.ga).toBe(b.gf); expect(a.r === 'W' ? 'L' : a.r === 'L' ? 'W' : 'D').toBe(b.r); }
    expect(total % 2).toBe(0); // her savaş iki klana yazıldı
    const h = await w.war.history(-1, 50); expect(h.items.length).toBeGreaterThan(0); expect(h.items.every((x: any) => x.result)).toBe(true);
  }, 180_000);
  it('tekrarlanmaz: yeniden başlatma/ikinci çalıştırma yeni savaş üretmez; admin klan bazında sayı verince yalnız o klana eklenir; yeniden hesap aynı sonucu verir', async () => {
    const w = mk(); await w.war.setSeedCfg({ strong: [2, 2], mid: [2, 2], low: [2, 2], days: 7 }); let g = 0; while ((await w.war.seedStep(20)).left > 0 && g++ < 100); const before = JSON.stringify(await Promise.all([1, 2, 3].map((n) => w.war.log.sums(-n))));
    const w2 = mk(w.store, w.clock); w2.war.sims = { list: async () => SIMS.slice() }; for (let i = 0; i < 5; i++) await w2.war.seedStep(20); expect(JSON.stringify(await Promise.all([1, 2, 3].map((n) => w2.war.log.sums(-n))))).toBe(before);
    const doc1 = JSON.stringify(await w.store.kvGet('simwar:2')); const rc = await w2.war.seedRecalc(); expect(rc.clans).toBe(8); expect(JSON.stringify(await w.store.kvGet('simwar:2'))).toBe(doc1);
    const n0 = (await w.war.log.sums(-5)).length; expect((await w.war.seedPlan(5, 3)).wars).toBe(3); g = 0; while ((await w.war.seedStep(20)).left > 0 && g++ < 100); expect((await w.war.log.sums(-5)).length).toBeGreaterThanOrEqual(n0 + 3);
  }, 180_000);
  it('haftalık istatistik yalnız geçerli haftanın savaşlarını, tüm zamanlar hepsini kapsar; hafta yenilenince geçmiş silinmez; sonraki savaşlar normal devam eder; gerçek klan geçmişi değişmez', async () => {
    const w = mk(); const real = await realClan(w, 8, 'RRR'); const rb = JSON.stringify(await w.war.log.sums(real.id)); await w.war.setSeedCfg({ strong: [6, 6], mid: [6, 6], low: [6, 6], days: 21 }); let g = 0; while ((await w.war.seedStep(20)).left > 0 && g++ < 100);
    const wk = S.weekKey(w.clock.t); const sums = await w.war.log.sums(-1); const inWk = sums.filter((x) => x.wk === wk).length; expect(sums.length).toBeGreaterThan(inWk); expect(sums.some((x) => x.wk !== wk)).toBe(true);
    expect(JSON.stringify(await w.war.log.sums(real.id))).toBe(rb); expect(await w.store.kvGet(`warclan:${real.id}`)).toBeUndefined();
    w.clock.t += 7 * DAY; expect((await w.war.log.sums(-1)).length).toBe(sums.length); // hafta yenilendi: kayıtlar silinmedi
    for (let i = 0; i < 200; i++) { w.clock.t += MIN; await w.war.autoTick(CFG); await w.war.matchmake(); await w.war.advance(); } const after = await w.war.log.sums(-1); expect(after.length).toBeGreaterThanOrEqual(sums.length);
    const newer = (await Promise.all(after.filter((x) => !sums.some((y) => y.i === x.i)).map((x) => w.war.getWar(x.i)))).filter(Boolean) as any[]; for (const x of newer) expect(x.src).toBeUndefined(); // sonraki savaşlar gerçek otomatik savaş
  }, 240_000);
});
