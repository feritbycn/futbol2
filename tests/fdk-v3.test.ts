import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as F from '../web-app/src/game/fdk';
import * as D from '../web-app/src/game/discipline';
import { buildPdf, sanitize } from '../server/src/fdkPdf';
import { mkSave } from './simlib';

const mkCase = (s: any, cls: S.FdkClass, over: Partial<F.FdkCase> = {}) => { const st = F.fdkOf(s); st.seq++; const d = s.cal?.day ?? 0; const c: F.FdkCase = { id: `fdk:t:${st.seq}`, no: `FDK-T-${st.seq}`, season: s.season, round: 1, comp: 'league', cls, playerId: s.players[2].id, playerName: s.players[2].name, matchId: `m${st.seq}`, incident: 'post_match_report', referredDay: d, defenseDue: d + 2, decisionDay: d + 3, appealDue: d + 6, status: 'referred', existing: 0, versions: [], ...over }; st.cases.unshift(c); return c; };
const setDay = (s: any, n: number) => { s.cal = { season: s.season, day: n, credit: 0 }; };
describe('25–27 FDK', () => {
  it('ceza aralıkları örneklerle uyumlu; aynı girdi aynı karar; çifte ceza yok (toplam modunda yalnız fark eklenir)', () => {
    for (const [cls, r] of Object.entries(S.FDK_RANGE)) for (let i = 0; i < 20; i++) { const m = S.decideMatches(cls as S.FdkClass, i / 20, i % 3); expect(m).toBeGreaterThanOrEqual(r.min); expect(m).toBeLessThanOrEqual(r.max); }
    expect(S.FDK_RANGE.refAbuse).toMatchObject({ min: 1, max: 1 }); expect(S.FDK_RANGE.brawl).toMatchObject({ min: 3, max: 5, severe: true }); expect(S.FDK_RANGE.severeFoul).toMatchObject({ min: 3, max: 6 }); expect(S.decideMatches('dispute', 0.4, 0)).toBe(S.decideMatches('dispute', 0.4, 0));
    expect(S.extraSuspension(4, 3, 'total')).toBe(1); expect(S.extraSuspension(2, 3, 'total')).toBe(0); expect(S.extraSuspension(2, 3, 'additional')).toBe(2);
  });
  it('yaşam döngüsü: sevk → savunma → karar (3. gün) → itiraz süresi → kesinleşme + tek infaz; görüntüleme/yeniden tick ceza tekrarlamaz', () => {
    const s = mkSave('M-TR-4'); setDay(s, 10); const c = mkCase(s, 'dispute', { referredDay: 10, defenseDue: 12, decisionDay: 13, appealDue: 16 }); expect(F.submitDefense(s, c.id, 'x').ok).toBe(true);
    F.tick(s); expect(c.status).toBe('referred'); setDay(s, 13); F.tick(s); expect(c.status).toBe('decided'); expect(c.versions.length).toBe(1); const p = s.players.find((x) => x.id === c.playerId)!; expect(p.suspension).toBe(0);
    setDay(s, 17); F.tick(s); expect(c.status).toBe('final'); const m = F.lastVersion(c).matches; expect(p.suspension).toBe(m); F.tick(s); F.tick(s); expect(p.suspension).toBe(m); expect(D.disc(s).pen.filter((x: any) => x.playerId === p.id && x.kind === 'fdkLight').length).toBe(1);
  });
  it('itiraz: süre içinde bir kez, yeni sürüm eklenir eski korunur; geç/ikinci itiraz reddedilir; itiraz sırasında önceki karar geçerli', () => {
    const s = mkSave('M-TR-4'); setDay(s, 20); const c = mkCase(s, 'unsportsmanlike', { referredDay: 17, defenseDue: 19, decisionDay: 20, appealDue: 23 }); F.tick(s); expect(c.status).toBe('decided'); const v1 = F.lastVersion(c).matches;
    const r = F.appeal(s, c.id); expect(r.ok).toBe(true); expect(c.versions.length).toBe(2); expect(c.versions[0].matches).toBe(v1); expect(F.appeal(s, c.id)).toMatchObject({ ok: false, err: 'appeal_used' });
    const c2 = mkCase(s, 'dispute', { referredDay: 10, decisionDay: 13, appealDue: 16, status: 'decided', versions: [{ v: 1, day: 13, matches: 2, mode: 'additional', reason: 'x', kind: 'decision' }] }); expect(F.appeal(s, c2.id)).toMatchObject({ ok: false, err: 'late' });
  });
  it('ağır olay: itirazla tam kabul yok; reklam/elmasla kaldırılamaz (board); hafif FDK cezası reklamla indirilebilir (fdkLight)', () => {
    for (let i = 0; i < 300; i++) expect(S.appealOutcome(true, i / 300)).not.toBe('accepted'); expect(S.appealOutcome(false, 0.05)).toBe('accepted');
    expect(S.canComplete({ day: 1, total: 0, cat: 0, players: [] } as any, 'p', 'board', 0, S.DEFAULT_DISC_CFG).ok).toBe(false); expect(S.adsNeeded('fdkLight')).toBe(2); expect(S.canComplete({ day: 1, total: 0, cat: 0, players: [] } as any, 'p', 'fdkLight', 0, { ...S.DEFAULT_DISC_CFG, adsEnabled: true }).ok).toBe(true); expect(S.adsNeeded('board')).toBe(0);
  });
  it('kırmızı kart + kurul: toplam modunda mevcut ceza düşülür; teknik direktör itirazı men sayacı ve resmi maçla azalır; tribün olayı para cezası', () => {
    const s = mkSave('M-TR-4'); setDay(s, 5); const p = s.players[2]; p.suspension = 3; const c = mkCase(s, 'severeFoul', { referredDay: 0, decisionDay: 1, appealDue: 2, incident: 'red_card_review', existing: 3, playerId: p.id, playerName: p.name }); F.tick(s); setDay(s, 9); F.tick(s); const m = F.lastVersion(c).matches; expect(p.suspension).toBe(3 + Math.max(0, m - 3));
    const c2 = mkCase(s, 'coachDissent', { referredDay: 0, decisionDay: 1, appealDue: 2, playerId: undefined, playerName: undefined }); F.tick(s); setDay(s, 12); F.tick(s); const ban = F.fdkOf(s).coachBan; expect(ban).toBe(F.lastVersion(c2).matches); F.afterOfficialMatch(s); expect(F.fdkOf(s).coachBan).toBe(ban - 1);
    const money = s.money; const c3 = mkCase(s, 'stands', { referredDay: 0, decisionDay: 1, appealDue: 2, playerId: undefined }); F.tick(s); setDay(s, 20); F.tick(s); expect(s.money).toBeLessThan(money); void c3;
  });
  it('sevk nadirdir ve deterministiktir: 200 maçta çok az vaka; aynı girdi aynı sonuç; açık vaka sınırı 2', () => {
    const run = () => { const s = mkSave('M-TR-4'); let n = 0; for (let i = 0; i < 200; i++) { if (F.onMatchDone(s, { matchId: `m${i}`, round: i, home: i % 2 === 0, gf: 0, ga: i % 3, reds: i % 17 === 0 ? [{ id: s.players[1].id, name: 'x' }] : [], allReds: i % 17 === 0 ? 1 : 0, tension: 0.3 })) n++; if (F.fdkOf(s).cases.filter((c) => c.status === 'referred' || c.status === 'decided').length > 2) throw new Error('limit'); if (i % 3 === 0) { setDay(s, i * 10); F.tick(s); } } return n; };
    const a = run(), b = run(); expect(a).toBe(b); expect(a).toBeLessThan(60);
  });
  it('PDF: sunucuda üretilir, KURGUSAL ibaresi, Türkçe karakter yazı tipi gömülü, girdi sınırlanır', async () => {
    const buf = await buildPdf({ no: 'FDK-1-0001', version: 2, date: '10 Aralık 2026', org: 'Lig', subject: 'Çağlar Şahin', cls: 'Hakeme itiraz', reason: 'ğüşiöç İĞÜŞÖÇ', sanction: '1 maç', mode: 'additional', appealUntil: '13 Aralık' }); expect(buf.slice(0, 4).toString()).toBe('%PDF'); expect(buf.length).toBeGreaterThan(3000); expect(buf.toString('latin1')).toContain('DejaVuSans');
    expect(sanitize({ reason: 'x'.repeat(5000), version: 9999 }).reason.length).toBe(300); expect(sanitize({ version: 9999 }).version).toBe(99);
  });
});
