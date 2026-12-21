// V4.3.163: sohbette yazanların klan etiketi GÜNCEL klan sıralamasından gelir (yapay zekâ yazarlar dahil).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../server/src/app.ts', import.meta.url), 'utf8');
describe('V4.3.163 sohbet klan etiketi', () => {
  it('yapay zekâ yazarlar için etiket güncel klan sıralamasından, uid ile sabit eşlenir; gerçek oyuncular güncel üyelikten', () => {
    expect(src).toContain("airv.rows('clan')"); expect(src).toContain('aiClanOf(m)'); expect(src).toContain('Math.abs(Number(m.uid) || 0) % aiClans.length'); expect(src).toContain('clans.clanOf(m.uid)');
  });
});
