import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = readFileSync('web-app/src/ui/common.tsx', 'utf8'), css = readFileSync('web-app/src/styles.css', 'utf8');
describe('V4.3.26 sabitlenmiş canlı skor şeridi', () => {
  it('CANLI yazısı yok; yanıp sönen yeşil nokta; sıra: nokta, dakika, logo, ad, skor, ad, logo, ok', () => {
    const a = src.indexOf("vm.mode === 'live' && vm.live"), b = src.indexOf("vm.mode === 'ended'"); const live = src.slice(a, b);
    expect(live).not.toMatch(/>\s*CANLI\s*</); expect(live).toContain('hl-ldot'); const order = ['hl-ldot', 'hl-clock', 'Crest18 id={L.home.id}', 'hl-short">{L.home.short}', 'hl-score', 'hl-short">{L.away.short}', 'Crest18 id={L.away.id}', 'hl-arrow'].map((k) => live.indexOf(k)); expect(order.every((x) => x >= 0)).toBe(true); expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(live).toContain('openLive'); expect(live).not.toContain('hl-date');
  });
  it('kompakt boyut, parlama animasyonu, otomatik sığdırma (kısaltma → boşluk), üst menü yüksekliği artmaz, rozet tekrarı gizli', () => {
    for (const k of ['.hlive-sm .hl-ldot', '@keyframes hldot', '@keyframes hgoal', 'height:26px', '.hdr .hlive-sm.c1 .hl-short{display:none}', '.hdr .hlive-sm.c2', '.hdr .hdr-club .rtp~.rtp{display:none}', 'prefers-reduced-motion']) expect(css).toContain(k);
    expect(src).toContain("classList.add('c1')"); expect(src).toContain("classList.add('c2')"); expect(src).toContain('hl-score'); expect(src).toContain("key={L.score[0] + '-' + L.score[1]}");
  });
});
