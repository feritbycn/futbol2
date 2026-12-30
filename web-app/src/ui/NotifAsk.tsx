// V4.3.252: ilk maçtan sonra ana sayfada bir kez "bildirim ister misin?" penceresi. Kurallar game/localNotif.ts shouldAsk'ta; sırası diğer tüm pencerelerden sonradır.
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import type * as G from '../game/state';
import * as LNf from '../game/localNotif';
import { useTurn } from '../game/present';
import { Icon } from './common';

export function NotifAsk() {
  const L = (a: string, b: string) => (getLang() === 'en' ? b : a); const notify = useStore((x) => x.notify); const home = useStore((x) => x.screen === 'home'), played = useStore((x) => ((x.save as G.Save | null)?.stats?.played || 0) >= 1);
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false); const lock = useRef(false);
  useEffect(() => { if (!home || !played) return; let live = true; void LNf.permission(false).then((p) => { if (live && LNf.shouldAsk(useStore.getState().save as G.Save | null, p)) setOn(true); }); return () => { live = false; }; }, [home, played]);
  const turn = useTurn('notifAsk', on && home); if (!turn) return null;
  const later = () => { if (lock.current) return; LNf.markAsked(); setOn(false); };
  const yes = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); LNf.markAsked(true); let r = 'unavailable'; try { r = await LNf.enableNow(useStore.getState().save as G.Save); } catch { /* aşağıda bildirilir */ }
    lock.current = false; setBusy(false); setOn(false); notify(r === 'granted' ? L('Bildirimler açıldı. Maç saatin gelince haber vereceğiz.', 'Notifications are on. We will tell you when it is match time.') : L('Bildirimler kapalı kaldı. İstersen Ayarlar > Bildirimler bölümünden açabilirsin.', 'Notifications stay off. You can turn them on in Settings > Notifications.'));
  };
  const rows: [string, string][] = [['ball', L('Maç saatin geldiğinde', 'When it is match time')], ['dumbbell', L('Antrenman ve kamp bittiğinde', 'When training or a camp ends')], ['search', L('Gözlemci raporun hazır olduğunda', 'When your scout report is ready')]];
  return <div className="so-ov" role="presentation"><div className="so-box nask" role="dialog" aria-modal="true" aria-labelledby="nask-t">
    <div className="so-hd"><span className="so-ic"><Icon name="bell" size={30} /></span><h3 id="nask-t">{L('Maçını kaçırma!', 'Never miss a match!')}</h3></div>
    <p className="so-p">{L('Oyun kapalıyken de sana haber verelim mi?', 'Shall we let you know while the game is closed?')}</p>
    <ul className="nask-l">{rows.map(([i, t]) => <li key={i}><Icon name={i as any} size={18} /><span>{t}</span></li>)}</ul>
    <p className="nask-s">{L('23.00–08.00 arasında bildirim gönderilmez. Dilediğin zaman Ayarlar > Bildirimler\'den kapatabilirsin.', 'No notifications between 23:00 and 08:00. You can turn them off any time in Settings > Notifications.')}</p>
    <div className="so-bt"><button type="button" className="so-no" disabled={busy} onClick={later}>{L('Şimdi Değil', 'Not Now')}</button><button type="button" className="so-go" disabled={busy} onClick={() => void yes()}>{busy ? L('Bekle…', 'Wait…') : L('Evet, Haber Ver', 'Yes, Notify Me')}</button></div>
  </div></div>;
}
