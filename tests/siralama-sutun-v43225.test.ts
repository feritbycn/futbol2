import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { blocks, colRows } from '../web-app/src/screens/globalRank';
import { NAV_ITEMS } from '../web-app/src/ui/common';
describe('V4.3.225 menü sırası ve sıralama sütunları', () => {
  it('Transfer, Arkadaşlarım ile Kulüp Merkezi arasında; diğer sıra aynı', () => { expect(NAV_ITEMS.map((x) => x[0])).toEqual(['home', 'team', 'matches', 'globalRank', 'clan', 'friends', 'arena', 'transfer', 'center']); });
  it('satırlar otuzarlı: sol 1–15, sağ 16–30, sıra ve sayı korunur; iki sekme de aynı düzeni kullanır', () => { const r = Array.from({ length: 73 }, (_, i) => i + 1); expect(blocks(r).map((g) => g.length)).toEqual([30, 30, 13]); expect(blocks(r).flat()).toEqual(r); expect([30, 20, 4].map((n) => (colRows(r.slice(0, n)) as any)['--gr'])).toEqual([15, 15, 4]); expect(blocks([])).toEqual([]); const s = readFileSync('web-app/src/screens/globalRank.tsx', 'utf8'); expect(s.match(/blocks<any>/g)!.length).toBe(2); expect(readFileSync('web-app/src/styles.css', 'utf8')).toContain('grid-auto-flow:column;grid-template-rows:repeat(var(--gr,15),auto)'); });
});
