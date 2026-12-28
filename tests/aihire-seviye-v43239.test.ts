import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire, hireQuota, type Tier } from '../server/src/aiHire';
import { TPL } from '../server/src/push';
import { newsText } from '../web-app/src/screens/clanCenter';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; const TS: Tier[] = ['start', 'mid', 'strong'];
async function world(levels: number[], real = 1) {
  const st = new MemoryStore(); const clock = { t: T0 }; const sent: any[] = [], aud: any[] = [];
  const boot = () => { const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const hire = new AiHire(st, svc, () => clock.t); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (c) => war.busyOf(c); hire.notify = async (u, key, tpl, text) => { sent.push({ u, key, tpl, text }); }; hire.audit = (e) => aud.push(e); return { svc, war, hire }; };
  const w = boot(); const clans: { id: number; us: number[] }[] = [];
  for (const [k, lv] of levels.entries()) { const us: number[] = []; for (let i = 0; i < real; i++) us.push(((await st.createUser({ username: `s${k}u${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await w.svc.createClan(us[0], `s${k}u0`, { name: `Seviye${k}`, tag: `S${k}V`, joinMode: 'open' }); for (let i = 1; i < real; i++) await w.svc.join(us[i], `s${k}u${i}`, c.id); const d = (await w.svc.getPublic(c.id))!; d.centerLevel = lv; await w.svc.creditPublic(d, 100_000, `seed${c.id}`, 'seed', 'seed', 'donation'); await w.svc.savePublic(d); clans.push({ id: c.id, us }); }
  await w.hire.catalog(); await w.hire.tick();
  /** güncelleme ÖNCESİ kayıt: işaretsiz belge */
  const legacy = async (i: number, want: [Tier, number][], extra: any = {}) => { const cat = await w.hire.catalog(); const hires: any[] = []; for (const [t, n] of want) { let k = 0; for (const x of cat.filter((y) => y.tier === t)) { if (k >= n) break; if (!(await st.kvPutIfAbsent(`aihire:own:${x.n}`, clans[i].id))) continue; k++; const cost = { start: 0, mid: 1000, strong: 2500 }[t]; hires.push({ n: x.n, uid: x.uid, name: x.name, logo: x.logo, tier: t, power: x.power, style: x.style, cost, hiredAt: clock.t - DAY, hiredBy: clans[i].us[0], lastPaid: clock.t - DAY, nextDue: clock.t + 6 * DAY, status: 'active', slot: hires.length + 1, src: cost ? 'treasury' : 'free', ...extra }); } expect(k).toBe(n); } await st.kvPut(`aihire:clan:${clans[i].id}`, { hires, pay: [], spent: 0, ended: [], slotUntil: {}, hist: [] }); return hires; };
  const cnt = async (i: number, h = w.hire) => { const l = await h.hiresOf(clans[i].id); return TS.map((t) => l.filter((x) => x.tier === t && x.status !== 'ending').length); }; const bal = async (i: number) => (await w.svc.getPublic(clans[i].id))!.balance;
  const owns = async () => new Map((await st.kvList('aihire:own:')).map((o: any) => [Number(String(o.key).split(':').pop()), Number(o.value)])); return { st, clock, ...w, boot, clans, sent, aud, legacy, cnt, bal, owns };
}
const EXP: Record<number, number[]> = { 1: [5, 0, 0], 4: [5, 0, 0], 5: [5, 1, 0], 9: [5, 1, 0], 10: [5, 2, 1], 14: [5, 2, 1], 15: [5, 3, 2], 20: [5, 3, 2] };
describe('V4.3.239 klan seviyesine göre yapay zekâ takım hakları', () => {
  for (const [lv, q] of Object.entries(EXP)) it(`seviye ${lv}: sunucu tam olarak ${q.join('/')} takım kiralatır; panel ayarı gevşetemez/daraltamaz`, async () => {
    const w = await world([Number(lv)]); const l = w.clans[0].us[0]; await w.st.kvPut('aihire:cfg', { tierMax: { start: 1, mid: 50, strong: 50 }, maxCount: 90, maxRatioPct: 5, minClanLevel: { start: 9, mid: 1, strong: 1 } }); await w.hire.setCfg({ reason: 'panel', cfg: { tierMax: { start: 0, mid: 99, strong: 99 }, maxCount: 100, minClanLevel: { mid: 1, strong: 1 } } }, 'a');
    const errs: Record<string, string> = {}; for (const t of TS) for (const x of (await w.hire.catalog()).filter((y) => y.tier === t)) { const r: any = await w.hire.hire(l, x.n, true); if (r.error) { errs[t] = r.error; break; } } expect(await w.cnt(0)).toEqual(q); q.forEach((n, i) => expect(errs[TS[i]]).toBe(n ? 'tier_limit' : 'clan_level')); expect(await w.bal(0)).toBe(100_000 - q[1] * 1000 - q[2] * 2500); expect(hireQuota(Number(lv)).total).toBe(q[0] + q[1] + q[2]);
    const v: any = await w.hire.list(l); expect(TS.map((t) => [v.tierInfo[t].used, v.tierInfo[t].left, v.tierInfo[t].locked])).toEqual(q.map((n) => [n, 0, n === 0])); expect(v.minLevels).toEqual({ start: 1, mid: 5, strong: 10 });
    await w.hire.tick(); expect(await w.cnt(0)).toEqual(q); expect(w.sent.filter((x) => x.tpl === 'clanAiRules')).toEqual([]); // kurallara uygun klana dokunulmaz
  });
  it('seviye yükselince hak kendiliğinden açılır; değiştirme (swap) ile üst sınıfa geçilemez', async () => {
    const w = await world([1]); const l = w.clans[0].us[0]; const cat = await w.hire.catalog(); const s: any = await w.hire.hire(l, cat.find((t) => t.tier === 'start')!.n, true); const mid = cat.find((t) => t.tier === 'mid')!; expect(await w.hire.swap(l, s.hire.uid, mid.n, true)).toMatchObject({ error: 'clan_level' }); expect(await w.hire.swap(l, s.hire.uid, cat.find((t) => t.tier === 'strong')!.n, true)).toMatchObject({ error: 'clan_level' });
    const c = (await w.svc.getPublic(w.clans[0].id))!; c.centerLevel = 5; await w.svc.savePublic(c); expect(((await w.hire.hire(l, mid.n, true)) as any).ok).toBe(true);
  });
  it('seviye 1: 1 gerçek üye + 5 başlangıç takımıyla 5v5 kadrosu kurulup savaş aranabilir', async () => {
    const w = await world([1]); const l = w.clans[0].us[0]; for (const t of (await w.hire.catalog()).filter((x) => x.tier === 'start').slice(0, 5)) expect(((await w.hire.hire(l, t.n, true)) as any).ok).toBe(true); expect(((await w.war.findWars(l)) as any).teams.length).toBe(1);
  });
});
describe('V4.3.239 mevcut klanların uyumlaştırılması', () => {
  it('seviye 1: 2 Pro + 3 orta → 5 başlangıç; ücret yok, eski sahiplik kalkar, tek bildirim/haber/işlem kaydı; yeniden başlatmada tekrarlanmaz; maaş bir daha kesilmez', async () => {
    const w = await world([1, 1]); const old = await w.legacy(0, [['strong', 2], ['mid', 3]]); const ok = await w.legacy(1, [['start', 4]]); const b = await w.bal(0); await w.hire.tick();
    expect(await w.cnt(0)).toEqual([5, 0, 0]); expect(await w.bal(0)).toBe(b); expect((await w.hire.hiresOf(w.clans[1].id)).map((h) => h.n)).toEqual(ok.map((h) => h.n)); const own = await w.owns(); for (const h of old) expect(own.has(h.n)).toBe(false); const now0 = await w.hire.hiresOf(w.clans[0].id); for (const h of now0) expect(own.get(h.n)).toBe(w.clans[0].id); expect(new Set([...now0, ...ok].map((h) => h.n)).size).toBe(9);
    const w2 = w.boot(); for (let i = 0; i < 3; i++) await w2.hire.tick(); expect((await w2.hire.hiresOf(w.clans[0].id)).map((h) => h.n)).toEqual(now0.map((h) => h.n)); w.clock.t += 8 * DAY; await w2.hire.tick(); expect(await w.bal(0)).toBe(b);
    expect(w.sent.filter((x) => x.tpl === 'clanAiRules')).toEqual([{ u: w.clans[0].us[0], key: `aihire:rules:${w.clans[0].id}`, tpl: 'clanAiRules', text: 'Seviye0' }]); expect((TPL as any).clanAiRules.tr[1]).toContain('Yeni klan seviye kuralları nedeniyle'); expect(w.aud.filter((x) => x.path === 'aihire.rules').length).toBe(1);
    const news = ((await w.st.kvGet(`clannews:${w.clans[0].id}`)) as any[]).filter((x) => x.type === 'ai_rules'); expect(news.length).toBe(1); expect(news[0].data.changes.length).toBe(5); expect(newsText(news[0]).length).toBe(6); const m: any = await w.hire.members(w.clans[0].us[0]); expect(m.rules.changes.length).toBe(5); expect(m.quota.mid).toMatchObject({ locked: true, needLevel: 5 }); expect(m.quota.start).toMatchObject({ used: 5, max: 5 });
  });
  it('seviye 10: 4 Pro + 4 başlangıç → 1 Pro, 2 orta, 5 başlangıç; ödenmiş dönem korunur, sonraki maaş bir kez ve yeni fiyattan', async () => {
    const w = await world([10]); const old = await w.legacy(0, [['strong', 4], ['start', 4]]); const b = await w.bal(0); await w.hire.tick(); expect(await w.cnt(0)).toEqual([5, 2, 1]); expect(await w.bal(0)).toBe(b); const l = await w.hire.hiresOf(w.clans[0].id); expect(l.find((h) => h.tier === 'strong')!.power).toBe(Math.max(...old.filter((h) => h.tier === 'strong').map((h) => h.power))); expect(l.filter((h) => h.tier === 'mid').every((h) => h.nextDue === old[0].nextDue)).toBe(true);
    w.clock.t = old[0].nextDue + 1; await Promise.all([w.hire.tick(), w.hire.tick()]); await w.hire.tick(); expect(await w.bal(0)).toBe(b - 2500 - 2000); expect(await w.svc.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true });
  });
  it('boş başlangıç takımı kalmadıysa bot üretilmez, yer boş kalır; iki klana aynı takım verilmez', async () => {
    const w = await world([1, 1, 1, 1]); await w.legacy(0, [['start', 5]]); await w.legacy(1, [['start', 5]]); await w.legacy(2, [['strong', 5]]); await w.legacy(3, [['mid', 5]]); const n = (await w.hire.catalog()).length; await w.hire.tick(); expect((await w.hire.catalog()).length).toBe(n); expect((await w.cnt(2))[0] + (await w.cnt(3))[0]).toBe(2); for (const i of [2, 3]) expect((await w.cnt(i)).slice(1)).toEqual([0, 0]);
    const all: number[] = []; for (const c of w.clans) all.push(...(await w.hire.hiresOf(c.id)).map((h) => h.n)); expect(new Set(all).size).toBe(all.length); expect((await w.owns()).size).toBe(all.length); expect(((await w.hire.members(w.clans[3].us[0])) as any).rules.changes.some((x: any) => !x.to)).toBe(true);
  });
  it('panelde iade oranı varsa kullanılmayan süre kasaya bir kez iade edilir (varsayılan %0: iade yok)', async () => {
    const w = await world([1]); await w.hire.setCfg({ reason: 'iade', cfg: { refundPct: 50 } }, 'a'); await w.legacy(0, [['strong', 1]]); const b = await w.bal(0); await w.hire.tick(); await w.hire.tick(); expect((await w.bal(0)) - b).toBe(Math.floor((2500 * 6 / 7) * 0.5)); expect(await w.svc.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true, balanceOk: true });
  });
  it('savaştaki takım savaşı bitene kadar değişmez (güç/kadro/sonuç aynı), maaşı kesilmez, yeni savaşa giremez; bitince değişir ve savaş kaydı durur', async () => {
    const w = await world([1, 1], 2); await w.legacy(0, [['strong', 3]]); await w.legacy(1, [['strong', 3]]);
    /* savaş güncellemeden önce başlamış */ for (const c of w.clans) expect(((await w.war.findWars(c.us[0])) as any).ok).toBe(true); const [id] = await w.war.matchmake(); const w0 = (await w.war.getWar(id))!; const b = await w.bal(0); const before = await w.hire.hiresOf(w.clans[0].id); w.clock.t += 60_000; const nd = before[0].nextDue; void nd;
    await w.hire.tick(); const mid = await w.hire.hiresOf(w.clans[0].id); expect(mid.map((h) => [h.n, h.power])).toEqual(before.map((h) => [h.n, h.power])); expect(mid.every((h) => h.status === 'ending')).toBe(true); expect(w.sent.filter((x) => x.tpl === 'clanAiRules').length).toBe(0); expect(((await w.hire.members(w.clans[0].us[0])) as any).rules.pending.length).toBe(3); expect((await w.war.getWar(id))!.rosterA).toEqual(w0.rosterA); expect(((await w.war.findWars(w.clans[0].us[0])) as any).error).toBeTruthy();
    w.clock.t += 3_600_001; await w.war.advance(); w.clock.t += 300_001; await w.war.advance(); const d = (await w.war.getWar(id))!; expect(d.status).toBe('done'); const bal1 = await w.bal(0); await w.hire.tick(); expect(await w.cnt(0)).toEqual([3, 0, 0]); expect(await w.cnt(1)).toEqual([3, 0, 0]); expect(await w.bal(0)).toBe(bal1); expect((await w.war.getWar(id))!.result).toEqual(d.result); expect(w.sent.filter((x) => x.tpl === 'clanAiRules').length).toBe(2); void b;
    expect(((await w.war.findWars(w.clans[0].us[0])) as any).ok).toBe(true); /* yeni kadroyla savaş sürer */
  }, 60_000);
  it('beklerken klan seviyesi yükselirse uygun hale gelen takım yerinde kalır', async () => {
    const w = await world([1]); const h = await w.legacy(0, [['mid', 1]]); w.hire.busy = async () => [h[0].uid]; await w.hire.tick(); const c = (await w.svc.getPublic(w.clans[0].id))!; c.centerLevel = 5; await w.svc.savePublic(c); w.hire.busy = async () => []; await w.hire.tick(); expect((await w.hire.hiresOf(w.clans[0].id))[0]).toMatchObject({ n: h[0].n, status: 'active' }); expect(w.sent.length).toBe(0);
  });
});
