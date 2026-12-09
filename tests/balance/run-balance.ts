import { simulateMatch } from '@fi/match-engine';
import { team } from '../helpers';

interface Agg { n: number; goals: number; hw: number; aw: number; d: number; shots: number; sot: number; xg: number; poss: number; passAcc: number; fouls: number; yellow: number; red: number; pen: number; inj: number; corners: number; offs: number; hPoss: number; scores: Record<string, number> }
function run(label: string, mk: (i: number) => [ReturnType<typeof team>, ReturnType<typeof team>], N = 600) {
  const a: Agg = { n: N, goals: 0, hw: 0, aw: 0, d: 0, shots: 0, sot: 0, xg: 0, poss: 0, passAcc: 0, fouls: 0, yellow: 0, red: 0, pen: 0, inj: 0, corners: 0, offs: 0, hPoss: 0, scores: {} };
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const [h, w] = mk(i);
    const r = simulateMatch({ id: `m${i}`, seed: `${label}:${i}`, home: h, away: w });
    a.goals += r.score[0] + r.score[1];
    if (r.score[0] > r.score[1]) a.hw++; else if (r.score[0] < r.score[1]) a.aw++; else a.d++;
    const hs = r.stats.home, as = r.stats.away;
    a.shots += hs.shots + as.shots; a.sot += hs.onTarget + as.onTarget; a.xg += hs.xg + as.xg;
    a.hPoss += hs.possessionTicks / (hs.possessionTicks + as.possessionTicks);
    a.passAcc += (hs.passesOk + as.passesOk) / (hs.passes + as.passes);
    a.fouls += hs.fouls + as.fouls; a.yellow += hs.yellow + as.yellow; a.red += hs.red + as.red; a.corners += hs.corners + as.corners; a.offs += hs.offsides + as.offsides;
    a.pen += r.events.filter((e) => e.type.startsWith('penalty') && e.type !== 'penaltyAwarded').length;
    a.inj += r.injuries.length;
    const k = `${r.score[0]}-${r.score[1]}`; a.scores[k] = (a.scores[k] || 0) + 1;
  }
  const f = (v: number, d = 2) => (v / N).toFixed(d);
  const top = Object.entries(a.scores).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k}:${((v / N) * 100).toFixed(0)}%`).join(' ');
  console.log(`${label.padEnd(26)} gol/maç ${f(a.goals)} | İ.saha %${(a.hw / N * 100).toFixed(0)} B %${(a.d / N * 100).toFixed(0)} Dep %${(a.aw / N * 100).toFixed(0)} | şut ${f(a.shots, 1)} isabet ${f(a.sot, 1)} xG ${f(a.xg)} | ev.pos %${(a.hPoss / N * 100).toFixed(0)} pas %${(a.passAcc / N * 100).toFixed(0)} | faul ${f(a.fouls, 1)} sarı ${f(a.yellow, 1)} kırmızı ${f(a.red)} pen ${f(a.pen)} korner ${f(a.corners, 1)} ofs ${f(a.offs, 1)} sakat ${f(a.inj)} | ${top} | ${((Date.now() - t0) / N).toFixed(1)}ms/maç`);
  return a;
}
const N = Number(process.env.N || 600);
run('60 vs 60', (i) => [team(60, `h${i}`), team(60, `a${i}`)], N);
run('70 vs 75 (ev 70)', (i) => [team(70, `h${i}`), team(75, `a${i}`)], N);
run('80 vs 80', (i) => [team(80, `h${i}`), team(80, `a${i}`)], N);
run('75 (ev) vs 90', (i) => [team(75, `h${i}`), team(90, `a${i}`)], N);
run('90 (ev) vs 75', (i) => [team(90, `h${i}`), team(75, `a${i}`)], N);
run('yüksek pres vs düşük', (i) => [team(75, `h${i}`, { tactics: { press: 'full' } }), team(75, `a${i}`, { tactics: { press: 'low' } })], N);
run('hücum vs savunma', (i) => [team(75, `h${i}`, { tactics: { mentality: 'veryAttacking' } }), team(75, `a${i}`, { tactics: { mentality: 'veryDefensive' } })], N);
run('4-3-3 vs 5-3-2', (i) => [team(75, `h${i}`, { formation: '4-3-3' }), team(75, `a${i}`, { formation: '5-3-2' })], N);
run('kimya 95 vs 15', (i) => [team(75, `h${i}`, { chemistry: 95, morale: 90 }), team(75, `a${i}`, { chemistry: 15, morale: 20 })], N);
