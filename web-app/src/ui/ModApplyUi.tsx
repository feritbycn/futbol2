// V4.3.21 — Moderatör başvurusu (Ayarlar), Haberler duyurusu ve moderatör görev ekranı. Koşullar/ödül sunucudan gelir; istemci yalnız gösterir.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import { asset } from './card';

export const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const MOD_LOGO = asset('branding/mod-logo-512.png');
export const STATE_COL: Record<string, string> = { pending: '#e6c35c', reviewing: '#5aa9ff', info: '#ff9f43', accepted: '#4cc38a', rejected: '#e0584f', cancelled: '#9aa7bd' };
export const fd = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined, { dateStyle: 'short', timeStyle: 'short' });
export const Tick = ({ ok }: { ok: boolean }) => <svg width="18" height="18" viewBox="0 0 20 20" aria-label={ok ? 'tamam' : 'eksik'} style={{ flex: 'none' }}><circle cx="10" cy="10" r="9" fill={ok ? 'rgba(76,195,138,.16)' : 'rgba(224,88,79,.14)'} stroke={ok ? '#4cc38a' : '#e0584f'} strokeWidth="1.5" />{ok ? <path d="M5.5 10.5l3 3 6-6.5" fill="none" stroke="#4cc38a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M6.5 6.5l7 7M13.5 6.5l-7 7" stroke="#e0584f" strokeWidth="2" strokeLinecap="round" />}</svg>;
export const infoText = (max: number) => max > 0 ? L(`Moderatör olarak oyun topluluğuna katkı sağlayabilir ve haftalık performansına göre ${max.toLocaleString('tr-TR')} Altına kadar ödül kazanabilirsin.`, `As a moderator you can support the community and earn up to ${max.toLocaleString('en-US')} Gold based on weekly performance.`) : L('Moderatör olarak oyun topluluğuna katkı sağlayabilirsin.', 'As a moderator you can contribute to the community.');

/** Haberler: alım açıkken görünen modern duyuru kartı; alım kapanınca sunucu yanıtı open=false olur ve kart kalkar. */
export function ModAnnounce() {
  const go = useStore((s) => s.go); const [m, setM] = useState<any>(null);
  useEffect(() => { let live = true; const run = async () => { if (!getSess() || document.hidden) return; const r = await api<any>('GET', '/api/modapp/me'); if (live && r.ok) setM(r.data); }; void run(); const t = setInterval(() => void run(), 120_000); return () => { live = false; clearInterval(t); }; }, []);
  if (!m || !m.pub?.open || m.isMod) return null; const cur = m.current;
  return <div className="mda" role="region" aria-label={L('Moderatör alımı', 'Moderator recruitment')}>
    <img className="mda-logo" src={MOD_LOGO} alt="" width={76} height={76} />
    <div className="mda-b"><b className="mda-t">{L('Moderatör Alımı Başladı!', 'Moderator recruitment is open!')}</b>
      <p className="mda-p">{infoText(m.pub.maxReward)}</p>
      <div className="mda-f">{cur ? <span className="mda-st" style={{ color: STATE_COL[cur.state] }}>{L('Başvurun', 'Your application')}: {cur.stateTr}</span> : null}<button className="btn sm" style={{ minHeight: 40 }} onClick={() => go('modApply')}>{cur ? L('Başvurumu Gör', 'View application') : L('Başvur', 'Apply')}</button></div></div>
  </div>;
}

