import { VC, mergeVarCfg } from '../web-app/src/game/varCfg';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as MT from '../web-app/src/game/matchToasts';
import * as AB from '../web-app/src/game/autoBanner';
import { mkSave } from './simlib';
import { MemoryStore } from '../server/src/store';
import { PushService } from '../server/src/push';
import { redsOf, headerVM } from '../web-app/src/game/headerState';

const C: MT.Ctx = { mySide: 'home', home: 'YEN', away: 'KKA', tr: true };
const ev = (type: string, o: Partial<MT.RawEv> = {}): MT.RawEv => ({ key: `k:${type}:${Math.random()}`, type, side: 'home', minute: 12, playerName: 'Ali', ...o });
beforeEach(() => { MT.reset(); MT.setHeldProbe(() => false); });

describe('maç bildirimleri: olay eşleme', () => {
  it('gol yeşil, yenilen gol ayrı, sarı/kırmızı/ofsayt/VAR/penaltı türleri ve süreleri', () => {
    const g = MT.toastFromEvent(ev('goal', { score: [1, 0], otherName: 'Veli' }), C, 'detailed')!; expect(g).toMatchObject({ kind: 'goal', label: 'GOL', min: "12'", who: 'Ali', score: [1, 0], dur: 4000, big: true }); expect(g.extra).toContain('Veli');
    expect(MT.toastFromEvent(ev('goal', { side: 'away', score: [1, 1] }), C, 'compact')).toMatchObject({ kind: 'conceded', label: 'YENİLEN GOL' });
    expect(MT.toastFromEvent(ev('yellow'), C, 'compact')).toMatchObject({ kind: 'yellow', dur: 2000 }); expect(MT.toastFromEvent(ev('red'), C, 'compact')).toMatchObject({ kind: 'red', dur: 4000 });
    expect(MT.toastFromEvent(ev('secondYellow'), C, 'compact')!.kind).toBe('red'); expect(MT.toastFromEvent(ev('offside'), C, 'detailed')).toMatchObject({ kind: 'offside', dur: 2000 });
    expect(MT.toastFromEvent(ev('penaltyAwarded'), C, 'compact')!.kind).toBe('penalty'); expect(MT.toastFromEvent(ev('injury'), C, 'important')!.kind).toBe('injury'); expect(MT.toastFromEvent(ev('sub', { otherName: 'Can', sub: { side: 'home', outName: 'Can', inName: 'Ali', outPid: 'o', inPid: 'i', reasonKey: 'user' } }), C, 'detailed')!.extra).toContain('Can');
    expect(MT.toastFromEvent(ev('fulltime', { score: [2, 1], minute: 90 }), C, 'important')).toMatchObject({ kind: 'fulltime', dur: 3000 }); expect(MT.toastFromEvent(ev('halftime', { score: [1, 0] }), C, 'compact')!.kind).toBe('halftime');
    expect(MT.toastFromEvent(ev('shot'), C, 'detailed')).toBeNull(); expect(MT.toastFromEvent(ev('foul'), C, 'detailed')).toBeNull();
  });
  it('VAR incelemesi ile kararı aynı reviewId ile bağlı; iptal edilen golde skor gösterilmez; VAR varsa goalDisallowed tekrar bildirim üretmez', () => {
    const r = MT.toastFromEvent(ev('varReview', { data: { reviewId: 'r1', subject: 'goal' } }), C, 'compact')!, d = MT.toastFromEvent(ev('varDecision', { data: { reviewId: 'r1', subject: 'goal', status: 'overturned', reason: 'offside' }, score: [1, 0] }), C, 'detailed')!;
    expect(r.rid).toBe('r1'); expect(d.rid).toBe('r1'); expect(d.score).toBeUndefined(); expect(d.label).toContain('Gol iptal'); expect(r.dur).toBe(3500); expect(d.dur).toBe(4500);
    expect(MT.toastFromEvent(ev('goalDisallowed', { data: { var: true, reason: 'offside' } }), C, 'detailed')).toBeNull(); expect(MT.toastFromEvent(ev('goalDisallowed', { data: { var: false, reason: 'offside' } }), C, 'detailed')).toMatchObject({ label: 'GOL İPTAL' });
    expect(MT.toastFromEvent(ev('varDecision', { data: { reviewId: 'r2', subject: 'goal', status: 'confirmed' } }), C, 'compact')!.label).toContain('Gol geçerli');
  });
  it('ayar modları: ayrıntılı > kompakt > yalnız önemli; yalnız şerit ve kapalı hiç göstermez', () => {
    expect(MT.toastFromEvent(ev('offside'), C, 'compact')).toBeNull(); expect(MT.toastFromEvent(ev('sub'), C, 'compact')).toBeNull(); /* gerçek sub verisi olmadan bildirim yok */ expect(MT.toastFromEvent(ev('yellow'), C, 'important')).toBeNull(); expect(MT.toastFromEvent(ev('goal'), C, 'important')).not.toBeNull();
    for (const m of ['strip', 'off'] as const) expect(MT.toastFromEvent(ev('goal'), C, m)).toBeNull(); expect(MT.toastFromEvent(ev('goal', { otherName: 'Veli' }), C, 'compact')!.extra).toBeUndefined();
  });
});

