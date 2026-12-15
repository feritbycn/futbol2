import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../web-app/src/screens/coachHub.tsx', import.meta.url), 'utf8');
describe('Aşama 9.2: TD detay ekranı', () => {
  it('bölümler var; futbolcu "Yetenekler" sekmesi yok; veri yoksa "Veri bulunmuyor"; kazanma oranı 0 maçta "—"', () => {
    for (const k of ['Genel', 'Kariyer', 'Taktik ve uzmanlık', 'Sözleşme ve ekonomi', 'Veri bulunmuyor']) expect(src).toContain(k);
    expect(src).not.toMatch(/Yetenekler['"]/); expect(src).toContain("rec.m > 0 ? `%${K.winPct(rec)}` : '—'");
  });
});
