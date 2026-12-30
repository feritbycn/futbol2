import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { readFileSync } from 'node:fs';
import { MatchEngine, simulateMatch, buildSetup } from '../match-engine/src';
import { WarSnaps } from '../server/src/warSnap';
import { MemoryStore } from '../server/src/store';
import * as G from '../web-app/src/game/state';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const gen = (seed: number, position: S.Position, ovr: number, id = `${position}${seed}`): S.Player => { const p = S.generatePlayer(S.createRng(seed), { gender: 'M', position, ovr }); p.id = id; p.name = `Oyuncu ${id}`; p.injury = null; p.suspension = 0; p.fitness = 100; p.altPositions = []; return p; };
const F442 = S.getFormation('4-4-2');
const team = (ovr: number, k: number) => [...F442.slots.map((s, i) => gen(k * 100 + i, s.pos, ovr, `t${k}x${i}`)), gen(k * 100 + 50, 'GK', ovr - 5, `t${k}bGK`), gen(k * 100 + 51, 'CB', ovr - 4, `t${k}bCB`), gen(k * 100 + 52, 'CM', ovr - 3, `t${k}bCM`), gen(k * 100 + 53, 'ST', ovr - 2, `t${k}bST`)];
const setup = (k: number, ovr: number, mode: any = 'auto', ids?: string[]) => { const pl = team(ovr, k); return buildSetup({ clubId: `C${k}`, name: `Takım ${k}`, short: `T${k}`, color: '#fff', gender: 'M', players: pl, formationId: '4-4-2', lineupIds: ids || pl.slice(0, 11).map((p) => p.id), benchIds: pl.slice(11).map((p) => p.id), mode }); };

