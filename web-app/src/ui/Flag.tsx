// V4.3.263 — Küçük ülke bayrağı. Takım logosunun yerine geçmez; adın yanında durur. Ülke seçilmediyse dünya simgesi.
import React, { useEffect } from 'react';
import { isCountry } from '@fi/shared';
import { countryName, useCountry, wantFlag } from '../game/country';
export const Globe = ({ w = 16 }: { w?: number }) => <svg className="flg-g" viewBox="0 0 24 24" width={w} height={w} aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9S15 18 12 21c-3-3-3.6-6-3.6-9S9 6 12 3" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;
export function FlagImg({ c, w = 18 }: { c?: string | null; w?: number }) { return isCountry(c) ? <img className="flg" src={`./assets/flags/${c.toLowerCase()}.webp`} alt={countryName(c)} title={countryName(c)} width={w} height={Math.round(w * 0.75)} draggable={false} /> : <Globe w={Math.round(w * 0.85)} />; }
/** Kullanıcı kimliğinden bayrak (toplu istek + önbellek). */
export function Flag({ uid, w }: { uid?: number | null; w?: number }) { const c = useCountry((s) => (uid ? s.f[uid] : undefined)); useEffect(() => { if (uid) wantFlag(uid); }, [uid]); return <FlagImg c={c} w={w} />; }
