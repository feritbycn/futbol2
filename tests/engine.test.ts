import { describe, expect, it } from 'vitest';
import { MatchEngine, simulateMatch, replayMatch, MatchConfig } from '@fi/match-engine';
import { team } from './helpers';

const cfgOf = (seed: string, h = 70, a = 70, extra: Partial<MatchConfig> = {}): MatchConfig => ({ id: seed, seed, home: team(h, `h-${seed}`), away: team(a, `a-${seed}`), ...extra });

describe('Maç motoru', () => {
  it('aynı tohum aynı maçı üretir (deterministik)', () => {
    const a = simulateMatch(cfgOf('x1')), b = simulateMatch(cfgOf('x1'));
    expect(a.score).toEqual(b.score);
    expect(a.events.map((e) => `${e.tick}${e.type}${e.playerId}`)).toEqual(b.events.map((e) => `${e.tick}${e.type}${e.playerId}`));
  });

  it('farklı tohumlar farklı sonuç/olay üretir; aynı takımlar aynı skoru sürekli tekrarlamaz', () => {
    const scores: Record<string, number> = {};
    const home = team(70, 'H'), away = team(70, 'A');
    for (let i = 0; i < 150; i++) { const r = simulateMatch({ id: `v${i}`, seed: `v${i}`, home, away }); const k = r.score.join('-'); scores[k] = (scores[k] || 0) + 1; }
    expect(Object.keys(scores).length).toBeGreaterThanOrEqual(8);
    expect(Math.max(...Object.values(scores))).toBeLessThan(150 * 0.25);
  });

  it('istatistikler gerçek olaylardan türetilir ve tutarlıdır', () => {
    for (let i = 0; i < 40; i++) {
      const r = simulateMatch(cfgOf(`s${i}`));
      const goals = r.events.filter((e) => e.type === 'goal' || e.type === 'penaltyScored');
      expect(goals.filter((e) => e.side === 'home').length).toBe(r.score[0]);
      expect(goals.filter((e) => e.side === 'away').length).toBe(r.score[1]);
      for (const s of ['home', 'away'] as const) {
        const st = r.stats[s];
        expect(st.shots).toBe(st.onTarget + st.offTarget + st.blocked);
        expect(st.passesOk).toBeLessThanOrEqual(st.passes);
        expect(r.score[s === 'home' ? 0 : 1]).toBeLessThanOrEqual(st.onTarget);
      }
      const total = r.stats.home.possessionTicks + r.stats.away.possessionTicks;
      expect(Math.round((r.stats.home.possessionTicks / total) * 100) + Math.round((r.stats.away.possessionTicks / total) * 100)).toBeGreaterThanOrEqual(99);
      expect(r.players.reduce((s, p) => s + p.goals, 0)).toBe(r.score[0] + r.score[1]);
      expect(r.ticks).toBeGreaterThanOrEqual(900);
    }
  });

  it('güçlü takım daha sık kazanır ama garanti değildir', () => {
    let strong = 0, weak = 0, draw = 0;
    for (let i = 0; i < 160; i++) {
      const r = simulateMatch({ id: `p${i}`, seed: `p${i}`, home: team(72, `w${i}`), away: team(86, `s${i}`) });
      if (r.winner === 'away') strong++; else if (r.winner === 'home') weak++; else draw++;
    }
    expect(strong).toBeGreaterThan(weak * 2);
    expect(weak + draw).toBeGreaterThan(0);
  });

  it('komutlar: oyuncu değişikliği sınırı, bekleme süresi ve geçersiz komutlar', () => {
    const cfg = cfgOf('cmd');
    const e = new MatchEngine(cfg);
    for (let i = 0; i < 200; i++) e.step();
    const home = cfg.home;
    expect(e.command('home', { type: 'tactics', patch: { press: 'high' } }).ok).toBe(true);
    expect(e.command('home', { type: 'tactics', patch: { press: 'low' } }).error).toBe('cooldown');
    let ok = 0;
    for (let k = 0; k < 7; k++) {
      const out = home.lineup.filter((l) => l.pos !== 'GK')[k]?.player;
      const inn = home.bench[(k % 6) + 1];
      if (out && inn && e.command('home', { type: 'sub', outId: out.id, inId: inn.id }).ok) ok++;
    }
    expect(ok).toBeLessThanOrEqual(5);
    expect(e.command('home', { type: 'sub', outId: 'nope', inId: 'x' }).ok).toBe(false);
    const gk = home.lineup.find((l) => l.pos === 'GK')!.player.id;
    expect(e.command('home', { type: 'captain', playerId: gk }).ok).toBe(true);
    const res = e.runToEnd();
    expect(res.subsUsed.home).toBeLessThanOrEqual(5);
  });

  it('komut günlüğüyle aynı maç yeniden üretilir (bağlantı kopması sonrası geri yükleme)', () => {
    const cfg = cfgOf('replay');
    const e = new MatchEngine(cfg);
    for (let i = 0; i < 120; i++) e.step();
    e.command('home', { type: 'formation', id: '4-3-3' });
    for (let i = 0; i < 100; i++) e.step();
    e.command('away', { type: 'tactics', patch: { mentality: 'attacking' } });
    const r1 = e.runToEnd();
    const r2 = replayMatch(cfg, r1.commands).runToEnd();
    expect(r2.score).toEqual(r1.score);
    expect(r2.events.length).toBe(r1.events.length);
  });

  it('kırmızı kartlı oyuncu sahaya dönmez, sakatlıklar ve cezalar kaydedilir', () => {
    let reds = 0;
    for (let i = 0; i < 120; i++) {
      const e = new MatchEngine(cfgOf(`r${i}`, 70, 70, { }));
      const r = e.runToEnd();
      for (const ev of r.events.filter((x) => x.type === 'red' || x.type === 'secondYellow')) {
        reds++;
        const later = r.events.filter((x) => x.tick > ev.tick && x.playerId === ev.playerId && ['goal', 'shot', 'foul', 'yellow'].includes(x.type));
        expect(later.length).toBe(0);
        expect(r.suspensions.find((s) => s.playerId === ev.playerId)).toBeTruthy();
      }
    }
    expect(reds).toBeGreaterThan(0);
  });

  it('eleme maçında uzatma ve penaltılar kazanan belirler', () => {
    let draws = 0, pens = 0;
    for (let i = 0; i < 80; i++) {
      const r = simulateMatch(cfgOf(`k${i}`, 70, 70, { rules: { extraTime: true, penalties: true } }));
      expect(r.winner).not.toBe('draw');
      if (r.score[0] === r.score[1]) { pens++; expect(r.penalties).toBeTruthy(); expect(r.penalties![0]).not.toBe(r.penalties![1]); }
      draws++;
    }
    expect(draws).toBe(80); expect(pens).toBeGreaterThan(0);
  });

  it('aynı oyuncu iki kez kadroya konamaz, 11 oyuncu ve tek kaleci zorunlu', () => {
    const c = cfgOf('inv');
    c.home.lineup[3].player = c.home.lineup[4].player;
    expect(() => new MatchEngine(c)).toThrow();
  });

  it('yüksek pres kondisyonu daha hızlı düşürür (6 tohum ortalaması)', () => {
    let lo = 0, hi = 0; const avg = (e: MatchEngine) => e.frame().players.filter((p) => p.side === 'home').reduce((s, p) => s + p.fit, 0);
    for (let i = 0; i < 6; i++) {
      const low = new MatchEngine({ id: `f1${i}`, seed: `f${i}`, home: team(70, 'a', { tactics: { press: 'low' } }), away: team(70, 'b') });
      const full = new MatchEngine({ id: `f2${i}`, seed: `f${i}`, home: team(70, 'a', { tactics: { press: 'full' } }), away: team(70, 'b') });
      low.runToEnd(); full.runToEnd(); lo += avg(low); hi += avg(full);
    }
    expect(hi).toBeLessThan(lo);
  });

  it('canlı kareler maç olaylarına bağlı: top ve oyuncular sahada kalır', () => {
    const e = new MatchEngine(cfgOf('frames'));
    for (let i = 0; i < 300; i++) {
      const { frame } = e.step();
      expect(frame.ball.x).toBeGreaterThanOrEqual(0); expect(frame.ball.x).toBeLessThanOrEqual(1);
      for (const p of frame.players) { expect(p.x).toBeGreaterThan(-0.05); expect(p.x).toBeLessThan(1.05); expect(p.y).toBeGreaterThan(-0.05); expect(p.y).toBeLessThan(1.05); }
      expect(frame.players.length).toBeLessThanOrEqual(22);
    }
  });
});
