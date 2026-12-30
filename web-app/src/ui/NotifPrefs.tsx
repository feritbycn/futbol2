// V4.3.216: Bildirim Tercihleri penceresi. Değişiklikler taslakta tutulur; Kaydet ile kayda + hesaba yazılır ve sunucu gönderimi, cihaz hatırlatmaları ve oyun içi liste/uyarılar bunu uygular.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as NL from '../game/notifLog';
import * as P from '../game/push';
import * as LNf from '../game/localNotif';
import { Icon } from './common';

const IN: Record<NL.NCat, [string, string, string]> = { match: ['ball', 'Maç', 'Match'], transfer: ['swap', 'Transfer', 'Transfer'], team: ['team', 'Takım', 'Team'], training: ['dumbbell', 'Antrenman', 'Training'], finance: ['coin', 'Finans', 'Finance'], clan: ['shield', 'Klan', 'Clan'], system: ['gear', 'Sistem', 'System'] };
const PH: Record<P.PushCat, [string, string, string]> = { match: ['ball', 'Maç', 'Match'], tournament: ['trophy', 'Turnuva / Kura / Ödül', 'Tournament / Draw / Prize'], transfer: ['swap', 'Transfer', 'Transfer'], health: ['injury', 'Sakatlık / Ceza', 'Injury / Suspension'], develop: ['trend', 'Geliştirme', 'Development'], sponsor: ['handshake', 'Sponsor', 'Sponsor'], message: ['chat', 'Mesaj', 'Messages'], clan: ['shield', 'Klan', 'Clan'], system: ['gear', 'Sistem', 'System'] };
export interface PhoneEnv { signedIn: boolean; perm: string; fcm?: string; devices?: number; state: P.PushState }
/** Telefon bildiriminin GERÇEK durumu (iyimser metin yok). */
export function phoneStatus(e: PhoneEnv, tr = true): { tone: 'ok' | 'warn' | 'info'; text: string; ask: boolean } {
  const T = (a: string, b: string) => (tr ? a : b);
  if (e.perm === '…') return { tone: 'info', text: T('Telefon bildirimi durumu kontrol ediliyor…', 'Checking phone notifications…'), ask: false };
  if (e.perm === 'unavailable') return { tone: 'info', text: T('Tarayıcıda telefon bildirimi gönderilmez. Seçimlerin, hesabını Android uygulamasında açtığında uygulanır.', 'Phone notifications are not sent in a browser. Your choices apply when you use the Android app.'), ask: false };
  if (e.perm !== 'granted') return { tone: 'warn', text: e.perm === 'denied' ? T('Telefonunda bildirim izni kapalı; hiçbir telefon bildirimi gösterilmez. İzin penceresi açılmazsa telefon ayarlarından aç.', 'Notification permission is off on this phone. If no prompt appears, enable it in phone settings.') : T('Telefon bildirimi için izin vermen gerekiyor.', 'Permission is needed for phone notifications.'), ask: true };
  if (!e.signedIn) return { tone: 'info', text: T('Misafirsin: maç saati ve antrenman gibi cihaz hatırlatmaları çalışır. Klan ve mesaj bildirimleri için hesap gerekir.', 'Guest: device reminders work. Clan and message notifications need an account.'), ask: false };
  if (e.fcm === 'configured' && e.state === 'registered') return { tone: 'ok', text: T('Bu telefon kayıtlı; uygulama kapalıyken de bildirim gelir.', 'This phone is registered; notifications arrive while the app is closed.'), ask: false };
  const local = T('Maç saati ve antrenman gibi cihaz hatırlatmaları uygulama kapalıyken de çalışır. ', 'Device reminders such as match time work while the app is closed. ');
  if (!e.fcm) return { tone: 'warn', text: local + T('Sunucuya ulaşılamadığı için anlık bildirim durumu okunamadı.', 'The server could not be reached to read push status.'), ask: false };
  return { tone: 'warn', text: local + (e.fcm !== 'configured' ? T('Sunucudan anlık bildirim (klan, mesaj, transfer) henüz kurulmadı; bunlar şimdilik Bildirim Merkezi’ne düşer.', 'Server push (clan, messages, transfers) is not set up yet; these go to the Notification Center for now.') : T('Bu telefon anlık bildirime henüz kayıtlı değil; klan, mesaj ve transfer bildirimleri Bildirim Merkezi’ne düşer.', 'This phone is not registered for push yet; clan, message and transfer notifications go to the Notification Center.')), ask: false };
}
function Sw({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) { return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`npf-sw${on ? ' on' : ''}`} onClick={() => onChange(!on)}><i /></button>; }

