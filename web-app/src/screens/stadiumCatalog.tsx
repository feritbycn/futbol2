import React, { useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import type { Save } from '../game/state';
import { Modal } from '../ui/common';
import { modelOf, previewBuy, buyModel, ensureStad } from '../game/stadium';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)} M` : n >= 1000 ? `${Math.round(n / 1000)} B` : String(n)) + ' TL';
const ERR: Record<string, [string, string]> = { 'transfer.noMoney': ['Yetersiz bakiye', 'Insufficient funds'], already_owned: ['Bu modele zaten sahipsin', 'You already own this model'], match_active: ['Maç sürerken değiştirilemez', 'Not during a match'], job_exists: ['Süren stadyum işi bitmeden takas yapılamaz', 'Finish running stadium jobs first'], unknown_model: ['Bilinmeyen model', 'Unknown model'] };

/** Her model için ÖZGÜN, kapasiteye göre üretilen SVG: tribün halkası sayısı, çatı, ışık direkleri ve yıldız modele göre değişir (paket varlıkları kopyalanmadı). */
export function StadiumArt({ idx, w = 160 }: { idx: number; w?: number }) {
  const rings = 1 + Math.floor(idx / 3), rx = 52 + idx * 3, hue = 130 + idx * 14, lights = idx >= 3 ? 4 : idx >= 1 ? 2 : 0, roof = idx >= 5;
  return <svg viewBox="0 0 160 100" width={w} role="img" aria-label={`model ${idx + 1}`} style={{ borderRadius: 10, background: 'linear-gradient(#0b1626,#14304d)' }}>
    <ellipse cx="80" cy="74" rx={rx + 10} ry="22" fill={`hsl(${hue} 30% 22%)`} />
    {Array.from({ length: rings }, (_, i) => <ellipse key={i} cx="80" cy={70 - i * 7} rx={rx - i * 4} ry={20 - i * 2} fill="none" stroke={`hsl(${hue} 45% ${42 + i * 8}%)`} strokeWidth={5} />)}
    <ellipse cx="80" cy="72" rx={rx - 14} ry="11" fill={`hsl(${hue} 55% 32%)`} /><ellipse cx="80" cy="72" rx={rx - 14} ry="11" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" /><line x1="80" y1="61" x2="80" y2="83" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" />
    {roof && <path d={`M${80 - rx - 4} ${58 - rings * 3} Q80 ${28 - idx} ${80 + rx + 4} ${58 - rings * 3}`} fill="none" stroke="#9fb6d3" strokeWidth="3" strokeLinecap="round" />}
    {Array.from({ length: lights }, (_, i) => { const x = 80 + (i % 2 ? 1 : -1) * (rx + 6 + (i > 1 ? 8 : 0)); return <g key={i}><line x1={x} y1="72" x2={x} y2="30" stroke="#cbd5e1" strokeWidth="1.4" /><circle cx={x} cy="29" r="3" fill="#ffe08a" /></g>; })}
    {Array.from({ length: Math.min(5, S.STADIUM_MODELS[idx].stars) }, (_, i) => <text key={i} x={6 + i * 9} y="12" fontSize="9" fill="#f5c542">★</text>)}
  </svg>;
}

export function StadiumCatalog() {
  const s = useStore((x) => x.save as Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const cur = modelOf(s); const [pick, setPick] = useState<string | null>(null); const lvl = s.stadiumStage;
  const pv = pick ? previewBuy(s, pick) : null;
  const buy = () => { if (!pick) return; const r = mut((x: any) => buyModel(x, pick)); setPick(null); notify(r?.ok ? L('Stadyum modeli değişti', 'Stadium model changed') : L(...(ERR[r?.err] || ['İşlem başarısız', 'Failed']))); };
  return <Page title={L('Stadyum kataloğu', 'Stadium catalogue')} back>
    <div className="card sm mut">{L(`Genel seviye ${lvl.toLocaleString('tr-TR')} (sınırsız). Model, kalite yıldızı ve genel seviye ayrıdır; üst model aynı seviyede daha verimlidir. Takasta eski yatırımının %70'i sayılır.`, `General level ${lvl} (unbounded). Model, quality stars and level are separate; higher models are more efficient. Trade-in counts 70% of your investment.`)}</div>
    {S.STADIUM_MODELS.map((m, i) => { const mine = m.id === cur; const cap = S.capacityOfModel(m.id, lvl); const eff = S.efficiencyAt(m, lvl);
      return <div className="card" key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center', borderColor: mine ? 'var(--gold)' : undefined }}>
        <StadiumArt idx={i} w={110} />
        <div className="sp"><b>{m.name} {L('Stadyumu', 'Stadium')}</b><div className="sm mut">{m.capacity.toLocaleString('tr-TR')} {L('kapasite', 'capacity')} • {'★'.repeat(m.stars)}{'☆'.repeat(5 - m.stars)}</div>
          <div className="sm mut">{L('Seviyende', 'At your level')}: {cap.toLocaleString('tr-TR')} • {L('verim', 'eff.')} ×{eff}</div><div className="sm"><b className="gold">{m.price === 0 ? L('Ücretsiz', 'Free') : fmt(m.price)}</b></div></div>
        {mine ? <span className="tag">{L('Mevcut', 'Current')}</span> : <button className="btn sm" style={{ minHeight: 44 }} onClick={() => setPick(m.id)}>{L('İncele', 'Review')}</button>}</div>; })}
    {pv && <Modal onClose={() => setPick(null)}>
      <h3>{pv.model.name} {L('Stadyumu', 'Stadium')}</h3>
      <div className="sm">{L('Fiyat', 'Price')}: <b>{pv.price.toLocaleString('tr-TR')} TL</b></div><div className="sm">{L('Takas değeri (%70)', 'Trade-in (70%)')}: <b>−{pv.credit.toLocaleString('tr-TR')} TL</b></div>
      <div className="sm">{L('Ödenecek fark', 'To pay')}: <b className="gold">{pv.pay.toLocaleString('tr-TR')} TL</b> • {L('bakiyen', 'balance')} {s.money.toLocaleString('tr-TR')}</div>
      <div className="sm mut">{L('Uygun yatırım değeri', 'Eligible investment')}: {pv.investedNow.toLocaleString('tr-TR')} TL</div>
      <div className="sm mut">{L('Kapasite', 'Capacity')}: {pv.capNow.toLocaleString('tr-TR')} → {pv.capNew.toLocaleString('tr-TR')} • {L('Genel seviye korunur', 'General level kept')}</div>
      <div className="sm mut">{L('Kalite', 'Quality')}: {pv.qualityNow} → {pv.qualityNew} • {L('Verim', 'Efficiency')} ×{pv.effNow} → ×{pv.effNew}</div>
      <div className="sm mut">{L('Tur bakım gideri', 'Upkeep / round')}: {pv.runNow.toLocaleString('tr-TR')} → {pv.runNew.toLocaleString('tr-TR')} TL</div>
      <div className="sm">{L('Taşınacak ekipman (ikinci kez değerlenmez)', 'Carried equipment (not valued twice)')}: <b>{pv.carry.length ? pv.carry.map((c) => `${c.id} ${c.level}`).join(', ') : '—'}</b></div>
      <div className="sm mut">{L('Sıfırlanacak (takas değerine dahil)', 'Reset (included in trade value)')}: {pv.reset.length ? pv.reset.map((c) => `${c.id} ${c.level}`).join(', ') : '—'}</div>
      {!pv.ok && <p className="sm" style={{ color: 'var(--red)' }}>{L(...(ERR[pv.err || ''] || ['Uygun değil', 'Not available']))}</p>}
      <div className="row2" style={{ gap: 8, marginTop: 8 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={() => setPick(null)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ minHeight: 44 }} disabled={!pv.ok || s.money < pv.pay} onClick={buy}>{L('Satın al', 'Buy')}</button></div></Modal>}
    <p className="sm mut">{L(`Toplam yatırım değerin: ${ensureStadInvested(s).toLocaleString('tr-TR')} TL`, `Your investment value: ${ensureStadInvested(s).toLocaleString('tr-TR')} TL`)}</p>
  </Page>;
}
const ensureStadInvested = (s: any) => (s.stad ? s.stad.invested : 0);
void ensureStad;
