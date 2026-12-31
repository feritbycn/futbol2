// V4.3.263 — Ülke seçim penceresi: arama, yerel bayraklar, seçili işareti, Kaydet / Vazgeç. Ücretsizdir; kaydetmeden önce onay alınır, bekleme süresini sunucu denetler.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../game/store';
import * as CY from '../game/country';
import { askConfirm } from './confirmBox';
import { Modal } from './common';
import { FlagImg } from './Flag';
import { t, getLang } from '../i18n';
const k = (s: string, p?: any) => t(`country.${s}`, p);
export const useNames = () => { const [ok, set] = useState(false); useEffect(() => { void CY.loadNames().then(() => set(true)); }, []); return ok; };
export function CountryPicker({ onClose }: { onClose: () => void }) {
  const ok = useNames(); const me = CY.useCountry((s) => s.me); const notify = useStore((x) => x.notify); const [q, setQ] = useState(''), [sel, setSel] = useState<string>(me?.c || ''), [busy, setBusy] = useState(false); const list = useMemo(() => (ok ? CY.listCountries(q) : []), [ok, q, getLang()]); const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ok && me?.c) box.current?.querySelector('.on')?.scrollIntoView({ block: 'center' }); }, [ok]); // eslint-disable-line react-hooks/exhaustive-deps
  const wait = me ? me.nextAt - (Date.now() + me.skew) : 0; const locked = !!me?.c && wait > 0; const left = wait > 86_400_000 ? k('days', { n: Math.ceil(wait / 86_400_000) }) : k('hours', { n: Math.max(1, Math.ceil(wait / 3_600_000)) });
  const save = async () => { if (busy || !sel || sel === me?.c) return; if (!(await askConfirm(k('ask', { c: CY.countryName(sel), n: me?.days ?? 7 })))) return; setBusy(true); const r = await CY.saveCountry(sel); setBusy(false); if (r.ok) { notify(k('saved')); onClose(); } else notify(k(r.err === 'cooldown' ? 'e.cooldown' : r.err === 'network' ? 'e.network' : 'e.invalid')); };
  return <Modal onClose={onClose}><div className="cty" data-testid="country-picker"><h3>{k('title')}</h3>
    <input className="inp" type="search" value={q} maxLength={40} onChange={(e) => setQ(e.target.value)} placeholder={k('search')} aria-label={k('search')} />
    {locked && <p className="cty-w" role="status">{k('wait', { t: left })}</p>}
    <div className="cty-l" role="listbox" aria-label={k('title')} ref={box}>{list.map((x) => <button key={x.c} role="option" aria-selected={sel === x.c} className={sel === x.c ? 'on' : ''} disabled={locked} onClick={() => setSel(x.c)}><FlagImg c={x.c} w={28} /><span>{x.name}</span>{sel === x.c && <b aria-hidden>✓</b>}</button>)}{ok && !list.length && <p className="mut sm">{k('none')}</p>}</div>
    <p className="mut sm">{k('note')}</p><div className="grid2"><button className="btn sec" onClick={onClose}>{k('cancel')}</button><button className="btn" disabled={busy || locked || !sel || sel === me?.c} onClick={() => void save()}>{busy ? '…' : k('save')}</button></div></div></Modal>;
}
/** Profil Özelleştirme satırı. */
export function CountryRow() { const ok = useNames(); const me = CY.useCountry((s) => s.me); const [open, setOpen] = useState(false); useEffect(() => { void CY.loadMine(); }, []); const notify = useStore((x) => x.notify);
  return <><button className="pf-row cty-r" data-testid="country-row" onClick={() => (me ? setOpen(true) : void CY.loadMine().then(() => (CY.useCountry.getState().me ? setOpen(true) : notify(k('e.network')))))}><span className="pf-ic"><FlagImg c={me?.c} w={26} /></span><span className="sp"><b>{k('row')}</b><small className="mut" style={{ display: 'block' }}>{me?.c && ok ? CY.countryName(me.c) : k('unset')} · <em>{k('free')}</em></small></span><span className="btn sm sec cty-b" aria-hidden>{k('change')}</span></button>{open && <CountryPicker onClose={() => setOpen(false)} />}</>; }
