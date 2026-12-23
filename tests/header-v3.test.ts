import { VC, mergeVarCfg } from '../web-app/src/game/varCfg';
import { describe, it, expect, vi } from 'vitest';
import * as AB from '../web-app/src/game/autoBanner';
import { headerVM, clockText, etaOf } from '../web-app/src/game/headerState';
import * as G from '../web-app/src/game/state';
import { calOf } from '../web-app/src/game/calendar';
import * as S from '@fi/shared';
import { mkSave } from './simlib';

describe('üst bilgi paneli: merkezi durum', () => {
  it('normal mod: kısa tarih, sonraki maç günü/ayı ve geri sayım gerçek kariyer verisinden; maç gününde sahte geri sayım yok', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const vm = headerVM(s, Date.now()); expect(vm.mode).toBe('normal'); expect(vm.date).toMatch(/\d+ \p{L}+ \d{4}/u); expect(vm.nextMatch).toMatch(/^\d+ \p{L}+$/u); expect(vm.eta!.kind).toBe('secs'); expect(vm.eta!.text).toMatch(/^(\d+:)?\d\d:\d\d$/); expect(vm.eta!.text).not.toMatch(/g|sa/);
    calOf(s).day = S.matchDay(1); const md = headerVM(s); expect(md.eta).toEqual({ text: 'Maç hazır', kind: 'matchday' });
  });
  it('1 saatten az kalınca dakika:saniye gösterilir; sezon başlamadıysa geri sayım yok', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; calOf(s).day = S.matchDay(1) - 1; (s as any).calTick = { at: Date.now() - 20_000 }; const e = etaOf(s, Date.now(), true)!; expect(['matchday', 'secs']).toContain(e.kind); if (e.kind === 'secs') expect(e.text).toMatch(/^\d+:\d\d$/);
    s.seasonStarted = false; calOf(s).day = S.matchDay(1) - 1; expect(etaOf(s, Date.now(), true)!.kind).not.toBe('secs');
  });
  it('kapalıyken bitmiş otomatik maç CANLI gösterilmez: doğrudan MAÇ SONU (kendi anahtarıyla), sonra normale döner; sezon bitince Sezon Tamamlandı', () => {
    vi.useFakeTimers(); const s = mkSave('M-TR-4'); s.seasonStarted = true; const opp = s.clubsInLeague.find((i) => i !== 'ME')!; AB.showFinal({ key: 's1:r1', season: 1, round: 1, home: { id: 'ME', name: 'Sim', short: 'SIM' }, away: { id: opp, name: 'Rakip', short: 'RKP' }, score: [2, 1] }, 1000);
    const vm = headerVM(s); expect(vm.mode).toBe('ended'); expect(vm.live).toBeUndefined(); expect(vm.ended!.score).toEqual([2, 1]); expect(vm.ended!.key).toBe('s1:r1'); vi.advanceTimersByTime(1100); expect(headerVM(s).mode).toBe('normal'); vi.useRealTimers();
    const so = mkSave('M-TR-4'); (so as any).cups = { rights: [], eds: [], archive: [] }; so.round = 999; expect(headerVM(so).mode).toBe('seasonOver');
  });
  it('maç dakikası motor tick’inden: 56:24, 90+3\', Uzatma, VAR bekleyen inceleme', () => {
    expect(clockText({ half: 2, minute: 56, extra: 0, tickInHalf: 114, done: false })).toBe('56:24'); expect(clockText({ half: 2, minute: 90, extra: 3, tickInHalf: 0, done: false })).toBe("90+3'"); expect(clockText({ half: 3, minute: 95, extra: 0, tickInHalf: 50, done: false })).toBe('Uzatma');
    expect(clockText({ half: 1, minute: 20, extra: 0, tickInHalf: 205, done: false }, [{ type: 'varReview', data: { reviewId: 'r1' } }])).toBe('VAR'); expect(clockText({ half: 1, minute: 20, extra: 0, tickInHalf: 205, done: false }, [{ type: 'varReview', data: { reviewId: 'r1' } }, { type: 'varDecision', data: { reviewId: 'r1' } }])).toBe('20:30');
  });
});
void G;

VC.cfg = mergeVarCfg({ pause: { on: false } }); // bu dosya olay duraklamasız mekanik zamanlamayı sınar; duraklamalar live-pause-v6.test.ts'te
