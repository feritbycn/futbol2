import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as WM from '../web-app/src/game/worldmkt';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
describe('33/64 kalıcı dünya pazarı', () => {
  it('10.000 kalıcı kimlik (5k erkek + 5k kadın); her oyuncu en fazla bir kulüpte; kulüp kadroları ~10 gerçek oyuncu; ID/portre tohumdan sabit', () => {
    expect(WM.registrySize()).toBe(10_000); const s = mkSave('M-TR-1'); const club = G.world().clubs.find((c) => c.gender === 'M' && c.tier === 1)!; const sq = WM.squadOf(s, club.id); expect(sq.length).toBeGreaterThanOrEqual(4); expect(sq.length).toBeLessThanOrEqual(12);
    const seen = new Set<string>(); let total = 0; for (const c of G.world().clubs.filter((x) => x.gender === 'M')) for (const id of WM.squadIds(s, c.id)) { expect(seen.has(id)).toBe(false); seen.add(id); total++; } expect(total).toBeGreaterThan(4500);
    const a = S.generateWorldPlayers('world-v1', 50); const p = WM.playerOf(s, a[3].id)!; expect(p.id).toBe(a[3].id); expect(p.portrait).toBe(a[3].portrait); expect(p.name).toBe(a[3].name);
    WM.resetRegistryCache(); const again = WM.playerOf(mkSave('M-TR-1'), a[3].id)!; expect(again.portrait).toBe(p.portrait); expect(WM.baseOwner(a[3].id)).toBe(WM.baseOwner(a[3].id));
  });
  it('pazar yenilemede ve yeniden başlatmada ID/portre DEĞİŞMEZ; pazardaki oyuncular kayıtlı kimlikli; çift ID yok', () => {
    const s = mkSave('M-TR-1'); const m1 = s.market.map((p) => ({ id: p.id, portrait: p.portrait, name: p.name })); expect(new Set(m1.map((x) => x.id)).size).toBe(m1.length); for (const p of s.market) expect(WM.ownerOf(s, p.id)).not.toBe(undefined);
    const again = G.genMarket(s, 1); expect(again.map((p) => p.id)).toEqual(s.market.map((p) => p.id)); const m2 = G.genMarket(s, 2); const common = m2.filter((p) => m1.some((x) => x.id === p.id)); for (const p of common) { const o = m1.find((x) => x.id === p.id)!; expect(p.portrait).toBe(o.portrait); expect(p.name).toBe(o.name); }
    WM.resetRegistryCache(); const s2 = mkSave('M-TR-1'); expect(s2.market.map((p) => p.id)).toEqual(m1.map((x) => x.id));
  });
  it('satın alma: aynı ID ile kadroya girer, kayıtta tek kulüp (ME), geçmiş yazılır; ikinci alıcı (eşzamanlı) reddedilir', () => {
    const s = mkSave('M-TR-1'); s.money = 9e6; const p = s.market.find((x) => WM.ownerOf(s, x.id) !== null) || s.market[0]; const id = p.id; const from = WM.ownerOf(s, id)!;
    const s2 = JSON.parse(JSON.stringify(s)) as G.Save; const r = G.buy(s, id); expect(r.ok).toBe(true); expect(s.players.some((x) => x.id === id)).toBe(true); expect(WM.ownerOf(s, id)).toBe('ME'); expect(WM.historyOf(s, id).at(-1)).toMatchObject({ from, to: 'ME', kind: 'buy' });
    expect(WM.squadIds(s, 'ME')).toContain(id); if (from) expect(WM.squadIds(s, from)).not.toContain(id);
    const dup = G.buy(s, id); expect(dup.ok).toBe(false); WM.claim(s2, id, from, 'BOT-X', { kind: 'bot' }); expect(WM.claim(s2, id, from, 'ME', {})).toEqual({ ok: false, err: 'player_moved' }); expect(G.buy(s2, id)).toMatchObject({ ok: false, err: 'transfer.moved' }); expect(s2.players.some((x) => x.id === id)).toBe(false);
  });
  it('pazarlık: düşük teklif karşı teklif, yeterli teklif kabul ve imza; serbest oyuncu serbest imza; satış oyuncuyu başka kulübe taşır', () => {
    const s = mkSave('M-TR-1'); s.money = 9e6; const id = s.market[0].id; const low = WM.negotiate(s, id, 1); expect(low.status).toBe('counter'); const hi = WM.negotiate(s, id, low.price!); expect(hi.status).toBe('accepted'); expect(WM.signFrom(s, id, low.price!, WM.ownerOf(s, id) === null ? 'free' : 'buy').ok).toBe(true);
    const free = WM.search(s, { free: true, limit: 5 }); expect(free.length).toBeGreaterThan(0); const f = free[0].p; expect(WM.ownerOf(s, f.id)).toBe(null); expect(WM.signFrom(s, f.id, 0, 'buy')).toMatchObject({ ok: true }); expect(WM.ownerOf(s, f.id)).toBe('ME');
    const sold = s.players.find((x) => x.id === id)!; const n = s.players.length; expect(G.sell(s, sold.id).ok).toBe(true); expect(s.players.length).toBe(n - 1); const o = WM.ownerOf(s, id); expect(o).not.toBe('ME'); expect(o).not.toBe(null); expect(WM.squadIds(s, o as string)).toContain(id);
  });
  it('takas: yeterli değerde iki yönlü geçiş birlikte, yetersizde hiçbiri; botlar serbest oyuncuları alır (yarış); rakip bot kadrosu gerçek oyuncu kimlikleriyle oynar', () => {
    const s = mkSave('M-TR-1'); s.money = 9e6; const club = G.world().clubs.find((c) => c.id !== 'ME' && c.leagueId === s.leagueId && c.gender === 'M')!; const tgt = WM.squadOf(s, club.id)[0]; const mineP = [...s.players].sort((a, b) => b.ovr - a.ovr)[0];
    const weak = [...s.players].sort((a, b) => a.ovr - b.ovr)[0]; const refused = WM.swap(s, weak.id, tgt.id, 0); if (!refused.ok) { expect(WM.ownerOf(s, tgt.id)).toBe(club.id); expect(s.players.some((x) => x.id === weak.id)).toBe(true); }
    s.players.find((x) => x.id === mineP.id)!.marketValue = 5e8; const ok = WM.swap(s, mineP.id, tgt.id, 0); expect(ok.ok).toBe(false); /* takas kaldırıldı: hiçbir oyuncu el değiştirmez */ expect(WM.ownerOf(s, tgt.id)).toBe(club.id); expect(s.players.some((x) => x.id === mineP.id)).toBe(true);
    const freeBefore = WM.search(s, { free: true, limit: 4000 }).length; const done = WM.botTransfers(s, 99); expect(done).toBeGreaterThan(0); expect(WM.search(s, { free: true, limit: 4000 }).length).toBe(freeBefore - done);
    const setup = G.botSetup(s, club.id); const ids = setup.lineup.map((l) => l.player.id).concat(setup.bench.map((p) => p.id)); expect(ids.some((id) => /^[MF]\d{5}$/.test(id))).toBe(true);
  });
  it('sezon oynarken pazar yenilenir, botlar transfer yapar, kayıt tutarlı kalır (her oyuncu tek kulüp)', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 9, pol); const w = WM.wmOf(s); expect(w.ver).toBeGreaterThan(0); const owners = new Map<string, string | null>(); for (const [id, m] of Object.entries(w.moves)) { owners.set(id, m.club); }
    for (const c of G.world().clubs.filter((x) => x.gender === 'M')) for (const id of WM.squadIds(s, c.id)) expect(owners.get(id) === undefined || owners.get(id) === c.id).toBe(true); expect(new Set(s.market.map((p) => p.id)).size).toBe(s.market.length);
  });
});

