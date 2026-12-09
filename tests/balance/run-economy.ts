// Ekonomi simülasyonu: 3 strateji × 10 sezon, 1 lig seviyesi. Çalıştır: npx tsx tests/balance/run-economy.ts
import * as G from '../../web-app/src/game/state';
import { simulateMatch } from '@fi/match-engine';
import { STADIUM_STAGES, stadiumUpgradeCost, stadiumCapacityAt } from '@fi/shared';

function run(strategy: 'passive' | 'stadium' | 'train' | 'buyer', seasons = 8) {
  const s = G.newSave({ lang: 'tr', username: strategy, guest: true, club: { name: 'Sim FK', short: 'SIM', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#112233', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'S', slogan: '' } });
  const out: string[] = [];
  for (let k = 0; k < seasons; k++) {
    let minMoney = s.money;
    while (!G.seasonOver(s)) {
      const f = G.myFixture(s)!; G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); G.autoPick(s); minMoney = Math.min(minMoney, s.money);
      if (strategy === 'stadium' && s.money > stadiumUpgradeCost(s.stadiumStage) * 1.5) G.upgradeStadium(s);
      if (strategy === 'buyer') {
        const worst = [...s.players].sort((a, b) => a.ovr - b.ovr);
        const cand = s.market.filter((m) => m.ovr >= (worst[Math.min(3, worst.length - 1)]?.ovr ?? 0) + 3 && m.marketValue < s.money - 25000).sort((a, b) => b.ovr / Math.log(b.marketValue + 10) - a.ovr / Math.log(a.marketValue + 10))[0];
        if (cand) { G.buy(s, cand.id); if (s.players.length > 26) G.sell(s, [...s.players].sort((a, b) => a.ovr - b.ovr)[0].id); G.autoPick(s); }
        if (s.money > stadiumUpgradeCost(s.stadiumStage) * 3) G.upgradeStadium(s);
      }
      if (strategy === 'train') { const p = s.players[Math.floor(Math.random() * 14)]; p.fitness = 100; G.trainPlayer(s, p.id, 'pace'); G.trainPlayer(s, p.id, 'passing'); if (s.money > 60000) G.upgradeFacility(s, 'training'); }
    }
    const sum = G.endSeason(s); const lg = G.leagueOf(s.leagueId);
    out.push(`S${s.season} ${lg.id} sıra ${sum.rank} para ${Math.round(s.money / 1000)}K (min ${Math.round(minMoney / 1000)}K) stadyum ${stadiumCapacityAt(s.stadiumStage)} seviye ${s.managerLevel}`);
    G.startNextSeason(s, sum);
  }
  return out;
}
for (const st of ['passive', 'stadium', 'train', 'buyer'] as const) { console.log(`\n== ${st} ==`); console.log(run(st).join('\n')); }
