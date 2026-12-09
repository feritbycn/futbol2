import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as P from '../web-app/src/game/press';
import { calOf, eventsOn } from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const prep = () => { const s = mkSave('M-TR-1'); playRounds(s, 5, pol); P.pressOf(s).qs = []; P.pressOf(s).last = {}; return s; };
const goals0 = (s: G.Save) => { for (const h of s.history.slice(0, 5)) { h.gf = 0; h.ga = 1; } };
describe('31/64 basın ve yönetim kararları', () => {
  it('gerçek duruma bağlı soru: az gol → golcü sorusu; aynı anda tek açık soru; tür bekleme süresi; yanıtlanmayan soru düşer', () => {
    const s = prep(); for (const h of s.history.slice(0, 5)) { h.gf = 2; h.ga = 0; } P.pressOf(s).qs = []; const none = P.generate(s); expect(none?.kind).not.toBe('striker'); P.pressOf(s).qs = []; goals0(s); const q = P.generate(s); expect(q).toBeTruthy(); expect(['resign', 'striker']).toContain(q!.kind);
    expect(P.generate(s)).toBeNull(); const r = P.answer(s, q!.id, P.OPTIONS[q!.kind][P.OPTIONS[q!.kind].length - 1].id); expect(r.ok).toBe(true); expect(P.answer(s, q!.id, 'deny')).toMatchObject({ ok: false, err: 'already_answered' });
    expect(P.generate(s)?.kind).not.toBe(q!.kind); P.pressOf(s).qs = []; const q2 = P.generate(s); if (q2) { s.round += P.EXPIRE_ROUNDS; P.tick(s); expect(q2.status).toBe('expired'); }
  });
  it('söz: son tarih takvimde görünür; golcü alınırsa TEK kez "tutuldu"; süre geçerse TEK kez "tutulmadı"; ikinci tick sonucu yinelemez', () => {
    const s = prep(); goals0(s); P.pressOf(s).qs = []; P.pressOf(s).last = {}; P.pressOf(s).qs.unshift({ id: 'qS', kind: 'striker', season: s.season, round: s.round, day: calOf(s).day, status: 'open' }); const e = C.ensureEco(s);
    const r = P.answer(s, 'qS', 'promise'); expect(r.ok).toBe(true); const pr = r.promise!; expect(pr.deadlineDay).toBe(calOf(s).day + P.PROMISE_DAYS); const evs = eventsOn(s, pr.deadlineDay, (id) => id); expect(evs.some((x) => x.kind === 'press' && x.ref === pr.id)).toBe(true);
    const b0 = e.trust.board; s.money = 9e6; const att = s.market.filter((p) => ['ST', 'CF', 'LW', 'RW'].includes(p.position))[0]; expect(att).toBeTruthy(); expect(G.buy(s, att.id).ok).toBe(true); P.tick(s); expect(pr.status).toBe('kept'); const b1 = e.trust.board; expect(b1).toBeGreaterThan(b0); P.tick(s); P.tick(s); expect(e.trust.board).toBe(b1);
    const s2 = prep(); P.pressOf(s2).qs.unshift({ id: 'q2', kind: 'staff', season: s2.season, round: s2.round, day: calOf(s2).day, status: 'open' }); const p2 = P.answer(s2, 'q2', 'promise').promise!; const e2 = C.ensureEco(s2); const m0 = s2.morale, b2 = e2.trust.board; calOf(s2).day = p2.deadlineDay - 1; P.tick(s2); expect(p2.status).toBe('open'); calOf(s2).day = p2.deadlineDay; P.tick(s2); expect(p2.status).toBe('broken');
    const b3 = e2.trust.board; expect(b3).toBeLessThan(b2); expect(s2.morale).toBeLessThanOrEqual(m0); P.tick(s2); P.tick(s2); expect(e2.trust.board).toBe(b3);
  });
  it('genç oyuncu sözü: ilk 11 başlangıcı sayılır, 3 başlangıçta tutuldu', () => {
    const s = prep(); const y = s.players[s.players.length - 1]; P.pressOf(s).qs.unshift({ id: 'qY', kind: 'youth', season: s.season, round: s.round, day: calOf(s).day, status: 'open', target: y.id, targetName: y.name }); const pr = P.answer(s, 'qY', 'promise').promise!; expect(pr.need).toBe(P.YOUTH_NEED);
    P.onMatch(s, [y.id]); P.onMatch(s, ['x']); P.onMatch(s, [y.id]); P.tick(s); expect(pr.status).toBe('open'); P.onMatch(s, [y.id]); P.tick(s); expect(pr.status).toBe('kept');
  });
  it('sınırsız moral/prestij yok: konuşma 4 turda bir; moral kazancı 4 turda en fazla tavan kadar; tekrar eden cevaplar tavana takılır', () => {
    const s = prep(); s.morale = 40; const r1 = P.speech(s, 'motivate'); expect(r1.ok).toBe(true); expect(P.speech(s, 'praise')).toMatchObject({ ok: false, err: 'cooldown' }); const m1 = s.morale; for (let i = 0; i < 10; i++) P.moraleBump(s, 5); expect(s.morale - 40).toBeLessThanOrEqual(P.MORALE_CAP_4R); expect(s.morale).toBeGreaterThanOrEqual(m1);
    s.round += 4; const before = s.morale; P.moraleBump(s, 5); expect(s.morale - before).toBeLessThanOrEqual(P.MORALE_CAP_4R);
  });
  it('bilet indirimi gerçek fiyatı düşürür, 3 ev maçı sonra eski fiyat geri gelir; kullanıcı elle değiştirdiyse ezilmez', () => {
    const s = prep(); const e = C.ensureEco(s); const tier = G.leagueOf(s.leagueId).tier; const cat = S.CATS[0]; const p0 = S.curPrice(e, cat, tier); P.pressOf(s).qs.unshift({ id: 'qD', kind: 'discount', season: s.season, round: s.round, day: calOf(s).day, status: 'open' }); expect(P.answer(s, 'qD', 'd20').ok).toBe(true);
    const p1 = S.curPrice(e, cat, tier); expect(p1).toBeLessThan(p0); expect(p1).toBeGreaterThanOrEqual(Math.round(p0 * 0.78)); P.afterHomeMatch(s); P.afterHomeMatch(s); expect(S.curPrice(e, cat, tier)).toBe(p1); P.afterHomeMatch(s); expect(S.curPrice(e, cat, tier)).toBe(p0); expect(P.pressOf(s).discount).toBeUndefined();
    P.pressOf(s).qs.unshift({ id: 'qD2', kind: 'discount', season: s.season, round: s.round, day: calOf(s).day, status: 'open' }); P.answer(s, 'qD2', 'd10'); C.setTicketPrice(s, cat.id, Math.round(p0 * 1.5)); const manual = S.curPrice(e, cat, tier); for (let i = 0; i < 3; i++) P.afterHomeMatch(s); expect(S.curPrice(e, cat, tier)).toBe(manual);
  });
  it('istifa çağrısı dramatik ama hesap/kayıt silinmez; güven değerleri 0–100 sınırında', () => {
    const s = prep(); for (const h of s.history.slice(0, 5)) { h.gf = 0; h.ga = 2; } P.pressOf(s).qs = []; const q = P.generate(s)!; expect(q.kind).toBe('resign'); const name = s.username, club = s.club.name; for (const o of ['defend', 'accept', 'fight']) { P.pressOf(s).qs.unshift({ ...q, id: `r${o}`, status: 'open' }); expect(P.answer(s, `r${o}`, o).ok).toBe(true); }
    expect(s.username).toBe(name); expect(s.club.name).toBe(club); expect(s.players.length).toBeGreaterThan(10); const t = C.ensureEco(s).trust; for (const v of Object.values(t)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
    const tmp = C.ensureEco(s).news.find((n) => n.key === 'news.press.resign'); expect(tmp).toBeTruthy();
  });
});
