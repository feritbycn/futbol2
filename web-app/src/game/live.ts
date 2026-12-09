import type { MatchEngine, MatchEvent, MatchConfig } from '@fi/match-engine';
/** Devam eden canlı maç: ekrandan çıkıp dönünce kaldığı yerden sürer (motor, olaylar, hız). Bellekte tutulur. */
export const LIVE: { id?: string; engine?: MatchEngine; cfg?: MatchConfig; events?: MatchEvent[]; speed?: number } = {};
export const liveMatchId = () => LIVE.id;
