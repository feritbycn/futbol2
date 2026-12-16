import React from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import type { Save } from '../game/state';
import { systemCards, startSystem, fxOf, qualityOf, capacityOf, modelOf, buildPhase } from '../game/stadium';
import { active } from '../game/jobs';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAMES: Record<string, [string, string, string]> = {
  capacity: ['Kapasite', 'Capacity', 'Kapasite +%1,2 / seviye (fiziksel tavana kadar)'], seat: ['Koltuk konforu', 'Seat comfort', 'Bilet talebi'], camera: ['Kamera sistemi', 'Camera system', 'Yayın geliri'], broadcast: ['Yayın', 'Broadcast', 'Yayın geliri (720p/1080p/4K)'],
  var: ['VAR', 'VAR', 'Prestij ve yayın geliri; maç adaleti değişmez'], pitch: ['Zemin', 'Pitch', 'Bakım aşınmasını azaltır'], lighting: ['Işık', 'Lighting', 'Bakım aşınması, yayın kalitesi'], security: ['Güvenlik', 'Security', 'Olay/ceza riskini düşürür'],
  vip: ['VIP', 'VIP', 'VIP bilet payı'], screen: ['Dev ekran', 'Big screen', 'Bilet talebi'], roof: ['Çatı', 'Roof', 'Bilet talebi'], sound: ['Ses sistemi', 'Sound', 'Bilet talebi'], heating: ['Isıtma', 'Heating', 'Bilet talebi'], drainage: ['Drenaj', 'Drainage', 'Bakım aşınmasını azaltır'],
  turnstile: ['Turnike', 'Turnstiles', 'Giriş kapasitesi ve güvenlik'], internet: ['İnternet', 'Internet', 'Yayın geliri'], press: ['Basın alanı', 'Press area', 'Yayın geliri'], locker: ['Soyunma odası', 'Locker rooms', 'Tesis kalitesi'], access: ['Erişilebilirlik', 'Accessibility', 'Talep ve güvenlik'],
  health: ['Sağlık', 'Medical', 'Güvenlik'], parking: ['Otopark', 'Parking', 'Bilet talebi'], emergency: ['Acil altyapı', 'Emergency infra', 'Olay/ceza riskini düşürür'],
};
const fmt = (n: number) => n.toLocaleString('tr-TR');
export function StadiumSystems() {
  const s = useStore((x) => x.save as Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const fx = fxOf(s), q = qualityOf(s), stars = S.qualityStars(q), cards = systemCards(s), job = active(s, 'stadsys')[0];
  const start = (id: string) => { const r = mut((x: Save) => startSystem(x, id)); notify(r?.ok ? L('Geliştirme başladı', 'Upgrade started') : r?.err === 'transfer.noMoney' ? L('Yetersiz bakiye', 'Insufficient funds') : r?.err === 'job_exists' ? L('Zaten bir geliştirme sürüyor', 'An upgrade is already running') : L('Yapılamadı', 'Failed')); };
  const label = (id: string, lv: number) => id === 'camera' ? `${S.CAMERAS[lv]} ${L('kamera', 'cameras')}` : id === 'broadcast' ? S.RESOLUTIONS[lv] : id === 'var' ? (lv ? 'VAR' : L('yok', 'none')) : `${L('Seviye', 'Level')} ${lv}`;
  return <Page title={L('Teknik sistemler', 'Technical systems')} back>
    <div className="card"><div className="row2"><b>{modelOf(s)} • {capacityOf(s).toLocaleString('tr-TR')}</b><span className="sp" /><span className="tag">{'★'.repeat(stars)}{'☆'.repeat(5 - stars)} {q}</span></div>
      <div className="sm mut">{L('Talep', 'Demand')} ×{fx.demandMul.toFixed(3)} • VIP ×{fx.vipMul.toFixed(2)} • {L('Yayın', 'Broadcast')} ×{fx.broadcastMul.toFixed(2)} • {L('Aşınma', 'Wear')} ×{fx.decayMul.toFixed(2)} • {L('Güvenlik', 'Safety')} {Math.round(fx.safety * 100)}% • {fx.cameras} {L('kamera', 'cams')} {fx.resolution}</div>
      {job && (() => { const b = buildPhase(job); const PH: Record<string, [string, string]> = { plan: ['Plan', 'Plan'], crane: ['Vinç / tribün inşaatı', 'Crane / stand construction'], finish: ['Bitiriş', 'Finishing'], done: ['Tamamlandı', 'Done'] }; return <div className="sm" style={{ color: 'var(--gold)' }}>{L('Sürüyor', 'In progress')}: {job.label} — {L(...PH[b.phase])} %{b.pct} — {Math.ceil(job.left / 24)} {L('gün kaldı', 'days left')}<div style={{ height: 6, background: 'var(--card2,#222)', borderRadius: 3, marginTop: 4 }}><div style={{ width: `${b.pct}%`, height: 6, borderRadius: 3, background: 'var(--gold)' }} /></div></div>; })()}</div>
    {cards.map((c) => { const n = NAMES[c.def.id]; return <div className="card" key={c.def.id}><div className="row2"><b>{L(n[0], n[1])}</b><span className="sp" /><span className="tag">{label(c.def.id, c.level)}</span></div>
      <div className="sm mut">{n[2]}</div>
      {c.next === null ? <div className="sm">{L('En yüksek seviye', 'Max level')}</div> : <div className="row2" style={{ gap: 8 }}><span className="sm">{label(c.def.id, c.level)} → {label(c.def.id, c.next)} • {fmt(c.cost)} Altın • {Math.ceil(c.hours / 24)} {L('gün', 'days')}</span><span className="sp" />
        <button className="btn sm" style={{ minHeight: 44 }} disabled={c.busy || !!job || s.money < c.cost} onClick={() => start(c.def.id)}>{L('Geliştir', 'Upgrade')}</button></div>}</div>; })}
    <p className="sm mut">{L(`Kurulu sistemlerin tur başına bakım gideri: ${fmt(S.sysUpkeep(modelOf(s), (s as any).stad?.sys || {}))} Altın. Süre hızlandırmak için Geliştirmeler ekranındaki reklam/ürün hızlandırıcıları kullanılır.`, 'Installed systems have per-round upkeep. Speed-ups are on the Jobs screen.')}</p>
  </Page>;
}
