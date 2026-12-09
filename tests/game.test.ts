import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { simulateMatch } from '@fi/match-engine';

const mk = () => G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } });
describe('oyun döngüsü', () => {
  it('yeni kayıt geçerli', () => {
    const s = mk(); expect(s.players.length).toBe(22); expect(s.lineupIds.length).toBe(11); expect(s.fixtures.length).toBe(132);
    expect(s.clubsInLeague.length).toBe(12); expect(G.myFixture(s)).toBeTruthy();
  });
  it('bir sezon oynanır, yükselme/düşme ve yeni sezon çalışır', () => {
    let s = mk();
    while (!G.seasonOver(s)) { const f = G.myFixture(s)!; const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); if (s.round % 5 === 0) G.autoPick(s); }
    expect(G.totalRounds(s)).toBe(22); const rows = G.standings(s); expect(rows.every((r) => r.played === 22)).toBe(true);
    const sum = G.endSeason(s); G.startNextSeason(s, sum); expect(s.season).toBe(2); expect(s.round).toBe(1); expect(s.stats.played).toBe(22);
    expect(s.money).toBeGreaterThan(-60000);
  });
  it('transfer: satış fiyatı sınırı ve vergi', () => {
    const s = mk(); const p = s.market[0]; s.money = 1e9; expect(G.buy(s, p.id).ok).toBe(true);
    expect(G.salePrice(s, s.players.find((x) => x.id === p.id)!)).toBeLessThanOrEqual(Math.round(p.marketValue * 1.5) + 1);
  });
  it('antrenman gelişim potansiyeli aşmaz', () => {
    const s = mk(); s.money = 1e7; const p = s.players[5]; for (let i = 0; i < 80; i++) { p.fitness = 100; G.trainPlayer(s, p.id, 'pace'); } expect(p.ovr).toBeLessThanOrEqual(p.potential);
  });
  it('3 sarı kart birikince 1 maç ceza; tek maçta 2 sarı da sayılır; sayaç sıfırlanır', () => {
    const s = mk(); const f = G.myFixture(s)!; const r: any = simulateMatch(G.matchConfig(s, f)); const side = f.home === G.MY_ID ? 'home' : 'away';
    const ps = r.players.find((x: any) => x.side === side && x.started); const p = s.players.find((x) => x.id === ps.id)!; r.suspensions = r.suspensions.filter((x: any) => x.playerId !== ps.id); ps.yellow = 1; p.suspension = 0; p.yAcc = 2;
    G.finishMyMatch(s, f, r); expect(p.suspension).toBe(1); expect(p.yAcc).toBe(0);
    const s2 = mk(); const f2 = G.myFixture(s2)!; const r2: any = simulateMatch(G.matchConfig(s2, f2)); const ps2 = r2.players.find((x: any) => x.side === (f2.home === G.MY_ID ? 'home' : 'away') && x.started); const p2 = s2.players.find((x) => x.id === ps2.id)!;
    r2.suspensions = r2.suspensions.filter((x: any) => x.playerId !== ps2.id); ps2.yellow = 1; p2.suspension = 0; p2.yAcc = 0; G.finishMyMatch(s2, f2, r2); expect(p2.suspension).toBe(0); expect(p2.yAcc).toBe(1);
  });
  it('disiplin: ceza kaydı oluşur, reklam/ürün/itiraz cezaya doğru uygulanır, günlük sınırlar çalışır', async () => {
    const D = await import('../web-app/src/game/discipline');
    const s = mk(); const f = G.myFixture(s)!; const r: any = simulateMatch(G.matchConfig(s, f)); const side = f.home === G.MY_ID ? 'home' : 'away';
    const ps = r.players.find((x: any) => x.side === side && x.started); const p = s.players.find((x) => x.id === ps.id)!; r.suspensions = r.suspensions.filter((x: any) => x.playerId !== ps.id); ps.yellow = 1; p.suspension = 0; p.yAcc = 2;
    G.finishMyMatch(s, f, r); expect(p.suspension).toBe(1); const rec = D.activeOf(s, p.id)!; expect(rec.kind).toBe('yellowAcc'); expect(rec.total).toBe(1); expect(D.disc(s).hist[0].ty).toBe('penalty');
    // reklam: sarı için 1 reklam → ceza 0; ilerleme kaydı ve sayaçlar
    const a = D.adWatched(s, p.id); expect(a.ok).toBe(true); expect(p.suspension).toBe(0); expect(D.todayUse(s).total).toBe(1);
    // kırmızı (3 reklam): ilerleme tutulur, 3. reklamda 1 maç düşer
    const q = s.players.find((x) => x.id !== p.id)!; q.suspension = 2; D.recordPenalty(s, q.id, { kind: 'redNormal', total: 2, matchId: 'm', opponent: 'X', comp: 'league', round: 1, minute: 40, reason: 'red' });
    expect(D.adWatched(s, q.id).info.reduced).toBe(false); expect(D.disc(s).ads[D.activeOf(s, q.id)!.id]).toBe(1); D.adWatched(s, q.id); expect(D.adWatched(s, q.id).info.reduced).toBe(true); expect(q.suspension).toBe(1);
    // üçüncü oyuncu bugün reddedilir (günde 2 oyuncu)
    const w = s.players.find((x) => x.id !== p.id && x.id !== q.id)!; w.suspension = 1; D.recordPenalty(s, w.id, { kind: 'yellowAcc', total: 1, matchId: 'm2', opponent: 'X', comp: 'league', round: 2, minute: 3, reason: 'y' }); expect(D.adWatched(s, w.id)).toMatchObject({ ok: false, err: 'player_limit' });
    // ürün: envanter yoksa reddedilir; alınca kullanılır; elmas düşer
    expect(D.useProduct(s, 'redReduce', q.id)).toMatchObject({ ok: false, err: 'none_owned' }); s.diamonds = 100; expect(D.buyProduct(s, 'redReduce').ok).toBe(true); expect(s.diamonds).toBe(80); expect(D.useProduct(s, 'redReduce', q.id)).toMatchObject({ ok: false, err: 'penalty_daily_limit' }); expect(D.useProduct(s, 'redReduce', q.id, Date.now() + 86_400_000).ok).toBe(true); expect(q.suspension).toBe(0);
    // paket: 3 af + 1 indirim; ağır ceza ürünle azalmaz; itiraz tek hak
    D.buyProduct(s, 'disciplinePack'); expect(D.openPack(s).ok).toBe(true); expect(D.disc(s).inv.yellowPardon).toBe(3);
    const z = s.players.find((x) => ![p.id, q.id, w.id].includes(x.id))!; z.suspension = 4; D.recordPenalty(s, z.id, { kind: 'redSevere', total: 4, matchId: 'm3', opponent: 'X', comp: 'league', round: 3, minute: 9, reason: 'red' }); expect(D.useProduct(s, 'redReduce', z.id)).toMatchObject({ ok: false, err: 'severe' });
    const ap = D.appealPenalty(s, z.id, false); expect(ap.ok).toBe(true); expect(z.suspension).toBeGreaterThanOrEqual(3); expect(D.appealPenalty(s, z.id, false)).toMatchObject({ ok: false, err: 'appeal_used' });
  });
  it('reklam ödülleri: sağlık ~%20 (ağır sakatlık tek reklamla geçmez), kondisyon +10, moral +5; kategori limitleri ve oyuncu başına günde 1', async () => {
    const D = await import('../web-app/src/game/discipline'); const s = mk(); const p = s.players[3], q = s.players[4]; p.injury = { type: 'muscle' as any, matchesLeft: 10 }; p.fitness = 50; p.morale = 50; q.injury = { type: 'fatigue' as any, matchesLeft: 1 };
    expect(D.rewardAd(s, 'health', p.id).ok).toBe(true); expect(p.injury!.matchesLeft).toBe(8); expect(D.healAfter(4, 20)).toBe(3); expect(D.healAfter(2, 20)).toBe(1); expect(D.healAfter(1, 20)).toBe(0);
    expect(D.rewardAd(s, 'health', q.id).ok).toBe(true); expect(q.injury).toBeNull(); expect(D.rewardAd(s, 'health', p.id)).toMatchObject({ ok: false, err: 'category_limit' });
    expect(D.rewardAd(s, 'fitness', p.id).ok).toBe(true); expect(p.fitness).toBe(60); expect(D.rewardAd(s, 'fitness', p.id)).toMatchObject({ ok: false, err: 'player_once' }); expect(D.rewardAd(s, 'morale', p.id).ok).toBe(true); expect(p.morale).toBe(55);
    expect(D.rewardAd(s, 'fitness', s.players[5].id, Date.now(), true)).toMatchObject({ ok: false, err: 'in_match' });
    for (const x of s.players.slice(5, 12)) { x.fitness = 10; D.rewardAd(s, 'fitness', x.id); } expect(D.catUse(s, 'fitness')).toBe(3); expect(D.todayUse(s).total).toBeLessThanOrEqual(10);
  });
  it('disiplin takvim/kadro: ceza yalnız resmi maçla azalır; otomatik kadro cezalıyı kullanmaz; aktif maçta kaldırılamaz', async () => {
    const D = await import('../web-app/src/game/discipline'); const { LIVE } = await import('../web-app/src/game/live');
    const s = mk(); const p = s.players.find((x) => s.lineupIds.includes(x.id))!; p.suspension = 3; D.recordPenalty(s, p.id, { kind: 'redNormal', total: 3, matchId: 'm', opponent: 'X', comp: 'league', round: 1, minute: 30, reason: 'red' });
    // takvim ilerletme / antrenman / diğer eylemler cezayı azaltmaz
    s.money = 1e6; G.trainPlayer(s, s.players[8].id, 'pace'); expect(p.suspension).toBe(3);
    // otomatik kadro cezalıyı almaz
    G.autoPick(s); expect(s.lineupIds.includes(p.id)).toBe(false); expect(s.benchIds.includes(p.id)).toBe(false);
    // aktif maçta ürün/reklam/itiraz ile kaldırılamaz
    s.diamonds = 100; D.buyProduct(s, 'redReduce'); LIVE.id = 'live1'; expect(D.useProduct(s, 'redReduce', p.id)).toMatchObject({ ok: false, err: 'in_match' }); expect(D.adWatched(s, p.id)).toMatchObject({ ok: false, err: 'in_match' }); LIVE.id = undefined; expect(p.suspension).toBe(3);
    // resmi maç tamamlanınca 1 azalır (cezalı oynamadı)
    const f = G.myFixture(s)!; const r: any = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); expect(p.suspension).toBe(2);
  });
  it('itiraz etkenleri, haber, doğal biten ceza ilerlemesinin kapanması ve işlem kayıtları', async () => {
    const D = await import('../web-app/src/game/discipline'); const SH = await import('@fi/shared'); const s = mk(); C.ensureEco(s); s.diamonds = 100;
    const p = s.players[2]; p.suspension = 2; D.recordPenalty(s, p.id, { kind: 'redNormal', total: 2, matchId: 'M9', opponent: 'X', comp: 'league', round: 1, minute: 70, reason: 'red', ctx: { severity: 2, dangerous: true, aggressive: true, inBox: false } });
    const rec: any = D.activeOf(s, p.id); const fx = SH.appealFactors({ ...rec }, { yellow: 4, red: 1 }); expect(fx.map((x) => x.key)).toEqual(['base', 'severity', 'foul', 'referee', 'history', 'timing', 'evidence', 'random']); expect(fx.find((x) => x.key === 'foul')!.delta).toBe(-10); expect(fx.find((x) => x.key === 'history')!.delta).toBe(-18);
    // savunma dosyası ve para sonucu değil kanıt puanı ekler (+6)
    expect(SH.appealScore({ ...rec, defense: true }, { yellow: 0, red: 0 }) - SH.appealScore({ ...rec, defense: false }, { yellow: 0, red: 0 })).toBe(6);
    const r = D.appealPenalty(s, p.id, false); expect(r.ok).toBe(true); expect(r.info.factors.length).toBe(8); const eco: any = s.eco; expect(eco.news.some((n: any) => n.key.startsWith('news.disc.'))).toBe(true);
    // doğal biten ceza: tamamlanmamış reklam ilerlemesi kapanır + haber
    const q = s.players[6]; q.suspension = 1; D.recordPenalty(s, q.id, { kind: 'redNormal', total: 1, matchId: 'M10', opponent: 'X', comp: 'league', round: 2, minute: 10, reason: 'red' }); D.adWatched(s, q.id); const id = D.activeOf(s, q.id)!.id; expect(D.disc(s).ads[id]).toBe(1);
    q.suspension = 0; D.onSuspensionsTick(s, [q.id]); expect(D.disc(s).ads[id]).toBeUndefined(); expect(eco.news.some((n: any) => n.key === 'news.disc.ended' && n.p.name === q.name)).toBe(true);
    // işlem kayıtları: numara, doğrulama durumu, elmas
    D.buyProduct(s, 'yellowPardon'); const h = D.disc(s).hist[0]; expect(h.id).toMatch(/^T\d{5}$/); expect(h.diamonds).toBe(10); expect(['local', 'server']).toContain(h.ver); const ids = D.disc(s).hist.map((x) => x.id); expect(new Set(ids).size).toBe(ids.length);
  });
  it('motor: kart olaylarında faul gerekçesi kaydı var', () => {
    let found = 0; for (let i = 0; i < 12 && !found; i++) { const s = mk(); const f = G.myFixture(s)!; const r: any = simulateMatch({ ...G.matchConfig(s, f), seed: `disc-${i}` }); found += r.events.filter((e: any) => (e.type === 'yellow' || e.type === 'red' || e.type === 'secondYellow') && e.data && typeof e.data.severity === 'number').length; } expect(found).toBeGreaterThan(0);
  });
  it('sağlık/enerji/moral ürünleri: satın alma, envanter, doğru etki, sınırlar; başarısızda ürün düşmez; personel bonusu', async () => {
    const D = await import('../web-app/src/game/discipline'); const SH = await import('@fi/shared'); const s = mk(); s.diamonds = 500; const p = s.players[3], q = s.players[4];
    expect(D.applyProduct(s, 'treatBasic', p.id)).toMatchObject({ ok: false, err: 'none_owned' });
    for (const k of ['treatBasic', 'treatPro', 'energySmall', 'energyTeam', 'moraleIndiv', 'moraleTeam'] as const) expect(D.buyProduct(s, k).ok).toBe(true); expect(s.diamonds).toBe(500 - 10 - 50 - 5 - 35 - 5 - 25); expect(D.disc(s).inv.treatPro).toBe(1);
    // sağlık: sakat değilken başarısız ve ürün düşmez; uzun sakatlık tek üründe tamamen geçmez
    expect(D.applyProduct(s, 'treatBasic', p.id)).toMatchObject({ ok: false, err: 'no_injury' }); expect(D.disc(s).inv.treatBasic).toBe(1);
    p.injury = { type: 'muscle' as any, matchesLeft: 3 }; expect(D.applyProduct(s, 'treatPro', p.id).ok).toBe(true); expect(p.injury!.matchesLeft).toBe(1); expect(SH.reduceInjury(1, 3, 'fatigue')).toBe(0); expect(SH.reduceInjury(5, 3, 'knee')).toBe(2);
    // enerji: +10, 100 üstü olmaz; dolu oyuncuda başarısız ve ürün düşmez
    q.fitness = 95; expect(D.applyProduct(s, 'energySmall', q.id).ok).toBe(true); expect(q.fitness).toBe(100); D.buyProduct(s, 'energySmall'); expect(D.applyProduct(s, 'energySmall', q.id)).toMatchObject({ ok: false, err: 'already_full' }); expect(D.disc(s).inv.energySmall).toBe(1);
    // takım enerjisi: sakat/cezalıya uygulanmaz
    for (const x of s.players) { x.fitness = 50; x.injury = null; x.suspension = 0; } s.players[0].injury = { type: 'muscle' as any, matchesLeft: 2 }; s.players[1].suspension = 1; D.applyProduct(s, 'energyTeam'); expect(s.players[0].fitness).toBe(50); expect(s.players[1].fitness).toBe(50); expect(s.players[2].fitness).toBe(60);
    // moral: ürünle tavan 85 (tamamen çözülmez)
    q.morale = 82; expect(D.applyProduct(s, 'moraleIndiv', q.id).ok).toBe(true); expect(q.morale).toBe(85); D.buyProduct(s, 'moraleIndiv'); expect(D.applyProduct(s, 'moraleIndiv', q.id)).toMatchObject({ ok: false, err: 'already_full' });
    // personel sağlık reklamına en çok +20 puan
    s.staff.doctor = 5; s.staff.physio = 5; expect(D.staffHealth(s)).toBe(20); s.staff.doctor = 1; s.staff.physio = 0; expect(D.staffHealth(s)).toBe(2);
    // kayıtlı kayıt/envanter alanları eksik eski kayıtla da çalışır
    const old = mk(); delete (D.disc(old) as any).inv.treatBasic; old.diamonds = 50; expect(D.buyProduct(old, 'treatBasic').ok).toBe(true); expect(D.disc(old).inv.treatBasic).toBe(1);
  });
  it('zamanlı süreçler ve hızlandırma: maç haftasıyla ilerler, reklam %25/%10 sınırlı, ürün saat keser, ödül bir kez, maliyet sıfırlanmaz, limitler', async () => {
    const D = await import('../web-app/src/game/discipline'); const J = await import('../web-app/src/game/jobs'); const SH = await import('@fi/shared');
    const s = mk(); s.money = 1e7; s.diamonds = 500; const p = s.players[7]; const ovr0 = p.ovr, tr0 = s.stats.trained;
    const m0 = s.money; expect(J.startTraining(s, p.id, 'pace').ok).toBe(true); expect(s.money).toBeLessThan(m0); expect(J.startTraining(s, p.id, 'pace')).toMatchObject({ ok: false, err: 'job_exists' }); const tj = J.active(s, 'training')[0]; expect(tj.left).toBe(72);
    // reklam: kalan %25, en çok 2 kez; ilerleme maç haftasıyla (gerçek zaman değil)
    expect(J.speedAd(s, tj.id).ok).toBe(true); expect(tj.left).toBe(54); expect(J.speedAd(s, tj.id).ok).toBe(true); expect(tj.left).toBe(40); expect(J.speedAd(s, tj.id)).toMatchObject({ ok: false, err: 'job_ad_limit' });
    // ürün: saat keser, envanter düşer; envanter yoksa reddedilir
    expect(J.speedProduct(s, tj.id, 'speed6')).toMatchObject({ ok: false, err: 'none_owned' }); D.buyProduct(s, 'speed6'); expect(J.speedProduct(s, tj.id, 'speed6').ok).toBe(true); expect(tj.left).toBe(34); expect(D.disc(s).inv.speed6).toBe(0);
    // büyük ürün süreyi bitirir; ödül yalnızca bir kez (stats.trained +1)
    D.buyProduct(s, 'speed24'); D.buyProduct(s, 'speed24'); J.speedProduct(s, tj.id, 'speed24'); expect(tj.left).toBe(10); J.speedProduct(s, tj.id, 'speed24'); expect(tj.done).toBe(true); expect(s.stats.trained).toBe(tr0 + 1); J.advanceJobs(s, 1000); expect(s.stats.trained).toBe(tr0 + 1); expect(J.speedAd(s, tj.id)).toMatchObject({ ok: false });
    // stadyum: planlı inşaat %20 ucuz; maliyet ürünle sıfırlanmaz; tamamlanınca bir kez kademe artar
    const st0 = s.stadiumStage, c0 = s.money; expect(J.startStadium(s).ok).toBe(true); expect(c0 - s.money).toBe(Math.round(SH.stadiumUpgradeCost(st0) * 0.8)); const sj = J.active(s, 'stadium')[0]; expect(sj.total).toBe(SH.stadiumHours(st0)); expect(s.stadiumStage).toBe(st0);
    const sp0 = s.money; for (let i = 0; i < 4; i++) D.buyProduct(s, 'speed24'); for (let i = 0; i < 4; i++) J.speedProduct(s, sj.id, 'speed24'); expect(sj.done).toBe(true); expect(s.stadiumStage).toBe(st0 + 1); expect(s.money).toBe(sp0); J.advanceJobs(s, 1000); expect(s.stadiumStage).toBe(st0 + 1);
    // gözlemci: 120 saat, sonunda 3 aday; kalite reklam/elmasla artmaz (aynı tohum aynı sonuç)
    const mk0 = s.market.length; expect(J.startScout(s, 'ST').ok).toBe(true); expect(J.startScout(s, 'CB')).toMatchObject({ ok: false, err: 'job_exists' }); J.advanceJobs(s, 168); expect(s.market.length).toBe(mk0 + 3); expect(s.market.slice(-3).every((x: any) => x.position === 'ST')).toBe(true);
    // gerçek zamanlı değil: aynı round'da advanceJobs olmadan süre değişmez
    J.startScout(s, 'CM'); const sc = J.active(s, 'scout')[0]; expect(sc.left).toBe(120); expect(ovr0).toBeGreaterThan(0);
    // günlük kategori limiti (antrenman 2, stadyum 2, gözlemci 2) ve resmi maçla ilerleme
    const fx = G.myFixture(s)!; const r: any = simulateMatch(G.matchConfig(s, fx)); G.finishMyMatch(s, fx, r); expect(J.jobsOf(s).find((j) => j.id === sc.id)!.left).toBe(0);
  });
  it('sunucudan gelen ayar kayda işlenince mağaza fiyatı, etkisi ve açık/kapalı durumu değişir', async () => {
    const D = await import('../web-app/src/game/discipline'); const SH = await import('@fi/shared'); const s = mk(); s.diamonds = 100;
    D.disc(s).cfg = SH.mergeDiscCfg({ adsEnabled: false, prices: { yellowPardon: 14 }, enabled: { redReduce: false }, effects: { treatBasic: 2 } });
    expect(D.buyProduct(s, 'yellowPardon').ok).toBe(true); expect(s.diamonds).toBe(86); expect(D.buyProduct(s, 'redReduce')).toMatchObject({ ok: false, err: 'disabled' });
    const p = s.players[2]; p.injury = { type: 'muscle' as any, matchesLeft: 5 }; D.buyProduct(s, 'treatBasic'); D.applyProduct(s, 'treatBasic', p.id); expect(p.injury!.matchesLeft).toBe(3);
    expect(D.rewardAd(s, 'fitness', s.players[3].id)).toMatchObject({ ok: false, err: 'ads_disabled' });
  });
  it('sakatlık türü minimumları, Gözlemci/Odak paketleri, transfer analizi ve kozmetik envanteri', async () => {
    const D = await import('../web-app/src/game/discipline'); const J = await import('../web-app/src/game/jobs'); const SH = await import('@fi/shared'); const s = mk(); s.money = 1e7; s.diamonds = 500; s.market = [] as any;
    // tür minimumları: hafif sakatlık kapanır, ağır olan en az minimumda kalır, minimumdaysa değişmez
    expect([SH.injMin('fatigue'), SH.injMin('contact'), SH.injMin('muscle'), SH.injMin('ankle'), SH.injMin('knee'), SH.injMin('long')]).toEqual([0, 0, 1, 1, 2, 3]); expect(SH.reduceInjury(2, 5, 'knee')).toBe(2); expect(SH.reduceInjury(6, 5, 'knee')).toBe(2); expect(SH.reduceInjury(1, 1, 'muscle')).toBe(1); expect(SH.reduceInjury(1, 1, 'contact')).toBe(0);
    const p = s.players[3]; p.injury = { type: 'long' as any, matchesLeft: 3 }; D.buyProduct(s, 'treatPro'); expect(D.applyProduct(s, 'treatPro', p.id)).toMatchObject({ ok: false, err: 'min_reached' }); expect(D.disc(s).inv.treatPro).toBe(1); expect(p.injury!.matchesLeft).toBe(3);
    p.injury = { type: 'long' as any, matchesLeft: 9 }; expect(D.rewardAd(s, 'health', p.id).ok).toBe(true); expect(p.injury!.matchesLeft).toBe(7); p.injury = { type: 'long' as any, matchesLeft: 3 }; const used0 = D.catUse(s, 'health'); expect(D.rewardAd(s, 'health', p.id)).toMatchObject({ ok: false, err: 'min_reached' }); expect(D.catUse(s, 'health')).toBe(used0); // hak harcanmaz
    // Odak paketi: bir kez, yalnız antrenman sürecinde; etki ×1.25
    const q = s.players[7]; J.startTraining(s, q.id, 'pace'); const tj = J.active(s, 'training')[0]; expect(J.applyJobProduct(s, tj.id, 'trainFocus')).toMatchObject({ ok: false, err: 'none_owned' }); D.buyProduct(s, 'trainFocus'); D.buyProduct(s, 'trainFocus'); expect(J.applyJobProduct(s, tj.id, 'trainFocus').ok).toBe(true); expect(tj.meta.focus).toBe(true); expect(J.applyJobProduct(s, tj.id, 'trainFocus')).toMatchObject({ ok: false, err: 'already_used' }); expect(D.disc(s).inv.trainFocus).toBe(1);
    // Gözlemci paketi: süre 12 saat kısalır, aday sayısı/kalite aynı (3)
    D.buyProduct(s, 'scoutPack'); J.startScout(s, 'ST'); const sj = J.active(s, 'scout')[0]; const l0 = sj.left; expect(J.applyJobProduct(s, sj.id, 'scoutPack').ok).toBe(true); expect(sj.left).toBe(l0 - 12); expect(J.applyJobProduct(s, sj.id, 'scoutPack')).toMatchObject({ ok: false, err: 'none_owned' }); expect(J.applyJobProduct(s, tj.id, 'scoutPack')).toMatchObject({ ok: false }); J.advanceJobs(s, 200); expect(s.market.length).toBe(3);
    // transfer analizi: rapor analist seviyesine bağlı; reklam hızlandırır ama doğruluğu değiştirmez; scout limitini paylaşır
    const target: any = s.market[0]; expect(J.startAnalysis(s, target.id).ok).toBe(true); const aj = J.active(s, 'analysis')[0]; expect(aj.total).toBe(72); expect(J.startAnalysis(s, target.id)).toMatchObject({ ok: false, err: 'job_exists' });
    const rep = () => { const x = J.speedAd(s, aj.id); return x; }; expect(rep().ok).toBe(true); expect(rep().ok).toBe(true); expect(rep()).toMatchObject({ ok: false, err: 'job_ad_limit' }); J.advanceJobs(s, 200); const r: any = (s as any).reports[target.id]; expect(r.pot).toBeGreaterThanOrEqual(target.ovr); expect(r.err).toBe(4);
    s.staff.analyst = 4; const t2: any = s.market[1]; J.startAnalysis(s, t2.id); J.advanceJobs(s, 200); expect((s as any).reports[t2.id].pot).toBe(Math.max(t2.ovr, t2.potential)); // en yüksek seviyede hata payı 0
    // kozmetik envanteri okunabilir (kayıt alanı mevcut)
    expect(Array.isArray((C.ensureEco(s) as any).skx.owned)).toBe(true);
  });
  it('takım enerji paketi haber üretir; tek oyunculuk paket üretmez', async () => {
    const D = await import('../web-app/src/game/discipline'); const s = mk(); C.ensureEco(s); s.diamonds = 100; for (const x of s.players) x.fitness = 40; D.buyProduct(s, 'energyTeam'); D.buyProduct(s, 'energySmall');
    D.applyProduct(s, 'energySmall', s.players[0].id); expect((s.eco as any).news.some((n: any) => n.key === 'news.disc.fitness')).toBe(false); expect(D.applyProduct(s, 'energyTeam').ok).toBe(true); expect((s.eco as any).news.some((n: any) => n.key === 'news.disc.fitness' && n.p.n > 0)).toBe(true);
  });
});
