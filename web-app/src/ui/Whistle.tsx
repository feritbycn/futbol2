import { asset } from './common';
/** Hakem düdüğü ikonu: kullanıcının sağladığı altın düdük görseli (şeffaf PNG). Yeşil ton (başlangıç/ikinci yarı) aynı görselin renk kaydırmasıdır; altın ve metalik altın orijinal renk. */
export type WhistleTone = 'green' | 'gold' | 'metal';
export const Whistle = ({ tone, size = 26 }: { tone: WhistleTone; size?: number }) => <img className={`whs whs-${tone}`} src={asset('icons/whistle.png')} width={size * 1.5} height={size} alt="" aria-hidden="true" draggable={false} />;
