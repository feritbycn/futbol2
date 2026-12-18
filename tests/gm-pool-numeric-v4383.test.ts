import { describe, it, expect } from 'vitest';
import { poolFor, listingPool } from '@fi/shared';
describe('V4.3.83 havuz: sayısal kullanıcı ID', () => {
  it('sayı ve metin ID aynı havuzu verir; gerçek kullanıcılar birden çok havuza dağılır', () => {
    const pools = new Set<string>(); for (let i = 1; i <= 60; i++) { expect(poolFor(i as any)).toBe(poolFor(String(i))); pools.add(poolFor(i as any)); } expect(pools.size).toBe(5);
    expect(listingPool(9 as any, 'L1')).toBe(listingPool('9', 'L1')); expect(listingPool(9 as any, 'L1')).not.toBe(poolFor(9 as any));
  });
});
