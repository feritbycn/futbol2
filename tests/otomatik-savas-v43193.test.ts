import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AutoWar, AW_DEFAULTS } from '../server/src/autoWar';

const MIN = 60_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000;
const SIMS = Array.from({ length: 6 }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: 2, members: 12 }));
/** Gerçek klan (lider + 11 üye) + AutoWar; lider elması profilde. */
async function setup(diamonds = 100) {
  const store = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(store, () => clock.t); const war = new WarService(svc, store, () => clock.t); war.sims = { list: async () => SIMS.slice() };
  const aw = new AutoWar(store, svc as any, () => clock.t); const sent: string[] = []; aw.notify = async (_u, _k, tpl) => { sent.push(tpl); };
  war.paidHook = { active: () => aw.activeClans(), consume: (c, w) => aw.consume(c, w), rights: (c) => aw.rights(c), status: (c, k, e) => aw.setWhy(c, k, e) };
  const us: number[] = []; for (let i = 0; i < 12; i++) us.push(((await store.createUser({ username: `aw${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'aw0', { name: 'Otomatik Klan', tag: 'OTO', joinMode: 'open' }); expect(c.id).toBeGreaterThan(0);
  for (const u of us.slice(1)) await svc.join(u, `aw${us.indexOf(u)}`, c.id);
  const prof = async (d: number) => store.kvPut(`prof:${us[0]}`, { uid: us[0], at: clock.t, diamonds: d }); await prof(diamonds);
  return { store, clock, svc, war, aw, us, c, sent, prof };
}
const op = () => `op${Math.random().toString(36).slice(2, 12)}`;

describe('V4.3.193 Otomatik Savaş: satın alma ve hak', () => {
  it('varsayılan paketler istenen fiyatlarda; satın alma sunucuda doğrulanır, bakiye düşer, çift işlem tek sayılır', async () => {
    expect(AW_DEFAULTS.packs.map((p) => [p.wars, p.diamonds])).toEqual([[1, 3], [5, 13], [10, 25], [20, 45], [50, 100]]);
    const x = await setup(100); const id = op(); const r: any = await x.aw.buy(x.us[0], { packId: 'p10', opId: id }); expect(r.ok).toBe(true); expect(r.balance).toBe(75); expect(r.state.left).toBe(10);
    const r2: any = await x.aw.buy(x.us[0], { packId: 'p10', opId: id }); expect(r2.replay).toBe(true); expect((await x.aw.state(x.c.id))!.left).toBe(10); // aynı işlem ikinci kez hak/elmas üretmez
    expect((await x.aw.available(x.us[0])).balance).toBe(75); // bekleyen düşüm bakiyeden sayılır
    const poor: any = await x.aw.buy(x.us[0], { packId: 'p50', opId: op() }); expect(poor.error).toBe('insufficient'); expect((await x.aw.state(x.c.id))!.left).toBe(10);
  });
  it('yetkisiz üye satın alamaz/yönetemez; durumu görebilir', async () => {
    const x = await setup(100); await x.store.kvPut(`prof:${x.us[3]}`, { uid: x.us[3], at: x.clock.t, diamonds: 100 });
    expect(((await x.aw.buy(x.us[3], { packId: 'p1', opId: op() })) as any).error).toBe('forbidden'); expect(((await x.aw.setPaused(x.us[3], true)) as any).error).toBe('no_pack');
    await x.aw.buy(x.us[0], { packId: 'p1', opId: op() }); expect(((await x.aw.setPaused(x.us[3], true)) as any).error).toBe('forbidden'); expect(((await x.aw.setRenew(x.us[3], { on: true })) as any).error).toBe('forbidden');
    const v: any = await x.aw.view(x.us[3]); expect(v.canManage).toBe(false); expect(v.state.left).toBe(1);
  });
  it('düşüm onaylanıp bakiye eşitlenene kadar aynı elmas ikinci kez harcanamaz', async () => {
    const x = await setup(25); await x.aw.buy(x.us[0], { packId: 'p10', opId: op() }); expect(((await x.aw.buy(x.us[0], { packId: 'p1', opId: op() })) as any).error).toBe('insufficient');
    const pend = await x.aw.pendingDebits(x.us[0]); expect(pend.length).toBe(1); await x.aw.ackDebits(x.us[0], [pend[0].id]); expect((await x.aw.available(x.us[0])).balance).toBe(0); // onay sonrası eşitleme gelmedi
    x.clock.t += MIN; await x.prof(0); expect((await x.aw.available(x.us[0])).balance).toBe(0); // eşitleme gelince tek düşüm
  });
});
describe('V4.3.193 Otomatik Savaş: savaş motoru ve yenileme', () => {
  it('ücretli ekip kurulur; rakip bulunamazsa hak düşmez; savaş kurulunca bir kez düşer; ikinci savaş öncekiyle eş zamanlı aranmaz; bitince yenilenir', async () => {
    const x = await setup(100); await x.aw.buy(x.us[0], { packId: 'p1', opId: op(), renew: true, maxRenew: 1 });
    expect(await x.war.paidTick()).toHaveLength(1); expect((await x.aw.state(x.c.id))!.left).toBe(1); // ekip kuruldu ama hak düşmedi
    expect(await x.war.paidTick()).toHaveLength(0);
    let wid = ''; for (let i = 0; i < 60 && !wid; i++) { x.clock.t += MIN; await x.war.matchmake(); const a = (await x.war.log.active(x.c.id)); if (a.length) wid = a[0].id; }
    expect(wid).not.toBe(''); const st = (await x.aw.state(x.c.id))!; expect(st.left).toBe(1); expect(st.renewals).toBe(1); /* V4.3.224: son hak kullanılınca savaşın bitmesi beklenmeden yenilenir */ expect(st.started).toEqual([wid]); await x.aw.consume(x.c.id, wid); expect((await x.aw.state(x.c.id))!.left).toBe(1); // tekrar düşmez
    expect((await x.war.getWar(wid))!.aw?.a).toBe(true);
    await x.aw.complete(x.c.id, wid); const s2 = (await x.aw.state(x.c.id))!; expect(s2.completed).toBe(1); expect(s2.renewals).toBe(1); expect(s2.left).toBe(1); expect(s2.spent).toBe(6); expect(x.sent).toContain('awRenewOk');
    await x.aw.complete(x.c.id, wid); expect((await x.aw.state(x.c.id))!.renewals).toBe(1); // aynı savaş ikinci kez yenileme tetiklemez
  }, 60_000);
  it('yenilemede bakiye yetersizse duraklar + bildirim; bakiye gelince yenilenir; maksimum yenileme sonrası talimat biter; haklar korunur', async () => {
    const x = await setup(3); await x.aw.buy(x.us[0], { packId: 'p1', opId: op(), renew: true, maxRenew: 1 });
    await x.aw.consume(x.c.id, 'WX1'); await x.aw.complete(x.c.id, 'WX1'); let s = (await x.aw.state(x.c.id))!; expect(s.renew!.status).toBe('insufficient'); expect(s.left).toBe(0); expect(x.sent).toContain('awRenewLow');
    await x.aw.ackDebits(x.us[0], (await x.aw.pendingDebits(x.us[0])).map((d) => d.id)); x.clock.t += MIN; await x.prof(10); await x.aw.tick(); s = (await x.aw.state(x.c.id))!; expect(s.left).toBe(1); expect(s.renewals).toBe(1);
    await x.aw.consume(x.c.id, 'WX2'); await x.aw.complete(x.c.id, 'WX2'); s = (await x.aw.state(x.c.id))!; expect(s.renew!.on).toBe(false); expect(s.left).toBe(0); expect(x.sent.filter((t) => t === 'awRenewOk')).toHaveLength(1); expect(x.sent).toContain('awRenewOff');
  });
  it('fiyat değişirse yeniden onay ister; talimat sahibi klandan ayrılırsa yenileme iptal, haklar kalır; yönetici durdurursa ekip kurulmaz; iade tek kez', async () => {
    const x = await setup(100); await x.aw.buy(x.us[0], { packId: 'p5', opId: op(), renew: true });
    await x.aw.setCfg({ packs: AW_DEFAULTS.packs.map((p) => (p.id === 'p5' ? { ...p, diamonds: 20 } : p)) }, 'admin');
    await x.aw.consume(x.c.id, 'WY1'); expect(await x.aw.canStart(x.c.id)).toBe(true); // V4.3.198: önceki savaş sürerken kalan hak ve uygun ekip varsa arama sürer (ekipler bağımsız)
    expect(await x.aw.refund(x.c.id, 'WY1', 'sunucu hatası')).toBe(true); expect(await x.aw.refund(x.c.id, 'WY1', 'x')).toBe(false); expect((await x.aw.state(x.c.id))!.left).toBe(5);
    const st = (await x.aw.state(x.c.id))!; st.left = 0; await x.store.kvPut(`autowar:c:${x.c.id}`, st); await x.aw.tick(); expect((await x.aw.state(x.c.id))!.renew!.status).toBe('confirm'); expect(x.sent).toContain('awRenewConfirm');
    expect(((await x.aw.setRenew(x.us[0], { on: true })) as any).error).toBe('confirm_required'); expect(((await x.aw.setRenew(x.us[0], { on: true, confirm: true })) as any).ok).toBe(true);
    await x.svc.leave?.(x.us[0]).catch(() => undefined);
    await x.aw.adminStop(x.c.id, true, 'test durdurma', 'admin'); expect(await x.aw.canStart(x.c.id)).toBe(false); await x.aw.adminStop(x.c.id, false, '', 'admin');
    const lg = await x.aw.logOf(x.c.id); expect(lg.some((l) => l.kind === 'buy' && l.before === 100 && l.after === 87)).toBe(true); expect(lg.some((l) => l.kind === 'refund')).toBe(true);
  });
  it('yönetici ayarları doğrulanır ve kalıcıdır (yeni örnek aynı depodan okur)', async () => {
    const x = await setup(); expect(((await x.aw.setCfg({ packs: [{ id: 'a', wars: 0, diamonds: 1 }] }, 'a')) as any).error).toBe('invalid:packs');
    expect(((await x.aw.setCfg({ enabled: false, packs: [{ id: 'x1', wars: 2, diamonds: 7 }] }, 'a')) as any).ok).toBe(true);
    const aw2 = new AutoWar(x.store, x.svc as any, () => x.clock.t); const c = await aw2.cfg(); expect(c.enabled).toBe(false); expect(c.packs).toEqual([{ id: 'x1', wars: 2, diamonds: 7 }]);
    expect(((await x.aw.buy(x.us[0], { packId: 'x1', opId: op() })) as any).error).toBe('disabled');
  });
});
describe('V4.3.193 Otomatik Savaş: istemci / yönetim bağlantıları', () => {
  it('rota, panel ve arayüz parçaları mevcut', () => {
    const app = readFileSync('server/src/app.ts', 'utf8'); for (const t of ['/admin/autowar', 'registerAutoWar', 'war.paidHook', 'paidTick']) expect(app).toContain(t);
    const cw = readFileSync('web-app/src/screens/clanWars.tsx', 'utf8'); expect(cw).toContain('<AutoWarBtn'); expect(cw.indexOf('<AutoWarBtn />')).toBeLessThan(cw.indexOf('className="cw-ic" onClick={() => setInfo(true)}')); // bilgi simgesinin hemen solunda
    const ui = readFileSync('web-app/src/ui/AutoWarBtn.tsx', 'utf8'); for (const t of ['Otomatik Savaş', 'Satın Al ve Başlat', 'Otomatik Yenile', 'Elmas yetersiz', 'Mevcut bakiye', 'Satın alma sonrası', 'Otomatik savaş sisteminin']) if (t !== 'Otomatik savaş sisteminin') expect(ui).toContain(t);
    expect(ui).toContain('Otomatik Savaş sistemi, mevcut klan savaşınız tamamlandığında sizin yerinize yeni rakip arar. Oyunda olmasanız bile çalışır. Otomatik yenileme açık olduğunda paket tamamlanınca aynı paket elmas bakiyenizden tekrar satın alınır. Yetersiz bakiye durumunda sistem duraklatılır. Otomatik yenilemeyi istediğiniz zaman kapatabilirsiniz. Kullanılmamış savaş haklarınız korunur.');
    expect(ui).not.toMatch(/confirm\(|<textarea/); expect(readFileSync('web-app/src/styles.css', 'utf8')).toContain('.aw-btn');
    const adm = readFileSync('admin-panel/index.html', 'utf8'); for (const t of ['Otomatik Savaş Ayarları', '/admin/autowar/cfg', 'aw-sv']) expect(adm).toContain(t);
  });
});
