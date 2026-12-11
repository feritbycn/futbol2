import React, { useState } from 'react';
import { Modal } from './common';
import { getLang } from '../i18n';
/** Yerel <select> yerine koyu, modern seçici: kapalıyken kapsül, dokununca ortalı koyu liste (beyaz sistem listesi YOK). <option> çocuklarını okur; onChange olay benzeri nesne verir. */
type Opt = { value: string; label: string; disabled?: boolean };
const textOf = (n: React.ReactNode): string => React.Children.toArray(n).map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : React.isValidElement(c) ? textOf((c.props as any).children) : '')).join('');
function collect(children: React.ReactNode, out: Opt[] = []): Opt[] {
  React.Children.forEach(children, (c) => {
    if (!React.isValidElement(c)) return; const p: any = c.props;
    if (c.type === React.Fragment) collect(p.children, out);
    else if (c.type === 'optgroup') collect(p.children, out);
    else if (c.type === 'option') out.push({ value: p.value !== undefined ? String(p.value) : textOf(p.children), label: textOf(p.children), disabled: !!p.disabled });
  });
  return out;
}
export function Select({ value, onChange, children, style, className, disabled, id, 'aria-label': al }: { value?: string | number | null; onChange?: (e: { target: { value: string }; currentTarget: { value: string } }) => void; children?: React.ReactNode; style?: React.CSSProperties; className?: string; disabled?: boolean; id?: string; 'aria-label'?: string }) {
  const [open, setOpen] = useState(false);
  const opts = collect(children); const cur = opts.find((o) => o.value === String(value ?? ''));
  const pick = (v: string) => { setOpen(false); onChange?.({ target: { value: v }, currentTarget: { value: v } }); };
  return <>
    <button type="button" id={id} className={`sel-b${className ? ' ' + className : ''}`} style={style} disabled={disabled} aria-label={al} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(true)}><span>{cur?.label ?? ''}</span><i aria-hidden>▾</i></button>
    {open && <Modal onClose={() => setOpen(false)}><div className="sel-l" role="listbox">{opts.length > 12 && <div className="sel-n sm mut">{opts.length} {getLang() === 'tr' ? 'seçenek' : 'options'}</div>}{opts.map((o) => <button key={o.value} type="button" role="option" aria-selected={o.value === String(value ?? '')} disabled={o.disabled} className={o.value === String(value ?? '') ? 'on' : ''} onClick={() => pick(o.value)}><span>{o.label}</span>{o.value === String(value ?? '') && <b aria-hidden>✓</b>}</button>)}</div></Modal>}
  </>;
}
