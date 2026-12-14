import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { widgetPin, widgetStatus, widgetSupported } from '../game/widget';
/** Ayarlar: "Ana Ekran Widget'ı Ekle". Yalnız gerçek Android uygulamasında görünür (web'de widget varmış gibi davranılmaz). Zorla ekleme yok: launcher kendi onayını sorar. */
export function WidgetCard() {
  const tr = getLang() !== 'en'; const T = (a: string, b: string) => (tr ? a : b);
  const [ok, setOk] = useState(false); const [st, setSt] = useState<Awaited<ReturnType<typeof widgetStatus>>>(null); const [msg, setMsg] = useState('');
  useEffect(() => { void widgetSupported().then((v) => { setOk(v); if (v) void widgetStatus().then(setSt); }); }, []);
  if (!ok) return null;
  const add = async (k: '2x2' | '4x2' | '4x3') => { const r = await widgetPin(k); setMsg(r.ok ? T('Launcher onay penceresini gösterdi; onaylarsan widget eklenir.', 'Confirm in the launcher to add it.') : T('Bu launcher doğrudan eklemeyi desteklemiyor. Ana ekrana uzun bas → Widget\'lar → Futbol İmparatorluğu yolunu kullan.', 'Not supported here: long-press home screen → Widgets → this game.')); void widgetStatus().then(setSt); };
  return <div className="card" style={{ marginTop: 8 }}><div className="set-h">{T('Ana Ekran Widget\'ı', 'Home Screen Widget')}</div>
    <p className="sm mut">{T('Sonraki maçını, gerçek kalan süreyi ve hazırlık durumunu ana ekranda gör. Dokununca ilgili ekran açılır; widget maç başlatmaz ve ödül vermez.', 'See your next match and the real countdown on the home screen. Tapping opens the right screen; the widget never starts a match or grants rewards.')}</p>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{(['2x2', '4x2', '4x3'] as const).map((k) => <button key={k} className="btn sm sec" onClick={() => void add(k)}>{k === '2x2' ? T('Küçük 2x2', 'Small 2x2') : k === '4x2' ? T('Yatay 4x2 (önerilen)', 'Wide 4x2 (recommended)') : T('Büyük 4x3', 'Large 4x3')}{st?.counts?.[k] ? ` · ${st.counts[k]}` : ''}</button>)}</div>
    {msg && <p className="sm" style={{ color: '#f0c75a' }}>{msg}</p>}
    {st?.updatedAt ? <p className="sm mut">{T('Son güncelleme', 'Last update')}: {new Date(st.updatedAt).toLocaleTimeString(tr ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</p> : null}</div>;
}