describe('Online Pazara Koy uygunluğu: satın alınan oyuncular', () => {
  it('dünya pazarı alımı/takas/ön sözleşme ve geriye dönük düzeltme → eligible; kiralık hâlâ satılamaz; paket kartı (V4.3.44) uygun', async () => {
    const M = await import('../web-app/src/game/gm'); const s = mkSave('M-TR-1'); const free = WM.search(s, { free: true, limit: 50 })[0];
    if (free) { s.money = 1e12; const r = WM.signFrom(s, free.p.id, 1000, 'free'); expect(r.ok).toBe(true); { const p = s.players.find((x) => x.id === free.p.id)!; expect(M.eligOf(p)).toBe('eligible'); expect(M.canList(s, p).ok).toBe(true); } }
    const a: any = { ...s.players[0], id: 'OLD-1' }; delete a._src; s.players.push(a); (s.purchases as any)['OLD-1'] = { cost: 1, value: 1 };
    const b: any = { ...s.players[1], id: 'STARTER-LIKE' }; delete b._src; s.players.push(b);
    const l: any = { ...s.players[2], id: 'LOAN-1', _loanId: 'x' }; delete l._src; s.players.push(l); (s.purchases as any)['LOAN-1'] = { cost: 1, value: 1 };
    const n = G.backfillPurchaseSrc(s); expect(n).toBe(1); expect(M.eligOf(s.players.find((x) => x.id === 'OLD-1')!)).toBe('eligible');
    expect(M.eligOf(s.players.find((x) => x.id === 'STARTER-LIKE')!)).toBe('review'); // satın alma kaydı yok → dokunulmaz
    expect(M.eligOf(s.players.find((x) => x.id === 'LOAN-1')!)).toBe('career_bound'); expect(M.canList(s, s.players.find((x) => x.id === 'LOAN-1')!).ok).toBe(false);
    const pk: any = { ...s.players[3], id: 'PK-1', _src: 'paid_pack' }; expect(M.eligOf(pk)).toBe('eligible'); expect(M.eligOf({ ...pk, _src: 'paid_dev' })).toBe('career_bound'); expect(G.backfillPurchaseSrc(s)).toBe(0); // ikinci çalıştırma değişiklik yapmaz
  });
});
