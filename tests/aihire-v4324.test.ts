import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire, isHireUid, HIRE_DEFAULTS } from '../server/src/aiHire';

const DAY = 86_400_000, H = 3_600_000;
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
async function world(sizes: number[]) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const hire = new AiHire(st, svc, () => clock.t); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (cid) => war.busyOf(cid);
  const sent: any[] = []; hire.notify = async (u, key, tpl, text) => { sent.push({ u, key, tpl, text }); };
  const clans: { id: number; users: number[] }[] = [];
  for (const [k, n] of sizes.entries()) { const users: number[] = []; for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `h${k}u${i}`, passHash: 'x', guest: false }); users.push(u.id); } const c: any = await svc.createClan(users[0], `h${k}u0`, { name: `HKlan${k}`, tag: `H${k}A`, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(users[i], `h${k}u${i}`, c.id); { const x = await st.kvGet(`clan:${c.id}`); x.centerLevel = 15; await st.kvPut(`clan:${c.id}`, x); /* V4.3.239: orta/Pro için klan seviyesi gerekir */ } clans.push({ id: c.id, users }); }
  const fund = async (id: number, v: number) => { const c = await st.kvGet(`clan:${id}`); c.balance = v; await st.kvPut(`clan:${id}`, c); };
  const bal = async (id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
  const lvl = async (id: number, l: number) => { const c = await st.kvGet(`clan:${id}`); c.centerLevel = l; await st.kvPut(`clan:${id}`, c); };
  return { st, svc, war, hire, clock, clans, sent, fund, bal, lvl };
}
describe('V4.3.24 klan yapay zekâ takımları: kategoriler, ödeme, pasif, değiştirme, gerçek oyuncu önceliği', () => {
  it('yeni sınıflar: 45–60 ücretsiz (5), 61–75 1.000 (3), 76–90 2.500 (2), toplam 10; boş kasalı yeni klan 4 ücretsiz takımla 5v5 kurabilir', async () => {
    const w = await world([1]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; expect(w.hire).toBeDefined(); const cat = await w.hire.catalog();
    expect(HIRE_DEFAULTS.power).toEqual({ start: [45, 60], mid: [61, 75], strong: [76, 90] }); expect(HIRE_DEFAULTS.price).toEqual({ start: 0, mid: 1000, strong: 2500 }); expect(HIRE_DEFAULTS.tierMax).toEqual({ start: 5, mid: 3, strong: 2 }); expect(HIRE_DEFAULTS.maxCount).toBe(10);
    for (const t of cat) { const [lo, hi] = HIRE_DEFAULTS.power[t.tier]; expect(t.power >= lo && t.power <= hi).toBe(true); }
    await w.fund(cid, 0); const starts = cat.filter((t) => t.tier === 'start'); for (const t of starts.slice(0, 5)) expect(((await w.hire.hire(l, t.n, true)) as any).ok).toBe(true);
    expect(await w.bal(cid)).toBe(0); expect(await w.hire.hire(l, starts[5].n, true)).toMatchObject({ error: 'tier_limit' }); const fin: any = await w.hire.finance(l); expect(fin.total).toBe(0); expect(fin.weekly).toBe(0);
    w.clock.t += 30 * DAY; expect(await w.hire.tick()).toMatchObject({ charged: 0, failed: 0 }); expect((await w.hire.hiresOf(cid)).every((h) => h.status === 'active')).toBe(true); // ücretsiz takımdan hiç maaş yok
    expect(await w.hire.rosterCheck(cid, [l, ...(await w.hire.hiresOf(cid)).map((h) => h.uid)])).toBe('ok'); // 1 gerçek + 4 YZ = 5v5 kadrosu
  });
  it('orta 3, Pro 2 sınırı (sv. 15); toplam üst sınır; ilk alımda ayrıca giriş ücreti yok (yalnız ilk hafta maaşı)', async () => {
    const w = await world([1]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; await w.lvl(cid, 15); await w.fund(cid, 1_000_000); const cat = await w.hire.catalog(); const mids = cat.filter((t) => t.tier === 'mid'), strongs = cat.filter((t) => t.tier === 'strong');
    for (const t of mids.slice(0, 3)) expect(((await w.hire.hire(l, t.n, true)) as any).ok).toBe(true); expect(await w.bal(cid)).toBe(1_000_000 - 3000); expect(await w.hire.hire(l, mids[3].n, true)).toMatchObject({ error: 'tier_limit' });
    for (const t of strongs.slice(0, 2)) expect(((await w.hire.hire(l, t.n, true)) as any).ok).toBe(true); expect(await w.bal(cid)).toBe(1_000_000 - 3000 - 5000); expect(await w.hire.hire(l, strongs[2].n, true)).toMatchObject({ error: 'tier_limit' });
  });
  it('ödeme yöntemi: yalnız lider seçer; kişisel/karma için lider onayı şart; yalnız liderin bakiyesinden; üyelerin bakiyesine asla dokunulmaz', async () => {
    const w = await world([3]); const [l, m] = w.clans[0].users; const cid = w.clans[0].id; await w.fund(cid, 0); const mid = (await w.hire.catalog()).filter((t) => t.tier === 'mid');
    expect(await w.hire.setPayMethod(m, 'personal', true)).toMatchObject({ error: 'forbidden' }); expect(await w.hire.setPayMethod(l, 'personal', false)).toMatchObject({ error: 'consent_required' }); expect(await w.hire.setPayMethod(l, 'bogus', true)).toMatchObject({ error: 'invalid' });
    expect(await w.hire.hire(l, mid[0].n, true)).toMatchObject({ error: 'insufficient_treasury' }); // varsayılan: yalnız kasa
    await w.svc.creditWallet(l, 5000, 'earned', 'k1'); await w.svc.creditWallet(m, 9000, 'earned', 'k2'); expect(await w.hire.hire(l, mid[0].n, true)).toMatchObject({ error: 'insufficient_treasury' }); // kişisel yöntem seçilmeden kesinti yok
    expect(await w.hire.setPayMethod(l, 'personal', true)).toMatchObject({ ok: true, method: 'personal', consent: true }); const r: any = await w.hire.hire(l, mid[0].n, true); expect(r.ok).toBe(true); expect(r.hire.src).toBe('personal');
    expect((await w.svc.wallet(l)).balance).toBe(4000); expect((await w.svc.wallet(m)).balance).toBe(9000); expect(await w.bal(cid)).toBe(0);
    await w.hire.setPayMethod(l, 'treasury_first', true); await w.fund(cid, 1000); const r2: any = await w.hire.hire(l, mid[1].n, true); expect(r2.hire.src).toBe('treasury'); expect(await w.bal(cid)).toBe(0);
    const r3: any = await w.hire.hire(l, mid[2].n, true); expect(r3.hire.src).toBe('personal'); expect((await w.svc.wallet(l)).balance).toBe(3000); // kasa yetmedi → lider bakiyesi
    await w.hire.setCfg({ reason: 'kisisel kapat', cfg: { personalPay: false } }, 'a'); expect(await w.hire.setPayMethod(l, 'personal', true)).toMatchObject({ error: 'personal_disabled' });
    await w.fund(cid, 0); expect(await w.hire.hire(l, (await w.hire.catalog()).find((t) => t.tier === 'strong')!.n, true)).toMatchObject({ error: 'insufficient_funds' }); expect((await w.svc.wallet(l)).balance).toBe(3000); // admin kapattı: kişisel bakiyeden kesinti yok
  });
  it('maaş: yetersiz bakiyede takım PASİF olur ama klandan çıkmaz; yeni savaşa katılamaz; ödeme gelince aktif; 24 saat önce bildirim; çift kesinti yok', async () => {
    const w = await world([3]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; await w.fund(cid, 1000); const t = (await w.hire.catalog()).find((x) => x.tier === 'mid')!; await w.hire.hire(l, t.n, true);
    w.clock.t += 6 * DAY + 2 * H; await w.hire.tick(); expect(w.sent.some((s) => s.tpl === 'hireDue' && s.u === l)).toBe(true); const n0 = w.sent.length; await w.hire.tick(); expect(w.sent.length).toBe(n0); // bildirim tek sefer
    w.clock.t += 22 * H; await w.hire.tick(); expect((await w.hire.hiresOf(cid))[0].status).toBe('passive'); expect(await w.hire.rosterCheck(cid, [l, t.uid])).toBe('ai_inactive');
    const fin: any = await w.hire.finance(l); expect(fin.pending.length).toBe(1); expect(fin.weekly).toBe(1000); expect(fin.payMethod).toBe('treasury'); expect(fin.nextDue).toBeGreaterThan(0);
    expect(await w.hire.hire(l, (await w.hire.catalog()).filter((x) => x.tier === 'start')[0].n, true)).toMatchObject({ ok: true }); // pasif takım yeni alımı engellemez
    await w.fund(cid, 1000); const p: any = await w.hire.payNow(l); expect(p.ok).toBe(true); expect(await w.bal(cid)).toBe(0); expect((await w.hire.hiresOf(cid))[0].status).toBe('active'); expect((await w.hire.payNow(l) as any).paid).toBe(0); expect(await w.bal(cid)).toBe(0);
  });
  it('takımı değiştir: onay, yetki, 1 saatlik yer bekleme süresi; çıkar+al ile aşılamaz; eski maaş iade edilmez; savaştaki takım değişmez', async () => {
    const w = await world([3]); const [l, m] = w.clans[0].users; const cid = w.clans[0].id; await w.lvl(cid, 10); await w.fund(cid, 100_000); const cat = await w.hire.catalog(); const s = cat.filter((t) => t.tier === 'start'), mid = cat.filter((t) => t.tier === 'mid');
    await w.hire.hire(l, mid[0].n, true); expect(await w.bal(cid)).toBe(99_000);
    expect(await w.hire.swap(l, mid[0].uid, s[0].n, false)).toMatchObject({ error: 'confirm_required' }); expect(await w.hire.swap(m, mid[0].uid, s[0].n, true)).toMatchObject({ error: 'forbidden' });
    const r: any = await w.hire.swap(l, mid[0].uid, s[0].n, true); expect(r.ok).toBe(true); expect(await w.bal(cid)).toBe(99_000); // eski maaş iade yok, yeni ücretsiz
    expect((await w.hire.hiresOf(cid)).map((h) => h.n)).toEqual([s[0].n]); expect(await w.hire.swap(l, s[0].uid, mid[1].n, true)).toMatchObject({ error: 'slot_cooldown' }); // aynı yer 1 saat
    expect(await w.hire.dismiss(l, s[0].uid)).toMatchObject({ ok: true, ended: true }); expect(await w.hire.hire(l, s[1].n, true)).toMatchObject({ error: 'slot_cooldown' }); // çıkar + yenisini al = bekleme aşılamaz
    w.clock.t += 59 * 60_000; expect(await w.hire.hire(l, s[1].n, true)).toMatchObject({ error: 'slot_cooldown' }); w.clock.t += 2 * 60_000; expect(((await w.hire.hire(l, s[1].n, true)) as any).ok).toBe(true);
    w.clock.t += 61 * 60_000; const r2: any = await w.hire.swap(l, s[1].uid, mid[1].n, true); expect(r2.ok).toBe(true); expect(await w.bal(cid)).toBe(98_000); // yeni ücretli takımın ilk haftalık maaşı alındı
    expect((await w.hire.hiresOf(cid))[0].nextDue).toBeGreaterThan(w.clock.t + 6 * DAY); expect((await w.hire.finance(l) as any).changes.length).toBeGreaterThanOrEqual(3);
    w.clock.t += 61 * 60_000; w.hire.busy = async () => [mid[1].uid]; expect(await w.hire.swap(l, mid[1].uid, s[2].n, true)).toMatchObject({ error: 'in_war' }); expect((await w.hire.hiresOf(cid))[0].n).toBe(mid[1].n); // savaştaki takım değiştirilemez
  });
  it('gerçek oyuncu önceliği: klan doluyken lider onayıyla YZ takımı çıkar, başvuran kabul edilir; onaysız/yetkisiz olmaz; geçmiş silinmez', async () => {
    const w = await world([2]); const [l, m] = w.clans[0].users; const cid = w.clans[0].id; await w.fund(cid, 0); const cat = await w.hire.catalog(); const s = cat.filter((t) => t.tier === 'start');
    const cap = S.memberCap(15); let k = 0; for (const t of s) { if ((await w.hire.hiresOf(cid)).length >= 4 || 2 + (await w.hire.hiresOf(cid)).length >= cap) break; await w.hire.hire(l, t.n, true); k++; }
    // kapasiteyi doldur: gerçek üye + YZ = kapasite olacak şekilde ayarla
    const hires = await w.hire.hiresOf(cid); const need = cap - 2 - hires.length; expect(need).toBeGreaterThanOrEqual(0);
    const u: any = await w.st.createUser({ username: 'newbie', passHash: 'x', guest: false }); const c0: any = await w.st.kvGet(`clan:${cid}`); c0.joinMode = 'approval'; await w.st.kvPut(`clan:${cid}`, c0); expect(await w.svc.join(u.id, 'newbie', cid)).toMatchObject({ status: 'applied' });
    c0.joinMode = 'open'; await w.st.kvPut(`clan:${cid}`, (await w.st.kvGet(`clan:${cid}`)) && { ...(await w.st.kvGet(`clan:${cid}`)), joinMode: 'open' }); for (let i = 0; i < need; i++) { const f: any = await w.st.createUser({ username: `f${i}`, passHash: 'x', guest: false }); await w.svc.join(f.id, `f${i}`, cid); }
    const full = await w.svc.approve(l, u.id, true); expect((full as any).error).toBe('clan_full');
    const ai = (await w.hire.hiresOf(cid))[0]; expect(await w.hire.replaceForApplicant(l, ai.uid, u.id, false)).toMatchObject({ error: 'confirm_required' }); expect(await w.hire.replaceForApplicant(m, ai.uid, u.id, true)).toMatchObject({ error: 'forbidden' }); expect((await w.hire.hiresOf(cid)).length).toBe(hires.length);
    expect(await w.hire.replaceForApplicant(l, ai.uid, u.id, true)).toMatchObject({ ok: true }); expect(await w.svc.clanIdOf(u.id)).toBe(cid); expect((await w.hire.hiresOf(cid)).some((h) => h.uid === ai.uid)).toBe(false); expect((await w.hire.finance(l) as any).changes[0].kind).toBe('dismiss');
  });
  it('eski ücretli takımlar yeni fiyata geçer, aynı dönem için tekrar ücret alınmaz; eski güçler yeni aralığa çekilir', async () => {
    const w = await world([3]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; const t = (await w.hire.catalog()).find((x) => x.tier === 'strong')!; const now = w.clock.t;
    await w.st.kvPut(`aihire:clan:${cid}`, { hires: [{ n: t.n, uid: t.uid, name: t.name, logo: t.logo, tier: 'strong', power: 95, style: 'balanced', cost: 8000, hiredAt: now - 3 * DAY, hiredBy: l, lastPaid: now - 3 * DAY, nextDue: now + 4 * DAY, status: 'grace', graceUntil: now + H }], pay: [], spent: 8000, ended: [] }); await w.st.kvPut(`aihire:own:${t.n}`, cid);
    await w.st.kvPut('aihire:cfg', { price: { start: 2500, mid: 5000, strong: 8000 }, power: { start: [40, 60], mid: [60, 80], strong: [80, 95] }, maxCount: 20, maxRatioPct: 50, minReal: 2 }); await w.fund(cid, 50_000);
    await w.hire.tick(); const h = (await w.hire.hiresOf(cid))[0]; expect(h.cost).toBe(2500); expect(h.slot).toBe(1); expect(h.power).toBeLessThanOrEqual(90); expect(h.status).toBe('passive'); expect(await w.bal(cid)).toBe(50_000); // geçişte ücret kesilmedi
    const cfg = await w.hire.cfg(); expect(cfg.price).toEqual({ start: 0, mid: 1000, strong: 2500 }); expect(cfg.minReal).toBe(0); expect((await w.hire.catalog()).every((x) => x.power >= HIRE_DEFAULTS.power[x.tier][0] && x.power <= HIRE_DEFAULTS.power[x.tier][1])).toBe(true);
    w.clock.t += 4 * DAY + 1; await w.hire.tick(); expect(await w.bal(cid)).toBe(47_500); expect((await w.hire.hiresOf(cid))[0].status).toBe('active');
  });
  it('admin: yeni ayarlar (tierMax, personalPay, cooldownMin, noticeHours) doğrulanır; özet pasif takımları ve geçmişi verir', async () => {
    const w = await world([3]); const h = w.hire; expect(await h.setCfg({ reason: 'abc', cfg: { tierMax: { start: -1 } } }, 'a')).toMatchObject({ ok: false }); expect(await h.setCfg({ reason: 'abc', cfg: { cooldownMin: 'x' } }, 'a')).toMatchObject({ ok: false });
    const r: any = await h.setCfg({ reason: 'ayar', cfg: { tierMax: { strong: 1 }, personalPay: false, cooldownMin: 30, noticeHours: 12 } }, 'a'); expect(r.cfg.tierMax).toEqual({ start: 5, mid: 3, strong: 2 }); expect(r.cfg.personalPay).toBe(false); expect(r.cfg.cooldownMin).toBe(30); expect(r.cfg.noticeHours).toBe(12);
    const l = w.clans[0].users[0]; await w.hire.hire(l, (await h.catalog()).find((t) => t.tier === 'start')!.n, true); const ov: any = await h.overview(); expect(ov.history.length).toBe(1); expect(Array.isArray(ov.passive)).toBe(true);
  });
  it('bağlantılar: yeni uçlar, ekran, yönetim ekranı', async () => {
    const { readFileSync } = await import('node:fs'); const rt = readFileSync('server/src/aiHireRoutes.ts', 'utf8'); for (const p of ['/clan/ai/swap', '/clan/ai/replace', '/clan/ai/paymethod', '/clan/ai/paynow']) expect(rt).toContain(p);
    const ui = readFileSync('web-app/src/screens/clanAiHire.tsx', 'utf8'); for (const k of ['paymethod', 'swap', 'ai-card', 'Klandan çıkar', 'Takımı değiştir']) expect(ui).toContain(k);
    const adm = readFileSync('admin-panel/index.html', 'utf8'); for (const k of ['sabit kural', 'cooldownMin', 'personalPay']) expect(adm).toContain(k);
  });
});
