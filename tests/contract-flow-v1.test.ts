import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as F from '../web-app/src/game/contractFlow';
import * as Coach from '../web-app/src/game/coach';
import { readFileSync } from 'fs';
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'u', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#ff0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); s.money = 5_000_000; return s; };
describe('18/20 sözleşme akışı', () => {
  it('aşamalar: 10/5/1/0 ve dışı yok', () => { expect([F.milestone(11), F.milestone(10), F.milestone(6), F.milestone(5), F.milestone(2), F.milestone(1), F.milestone(0), F.milestone(-3)]).toEqual([null, 10, 10, 5, 5, 1, 0, 0]); });
  it('durum makinesi: teklif → karşı teklif → kabul; yenilenmeyecek işareti geri alınır; yenilenmiş sözleşmede işaret konmaz', () => {
    const s = mk(); const p = s.players[0]; p.contract.seasonsLeft = 1; expect(F.stateOf(s, p.id)).toBe('pending');
    const low = F.offerOne(s, p.id, 1, 2); expect(low.status).toBe('counter'); expect(F.stateOf(s, p.id)).toBe('counter'); const need = low.salary!;
    expect(F.offerOne(s, p.id, 1, 2).salary).toBe(need); // tekrar deneme talebi değiştirmez
    const ok = F.offerOne(s, p.id, need, 2); expect(ok.status).toBe('accepted'); expect(F.stateOf(s, p.id)).toBe('renewed'); expect(F.setLeaving(s, p.id, true)).toBe(false);
    const q = s.players[1]; q.contract.seasonsLeft = 1; expect(F.setLeaving(s, q.id, true)).toBe(true); expect(F.stateOf(s, q.id)).toBe('leaving'); F.setLeaving(s, q.id, false); expect(F.stateOf(s, q.id)).toBe('pending');
  });
  it('kapı: kaleci kalmazsa engel; ilk 11 ayrılanları sayılır; güç etkisi hesaplanır', () => {
    const s = mk(); for (const p of s.players) p.contract.seasonsLeft = 3; const gks = s.players.filter((p) => p.position === 'GK'); for (const g of gks) g.contract.seasonsLeft = 1;
    const g = F.gate(s); expect(g.block).toBe('noGK'); expect(g.leavers.length).toBe(gks.length);
    const t = mk(); for (const p of t.players) p.contract.seasonsLeft = 3; const xi = t.players.find((p) => t.lineupIds.includes(p.id) && p.position !== 'GK')!; xi.contract.seasonsLeft = 1; const g2 = F.gate(t); expect(g2.block).toBeNull(); expect(g2.xi).toBe(1); expect(g2.powerAfter).toBeLessThanOrEqual(g2.powerBefore);
  });
  it('bildirim imzası aşama başına tek: aynı aşamada aynı imza', () => {
    const s = mk(); for (const p of s.players) p.contract.seasonsLeft = 3; const p = s.players[0]; p.contract.seasonsLeft = 1;
    const n1 = G.notifications(s).filter((n) => n.key === 'notif.contractWarn'); const n2 = G.notifications(s).filter((n) => n.key === 'notif.contractWarn'); expect(n1.map((n) => n.sig)).toEqual(n2.map((n) => n.sig)); expect(n1.length).toBeLessThanOrEqual(1);
  });
  it('TD sözleşmesi: devam ederken yenileme reddedilir (ücret yok); bitince bir kez yenilenir', () => {
    const s = mk(); const st = Coach.coachSt(s); expect(F.coachContract(s)).toBeNull(); st.cur = { id: 'CO-T', name: 'T', age: 45, gen: 70, level: 3, xp: 0, stars: 3, spec: 'attack', attrs: {}, potential: 75, salary: 1000, seasonsLeft: 3, portrait: 0, fav: '', rec: { m: 10, w: 6, d: 2, l: 2, cups: 0 }, clubs: [], dev: [], src: 't' } as any;
    st.cur.seasonsLeft = 3; const m0 = s.money; expect(F.renewCoach(s, 1).ok).toBe(false); expect(s.money).toBe(m0);
    st.cur.seasonsLeft = 1; expect(F.renewCoach(s, 2).ok).toBe(true); expect(st.cur.seasonsLeft).toBe(3); const m1 = s.money; expect(m1).toBeLessThan(m0); expect(F.renewCoach(s, 2).ok).toBe(false); expect(s.money).toBe(m1);
  });
  it('UI: filtreler, sıralama ve yeni sezon kapısı mevcut', () => {
    const u = readFileSync(new URL('../web-app/src/ui/ContractTable.tsx', import.meta.url), 'utf8'); for (const k of ['Bitenler', 'Yenilenen', 'Bekleyen', 'Ayrılacak', 'Yenilemeyeceğim']) expect(u).toContain(k);
    const m = readFileSync(new URL('../web-app/src/screens/match.tsx', import.meta.url), 'utf8'); expect(m).toContain('CF.gate(s)'); expect(m).toContain('Onayla ve Başlat');
  });
});
