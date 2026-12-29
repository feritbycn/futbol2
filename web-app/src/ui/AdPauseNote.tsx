import React from 'react';
import { getLang } from '../i18n';
import { adModeOf, adPauseText, useAdModes, type AdF } from '../game/adPause';
/** Reklam butonlarının yanında: özellik kapalıysa açılış bilgisi, ücretsiz moddaysa "reklamsız" bilgisi; reklamlı modda hiçbir şey göstermez. */
export function AdPauseNote({ k }: { k: AdF }) { useAdModes(); const m = adModeOf(k); const tr = getLang() === 'tr'; if (m === 'ads') return null; return m === 'off' ? <div className="sm gold" role="status" style={{ marginTop: 4 }}>{adPauseText(tr, k)}</div> : <div className="sm" role="status" style={{ marginTop: 4, color: '#45dc8c' }}>{tr ? 'Şu an reklamsız ve ücretsiz.' : 'Currently free, no ads.'}</div>; }
