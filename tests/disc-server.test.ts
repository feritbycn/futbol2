import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { DiscService } from '../server/src/disc';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; // 01:00 İstanbul
const mk = async () => { const st = new MemoryStore(); const clock = { t: T0 }; const d = new DiscService(st, () => clock.t); await d.setCfg({ adsEnabled: true }); return { d, clock, st }; };
const watch = async (d: DiscService, uid: number, o: any) => { const s: any = await d.start(uid, o); if (s.error) return s; return d.commit(uid, s.nonce); };

describe('sunucu reklam hakları', () => {
  it('sarı 1 reklam, ikinci sarı 2 reklam, kırmızı 3 reklam; ilerleme sunucuda tutulur', async () => {
    const { d } = await mk(); expect(await watch(d, 1, { cat: 'penalty', pid: 'a', pen: 'a:1', kind: 'yellowAcc' })).toMatchObject({ ok: true, reduced: true });
    expect(await watch(d, 1, { cat: 'penalty', pid: 'b', pen: 'b:1', kind: 'secondYellow' })).toMatchObject({ ok: true, reduced: false, progress: 1, need: 2 });
    expect((await d.me(1)).progress['b:1']).toBe(1); expect(await watch(d, 1, { cat: 'penalty', pid: 'b', pen: 'b:1', kind: 'secondYellow' })).toMatchObject({ ok: true, reduced: true }); expect(await watch(d, 1, { cat: 'penalty', pid: 'b', pen: 'b:1', kind: 'secondYellow' })).toMatchObject({ error: 'penalty_daily_limit' });
  });
  it('ağır ceza reklamla açılmaz; resmi klan modunda sportif reklam yok', async () => {
    const { d } = await mk(); expect(await watch(d, 1, { cat: 'penalty', pid: 'a', pen: 'a:9', kind: 'redSevere' })).toMatchObject({ error: 'not_removable_by_ad' });
    expect(await d.start(1, { cat: 'fitness', pid: 'a', official: true })).toMatchObject({ error: 'official_forbidden' });
  });
  it('yarım kalan reklam hak tüketmez; aynı nonce iki kez ödül vermez; tx tekrarı reddedilir', async () => {
    const { d } = await mk(); const s: any = await d.start(1, { cat: 'fitness', pid: 'a' }); expect((await d.me(1)).total).toBe(0); // başlatıldı ama tamamlanmadı
    expect(await d.commit(1, s.nonce, 'tx1')).toMatchObject({ ok: true }); expect(await d.commit(1, s.nonce)).toMatchObject({ error: 'duplicate' });
    const s2: any = await d.start(1, { cat: 'morale', pid: 'a' }); expect(await d.commit(1, s2.nonce, 'tx1')).toMatchObject({ error: 'duplicate' }); expect((await d.me(1)).total).toBe(1);
    expect(await d.commit(1, 'x'.repeat(16))).toMatchObject({ error: 'unknown_nonce' });
  });
  it('süresi dolan nonce ödül vermez', async () => { const { d, clock } = await mk(); const s: any = await d.start(1, { cat: 'health', pid: 'a' }); clock.t += 11 * 60_000; expect(await d.commit(1, s.nonce)).toMatchObject({ error: 'expired' }); expect((await d.me(1)).total).toBe(0); });
  it('limitler: kategori 5/2/3/2, toplam 10, günde 2 oyuncu, oyuncu başına günde 1 kondisyon', async () => {
    const { d } = await mk(); expect(await watch(d, 1, { cat: 'fitness', pid: 'p1' })).toMatchObject({ ok: true }); expect(await watch(d, 1, { cat: 'fitness', pid: 'p1' })).toMatchObject({ error: 'player_once' });
    await watch(d, 1, { cat: 'fitness', pid: 'p2' }); await watch(d, 1, { cat: 'fitness', pid: 'p3' }); expect(await watch(d, 1, { cat: 'fitness', pid: 'p4' })).toMatchObject({ error: 'category_limit' });
    await watch(d, 1, { cat: 'health', pid: 'h1' }); await watch(d, 1, { cat: 'health', pid: 'h2' }); expect(await watch(d, 1, { cat: 'health', pid: 'h3' })).toMatchObject({ error: 'category_limit' });
    const e = await mk(); await watch(e.d, 2, { cat: 'penalty', pid: 'a', pen: 'a:1', kind: 'yellowAcc' }); await watch(e.d, 2, { cat: 'penalty', pid: 'b', pen: 'b:1', kind: 'yellowAcc' }); expect(await watch(e.d, 2, { cat: 'penalty', pid: 'c', pen: 'c:1', kind: 'yellowAcc' })).toMatchObject({ error: 'player_limit' });
    const f = await mk(); for (let i = 0; i < 5; i++) await watch(f.d, 3, { cat: 'penalty', pid: i < 2 ? 'a' : 'b', pen: `p${i}`, kind: 'yellowAcc' }); expect((await f.d.me(3)).cats.penalty).toBeLessThanOrEqual(5);
    const g = await mk(); let ok = 0; for (const c of ['health', 'health', 'fitness', 'fitness', 'fitness', 'morale', 'morale', 'training', 'training', 'stadium', 'stadium', 'scout'] as const) { const r: any = await watch(g.d, 4, { cat: c, pid: `${c}${ok}` }); if (r.ok) ok++; } expect(ok).toBe(10); expect((await g.d.me(4)).total).toBe(10);
  });
  it('günlük yenilenme gerçek sunucu saatine bağlı (İstanbul 00:00); oyun takvimi/istemci saati etkisiz; ilerleme günler arası kalır', async () => {
    const { d, clock } = await mk(); for (const c of ['training', 'training']) await watch(d, 1, { cat: c, pid: 'x' }); expect(await watch(d, 1, { cat: 'training', pid: 'x' })).toMatchObject({ error: 'category_limit' });
    await watch(d, 1, { cat: 'penalty', pid: 'r', pen: 'r:1', kind: 'redNormal' }); clock.t += 30 * 60_000; expect(await watch(d, 1, { cat: 'training', pid: 'x' })).toMatchObject({ error: 'category_limit' });
    clock.t += 24 * 3600_000; expect((await d.me(1)).total).toBe(0); expect((await d.me(1)).progress['r:1']).toBe(1); expect(await watch(d, 1, { cat: 'training', pid: 'x' })).toMatchObject({ ok: true });
    await d.closePenalty(1, 'r:1'); expect((await d.me(1)).progress['r:1']).toBeUndefined();
  });
  it('admin ayarı: reklam kapalıyken ödül yok; limit ve gereken reklam sayısı değiştirilebilir', async () => {
    const st = new MemoryStore(); const d = new DiscService(st, () => T0); expect(await d.start(1, { cat: 'fitness', pid: 'a' })).toMatchObject({ error: 'ads_disabled' });
    await d.setCfg({ adsEnabled: true, limits: { fitness: 1 }, adsRequired: { yellowAcc: 2 } }); expect(await watch(d, 1, { cat: 'penalty', pid: 'a', pen: 'a:1', kind: 'yellowAcc' })).toMatchObject({ reduced: false, need: 2 });
    await watch(d, 1, { cat: 'fitness', pid: 'a' }); expect(await watch(d, 1, { cat: 'fitness', pid: 'b' })).toMatchObject({ error: 'category_limit' });
  });
});

