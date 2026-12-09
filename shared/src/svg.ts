import { CardTier } from './ratings';

const SHAPES = [
  'M64 6 L116 22 V66 C116 96 92 114 64 124 C36 114 12 96 12 66 V22 Z',
  'M14 10 H114 V70 C114 100 88 116 64 124 C40 116 14 100 14 70 Z',
  'M64 6 C96 6 120 20 120 20 V62 C120 96 96 116 64 124 C32 116 8 96 8 62 V20 C8 20 32 6 64 6 Z',
  'M12 12 H116 L116 74 L64 124 L12 74 Z',
  'M64 4 A60 60 0 1 1 63.9 4 Z',
  'M20 8 H108 Q120 8 120 20 V70 Q120 100 64 124 Q8 100 8 70 V20 Q8 8 20 8 Z',
];
const ICONS = [
  'M64 34 L72 56 L96 56 L77 70 L84 94 L64 80 L44 94 L51 70 L32 56 L56 56 Z', // yıldız
  'M34 84 L38 48 L52 64 L64 40 L76 64 L90 48 L94 84 Z', // taç
  'M70 30 L44 70 H62 L56 98 L84 56 H66 Z', // yıldırım
  'M64 36 A28 28 0 1 1 63.9 36 Z M64 50 L76 58 L72 72 H56 L52 58 Z', // top
  'M24 74 C36 44 52 38 64 52 C76 38 92 44 104 74 C88 66 76 68 64 84 C52 68 40 66 24 74 Z', // kanat
  'M50 96 V56 L44 56 L44 44 H54 V38 H62 V44 H66 V38 H74 V44 H84 V56 H78 V96 Z', // kule
  'M24 78 Q40 58 56 78 T88 78 T108 70 V92 H24 Z', // dalga
  'M20 94 L52 46 L68 70 L82 54 L110 94 Z', // dağ
  'M64 44 A20 20 0 1 1 63.9 44 Z M64 28 V36 M64 100 V92 M28 64 H36 M100 64 H92', // güneş
  'M40 40 H88 V76 C88 90 76 98 64 102 C52 98 40 90 40 76 Z', // kalkan
  'M44 94 C44 70 54 56 64 36 C74 56 84 70 84 94 C76 88 52 88 44 94 Z', // alev
  'M64 36 L88 52 V80 L64 96 L40 80 V52 Z', // altıgen
];
const PATTERNS = [
  '', // düz
  '<path d="M64 0 H128 V128 H64 Z" fill="{c2}" opacity=".55"/>', // yarım
  '<g fill="{c2}" opacity=".55"><rect x="26" y="0" width="16" height="128"/><rect x="56" y="0" width="16" height="128"/><rect x="86" y="0" width="16" height="128"/></g>', // şerit
  '<path d="M0 40 L128 80 V104 L0 64 Z" fill="{c2}" opacity=".55"/>', // çapraz
  '<path d="M0 54 H128 V74 H0 Z" fill="{c2}" opacity=".55"/>', // yatay bant
];

export interface EmblemParams { shape: number; icon: number; pattern: number; c1: string; c2: string; size?: number }
export function emblemSvg(p: EmblemParams): string {
  const s = SHAPES[((p.shape % SHAPES.length) + SHAPES.length) % SHAPES.length], ic = ICONS[((p.icon % ICONS.length) + ICONS.length) % ICONS.length];
  const pat = PATTERNS[((p.pattern % PATTERNS.length) + PATTERNS.length) % PATTERNS.length].replace(/\{c2\}/g, p.c2);
  const id = `e${Math.abs(hash(`${p.shape}${p.icon}${p.pattern}${p.c1}${p.c2}`))}`;
  const stroke = icStroke(p.icon) ? ` stroke="${p.c2}" stroke-width="4" stroke-linecap="round" fill="none"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="${p.size || 128}" height="${p.size || 128}"><defs><clipPath id="${id}"><path d="${s}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs><path d="${s}" fill="${p.c1}"/><g clip-path="url(#${id})">${pat}<path d="${s}" fill="url(#${id}g)"/></g><path d="${s}" fill="none" stroke="#e8c453" stroke-width="4"/><path d="${ic}" fill="${p.c2}" ${stroke ? '' : ''} opacity=".96"/>${stroke ? `<path d="${ic}"${stroke}/>` : ''}</svg>`;
}
const icStroke = (i: number) => i % ICONS.length === 8;
function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return h; }

export interface JerseyParams { c1: string; c2: string; pattern: number; number?: number | string; collar?: string; size?: number }
export function jerseySvg(p: JerseyParams): string {
  const body = 'M34 18 L50 10 Q64 22 78 10 L94 18 L116 40 L100 56 L92 48 V116 H36 V48 L28 56 L12 40 Z';
  const id = `j${Math.abs(hash(`${p.c1}${p.c2}${p.pattern}`))}`;
  const pat = [
    '', `<rect x="64" y="0" width="64" height="128" fill="${p.c2}"/>`,
    `<g fill="${p.c2}"><rect x="40" y="0" width="10" height="128"/><rect x="60" y="0" width="10" height="128"/><rect x="80" y="0" width="10" height="128"/></g>`,
    `<path d="M0 60 L128 30 V56 L0 86 Z" fill="${p.c2}"/>`, `<rect x="0" y="62" width="128" height="16" fill="${p.c2}"/>`,
  ][((p.pattern % 5) + 5) % 5];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="${p.size || 128}" height="${p.size || 128}"><defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs><path d="${body}" fill="${p.c1}"/><g clip-path="url(#${id})">${pat}<path d="M12 40 L34 18 L36 48 L28 56 Z M116 40 L94 18 L92 48 L100 56 Z" fill="#000" opacity=".12"/></g><path d="M50 10 Q64 24 78 10" fill="none" stroke="${p.collar || p.c2}" stroke-width="5"/>${p.number != null ? `<text x="64" y="82" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="28" fill="#fff" stroke="#0008" stroke-width="1">${p.number}</text>` : ''}<path d="${body}" fill="none" stroke="#0006" stroke-width="2"/></svg>`;
}

export function cardBgSvg(t: CardTier, w = 300, h = 440): string {
  const { bg1, bg2, frame, accent } = t.palette;
  const lines = Array.from({ length: 9 }, (_, i) => `<path d="M${-40 + i * 50} ${h} L${60 + i * 50} 0" stroke="${accent}" stroke-opacity=".08" stroke-width="14"/>`).join('');
  const rays = ['legend', 'empire', 'elite'].includes(t.id) ? `<circle cx="${w / 2}" cy="${h * 0.32}" r="${h * 0.34}" fill="url(#glow)"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg2}"/><stop offset="1" stop-color="${bg1}"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="${accent}" stop-opacity=".45"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" rx="22" fill="url(#bg)"/>${lines}${rays}<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="18" fill="none" stroke="${frame}" stroke-width="3"/><rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="13" fill="none" stroke="${frame}" stroke-opacity=".4" stroke-width="1.5"/></svg>`;
}
