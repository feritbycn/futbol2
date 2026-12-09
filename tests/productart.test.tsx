import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as S from '@fi/shared';
import { ProductArt } from '../web-app/src/ui/productArt';

describe('ürün görselleri', () => {
  it('tüm ürünler için özgün SVG üretilir; her ürünün kendi gradyan kimliği vardır', () => {
    const ids = Object.keys(S.DISC_PRODUCTS) as S.ProductId[]; expect(ids.length).toBe(18); const seen = new Set<string>();
    for (const id of ids) { const h = renderToStaticMarkup(<ProductArt id={id} size={64} />); expect(h).toContain('<svg'); expect(h).toContain(`pa-${id}-m`); expect(h.length).toBeGreaterThan(900); seen.add(h); }
    expect(seen.size).toBe(ids.length); // hiçbir iki ürün aynı çizimi paylaşmaz
  });
  it('zaman hızlandırıcıda saat etiketi, enerji takım paketinde üç şişe', () => {
    expect(renderToStaticMarkup(<ProductArt id="speed12" />)).toContain('12h'); expect((renderToStaticMarkup(<ProductArt id="energyTeam" />).match(/<rect x="27" y="16"/g) || []).length).toBe(3);
  });
});