describe('V4.3.254 mevki uyumu ve kadro kuralları', () => {
  it('uyum aralıkları: doğal %100, alternatif %97, yakın 85–95, orta 65–84, çok uyumsuz 55–64; renk aynı kaynaktan', () => {
    for (const a of S.POSITIONS) for (const b of S.POSITIONS) { const p = { position: a, altPositions: [] as S.Position[] }; const f = Math.round(S.positionFit(p, b) * 100); const band = S.fitBand(p, b);
      if (a === b) { expect(f).toBe(100); expect(band).toBe('good'); } else if ((a === 'GK') !== (b === 'GK')) { expect(S.canPlayAt(p, b)).toBe(false); expect(band).toBe('bad'); } else { expect(f).toBeGreaterThanOrEqual(55); expect(f).toBeLessThanOrEqual(95); expect(band).toBe(f >= 85 ? 'near' : f >= 65 ? 'mid' : 'bad'); expect(S.positionFit({ position: a, altPositions: [b] }, b)).toBe(0.97); } }
    expect(S.fitBand({ position: 'CB', altPositions: [] }, 'ST')).toBe('bad'); expect(S.fitBand({ position: 'CM', altPositions: [] }, 'CDM')).toBe('near');
  });
  it('90 GEN stoper forvette: özellik + uyum birlikte düşürür, geri alınca 90; kalıcı değerler değişmez', () => {
    const p = gen(7, 'CB', 90); const snap = JSON.stringify(p); const e = S.ovrAt(p, 'ST'); expect(e).toBe(Math.round(S.computeOvr(p.attrs, 'ST') * S.positionFit(p, 'ST'))); expect(e).toBeLessThan(Math.round(90 * 0.55)); expect(S.ovrAt(p, 'CB')).toBe(p.ovr); expect(JSON.stringify(p)).toBe(snap);
  });
  it('takım gücü: yanlış mevkide genel ve ilgili bölge gücü anında düşer, geri alınca aynı değere döner', () => {
    const pl = team(80, 1); const xi = (ids: number[]) => ids.map((n, i) => ({ player: pl[n], slot: F442.slots[i], slotIndex: i })); const n = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; const cb = F442.slots.findIndex((s) => s.pos === 'CB'), st = F442.slots.findIndex((s) => s.pos === 'ST'); const sw = [...n]; [sw[cb], sw[st]] = [sw[st], sw[cb]];
    const a = S.teamStrength(xi(n), pl.slice(11)), b = S.teamStrength(xi(sw), pl.slice(11)); expect(b.effective).toBeLessThan(a.effective - 3); expect(b.attack).toBeLessThan(a.attack); expect(b.defense).toBeLessThan(a.defense); expect(b.midfield).toBe(a.midfield); expect(S.teamStrength(xi(n), pl.slice(11))).toEqual(a);
  });
  it('yedek sırası: KL → DEF → OS → FV, grup içinde GEN; mevki seçilince en yüksek etkin GEN önde, sakat/cezalı/kaleci sonda', () => {
    const b = [gen(1, 'ST', 85), gen(2, 'CB', 70), gen(3, 'GK', 60), gen(4, 'CM', 75), gen(5, 'CB', 78), gen(6, 'GK', 72), gen(7, 'LW', 88)]; expect(S.sortBench(b).map((p) => `${p.position}${p.ovr}`)).toEqual(['GK72', 'GK60', 'CB78', 'CB70', 'CM75', 'LW88', 'ST85']);
    b[4].injury = { type: 'knee', matchesLeft: 2 }; const o = S.sortBench(b, 'CB'); expect(o[0].id).toBe('CB2'); expect(o.findIndex((p) => p.id === 'CB5')).toBe(4); expect(o.slice(5).every((p) => p.position === 'GK')).toBe(true); const ok = o.slice(0, 4).map((p) => S.ovrAt(p, 'CB')); expect([...ok].sort((x, y) => y - x)).toEqual(ok); expect(S.sortBench(b, 'GK').slice(0, 2).map((p) => p.ovr)).toEqual([72, 60]);
  });
  it('otomatik kadro: yüksek GEN’li uyumsuz yerine etkin GEN’i yüksek olan; kalede yalnız kaleci; yedekte her gruptan biri', () => {
    const pl = team(70, 2).slice(0, 15); const xi0 = S.autoLineup(pl, F442); const extra = [...pl, gen(900, 'CAM', 84, 'süperOOS')]; extra[0].fitness = 10; const xi = S.autoLineup(extra, F442); expect(xi).toHaveLength(11); expect(xi.find((a) => a.slot.pos === 'GK')!.player.position).toBe('GK'); expect(xi.filter((a) => a.player.position === 'GK')).toHaveLength(1);
    for (const a of xi) if (a.slot.pos !== 'GK') for (const p of extra) if (p.position !== 'GK' && !xi.some((x) => x.player.id === p.id)) expect(S.slotScore(p, a.slot.pos)).toBeLessThanOrEqual(S.slotScore(a.player, a.slot.pos) + 0.02); expect(xi0).toHaveLength(11);
    const g = new Set(S.autoBench(extra, xi).map((p) => S.posGroup(p.position))); expect(g.size).toBe(4);
    const weakGk = team(70, 3); weakGk[0].injury = { type: 'knee', matchesLeft: 3 }; expect(S.autoLineup(weakGk.filter(S.isAvailable), F442).find((a) => a.slot.pos === 'GK')!.player.id).toBe('t3bGK');
  });
  it('kayıt onarımı ve maç kurulumu: kalede saha oyuncusu / sahada kaleci düzeltilir; doğru kadro aynen kalır', () => {
    const pl = team(75, 4); const good = pl.slice(0, 11).map((p) => p.id); expect(S.enforceKeeper(pl, good, F442.slots)).toBe(good); const st = 10; const bad = [...good]; [bad[0], bad[st]] = [bad[st], bad[0]]; expect(S.enforceKeeper(pl, bad, F442.slots)).toEqual(good);
    const none = [...good]; none[0] = 't4bCB'; expect(S.enforceKeeper(pl, none, F442.slots)[0]).toBe('t4x0'); const two = [...good]; two[st] = 't4bGK'; const f = S.enforceKeeper(pl, two, F442.slots); expect(f[0]).toBe('t4x0'); expect(pl.find((p) => p.id === f[st])!.position).toBe('ST'); expect(setup(4, 75, 'auto', bad).lineup.find((l) => l.pos === 'GK')!.player.position).toBe('GK');
    const s = G.newSave({ lang: 'tr', username: 'mu', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 } } } as any); const n = s.players.length; const ids = [...s.lineupIds]; const p0 = G.lineupPower(s); [s.lineupIds[0], s.lineupIds[10]] = [s.lineupIds[10], s.lineupIds[0]]; expect(G.lineupPower(s)).toBeLessThan(p0); G.repairLineup(s); expect(s.lineupIds).toEqual(ids); expect(s.players).toHaveLength(n); expect(G.lineupPower(s)).toBe(p0);
  });
  it('motor: kaleciye saha oyuncusu ve sahaya kaleci engellenir; kaleci atılınca acil durum çalışır', () => {
    const e: any = new MatchEngine({ id: 'm', seed: 'm', home: setup(1, 78, 'manual'), away: setup(2, 78, 'manual') } as any); for (let i = 0; i < 20; i++) e.step();
    expect(e.command('home', { type: 'sub', outId: 't1x0', inId: 't1bCB' })).toEqual({ ok: false, error: 'gk' }); expect(e.command('home', { type: 'sub', outId: 't1x10', inId: 't1bGK' })).toEqual({ ok: false, error: 'gkField' }); expect(e.command('home', { type: 'swap', aId: 't1x0', bId: 't1x10' })).toMatchObject({ ok: false }); expect(e.sides.home.subsUsed).toBe(0);
    const kick = (side: string, id: string) => { const s = e.sides[side], l = s.live.find((x: any) => x.p.id === id); l.active = false; l.sentOff = true; l.offTick = e.tick; e.afterLoss(s, l); }; kick('home', 't1x0'); const act = () => e.sides.home.live.filter((l: any) => l.active); const em = act().find((l: any) => l.pos === 'GK'); expect(em.p.position).not.toBe('GK'); expect(act()).toHaveLength(10);
    const out = act().find((l: any) => l.pos === 'ST'); expect(e.command('home', { type: 'sub', outId: out.p.id, inId: 't1bGK' })).toEqual({ ok: true }); expect(act().find((l: any) => l.pos === 'GK').p.id).toBe('t1bGK'); expect(act()).toHaveLength(10);
    const a: any = new MatchEngine({ id: 'a', seed: 'a', home: setup(1, 78), away: setup(2, 78) } as any); for (let i = 0; i < 20; i++) a.step(); const s = a.sides.home, l = s.live[0]; l.active = false; l.sentOff = true; l.offTick = a.tick; a.afterLoss(s, l); const on = s.live.filter((x: any) => x.active); expect(on).toHaveLength(10); expect(on.find((x: any) => x.pos === 'GK').p.id).toBe('t1bGK'); expect(s.subsUsed).toBe(1);
  });
  it('gerçek maç performansı: hücum/savunma/pas toplamı düşer, 200 maçta yanlış dizilen takım belirgin kaybeder', () => {
    const pl = team(78, 1); const ids = pl.slice(0, 11).map((p) => p.id); const di = F442.slots.map((s, i) => [s.pos, i] as const).filter(([p]) => p === 'CB').map(([, i]) => i), ai = F442.slots.map((s, i) => [s.pos, i] as const).filter(([p]) => p === 'ST').map(([, i]) => i); const bad = [...ids]; di.forEach((d, k) => { [bad[d], bad[ai[k]]] = [bad[ai[k]], bad[d]]; });
    const agg = (x: string[]) => { const e: any = new MatchEngine({ id: 'q', seed: 'q', home: setup(1, 78, 'auto', x), away: setup(2, 78) } as any); e.step(); e.calcAgg(e.sides.home, true); return e.sides.home.agg; }; const g = agg(ids), w = agg(bad); expect(w.A).toBeLessThan(g.A); expect(w.D).toBeLessThan(g.D); expect(w.M).toBeLessThan(g.M);
    const run = (x: string[]) => { let pts = 0, gd = 0; for (let i = 0; i < 200; i++) { const r = simulateMatch({ id: `r${i}`, seed: `r${i}`, home: setup(1, 78, 'auto', x), away: setup(2, 78) } as any); const [a, b] = (r as any).score; gd += a - b; pts += a > b ? 3 : a === b ? 1 : 0; } return { pts, gd }; }; const A = run(ids), B = run(bad); console.log('doğru', A, 'yanlış', B); expect(B.pts).toBeLessThan(A.pts * 0.8); expect(B.gd).toBeLessThan(A.gd);
  }, 120_000);
  it('sunucu: gönderilen GEN’e güvenmez, kaleciyi doğru mevkiye koyar, gücü etkin GEN’le hesaplar', async () => {
    const st = new MemoryStore(); const w = new WarSnaps(st as any); const pl = team(80, 6); const ids = pl.slice(0, 11).map((p) => p.id); const body = (l: string[]) => ({ players: pl.map((p) => ({ ...p, ovr: 99 })), lineupIds: l, benchIds: pl.slice(11).map((p) => p.id), formationId: '4-4-2' }); const a: any = await w.submit(1, body(ids)); expect(a.ok).toBe(true); expect(a.power).toBeLessThan(85);
    const x = [...ids]; [x[0], x[10]] = [x[10], x[0]]; const b: any = await w.submit(1, body(x)); expect(b.power).toBe(a.power); expect((await w.get(1))!.lineupIds).toEqual(ids); const y = [...ids]; [y[2], y[10]] = [y[10], y[2]]; expect(((await w.submit(1, body(y))) as any).power).toBeLessThan(a.power);
    const sn = (await w.get(1))!; sn.lineupIds = ids; const e = w.eligible(sn, { [ids[0]]: 1, [ids[10]]: 1 }); expect(e.xi[0].id).toBe('t6bGK'); expect(e.xi[10].id).toBe('t6bST');
  });
  it('ekranlar ortak işlevleri kullanır', () => { const m = rd('web-app/src/screens/main.tsx'), c = rd('web-app/src/ui/card.tsx'), v = rd('web-app/src/ui/SubView.tsx'); expect(m).toContain('keeperBlock'); expect(m).toContain('sortBench('); expect(c).toContain('ovrAt(p, pos as any)'); expect(c).toContain('Bu mevkiye yalnızca kaleci yerleştirilebilir.'); expect(v).toContain('sortBench('); expect(v).toContain('teamStrength('); });
});
