import { writeFileSync, mkdirSync } from 'node:fs';
import { emblemSvg, jerseySvg, cardBgSvg, CARD_TIERS } from '../shared/src/index';
const PAL = ['#0b3d91', '#c8102e', '#0a7d4b', '#6a1b9a', '#111827', '#e85d04'];
mkdirSync('assets/club-emblems', { recursive: true }); mkdirSync('assets/card-designs', { recursive: true }); mkdirSync('assets/jerseys', { recursive: true });
let n = 0;
for (let i = 0; i < 24; i++) { writeFileSync(`assets/club-emblems/template_${String(i + 1).padStart(2, '0')}.svg`, emblemSvg({ shape: i % 6, icon: (i * 5) % 12, pattern: i % 5, c1: PAL[i % PAL.length], c2: i % 3 === 0 ? '#ffd24a' : '#ffffff' })); n++; }
for (const g of ['M', 'F'] as const) for (const t of CARD_TIERS[g]) { writeFileSync(`assets/card-designs/card_${g.toLowerCase()}_${t.id}.svg`, cardBgSvg(t)); n++; }
const kinds = ['home', 'away', 'third', 'gk'];
for (let i = 0; i < 12; i++) { writeFileSync(`assets/jerseys/jersey_${kinds[i % 4]}_${Math.floor(i / 4) + 1}.svg`, jerseySvg({ c1: PAL[(i * 2) % PAL.length], c2: i % 2 ? '#ffffff' : '#ffd24a', pattern: i % 5, number: 10 })); n++; }
console.log('SVG varlıkları üretildi:', n);
