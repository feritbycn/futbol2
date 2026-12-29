import React from 'react';
import { getLang } from '../i18n';
import { adPauseText, useAdPaused } from '../game/adPause';
/** Reklam butonlarının yanında: ara sürerken açılış tarihi; ara yoksa hiçbir şey göstermez. */
export function AdPauseNote() { const p = useAdPaused(); return p ? <div className="sm gold" role="status" style={{ marginTop: 4 }}>{adPauseText(getLang() === 'tr')}</div> : null; }
