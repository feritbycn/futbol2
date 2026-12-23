import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as MT from '../web-app/src/game/matchToasts';
const c: MT.Ctx = { mySide: 'home', home: 'YLZ', away: 'YNE', tr: true, clan: true };
const ev = (type: string, minute: number, x: Partial<MT.RawEv> = {}): MT.RawEv => ({ key: `${type}:${minute}`, type, side: 'home', minute, score: [2, 1], ...x });
describe('V4.3.215 devre arası bildirimi ikinci yarıda kalmaz', () => {
  beforeEach(() => { vi.useFakeTimers(); MT.setHeldProbe(() => false); MT.reset(); });
  it('devre arasında görünür; ikinci yarı başlayınca hemen kapanır ve "ikinci yarı" gelir', () => {
    MT.ingest([ev('halftime', 45, { extra: 2 })], c, 'compact'); expect(MT.current()?.kind).toBe('halftime'); vi.advanceTimersByTime(500); expect(MT.current()?.kind).toBe('halftime');
    MT.ingest([ev('kickoff', 45)], c, 'compact'); vi.advanceTimersByTime(MT.EXIT_MS + 20); expect(MT.current()?.kind).toBe('secondHalf');
  });
  it('ilk yarı uzatmasındaki olay kapatmaz; başlama vuruşu kaçsa bile 46+ dakika kapatır', () => {
    MT.ingest([ev('halftime', 45)], c, 'compact'); MT.ingest([ev('foul', 45, { extra: 1 })], c, 'compact'); vi.advanceTimersByTime(300); expect(MT.current()?.kind).toBe('halftime'); MT.ingest([ev('foul', 47)], c, 'compact'); vi.advanceTimersByTime(MT.EXIT_MS + 20); expect(MT.current()).toBeNull();
  });
  it('kuyrukta bekleyen devre arası da düşer, gol bildirimi korunur', () => {
    MT.ingest([ev('goal', 45), ev('halftime', 45)], c, 'compact'); expect(MT.current()?.kind).toBe('goal'); MT.ingest([ev('foul', 48)], c, 'compact'); expect(MT.current()?.kind).toBe('goal'); vi.advanceTimersByTime(6000); expect(MT.current()).toBeNull();
  });
});