describe('resmi klan ayrımı ve yönetim istatistiği', () => {
  it('sunucu, kullanıcı resmi klan savaşındaysa sportif reklamı reddeder (istemci bayrağı gerekmez); kişisel kategori etkilenmez', async () => {
    const st = new MemoryStore(); const clock = { t: T0 }; const official = new Set<number>([7]); const d = new DiscService(st, () => clock.t, async (u) => official.has(u)); await d.setCfg({ adsEnabled: true });
    for (const cat of ['penalty', 'health', 'fitness', 'morale', 'training'] as const) expect(await d.start(7, { cat, pid: 'a', pen: 'a:1', kind: 'yellowAcc' })).toMatchObject({ error: 'official_forbidden' });
    expect(await d.start(7, { cat: 'stadium', pid: 'x' })).toHaveProperty('nonce'); expect(await d.start(8, { cat: 'fitness', pid: 'a' })).toHaveProperty('nonce'); official.delete(7); expect(await d.start(7, { cat: 'fitness', pid: 'a' })).toHaveProperty('nonce');
  });
  it('istatistik: tamamlanma oranı, kategori sayıları, azaltılan ceza; şüpheli denemeler listelenir', async () => {
    const { d } = await mk(); await watch(d, 1, { cat: 'penalty', pid: 'a', pen: 'a:1', kind: 'yellowAcc' }); await watch(d, 1, { cat: 'fitness', pid: 'b' }); await d.start(2, { cat: 'health', pid: 'h' }); // tamamlanmayan
    await d.commit(1, 'z'.repeat(16)); await d.commit(1, 'y'.repeat(16)); const st = await d.stats();
    expect(st.today.starts).toBe(3); expect(st.today.commits).toBe(2); expect(st.today.completionRate).toBe(67); expect(st.today.reduced).toBe(1); expect(st.today.cats).toMatchObject({ penalty: 1, fitness: 1 }); expect(st.month.commits).toBe(2); expect(st.today.rejects).toBe(2);
    const sus = await d.suspects(); expect(sus[0]).toMatchObject({ uid: 1, n: 2 }); expect(st.note).toContain('yerel');
  });
});

