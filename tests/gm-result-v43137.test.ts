import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buyOkSpec, bidOkSpec, gmFailSpec, soldOkSpec, listedOkSpec } from '../web-app/src/game/gmResults';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const P = { name: 'Wout Peters', ovr: 90, position: 'LM', age: 29 };
describe('V4.3.137 Global Pazar sonuç pencereleri', () => {
  it('başarılı alım: yeşil, gerçek tutarlar; teslim edilmediyse bekleyen (sarı) "eklenecek", edildiyse "eklendi"', () => {
    const a = buyOkSpec(P, 4_800_000, 1_000_000, false); expect(a.tone).toBe('success'); expect(a.title).toBe('Transfer Başarılı!'); expect(a.status!.tone).toBe('pending'); expect(a.status!.text).toContain('Kadrona eklenecek');
    expect(a.chips).toEqual(['GEN 90', 'LM', 'Yaş 29']); expect(a.rows!.map((r) => r.v).join('|')).toMatch(/4\.800\.000 Altın\|1\.000\.000 Altın/);
    const b = buyOkSpec(P, 4_800_000, undefined, true, () => undefined); expect(b.status!.text).toContain('Kadrona eklendi'); expect(b.actions!.length).toBe(1); expect(b.rows!.length).toBe(1);
  });
  it('yetersiz bakiye: gereken / kullanılabilir / eksik gerçek sunucu rakamlarından; Altın harcanmadı', () => {
    const f = gmFailSpec('no_funds', { have: 4_106_693, need: 4_800_000 }, 'x', P, 'Satın alma'); expect(f.tone).toBe('error'); const v = f.rows!.map((r) => r.v); expect(v[0]).toContain('4.800.000'); expect(v[1]).toContain('4.106.693'); expect(v[2]).toContain('693.307'); expect(f.spent!.text).toContain('harcanmadı');
  });
  it('rakam yoksa uydurulmaz; satıldı/ilan yok durumu uyarı, diğerleri kırmızı', () => {
    const f = gmFailSpec('no_funds', {}, 'Yetersiz', P, 'Satın alma'); expect(f.rows).toBeUndefined(); expect(f.reason!.text).toBe('Yetersiz');
    expect(gmFailSpec('already', {}, 'satıldı', P, 'x').tone).toBe('warning'); expect(gmFailSpec('risk', {}, 'engel', P, 'x').tone).toBe('error');
    expect(gmFailSpec('bid_too_low', { min: 5_000_000 }, 'g', P, 'x').rows![0].v).toContain('5.000.000');
  });
  it('teklif/satış/ilan: doğru ton ve gerçek tutar', () => {
    expect(bidOkSpec(P, 6_000_000, 100).tone).toBe('pending'); expect(soldOkSpec(P, 1_234_000).rows![0].v).toContain('1.234.000'); expect(listedOkSpec(P, 7_000_000, 'auction', 24).status!.tone).toBe('pending');
  });
  it('kaynak: pencere açma/kapama işlem tetiklemez; pazar akışları merkezi ResultDialog kullanır; eski "kadrona eklenecek" toast yok; yeni CSS safe-area kullanmaz', () => {
    const g = rd('web-app/src/screens/gmV2.tsx'); expect(g).toContain('buyOkSpec'); expect(g).not.toContain("notify(d?.ok ? L('Satın alındı; futbolcu kadrona eklenecek.");
    const d = rd('web-app/src/ui/ResultDialog.tsx'); expect(d).toContain('onClose(); a.run();'); expect(d).not.toMatch(/api\(|fetch\(/);
    const css = rd('web-app/src/styles.css').split('V4.3.137: işlem sonucu penceresi')[1]; expect(css).not.toMatch(/env\(safe-area/);
    expect(rd('server/src/gmarket.ts')).toContain('left: await spendableGold');
  });
});
