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
  for (const [k, n] of sizes.entries()) { const users: number[] = []; for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `h${k}u${i}`, passHash: 'x', guest: false }); users.push(u.id); } const c: any = await svc.createClan(users[0], `h${k}u0`, { name: `HKlan${k}`, tag: `H${k}A`, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(users[i], `h${k}u${i}`, c.id); clans.push({ id: c.id, users }); }
  const fund = async (id: number, v: number) => { const c = await st.kvGet(`clan:${id}`); c.balance = v; await st.kvPut(`clan:${id}`, c); };
  const bal = async (id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
  const lvl = async (id: number, l: number) => { const c = await st.kvGet(`clan:${id}`); c.centerLevel = l; await st.kvPut(`clan:${id}`, c); };
  return { st, svc, war, hire, clock, clans, sent, fund, bal, lvl };
}
describe('V4.3.15 klana yapay zekâ oyuncusu alma', () => {
  it('katalog: farklı güç ve oyun tarzı; sınıf güç/oran aralıkları; benzersiz kimlik; takımlar sınıfta fiyatlı', async () => {
    const w = await world([3]); const cat = await w.hire.catalog(); expect(cat.length).toBe(36); expect(new Set(cat.map((t) => t.uid)).size).toBe(36); expect(new Set(cat.map((t) => t.name.toLowerCase())).size).toBe(36);
    for (const t of cat) { expect(isHireUid(t.uid)).toBe(true); const [lo, hi] = HIRE_DEFAULTS.power[t.tier]; expect(t.power).toBeGreaterThanOrEqual(lo); expect(t.power).toBeLessThanOrEqual(hi); }
    expect(new Set(cat.map((t) => t.style)).size).toBeGreaterThanOrEqual(5); expect(new Set(cat.map((t) => t.power)).size).toBeGreaterThan(15);
    const avg = (tier: string) => { const l = cat.filter((t) => t.tier === tier); return l.reduce((a, t) => a + (t.w / (t.w + t.d + t.l)) * 100, 0) / l.length; }; expect(avg('start')).toBeLessThan(avg('mid')); expect(avg('mid')).toBeLessThan(avg('strong'));
    expect(w.hire.catalog()).resolves.toEqual(cat); // yeniden çağrı kataloğu değiştirmez
  });
  it('alım: onay şart; yetkisiz üye alamaz; ücret yalnız klan kasasından; ilk hafta tahsil edilir; kişisel hesap değişmez', async () => {
    const w = await world([4]); const [leader, m1] = w.clans[0].users; const cid = w.clans[0].id; await w.fund(cid, 100_000); const t = (await w.hire.catalog()).find((x) => x.tier === 'start')!;
    expect(await w.hire.hire(leader, t.n, false)).toMatchObject({ error: 'confirm_required' }); expect(await w.bal(cid)).toBe(100_000);
    expect(await w.hire.hire(m1, t.n, true)).toMatchObject({ error: 'forbidden' }); expect(await w.bal(cid)).toBe(100_000);
    const before = JSON.stringify(await w.st.byId(leader));
    const r: any = await w.hire.hire(leader, t.n, true); expect(r.ok).toBe(true); expect(await w.bal(cid)).toBe(100_000 - 2500); expect(JSON.stringify(await w.st.byId(leader))).toBe(before);
    expect(await w.hire.hire(leader, t.n, true)).toMatchObject({ error: 'mine' });
    const fin: any = await w.hire.finance(leader); expect(fin.total).toBe(2500); expect(fin.weekly).toBe(2500); expect(fin.history[0]).toMatchObject({ kind: 'first', ok: true, amount: 2500 });
    const mem: any = await w.hire.members(m1); expect(mem.hires.length).toBe(1); expect(mem.canManage).toBe(false); expect(Object.keys((await w.svc.getPublic(cid))!.members).length).toBe(4); // üye kaydı değişmedi
  });
  it('kapasite: %50 oranı, klan seviyesi, tek takım tek klan, yetersiz kasa', async () => {
    const w = await world([3, 3]); const [a, b] = w.clans; await w.fund(a.id, 5_000_000); await w.fund(b.id, 5_000_000); const cat = await w.hire.catalog(); const starts = cat.filter((t) => t.tier === 'start'); const cap = S.memberCap(1);
    const maxAi = Math.min(HIRE_DEFAULTS.maxCount, Math.floor((cap * HIRE_DEFAULTS.maxRatioPct) / 100)); expect(maxAi).toBeGreaterThan(0);
    let ok = 0; for (const t of starts) { const r: any = await w.hire.hire(a.users[0], t.n, true); if (r.ok) ok++; else { expect(['ai_limit', 'clan_full']).toContain(r.error); break; } } expect(ok).toBeLessThanOrEqual(maxAi); expect(ok).toBeGreaterThan(0);
    const first = starts[0]; expect(await w.hire.hire(b.users[0], first.n, true)).toMatchObject({ error: 'taken' }); // aynı takım iki klanda olamaz
    const mid = cat.find((t) => t.tier === 'mid')!; expect(await w.hire.hire(b.users[0], mid.n, true)).toMatchObject({ error: 'clan_level' }); await w.lvl(b.id, 6); await w.fund(b.id, 100); expect(await w.hire.hire(b.users[0], mid.n, true)).toMatchObject({ error: 'insufficient_treasury' }); expect(await w.bal(b.id)).toBe(100);
    // gerçek üye kapasiteyi yapay zekâ ile paylaşır
    expect(await w.hire.seats(a.id)).toBe(ok); expect(w.svc.seats).toBeDefined();
  });
  it('haftalık ücret: 7 günde bir klan kasasından; yetersizse lidere bildirim + 24 saat; sonra üyelik biter; çift tahsilat yok', async () => {
    const w = await world([3]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; await w.fund(cid, 6000); const t = (await w.hire.catalog()).find((x) => x.tier === 'start')!; expect(((await w.hire.hire(l, t.n, true)) as any).ok).toBe(true); expect(await w.bal(cid)).toBe(3500);
    w.clock.t += 6 * DAY; expect(await w.hire.tick()).toMatchObject({ charged: 0 }); w.clock.t += DAY + 1; expect(await w.hire.tick()).toMatchObject({ charged: 1 }); expect(await w.bal(cid)).toBe(1000); expect(await w.hire.tick()).toMatchObject({ charged: 0 }); // aynı vade ikinci kez tahsil edilmez
    w.clock.t += 7 * DAY + 1; const r = await w.hire.tick(); expect(r.failed).toBe(1); expect(w.sent.at(-1)).toMatchObject({ u: l, tpl: 'hireFunds' }); expect(w.sent.at(-1).text).toContain('yeterli altın bulunmuyor'); expect(w.sent.at(-1).text).toContain(t.name);
    expect((await w.hire.hiresOf(cid))[0].status).toBe('grace'); expect(await w.bal(cid)).toBe(1000);
    await w.fund(cid, 0); w.clock.t += 12 * H; await w.hire.tick(); expect((await w.hire.hiresOf(cid)).length).toBe(1); // bekleme süresi dolmadı
    w.clock.t += 13 * H; const e = await w.hire.tick(); expect(e.ended).toBe(1); expect((await w.hire.hiresOf(cid)).length).toBe(0); expect(w.sent.at(-1).tpl).toBe('hireEnd');
    expect(((await w.hire.hire(l, t.n, true)) as any).error).toBe('insufficient_treasury'); await w.fund(cid, 9000); expect(((await w.hire.hire(l, t.n, true)) as any).ok).toBe(true); // takım serbest kaldı, tekrar alınabilir
  });
  it('bekleme süresinde ödeme gelirse üyelik sürer; sistem kapalıyken otomatik tahsilat yapılmaz', async () => {
    const w = await world([3]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; await w.fund(cid, 2500); const t = (await w.hire.catalog()).find((x) => x.tier === 'start')!; await w.hire.hire(l, t.n, true);
    w.clock.t += 7 * DAY + 1; await w.hire.tick(); expect((await w.hire.hiresOf(cid))[0].status).toBe('grace'); await w.fund(cid, 4000); w.clock.t += 2 * H; await w.hire.tick(); expect((await w.hire.hiresOf(cid))[0].status).toBe('active'); expect(await w.bal(cid)).toBe(1500);
    await w.hire.setCfg({ reason: 'kapat test', cfg: { enabled: false } }, 'a'); w.clock.t += 8 * DAY; expect((await w.hire.tick()).charged).toBe(0); expect(await w.bal(cid)).toBe(1500); expect(await w.hire.hire(l, t.n, true)).toMatchObject({ error: 'disabled' });
  });
  it('savaş: 3 gerçek + 2 yapay zekâ = 5v5; gerçek oyuncu şartı; sonuç savaş geçmişine ve takım istatistiğine işlenir', async () => {
    const w = await world([3, 5]); const [a, b] = w.clans; await w.fund(a.id, 500_000); const ts = (await w.hire.catalog()).filter((t) => t.tier === 'start').sort((x, y) => y.power - x.power).slice(0, 2); for (const t of ts) expect(((await w.hire.hire(a.users[0], t.n, true)) as any).ok).toBe(true);
    const roster = [...a.users, ...ts.map((t) => t.uid)]; expect(roster.length).toBe(5);
    expect(await w.war.queueWar(a.users[0], 5, [a.users[0], ...ts.map((t) => t.uid), -1, -2] as number[])).toMatchObject({ error: 'bad_roster' }); // klanda olmayan kimlik
    expect(await w.hire.rosterCheck(a.id, [a.users[0], ...ts.map((t) => t.uid), ...(await w.hire.hiresOf(a.id)).map((h) => h.uid)].slice(0, 3))).toBe('ai_needs_real'); // 1 gerçek + 2 yz
    const q = await w.war.queueWar(a.users[0], 5, roster); expect(q).toMatchObject({ ok: true }); expect(await w.war.queueWar(b.users[0], 5)).toMatchObject({ ok: true });
    w.clock.t += 25_000; const made = await w.war.matchmake(); expect(made.length).toBe(1); w.clock.t += 3_600_000 + 1; await w.war.advance(); w.clock.t += 300_000 + 1; await w.war.advance();
    const war = (await w.war.getWar(made[0]))!; expect(war.status).toBe('done'); const mineSide = war.a === a.id ? war.rosterA : war.rosterB; expect(mineSide.filter(isHireUid).length).toBe(2); expect(war.matches.length).toBe(5);
    const cat = await w.hire.catalog(); for (const t of ts) { const n = cat.find((x) => x.n === t.n)!; expect(n.w + n.d + n.l).toBe(t.w + t.d + t.l + 1); } // her takımın bir maçı kaydedildi
    expect(((await w.war.view(a.users[0], made[0])) as any).error).toBeUndefined();
  });
  it('yapay zekâ ağırlıklı savaşta altın yok; haftalık puan üst sınırı; kişisel hesaplar etkilenmez', async () => {
    const w = await world([2]); const cid = w.clans[0].id; await w.hire.setCfg({ reason: 'sinir test', cfg: { weeklyPointCap: 4 } }, 'a'); const wk = S.weekKey(T0);
    expect(await w.hire.payRule(cid, [1, 2, -90_000_001, -90_000_002, -90_000_003], 3, wk)).toEqual({ pts: 3, gold: false }); // 2 gerçek < yarı → altın yok
    expect(await w.hire.payRule(cid, [1, 2, 3, -90_000_001, -90_000_002], 3, wk)).toEqual({ pts: 1, gold: true }); // üst sınırdan kalan 1
    expect(await w.hire.payRule(cid, [1, 2, 3, -90_000_001, -90_000_002], 3, wk)).toEqual({ pts: 0, gold: true }); expect(await w.hire.payRule(cid, [1, 2, 3, 4, 5], 3, wk)).toEqual({ pts: 3, gold: true }); // yalnız gerçek: sınır yok
  });
  it('çıkarma: savaşta olan oyuncu savaş bozulmadan "bitiyor"; savaş bitince kaldırılır; boşta olan hemen çıkar; yetkisiz çıkaramaz', async () => {
    const w = await world([4]); const [l, m] = w.clans[0].users; const cid = w.clans[0].id; await w.fund(cid, 100_000); const t = (await w.hire.catalog()).find((x) => x.tier === 'start')!; await w.hire.hire(l, t.n, true);
    expect(await w.hire.dismiss(m, t.uid)).toMatchObject({ error: 'forbidden' }); expect(await w.hire.dismiss(l, -5)).toMatchObject({ error: 'not_found' });
    w.hire.busy = async () => [t.uid]; expect(await w.hire.dismiss(l, t.uid)).toMatchObject({ ok: true, ended: false }); expect((await w.hire.hiresOf(cid))[0].status).toBe('ending'); expect(await w.hire.eligible(cid, t.uid)).toBe(false);
    expect(await w.hire.rosterCheck(cid, [l, m, t.uid])).toBe('ai_inactive'); w.hire.busy = async () => []; const r = await w.hire.tick(); expect(r.ended).toBe(1); expect((await w.hire.hiresOf(cid)).length).toBe(0);
    await w.hire.hire(l, t.n, true); expect(await w.hire.dismiss(l, t.uid)).toMatchObject({ ok: true, ended: true }); expect(await w.hire.seats(cid)).toBe(0);
  });
  it('yeni klan önerisi: yalnız lider; <5 oyuncu; 48 saat aralık; bir daha gösterme sunucuda kalıcı; kapalıysa yok', async () => {
    const w = await world([2]); const [l, m] = w.clans[0].users; expect(await w.hire.suggestState(m)).toMatchObject({ show: false, reason: 'not_leader' }); expect(await w.hire.suggestState(l)).toEqual({ show: true });
    await w.hire.suggestAct(l, 'later'); expect(await w.hire.suggestState(l)).toMatchObject({ show: false, reason: 'gap' }); w.clock.t += 47 * H; expect((await w.hire.suggestState(l)).show).toBe(false); w.clock.t += 2 * H; expect((await w.hire.suggestState(l)).show).toBe(true);
    await w.hire.suggestAct(l, 'never'); w.clock.t += 30 * DAY; expect(await w.hire.suggestState(l)).toMatchObject({ show: false, reason: 'never' });
    const w2 = await world([6]); expect(await w2.hire.suggestState(w2.clans[0].users[0])).toMatchObject({ show: false, reason: 'enough' }); const w3 = await world([2]); await w3.hire.setCfg({ reason: 'öneri kapat', cfg: { suggest: false } }, 'a'); expect(await w3.hire.suggestState(w3.clans[0].users[0])).toMatchObject({ show: false, reason: 'off' });
  });
  it('admin: ayar doğrulama/gerekçe, takım ekleme-düzenleme-pasife alma; pasif takım listede yok; özet', async () => {
    const w = await world([3]); const h = w.hire; expect((await h.setCfg({ cfg: { enabled: false } }, 'a'))).toMatchObject({ ok: false, err: 'reason_required' }); expect(await h.setCfg({ reason: 'abc', cfg: { power: { start: [70, 50] } } }, 'a')).toMatchObject({ ok: false }); expect(await h.setCfg({ reason: 'abc', cfg: { maxRatioPct: 120 } }, 'a')).toMatchObject({ ok: false });
    const r: any = await h.setCfg({ reason: 'fiyat', cfg: { price: { start: 3000 }, maxRatioPct: 30 } }, 'a'); expect(r.cfg.price.start).toBe(3000); expect(r.cfg.price.mid).toBe(5000);
    const add: any = await h.adminSave({ reason: 'yeni takım', name: 'Test Yıldızları', tier: 'mid', style: 'counter' }, 'a'); expect(add.ok).toBe(true); expect(await h.adminSave({ reason: 'yeni takım', name: 'test yıldızları', tier: 'mid' }, 'a')).toMatchObject({ ok: false, err: 'duplicate_name' });
    expect((await h.adminSave({ reason: 'pasif', n: add.n, active: false }, 'a'))).toMatchObject({ ok: true }); const l: any = await h.list(w.clans[0].users[0]); expect(l.teams.some((t: any) => t.n === add.n)).toBe(false); expect(l.teams.length).toBe(36);
    const ov = await h.overview(); expect(ov.teams.length).toBe(37); expect(ov.totalHired).toBe(0);
  });
  it('bağlantılar: yollar, yetki kuralı, istemci ekranı, savaş ve kapasite kancaları', async () => {
    const { readFileSync } = await import('node:fs'); const app = readFileSync('server/src/app.ts', 'utf8'); const war = readFileSync('server/src/war.ts', 'utf8'); const clan = readFileSync('server/src/clan.ts', 'utf8'); const rt = readFileSync('server/src/aiHireRoutes.ts', 'utf8');
    expect(app).toContain('war.hire = aiHire'); expect(app).toContain('clans.seats'); expect(app).toContain('aiHire.tick()'); expect(app).toContain('aiHire.tickChat'); expect(war).toContain('this.hire.rosterCheck'); expect(war).toContain('this.hire.payRule'); expect(war).toContain('this.hire.record'); expect(clan).toContain('this.seats?.(c.id)');
    for (const p of ['/clan/ai/list', '/clan/ai/hire', '/clan/ai/dismiss', '/clan/ai/finance', '/clan/ai/suggest', '/admin/aihire', '/admin/aihire/cfg']) expect(rt).toContain(p); expect(readFileSync('server/src/adminAuth.ts', 'utf8')).toContain('aihire');
  });
});