describe('maç bildirimleri: kuyruk', () => {
  it('aynı anda tek bildirim, süreleri bitince sıradaki; çıkış animasyonu; aynı olay anahtarı iki kez gösterilmez', () => {
    vi.useFakeTimers(); const a = ev('goal', { key: 'A' }), b = ev('yellow', { key: 'B' }); MT.ingest([a, a, b], C, 'compact'); expect(MT.current()!.key).toBe('A'); expect(MT.queued()).toBe(1);
    vi.advanceTimersByTime(3999); expect(MT.current()!.key).toBe('A'); vi.advanceTimersByTime(2); expect(MT.isLeaving()).toBe(true); expect(MT.current()!.key).toBe('A'); vi.advanceTimersByTime(MT.EXIT_MS + 5); expect(MT.current()!.key).toBe('B'); vi.advanceTimersByTime(2000 + MT.EXIT_MS + 5); expect(MT.current()).toBeNull(); expect(MT.ingest([a], C, 'compact')); expect(MT.current()).toBeNull(); vi.useRealTimers();
  });
  it('kritik işlem (modal/onay) açıkken bildirim sıraya alınır, kapanınca gösterilir', () => {
    vi.useFakeTimers(); let held = true; MT.setHeldProbe(() => held); MT.ingest([ev('goal', { key: 'H' })], C, 'compact'); expect(MT.current()).toBeNull(); expect(MT.queued()).toBe(1); vi.advanceTimersByTime(3000); expect(MT.current()).toBeNull(); held = false; vi.advanceTimersByTime(600); expect(MT.current()!.key).toBe('H'); vi.useRealTimers();
  });
  it('olay seli: kuyruk sınırlı, küçük olaylar atılır, önemli olaylar korunur', () => {
    vi.useFakeTimers(); MT.setHeldProbe(() => true); for (let i = 0; i < 10; i++) MT.ingest([ev(i % 2 ? 'goal' : 'yellow', { key: `f${i}` })], C, 'compact'); expect(MT.queued()).toBeLessThanOrEqual(MT.MAX_Q); vi.useRealTimers();
  });
  it('otomatik maç: geçmişteki gerçek olaylar dakikalarında gelir (gol, kart, devre arası, maç sonu); iptal/uydurma yok; kapalıyken hiç', () => {
    vi.useFakeTimers(); const s = mkSave('M-TR-4'); s.seasonStarted = true; s.settings.matchNotif = 'detailed';
    s.history.unshift({ season: 1, round: 1, opp: s.clubsInLeague.find((i) => i !== 'ME')!, home: true, gf: 2, ga: 1, xp: 0, money: 0, motm: '', sc: [2, 1], ev: [{ m: 10, ty: 'goal', side: 'home', n: 'x' }, { m: 20, ty: 'yellow', side: 'away', n: 'k' }, { m: 50, ty: 'goal', side: 'away', n: 'y' }, { m: 80, ty: 'goal', side: 'home', n: 'z' }] } as any);
    const seen: string[] = []; const un = MT.subscribe(() => { const c = MT.current(); if (c && !seen.includes(c.key)) seen.push(c.key); });
    AB.play(s, { liveMs: 9000, holdMs: 1000 }); for (let i = 0; i < 100; i++) vi.advanceTimersByTime(100); vi.advanceTimersByTime(30000); un();
    expect(seen.length).toBeGreaterThanOrEqual(4); expect(seen.filter((k) => k.includes(':g')).length).toBe(3); expect(new Set(seen).size).toBe(seen.length); vi.useRealTimers(); MT.reset();
    vi.useFakeTimers(); s.settings.matchNotif = 'off'; AB.play(s, { liveMs: 9000, holdMs: 1000 }); vi.advanceTimersByTime(12000); expect(MT.current()).toBeNull(); expect(AB.get() === null || AB.get()!.phase).toBeTruthy(); vi.useRealTimers();
  });
});