export function NotifPrefs({ onClose }: { onClose: () => void }) {
  const tr = getLang() !== 'en'; const T = (a: string, b: string) => (tr ? a : b); const notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate);
  const read = () => { const s = useStore.getState().save as any; return { inapp: P.inappOf(s), phone: Object.fromEntries(P.PUSH_CATS.map((c) => [c, P.phoneOn(s, c)])) as Record<P.PushCat, boolean> }; };
  const [d, setD] = useState(read); const touched = React.useRef(false); const [busy, setBusy] = useState(false); const [env, setEnv] = useState<PhoneEnv>({ signedIn: false, perm: '…', state: P.pushState() });
  const check = async () => { const [perm, st, sess] = await Promise.all([LNf.permission(false), P.pushStatus().catch(() => null), import('../game/online').then((o) => !!o.getSess())]); setEnv({ signedIn: sess, perm, fcm: st?.fcm, devices: st?.devices, state: P.pushState() }); };
  useEffect(() => { void check(); void P.syncPrefs().then(() => { if (!touched.current) setD(read()); }); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const edit = (f: (n: typeof d) => typeof d) => { touched.current = true; setD(f); };
  const setIn = (v: boolean, c?: string) => edit((n) => ({ ...n, inapp: Object.fromEntries(Object.entries(n.inapp).map(([k, o]) => [k, !c || k === c ? v : o])) }));
  const setPh = (v: boolean, c?: string) => edit((n) => ({ ...n, phone: Object.fromEntries(Object.entries(n.phone).map(([k, o]) => [k, !c || k === c ? v : o])) as any }));
  const ask = async () => { const sv = useStore.getState().save; if (sv) { await LNf.enableNow(sv); LNf.markAsked(true); } await check(); };
  const save = async () => {
    if (busy) return; setBusy(true); const was = read().phone; const opened = P.PUSH_CATS.filter((c) => d.phone[c] && !was[c]); if (opened.length) mut((x: any) => { for (const c of opened) LNf.enableFor(x, c); });
    const r = await P.storePrefs(d); setBusy(false);
    notify(r === 'account' ? T('Bildirim tercihlerin hesabına kaydedildi.', 'Preferences saved to your account.') : r === 'local' ? T('Tercihlerin bu cihaza kaydedildi. Hesaba bağlamak için giriş yap.', 'Saved on this device. Sign in to keep them on your account.') : T('Bu cihaza kaydedildi; sunucuya ulaşılınca hesabına yazılacak.', 'Saved on this device; it will be written to your account once the server is reachable.')); onClose();
  };
  const st = phoneStatus(env, tr);
  const Col = ({ title, rows, all, one, children }: { title: string; rows: [string, [string, string, string], boolean][]; all: (v: boolean) => void; one: (v: boolean, c: string) => void; children?: React.ReactNode }) => <section className="npf-col" aria-label={title}>
    <div className="npf-ch"><b>{title}</b><div className="npf-all"><button type="button" disabled={rows.every((r) => r[2])} onClick={() => all(true)}>{T('Tümünü Aç', 'All on')}</button><button type="button" disabled={rows.every((r) => !r[2])} onClick={() => all(false)}>{T('Tümünü Kapat', 'All off')}</button></div></div>
    {children}{rows.map(([k, m, on]) => <div key={k} className={`npf-r${on ? ' on' : ''}`} onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) one(!on, k); }}><span className="npf-ic"><Icon name={m[0]} size={16} /></span><span className="npf-n">{tr ? m[1] : m[2]}</span><Sw on={on} label={tr ? m[1] : m[2]} onChange={(v) => one(v, k)} /></div>)}
  </section>;
  return createPortal(<div className="npf-wrap" onClick={onClose}><div className="npf" role="dialog" aria-modal="true" aria-labelledby="npf-t" onClick={(e) => e.stopPropagation()}>
    <header className="npf-h"><Icon name="gear" size={18} /><b id="npf-t">{T('Bildirim Tercihleri', 'Notification Preferences')}</b><button className="npf-x" aria-label={T('Kapat', 'Close')} onClick={onClose}><Icon name="close" size={16} /></button></header>
    <div className="npf-b">
      {Col({ title: T('Oyun içi bildirimler', 'In-game notifications'), rows: NL.NCATS.map((c) => [c, IN[c], d.inapp[c]]), all: setIn, one: setIn })}
      {Col({ title: T('Telefon bildirimleri', 'Phone notifications'), rows: P.PUSH_CATS.map((c) => [c, PH[c], d.phone[c]]), all: setPh, one: setPh,
        children: <div className={`npf-st ${st.tone}`} role="status"><Icon name={st.tone === 'ok' ? 'check' : st.tone === 'warn' ? 'warn' : 'bell'} size={14} /><span>{st.text}</span>{st.ask && <button type="button" className="btn sm" onClick={() => void ask()}>{T('İzin Ver', 'Allow')}</button>}</div> })}
    </div>
    <footer className="npf-f"><button className="btn sec" onClick={onClose}>{T('Vazgeç', 'Cancel')}</button><button className="btn" disabled={busy} onClick={() => void save()}>{busy ? T('Kaydediliyor…', 'Saving…') : T('Kaydet', 'Save')}</button></footer>
  </div></div>, document.body);
}
