import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as NL from '../web-app/src/game/notifLog';
import { cnt } from '../web-app/src/screens/notifcenter';

const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
const T0 = 1_800_000_000_000;
describe('bildirim merkezi günlüğü', () => {
  it('ilk eşitleme eski durumu okunmuş sayar; sonra gelen yeni bildirim okunmamış olur; tekrar eşitleme kopya üretmez', () => {
    const s = mk('n1'); NL.sync(s, T0); expect(NL.unreadTotal(s)).toBe(0); const n0 = ((s as any).nlog as any[]).length;
    NL.sync(s, T0 + 1000); expect(((s as any).nlog as any[]).length).toBe(n0);
    s.players[0].injury = { matches: 3 } as any; NL.sync(s, T0 + 5000);
    const c = NL.unreadByCat(s); expect(c.team).toBe(1); expect(c.all).toBe(1);
    const e = ((s as any).nlog as NL.NEntry[]).find((x) => x.key === 'notif.injured')!; expect(e.at).toBe(T0 + 5000); expect(e.pend).toBe(1);
  });
  it('kategori okundu: yalnız verilen kayıtlar okunur, toplam tam o kadar azalır, diğer kategoriler değişmez', () => {
    const s = mk('n2'); NL.sync(s, T0); NL.addEntry(s, { id: 'a1', cat: 'transfer', icon: 'swap', title: 'T1' }, T0); NL.addEntry(s, { id: 'a2', cat: 'transfer', icon: 'swap', title: 'T2' }, T0 + 1); NL.addEntry(s, { id: 'a3', cat: 'transfer', icon: 'swap', title: 'T3' }, T0 + 2);
    NL.addEntry(s, { id: 'b1', cat: 'match', icon: 'ball', title: 'M1' }, T0); NL.addEntry(s, { id: 'b2', cat: 'team', icon: 'bell', title: 'K1' }, T0);
    const b = NL.unreadByCat(s); expect(b.transfer).toBe(3); expect(b.all).toBe(5);
    expect(NL.markRead(s, ['a1', 'a2'])).toBe(2); // 3. sayfa yüklenmediyse dokunulmaz
    const a = NL.unreadByCat(s); expect(a.transfer).toBe(1); expect(a.all).toBe(3); expect(a.match).toBe(1); expect(a.team).toBe(1);
    NL.markRead(s, ['a3']); expect(NL.unreadByCat(s).transfer).toBe(0); expect(NL.unreadTotal(s)).toBe(2);
  });
  it('okunan silinmez; temizleme yalnız okunmuş ve işlem beklemeyenleri arşivler; bekleyen işlem korunur', () => {
    const s = mk('n3'); NL.sync(s, T0); s.players[0].injury = { matches: 2 } as any; NL.sync(s, T0 + 10); NL.addEntry(s, { id: 'x1', cat: 'system', icon: 'gear', title: 'X' }, T0 + 20);
    NL.markAll(s); expect(NL.unreadTotal(s)).toBe(0); expect(NL.visible(s).some((x) => x.id === 'x1')).toBe(true);
    const n = NL.clearRead(s); expect(n).toBeGreaterThan(0); expect(NL.visible(s).some((x) => x.id === 'x1')).toBe(false);
    expect(NL.pending(s).some((x) => x.key === 'notif.injured')).toBe(true); expect(NL.archive(s, NL.pending(s)[0].id)).toBe(false);
  });
  it('durum çözülünce uyarı geçmişte kalır, işlem bekleyen işareti kalkar ve okunmamış sayıdan düşer', () => {
    const s = mk('n4'); NL.sync(s, T0); s.players[0].injury = { matches: 2 } as any; NL.sync(s, T0 + 10); expect(NL.unreadByCat(s).team).toBe(1);
    s.players[0].injury = undefined as any; NL.sync(s, T0 + 20); const e = ((s as any).nlog as NL.NEntry[]).find((x) => x.key === 'notif.injured')!; expect(e.pend).toBeUndefined(); expect(e.read).toBe(1); expect(NL.unreadTotal(s)).toBe(0);
  });
  it('kayıt/yükleme sonrası okunma durumu korunur (JSON gidiş-dönüş)', () => {
    const s = mk('n5'); NL.sync(s, T0); NL.addEntry(s, { id: 'k1', cat: 'finance', icon: 'coin', title: 'F' }, T0); NL.addEntry(s, { id: 'k2', cat: 'finance', icon: 'coin', title: 'G' }, T0); NL.markRead(s, ['k1']);
    const r = JSON.parse(JSON.stringify(s)) as G.Save; NL.sync(r, T0 + 99999); expect(NL.unreadByCat(r).finance).toBe(1);
  });
  it('rozet 99+, zaman metinleri ve gün grupları', () => {
    expect(cnt(5)).toBe('5'); expect(cnt(99)).toBe('99'); expect(cnt(150)).toBe('99+');
    expect(NL.ago(T0, T0 + 10_000)).toBe('Şimdi'); expect(NL.ago(T0, T0 + 120_000)).toBe('2 dk önce'); expect(NL.ago(T0, T0 + 3_700_000)).toBe('1 saat önce');
    const now = new Date(2026, 11, 11, 12).getTime(); expect(NL.dayGroup(now - 3600_000, now)).toBe('today'); expect(NL.dayGroup(now - 86_400_000, now)).toBe('yesterday'); expect(NL.dayGroup(now - 5 * 86_400_000, now)).toBe('older');
  });
  it('maç sonucu gerçek geçmişten, yinelenmeden oluşur', () => {
    const s = mk('n6'); NL.sync(s, T0); s.history.unshift({ season: s.season, round: 99, opp: 'X1', home: true, gf: 3, ga: 1 } as any); NL.sync(s, T0 + 5); NL.sync(s, T0 + 6);
    const m = ((s as any).nlog as NL.NEntry[]).filter((x) => x.id === `m:${s.season}:99`); expect(m.length).toBe(1); expect(m[0].tone).toBe('pos'); expect(m[0].cat).toBe('match'); expect(m[0].body).toContain('3–1');
  });
});
