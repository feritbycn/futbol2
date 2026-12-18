import * as K from '../web-app/src/game/contracts';
import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as B from '../web-app/src/game/bulkRenew';
import { readFileSync } from 'fs';
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'u', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#ff0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); for (const p of s.players.slice(0, 5)) p.contract.seasonsLeft = 1; s.money = 5_000_000; return s; };
describe('17/20 toplu sözleşme yenileme', () => {
  it('uygun liste yalnız son sözleşme sezonundakiler; teklif yüzdesi mevcut maaşa göre tek kez', () => {
    const s = mk(); const el = B.eligible(s); expect(el.length).toBe(5);
    const q = B.quote(s, el[0].id)!; expect(q.pct).toBe(Math.round((q.req / q.cur - 1) * 100)); expect(q.sign).toBe(K.fee(q.req, q.seasons));
    expect(B.quote(s, el[0].id)!.req).toBe(q.req); // tekrar hesap aynı (zam birikmez)
  });
  it('özet toplamları seçilenlerden gerçek', () => {
    const s = mk(); const ids = B.eligible(s).slice(0, 3).map((p) => p.id); const pv = B.preview(s, ids); const qs = ids.map((i) => B.quote(s, i)!);
    expect(pv.n).toBe(3); expect(pv.curTotal).toBe(qs.reduce((a, q) => a + q.cur, 0)); expect(pv.newTotal).toBe(qs.reduce((a, q) => a + q.req, 0)); expect(pv.diff).toBe(pv.newTotal - pv.curTotal); expect(pv.signTotal).toBe(qs.reduce((a, q) => a + q.sign, 0)); expect(B.preview(s, []).n).toBe(0);
  });
  it('toplu yenileme: yalnız imza primi tahsil edilir, sözleşme uzar, aynı parti ikinci kez çalışmaz (çift ücret yok)', () => {
    const s = mk(); const ids = B.eligible(s).slice(0, 3).map((p) => p.id); const pv = B.preview(s, ids); const m0 = s.money;
    const r = B.applyBulk(s, ids, 'b1'); expect(r.ran).toBe(true); expect(r.results.every((x) => x.outcome === 'renewed')).toBe(true);
    expect(m0 - s.money).toBe(pv.signTotal); for (const id of ids) expect(s.players.find((p) => p.id === id)!.contract.seasonsLeft).toBe(3);
    const m1 = s.money; const r2 = B.applyBulk(s, ids, 'b1'); expect(r2.ran).toBe(false); expect(s.money).toBe(m1);
    const r3 = B.applyBulk(s, ids, 'b2'); expect(r3.results.every((x) => x.outcome === 'notEligible')).toBe(true); expect(s.money).toBe(m1); // yenilenen tekrar ücretlenmez
  });
  it('kısmi başarı: bakiye yetmeyen oyuncu yenilenmiş sayılmaz, sonuç tek tek', () => {
    const s = mk(); const ids = B.eligible(s).map((p) => p.id); const need = B.quote(s, ids[0])!.sign; s.money = need + 1;
    const r = B.applyBulk(s, ids, 'b3'); const ok = r.results.filter((x) => x.outcome === 'renewed'); expect(ok.length).toBeGreaterThanOrEqual(1); expect(ok.length).toBeLessThan(ids.length);
    for (const x of r.results.filter((x) => x.outcome !== 'renewed')) expect(s.players.find((p) => p.id === x.id)!.contract.seasonsLeft).toBe(1); expect(s.money).toBeGreaterThanOrEqual(0);
  });
  it('UI: seçim yokken buton pasif, onay penceresi, +%x biçimi, ×1.07 yok', () => {
    const u = readFileSync(new URL('../web-app/src/ui/ContractTable.tsx', import.meta.url), 'utf8');
    expect(u).toContain('disabled={!chosen.length}'); expect(u).toContain('Toplu yenileme onayı'); expect(u).toContain("'+' : ''}%"); expect(u).not.toMatch(/×\s*1\.0/);
  });
});