describe('ek aşama 1: ayar eşitleme ve klan reklamı toplamı', () => {
  it('klan reklamı genel günlük 10 toplamına dahildir (iki yönde)', async () => {
    const { d, st } = await mk(); const day = S.istDay(T0); await st.kvPut('adday:1', { day, n: 1, pending: {} });
    expect((await d.me(1)).total).toBe(1); expect((await d.me(1)).clanAds).toBe(1);
    let ok = 0; for (const c of ['health', 'health', 'fitness', 'fitness', 'fitness', 'morale', 'morale', 'training', 'training', 'stadium', 'stadium'] as const) { const r: any = await watch(d, 1, { cat: c, pid: `${c}${ok}` }); if (r.ok) ok++; } expect(ok).toBe(9); // 9 + klan 1 = 10
    // ters yön: disc toplamı doluysa klan reklamı başlatılamaz
    const { ClanService } = await import('../server/src/clan'); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t);
    await st.kvPut('disc:2', { day, total: 10, cats: {}, players: [], byTarget: {}, pen: {}, penDay: {}, pend: {}, done: [], log: [] }); expect(await svc.adStart(2)).toMatchObject({ error: 'total_limit' });
  });
  it('admin ayarı /api/disc/cfg ile oyuna ulaşır (fiyat, etki, ürün kapatma)', async () => {
    const { d } = await mk(); await d.setCfg({ prices: { yellowPardon: 12, treatPro: 55 }, enabled: { speed1: false }, effects: { energySmall: 15 }, moraleProdCap: 70 });
    const c = await d.cfg(); expect(c.prices.yellowPardon).toBe(12); expect(c.prices.treatPro).toBe(55); expect(c.enabled.speed1).toBe(false); expect(c.effects.energySmall).toBe(15); expect(c.moraleProdCap).toBe(70); expect(c.prices.redReduce).toBe(20);
  });
});

describe('ek aşama 2: envanter yedeği ve ürün istatistikleri', () => {
  it('yedek yazılır/okunur (yeni cihaz), eski sürüm ve geçersiz envanter reddedilir', async () => {
    const { d } = await mk(); expect(await d.backupGet(5)).toMatchObject({ seq: 0, verified: false });
    expect(await d.backupPut(5, { seq: 3, inv: { yellowPardon: 2, treatPro: 1 }, hist: [{ id: 'T00003', t: 1, ty: 'buy', msg: 'yellowPardon', diamonds: 10 }], appealsUsed: ['a:1'] })).toMatchObject({ ok: true, seq: 3 });
    const g = await d.backupGet(5); expect(g.inv).toMatchObject({ yellowPardon: 2, treatPro: 1 }); expect(g.hist[0].id).toBe('T00003'); expect(g.appealsUsed).toEqual(['a:1']);
    expect(await d.backupPut(5, { seq: 2, inv: { yellowPardon: 9 } })).toMatchObject({ error: 'stale' }); expect(await d.backupPut(5, { seq: 4, inv: { yellowPardon: -1 } })).toMatchObject({ error: 'invalid' }); expect(await d.backupPut(5, { seq: 4, inv: { yellowPardon: 5000 } })).toMatchObject({ error: 'invalid' }); expect(await d.backupPut(5, { seq: 4 })).toMatchObject({ error: 'invalid' });
    expect((await d.backupGet(5)).inv.yellowPardon).toBe(2); expect((await d.backupGet(6)).inv).toEqual({}); // başka hesabın yedeği ayrı
  });
  it('admin ürün istatistikleri: en çok alınan, harcanan elmas, kullanılan ürün; aynı olay iki kez sayılmaz', async () => {
    const { d } = await mk(); const evs = [{ n: 1, ty: 'buy', msg: 'yellowPardon', diamonds: 10 }, { n: 2, ty: 'buy', msg: 'yellowPardon', diamonds: 10 }, { n: 3, ty: 'buy', msg: 'treatPro', diamonds: 50 }, { n: 4, ty: 'product', msg: 'yellowPardon' }, { n: 5, ty: 'buy', msg: 'bogus', diamonds: 999 }];
    await d.backupPut(1, { seq: 5, inv: {}, events: evs }); await d.backupPut(1, { seq: 6, inv: {}, events: evs }); // tekrar gönderim
    const st = await d.stats(); expect(st.today.bought).toEqual({ yellowPardon: 2, treatPro: 1 }); expect(st.today.diamonds).toBe(70); expect(st.today.used).toEqual({ yellowPardon: 1 }); expect(st.today.topProduct).toBe('yellowPardon'); expect(st.today.usedTotal).toBe(1); expect(st.month.diamonds).toBe(70); expect(st.note).toContain('istemci bildirimli');
  });
});
