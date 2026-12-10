import { asset } from './common';
/** Özgün hakem düdüğü ikonu (SVG, hafif 3B): yeşil = başlangıç / ikinci yarı, altın = devre arası, metalik altın = maç sonu. Küçük boyutta okunur. */
export type WhistleTone = 'green' | 'gold' | 'metal';
export const Whistle = ({ tone, size = 26 }: { tone: WhistleTone; size?: number }) => <img className={`whs whs-${tone}`} src={asset(`icons/whistle-${tone}.svg`)} width={size * 1.22} height={size} alt="" aria-hidden="true" draggable={false} />;
