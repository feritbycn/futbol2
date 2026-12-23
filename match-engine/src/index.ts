export * from './types';
export * from './engine';
export * from './setup';
export { TUNING } from './tuning';
import { MatchConfig, MatchResult } from './types';
import { MatchEngine } from './engine';

/** Tam maçı (komutsuz, yardımcı antrenörle) simüle eder. */
export function simulateMatch(cfg: MatchConfig): MatchResult {
  return new MatchEngine(cfg).runToEnd();
}
/** Komut günlüğünden aynı maçı yeniden üretir (bağlantı kopması sonrası geri yükleme / denetim için). */
export function replayMatch(cfg: MatchConfig, commands: MatchResult['commands'], untilTick = Infinity): MatchEngine {
  const e = new MatchEngine(cfg);
  let i = 0;
  while (!e.done && e.tick < untilTick) {
    while (i < commands.length && commands[i].tick <= e.tick) { e.command(commands[i].side, commands[i].cmd); i++; }
    e.step();
  }
  return e;
}
export * from './skorx';
export * from './rules';
export * from './steplog';
