import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tens } from '../web-app/src/screens/globalRank';
import { NAV_ITEMS } from '../web-app/src/ui/common';
describe('V4.3.225 menü sırası ve sıralama sütunları', () => {
  it('Transfer, Arkadaşlarım ile Kulüp Merkezi arasında; diğer sıra aynı', () => { expect(NAV_ITEMS.map((x) => x[0])).toEqual(['home', 'team', 'matches', 'globalRank', 'clan', 'friends', 'transfer', 'center']); });
  it('satırlar onlu gruplanır, sıra ve sayı korunur; iki sekme de aynı düzeni kullanır', () => { const r = Array.from({ length: 23 }, (_, i) => i + 1); expect(tens(r).map((g) => g.length)).toEqual([10, 10, 3]); expect(tens(r).flat()).toEqual(r); expect(tens([])).toEqual([]); const s = readFileSync('web-app/src/screens/globalRank.tsx', 'utf8'); expect(s.match(/tens<any>/g)!.length).toBe(2); expect(readFileSync('web-app/src/styles.css', 'utf8')).toContain('grid-auto-flow:column;grid-template-rows:repeat(var(--gr,5),auto)'); });
});
