import React, { useEffect, useState } from 'react';
import { needsRotate, readEnv, lockLandscape, supportsLock } from './orient';
import { getLang } from '../i18n';

/** Telefon dikeydeyken tam ekran "telefonu yatay çevirin" ekranı (modern, oyun temasında). */
export function RotateGate() {
  const [e, setE] = useState(readEnv()); const tr = getLang() !== 'en';
  useEffect(() => { const f = () => setE(readEnv()); addEventListener('resize', f); addEventListener('orientationchange', f); return () => { removeEventListener('resize', f); removeEventListener('orientationchange', f); }; }, []);
  useEffect(() => { document.body.classList.toggle('rotgate', needsRotate(e)); }, [e.w, e.h, e.touch]);
  if (!needsRotate(e)) return null;
  return <div className="rotg" role="alertdialog" aria-live="polite" onClick={() => void lockLandscape()} style={{ cursor: 'pointer' }}>
    <div className="rotg-ph"><i /><span /></div>
    <h2>{tr ? 'Telefonunu yatay çevir' : 'Rotate your phone'}</h2>
    <p>{tr ? 'Futbol İmparatorluğu yatay ekranda oynanır.' : 'Football Empire is played in landscape.'}</p>
    <button className="btn" onClick={() => void lockLandscape()}>{tr ? 'Dokun: tam ekran ve yatay' : 'Tap: fullscreen & landscape'}</button>
    {!supportsLock() && <p style={{ fontSize: 12 }}>{tr ? 'Tarayıcın otomatik döndürmeyi desteklemiyorsa telefonu elle yatay çevir.' : 'If auto-rotate is unsupported, rotate the phone manually.'}</p>}
  </div>;
}
/** İlk dokunuşta (kullanıcı hareketi) dokunmatik telefonda yatay kilit/tam ekran denenir. */
export function armLandscapeLock() { const f = () => { if (readEnv().touch) void lockLandscape(); removeEventListener('pointerdown', f); }; addEventListener('pointerdown', f, { once: true }); }