describe('FCM: sakatlık/disiplin/şampiyonluk/maç sonucu şablonları', () => {
  it('yeni şablonlar kullanıcı dilinde gönderilir ve olay anahtarı tek kez', async () => {
    const sent: any[] = []; const p = new PushService(new MemoryStore(), Date.now, { send: async (t, m) => { sent.push(m); return 'ok'; } }, new Set(['health', 'discipline', 'league', 'matches']));
    await p.register(1, { token: 'x'.repeat(30), platform: 'android', lang: 'tr' });
    expect(await p.notify(1, 'ev:injury:a', { tpl: 'injury', go: 'health', params: { name: 'Ali' } })).toMatchObject({ push: 'sent' }); expect(await p.notify(1, 'ev:injury:a', { tpl: 'injury', go: 'health', params: { name: 'Ali' } })).toMatchObject({ dup: true });
    await p.notify(1, 's', { tpl: 'suspension', go: 'discipline', params: { name: 'Veli' } }); await p.notify(1, 'c', { tpl: 'champion', go: 'league', params: { name: 'Yeni FK' } }); await p.notify(1, 'm', { tpl: 'matchResult', go: 'matches', params: { kind: 'Lig', score: 'YEN 2–1 KKA' } });
    expect(sent.map((m) => m.title)).toEqual(['Önemli sakatlık', 'Disiplin kararı', 'Şampiyonluk!', 'Maç sonucu']); expect(sent[3].body).toBe('Lig — YEN 2–1 KKA');
  });
});

describe('kırmızı kart göstergesi ve otomatik maç kapanışı', () => {
  it('redsOf: motordaki ihraçlar iki takım için bağımsız sayılır (ikinci sarı dahil)', () => {
    const e: any = { sides: { home: { live: [{ sentOff: true }, { sentOff: true }, { sentOff: false }] }, away: { live: [{ sentOff: false }] } } }; expect(redsOf(e)).toEqual([2, 0]); expect(redsOf(undefined)).toEqual([0, 0]);
  });
  it('otomatik şerit: kırmızı/ikinci sarı dakikasına göre artar, canlı panelde reds taşır', () => {
    vi.useFakeTimers(); const s = mkSave('M-TR-4'); s.seasonStarted = true; s.history.unshift({ season: 1, round: 1, opp: s.clubsInLeague.find((i) => i !== 'ME')!, home: true, gf: 0, ga: 0, xp: 0, money: 0, motm: '', sc: [0, 0], ev: [{ m: 30, ty: 'red', side: 'away', n: 'a' }, { m: 60, ty: 'secondYellow', side: 'home', n: 'b' }, { m: 70, ty: 'yellow', side: 'home', n: 'c' }] } as any);
    AB.play(s, { liveMs: 9000, holdMs: 1000 }); vi.advanceTimersByTime(4000); expect(headerVM(s).live!.reds).toEqual([0, 1]); vi.advanceTimersByTime(3000); expect(headerVM(s).live!.reds).toEqual([1, 1]); vi.advanceTimersByTime(30000); expect(headerVM(s).live?.reds).toBeUndefined(); vi.useRealTimers();
  });
});

VC.cfg = mergeVarCfg({ pause: { on: false } }); // bu dosya olay duraklamasız mekanik zamanlamayı sınar; duraklamalar live-pause-v6.test.ts'te
