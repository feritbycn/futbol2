import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as S from '@fi/shared';
import { newSave, world } from '../web-app/src/game/state';
import { mkSave, playRounds } from './simlib';
import * as C from '../web-app/src/game/club';
import { ensureStad, setLook, lookOf, buyModel } from '../web-app/src/game/stadium';
import { StadiumArt } from '../web-app/src/screens/stadiumCatalog';

const base = () => { const lg = world().leagues.find((l: any) => l.gender === 'M')!; return newSave({ lang: 'tr', username: 'Tix1', guest: false, club: { name: 'Tix FK', short: S.shortOf('Tix FK'), country: lg.country, leagueId: lg.id, gender: 'M', colors: ['#111', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'T Arena', slogan: '' } as any }) as any; };
describe('23/64 bilet ve işletme merkezi', () => {
  it('şartnamedeki tüm işletmeler var: forma, atkı/bayrak, büfe, restoran, kafe, otopark, VIP, müze, reklam, otel, eğlence — her biri kapasite, seviye, personel ve bakım giderine sahip', () => {
    const ids = S.BIZ.map((b) => b.id); for (const id of ['jersey', 'scarf', 'food', 'drink', 'restaurant', 'cafe', 'parking', 'vipbox', 'museum', 'digital', 'hotel', 'fun']) expect(ids).toContain(id);
    for (const b of S.BIZ) { expect(b.staff).toBeGreaterThan(0); expect(b.maint).toBeGreaterThan(0); expect(b.build).toBeGreaterThan(0); } expect(S.bizCat('hotel')).toBe('hotel'); expect(S.bizCat('fun')).toBe('fun');
  });
  it('kategoriler: kale arkası/normal/maraton/aile/premium/VIP/loca + kombine; kapasite aşımı yok, kombine koltuk tekil satışa verilmez (tüm aşama/bakım kombinasyonlarında)', () => {
    expect(S.CATS.map((c) => c.id)).toEqual(['behind', 'normal', 'marathon', 'family', 'premium', 'vip', 'box']);
    for (let stage = 0; stage <= 12; stage++) for (const maint of [10, 50, 100]) for (const comb of [0, 100, 400]) { const caps = S.capacities(stage, maint, comb); const total = Object.values(caps).reduce((a, b) => a + b, 0); const usable = Math.floor(S.stadiumCapacity(stage) * S.usableFrac(maint)); expect(total + Math.min(comb, caps.normal + Math.min(comb, caps.normal))).toBeLessThanOrEqual(usable + comb); expect(total).toBeLessThanOrEqual(S.stadiumCapacity(stage)); }
  });
  it('maç başlangıcında satış kapanır; kapanış sonrası ilerletme satış/gelir eklemez; seyirci kapasiteyi aşmaz', () => {
    const s = base(); const e = C.ensureEco(s); const ctx: any = { stage: 3, tier: 2, maint: 100, combineSeats: 200, demand: { fans: 400_000, sat: 90, oppPower: 80, myPower: 70, oppPop: 1, form: 80, importance: 1.25, quality: 1.1, rep: 60, promo: false, vipShare: 0.03 } };
    const rec = S.newSale(); S.advanceSales(e, rec, 0.5, ctx); const mid = JSON.stringify(rec); S.closeSales(e, rec, ctx); expect(rec.closed).toBe(true); const closed = JSON.stringify(rec); S.advanceSales(e, rec, 1, ctx); expect(JSON.stringify(rec)).toBe(closed); expect(mid).not.toBe(closed);
    expect(rec.att).toBeLessThanOrEqual(S.stadiumCapacity(3)); for (const c of S.CATS) expect((rec.sold as any)[c.id] || 0).toBeLessThanOrEqual(S.capacities(3, 100, 200)[c.id] || 0);
  });
  it('fiyat boykotu: referansın çok üstü fiyat talebi çökertir ve memnuniyeti düşürür; memnuniyet<20 iken talep katsayısı çok düşük', () => {
    const c = S.CATS[1]; const D = 10_000; const dRef = S.catDemand(D, c, 3, S.catRef(c, 2), 2, 0.02), dHigh = S.catDemand(D, c, 3, S.catRef(c, 2) * 4, 2, 0.02); expect(dHigh).toBeLessThan(dRef * 0.05);
    expect(S.satCoef(10)).toBeLessThan(S.satCoef(80) * 0.2); expect(S.clubCfg().boycottBelow).toBe(20);
  });
  it('gelirler tek defa işlenir: oynanmış maç yeniden kapatılırsa bilet/TV/işletme geliri ikinci kez deftere ve bakiyeye yazılmaz', () => {
    const s: any = mkSave('M-TR-4'); playRounds(s, 4, { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-4' } as any); const e = C.ensureEco(s);
    const f = s.fixtures.find((x: any) => e.tickets[x.id]?.settled); expect(f).toBeTruthy(); const past = () => (C.ensureEco(s).ledger as any[]).filter((x) => x.round < s.round); const before = JSON.stringify(past());
    C.settleRound(s, { id: f.id, home: f.home, away: f.away }, { gf: 1, ga: 0, won: true, drew: false }); expect(JSON.stringify(past())).toBe(before); // geçmiş turlar bir daha yazılmaz (yalnız henüz kapanmamış mevcut tur kendi anahtarlarıyla bir kez yazılır)
    const cur = (C.ensureEco(s).ledger as any[]).filter((x) => x.round === s.round).length; C.settleRound(s, { id: f.id, home: f.home, away: f.away }, { gf: 1, ga: 0, won: true, drew: false }); expect((C.ensureEco(s).ledger as any[]).filter((x) => x.round === s.round).length).toBe(cur);
  });
  it('görünüm: ad/renk/LED/koreografi doğrulanır, kalıcıdır, model değişince korunur ve StadiumArt gerçekten çizer', () => {
    const s: any = base(); expect(setLook(s, { tribune: '#bad' as any })).toMatchObject({ ok: false }); expect(setLook(s, { choreo: 'x' as any })).toMatchObject({ ok: false }); expect(setLook(s, { name: 'x' })).toMatchObject({ ok: false });
    expect(setLook(s, { tribune: '#b91c1c', seat: '#facc15', led: 'HAYDI <b>FK</b>!', choreo: 'checker', name: 'Kırmızı  Arena' })).toEqual({ ok: true }); const lk = lookOf(s); expect(lk).toMatchObject({ tribune: '#b91c1c', seat: '#facc15', choreo: 'checker' }); expect(lk.led).not.toMatch(/[<>]/); expect(s.club.stadiumName).toBe('Kırmızı  Arena'.trim());
    const html = renderToString(<StadiumArt idx={2} look={lk} name={s.club.stadiumName} />); expect(html).toContain('#b91c1c'); expect(html).toContain('data-choreo="checker"'); expect(html).toContain(lk.led); expect(html).toContain('Kırmızı');
    s.money = 1e10; expect(buyModel(s, 'city').ok).toBe(true); expect(lookOf(s).choreo).toBe('checker'); expect(JSON.parse(JSON.stringify(ensureStad(s))).look.tribune).toBe('#b91c1c');
  });
});
