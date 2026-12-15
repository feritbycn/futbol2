import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { PACK_TYPES, PACKS } from '@fi/shared';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('Aşama 51: Market paket kartları', () => {
  it('her paket türünün ayrı görseli var; kartta olasılık listesi yok; onay penceresinde gerçek olasılıklar', () => {
    for (const t of PACK_TYPES) expect(existsSync(new URL(`../web-app/public/assets/packs/${t}.webp`, import.meta.url))).toBe(true);
    const m = rd('web-app/src/screens/market.tsx'); const card = m.slice(m.indexOf('mk-packs'), m.indexOf('PackConfirm t={buyT}') > 0 ? m.indexOf('{buyT &&') : undefined); expect(card).not.toContain('d.table'); expect(card).toContain('SATIN AL'); expect(m).toContain('Satın Al ve Aç'); expect(m).toContain('Vazgeç'); expect(m).toContain('d.table.map'); expect(m).toContain('Bronz Paket'); expect(m).toContain('Gümüş Paket');
  });
  it('olasılık toplamı %100 ve fiyatlar sistemden okunur (sabit yazılmaz)', () => { for (const t of PACK_TYPES) expect(PACKS[t].table.reduce((a, r) => a + r[2], 0)).toBe(100); const m = rd('web-app/src/screens/market.tsx'); expect(m).toContain('P.packPrice('); });
});
