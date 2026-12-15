// V4.0.3 (20): ortak onaylı uyarı penceresi. Dış tıklama / geri / Escape / zaman aşımı / ekran değişimi pencereyi KAPATMAZ; yalnız "Tamam".
import React, { useEffect, useRef } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess } from '../game/online';
import * as Cal from '../game/calendar';
import * as S from '@fi/shared';
import { useAlerts, nextAlert, ack, snooze, wake, expire, setOwner, syncServer, careerAlerts, raise } from '../game/alerts';
import { Icon } from './common';

const TONE: Record<string, string> = { gold: '#e6c35c', red: '#e0584f', green: '#4cc38a', blue: '#5aa9ff' };
export function AlertHost() {
  const pending = useAlerts((s) => s.pending); const screen = useStore((s) => s.screen); const go = useStore((s) => s.go); const save = useStore((s) => s.save); const tr = getLang() === 'tr';
  const live = screen === 'live'; const cur = nextAlert({ live }); const btn = useRef<HTMLButtonElement>(null); const prevWin = useRef<{ periodId: string; open: boolean } | undefined>(undefined);
  // hesap bağı + sunucu eşitleme (açılış, görünür olunca, 60 sn)
  useEffect(() => { const tick = () => { setOwner(String(getSess()?.id ?? 'local')); expire(); }; tick(); const t = setInterval(tick, 5000); return () => clearInterval(t); }, []);
  useEffect(() => { const run = () => { if (getSess() && document.visibilityState === 'visible') void syncServer(api as any, tr ? 'tr' : 'en'); }; run(); const t = setInterval(run, 60_000); document.addEventListener('visibilitychange', run); window.addEventListener('online', run); return () => { clearInterval(t); document.removeEventListener('visibilitychange', run); window.removeEventListener('online', run); }; }, [tr]);
  useEffect(() => { wake(); }, []); // uygulama yeniden açılınca beklemede kalanlar tekrar görünür
  // kariyer pazarı eşikleri: yalnız oyun içi takvim
  useEffect(() => { if (!save) return; try { const day = Cal.calOf(save).day; const w = S.careerStatus(save.season, day); const ev = careerAlerts({ periodId: w.periodId, kind: w.kind, open: w.open, daysLeft: w.daysLeft, label: w.label }, prevWin.current); prevWin.current = { periodId: w.periodId, open: w.open }; for (const e of ev) raise({ key: e.key, sev: e.sev, cat: 'transfer', title: tr ? 'Transfer dönemi uyarısı' : 'Transfer window alert', msg: tr ? e.msg[0] : e.msg[1], go: 'transfer', tone: 'gold', ttlMs: 7 * 24 * 3600_000 }); } catch { /* */ } }, [save?.season, save && (Cal.calOf(save) as any).day, tr]);
  useEffect(() => { if (cur) btn.current?.focus(); }, [cur?.id]);
  if (!cur) return null;
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } if (e.key === 'Tab') { e.preventDefault(); const bs = Array.from((e.currentTarget as HTMLElement).querySelectorAll('button')) as HTMLButtonElement[]; const i = bs.indexOf(document.activeElement as HTMLButtonElement); bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length]?.focus(); } };
  const accent = TONE[cur.tone] || TONE.gold; const rest = pending.length - 1;
  return <div className="alm-back" role="presentation" onKeyDown={onKey}><div className="alm" role="alertdialog" aria-modal="true" aria-labelledby="alm-t" aria-describedby="alm-m" style={{ ['--ac' as any]: accent }}>
    <div className="alm-h"><span className="alm-ic"><Icon name={cur.sev === 'security' || cur.sev === 'blocking' ? 'lock' : 'swap'} size={20} /></span><b id="alm-t">{cur.title}</b></div>
    <div className="alm-b" id="alm-m">{cur.msg}{cur.count > 1 ? <span className="mut"> ×{cur.count}</span> : null}</div>
    {rest > 0 && <div className="alm-n">{tr ? `${rest} uyarı daha bekliyor` : `${rest} more waiting`}</div>}
    <div className="alm-f">{cur.go && <button className="btn sec" onClick={() => { snooze(cur.id); go(cur.go!.split('/')[0] as any); }}>{tr ? 'Detayları Gör' : 'View details'}</button>}<button ref={btn} className="btn" onClick={() => ack(cur.id)}>{tr ? 'Tamam' : 'OK'}</button></div>
  </div></div>;
}
