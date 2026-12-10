import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as W from '../web-app/src/game/watch';
import * as WM from '../web-app/src/game/worldmkt';
import { mkSave } from './simlib';

describe('59/64 transfer takip ve karşılaştırma', () => {
  it('ZORUNLU: pazar yenileme sonrası favori kaybolmaz (kimlik bazlı); pazardan çıkan/başka kulübe geçen oyuncu da çözülür', () => {
    const s = mkSave('M-TR-1'); const m0 = s.market.slice(0, 3).map((p) => p.id); for (const id of m0) expect(W.toggle(s, id)).toBe(true); expect(W.ids(s)).toEqual(m0);
    for (let i = 1; i <= 3; i++) s.market = G.genMarket(s, s.marketSeed + i * 17); s.market = s.market.filter((p) => !m0.includes(p.id)); expect(s.market.some((p) => m0.includes(p.id))).toBe(false);
    const r = W.rows(s); expect(r.map((x) => x.id).sort()).toEqual([...m0].sort()); for (const x of r) { expect(x.p).toBeTruthy(); expect(x.p!.id).toBe(x.id); expect(x.price).toBe(Math.round(x.p!.marketValue)); }
    G.toggleWatch(s, m0[0]); expect(W.ids(s).includes(m0[0])).toBe(false); expect(W.wOf(s).info[m0[0]]).toBeUndefined(); expect(W.rows(s).length).toBe(2); G.toggleWatch(s, m0[0]); expect(W.ids(s).length).toBe(3);
    const other = WM.search(s, { limit: 5 })[0].p.id; G.toggleWatch(s, other); const row = W.rows(s).find((x) => x.id === other)!; expect(row.club).toBe(WM.ownerOf(s, other)); expect(JSON.parse(JSON.stringify(s)).watchlist).toEqual(W.ids(s));
    G.toggleWatch(s, 'YOK-1'); expect(W.rows(s).some((x) => x.id === 'YOK-1' && x.p === null)).toBe(true); expect(W.rows(s, { q: 'a' }).some((x) => x.id === 'YOK-1')).toBe(false);
  });
  it('arama/filtre: ad, mevki grubu, GEN ve fiyat', () => {
    const s = mkSave('M-TR-1'); const ps = WM.search(s, { limit: 60 }).map((x) => x.p); for (const p of ps.slice(0, 20)) W.toggle(s, p.id); const all = W.rows(s); expect(all.length).toBe(20);
    const gk = W.rows(s, { pos: 'GK' }); for (const r of gk) expect(S.posGroup(r.p!.position)).toBe('GK'); expect(gk.length).toBe(all.filter((r) => S.posGroup(r.p!.position) === 'GK').length);
    const name = all[0].p!.name; expect(W.rows(s, { q: name.slice(0, 4).toUpperCase() }).some((r) => r.id === all[0].id)).toBe(true); expect(W.rows(s, { minOvr: Math.max(...all.map((r) => r.p!.ovr)) + 1 }).length).toBe(0); const med = all[10].price!; for (const r of W.rows(s, { maxPrice: med })) expect(r.price!).toBeLessThanOrEqual(med);
    for (let i = 1; i < all.length; i++) expect(all[i - 1].p!.ovr).toBeGreaterThanOrEqual(all[i].p!.ovr);
  });
  it('ZORUNLU: iki oyuncu karşılaştırması istatistikleri doğru (kaynakla birebir) ve üstünlük işareti tutarlı', () => {
    const s = mkSave('M-TR-1'); const f = WM.search(s, { pos: 'ATT', limit: 30 }).map((x) => x.p); const a = f[0], b = f[f.length - 1]; const c = W.compare(s, a.id, b.id)!; expect(c).toBeTruthy(); expect(c.mixed).toBe(false);
    const get = (k: string) => c.rows.find((r) => r.key === k)!; const A = WM.playerOf(s, a.id)!, B = WM.playerOf(s, b.id)!; expect(get('age')).toMatchObject({ a: A.age, b: B.age }); expect(get('ovr')).toMatchObject({ a: A.ovr, b: B.ovr }); expect(get('pot')).toMatchObject({ a: A.potential, b: B.potential });
    expect(get('salary')).toMatchObject({ a: A.contract.salary, b: B.contract.salary }); expect(get('value')).toMatchObject({ a: Math.round(A.marketValue), b: Math.round(B.marketValue) }); expect(get('contract')).toMatchObject({ a: A.contract.seasonsLeft, b: B.contract.seasonsLeft });
    const fa = S.faceStats(A), fb = S.faceStats(B); fa.forEach((x, i) => expect(get(x.key)).toMatchObject({ a: x.v, b: fb[i].v })); expect(get('ovr').better).toBe(A.ovr > B.ovr ? 'a' : A.ovr < B.ovr ? 'b' : null); expect(get('salary').better).toBe(A.contract.salary < B.contract.salary ? 'a' : A.contract.salary > B.contract.salary ? 'b' : null);
    expect(W.compare(s, a.id, a.id)).toBeNull(); expect(W.compare(s, a.id, 'YOK')).toBeNull(); const gk = WM.search(s, { pos: 'GK', limit: 3 })[0].p; const m = W.compare(s, a.id, gk.id)!; expect(m.mixed).toBe(true); expect(m.rows.some((r) => r.key === 'shoot')).toBe(false); expect(m.rows.some((r) => r.key === 'pace')).toBe(true);
    const x = W.compare(s, b.id, a.id)!; expect(x.rows.find((r) => r.key === 'ovr')!.a).toBe(B.ovr);
  });
  it('fiyat değişimi bildirimi isteğe bağlı: kapalıyken haber yok; açıkken yalnız gerçek ≥%5 değişimde, bir kez', () => {
    const s = mkSave('M-TR-1'); const id = s.market[0].id; W.toggle(s, id); const info = W.wOf(s).info[id]; const cur = () => Math.round(WM.playerOf(s, id)!.marketValue); const cnt = () => ((s as any).eco?.news || []).filter((x: any) => /^news\.watch\./.test(x.key)).length;
    expect(info.price).toBe(cur()); expect(W.sync(s)).toBe(0);
    info.last = Math.round(cur() * 0.8); expect(W.sync(s)).toBe(0); expect(cnt()).toBe(0); expect(info.last).toBe(cur()); // kapalı: haber yok, ama anlık görüntü güncellenir
    info.last = Math.round(cur() * 0.8); W.setNotify(s, true); expect(W.sync(s)).toBe(1); expect(cnt()).toBe(1); expect((s as any).eco.news.find((x: any) => /^news\.watch\./.test(x.key)).key).toBe('news.watch.up'); expect(W.sync(s)).toBe(0); expect(cnt()).toBe(1);
    info.last = Math.round(cur() * 1.3); expect(W.sync(s)).toBe(1); expect((s as any).eco.news[0].key).toBe('news.watch.down'); info.last = Math.round(cur() * 1.02); expect(W.sync(s)).toBe(0); expect(cnt()).toBe(2);
  });
});
