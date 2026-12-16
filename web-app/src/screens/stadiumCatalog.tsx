import React, { useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import type { Save } from '../game/state';
import { Modal } from '../ui/common';
import { modelOf, previewBuy, buyModel, ensureStad, lookOf, setLook, LOOK_COLORS, CHOREOS, DEFAULT_LOOK, type StadLook } from '../game/stadium';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)} M` : n >= 1000 ? `${Math.round(n / 1000)} B` : String(n)) + ' $';
const ERR: Record<string, [string, string]> = { 'transfer.noMoney': ['Yetersiz bakiye', 'Insufficient funds'], already_owned: ['Bu modele zaten sahipsin', 'You already own this model'], match_active: ['Maç sürerken değiştirilemez', 'Not during a match'], job_exists: ['Süren stadyum işi bitmeden takas yapılamaz', 'Finish running stadium jobs first'], unknown_model: ['Bilinmeyen model', 'Unknown model'] };

/** Her model için ÖZGÜN, kapasiteye göre üretilen SVG: tribün halkası sayısı, çatı, ışık direkleri ve yıldız modele göre değişir (paket varlıkları kopyalanmadı). */
export function StadiumArt({ idx, w = 160, look, name }: { idx: number; w?: number; look?: StadLook; name?: string }) {
  const rings = 1 + Math.floor(idx / 3), rx = 52 + idx * 3, hue = 130 + idx * 14, lights = idx >= 3 ? 4 : idx >= 1 ? 2 : 0, roof = idx >= 5;
  return <svg viewBox="0 0 160 100" width={w} role="img" aria-label={`model ${idx + 1}`} style={{ borderRadius: 10, background: 'linear-gradient(#0b1626,#14304d)' }}>
    <ellipse cx="80" cy="74" rx={rx + 10} ry="22" fill={`hsl(${hue} 30% 22%)`} />
    {Array.from({ length: rings }, (_, i) => <ellipse key={i} cx="80" cy={70 - i * 7} rx={rx - i * 4} ry={20 - i * 2} fill="none" stroke={look ? look.tribune : `hsl(${hue} 45% ${42 + i * 8}%)`} strokeOpacity={look ? 1 - i * 0.15 : 1} strokeWidth={5} />)}
    {look && Array.from({ length: rings }, (_, i) => <ellipse key={`s${i}`} cx="80" cy={70 - i * 7} rx={rx - i * 4} ry={20 - i * 2} fill="none" stroke={look.seat} strokeWidth={1.4} strokeDasharray="1.2 2.2" />)}
    {look && look.choreo !== 'none' && <g data-choreo={look.choreo} opacity=".85">{Array.from({ length: 14 }, (_, i) => { const ang = (i / 14) * Math.PI * 2; const x = 80 + Math.cos(ang) * (rx + 2), y = 70 + Math.sin(ang) * 21; return look.choreo === 'wave' ? <circle key={i} cx={x} cy={y} r={2 + (i % 3)} fill={look.seat} /> : look.choreo === 'checker' ? <rect key={i} x={x - 2} y={y - 2} width={4} height={4} fill={i % 2 ? look.seat : look.tribune} /> : look.choreo === 'flag' ? <path key={i} d={`M${x} ${y} l0 -6 l5 2 l-5 2`} fill={i % 2 ? '#e5484d' : '#fff'} /> : <rect key={i} x={x - 1} y={y - 3} width={2} height={6} fill={look.seat} />; })}</g>}
    {look && look.led && <g><rect x="40" y="84" width="80" height="9" rx="2" fill="#05080f" stroke="#38bdf8" strokeWidth=".6" /><text x="80" y="91" fontSize="6" textAnchor="middle" fill="#7dd3fc" fontFamily="monospace">{look.led}</text></g>}
    {name && <text x="154" y="96" fontSize="5" textAnchor="end" fill="#cbd5e1">{name}</text>}
    <ellipse cx="80" cy="72" rx={rx - 14} ry="11" fill={`hsl(${hue} 55% 32%)`} /><ellipse cx="80" cy="72" rx={rx - 14} ry="11" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" /><line x1="80" y1="61" x2="80" y2="83" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" />
    {roof && <path d={`M${80 - rx - 4} ${58 - rings * 3} Q80 ${28 - idx} ${80 + rx + 4} ${58 - rings * 3}`} fill="none" stroke="#9fb6d3" strokeWidth="3" strokeLinecap="round" />}
    {Array.from({ length: lights }, (_, i) => { const x = 80 + (i % 2 ? 1 : -1) * (rx + 6 + (i > 1 ? 8 : 0)); return <g key={i}><line x1={x} y1="72" x2={x} y2="30" stroke="#cbd5e1" strokeWidth="1.4" /><circle cx={x} cy="29" r="3" fill="#ffe08a" /></g>; })}
    {Array.from({ length: Math.min(5, S.STADIUM_MODELS[idx].stars) }, (_, i) => <text key={i} x={6 + i * 9} y="12" fontSize="9" fill="#f5c542">★</text>)}
  </svg>;
}

function LookEditor() {
  const s = useStore((x) => x.save as Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const lk = lookOf(s); const [nm, setNm] = useState(s.club.stadiumName || ''); const [led, setLed] = useState(lk.led);
  const apply = (p: any) => { const r = mut((x: any) => setLook(x, p)); notify(r?.ok ? L('Görünüm kaydedildi', 'Look saved') : L('Geçersiz değer', 'Invalid value')); };
  const idx = Math.max(0, S.STADIUM_MODELS.findIndex((m) => m.id === modelOf(s)));
  const sw = (key: 'tribune' | 'seat') => <div className="row2" style={{ gap: 4, flexWrap: 'wrap' }}>{LOOK_COLORS.map((c) => <button key={c} aria-label={c} onClick={() => apply({ [key]: c })} style={{ width: 32, height: 32, borderRadius: 16, background: c, border: lk[key] === c ? '3px solid var(--gold)' : '1px solid #888' }} />)}</div>;
  return <div className="card"><h3>{L('Görünüm', 'Look')}</h3><StadiumArt idx={idx} w={220} look={lk} name={s.club.stadiumName} />
    <div className="sm" style={{ marginTop: 8 }}>{L('Stadyum adı', 'Stadium name')}</div><div className="row2" style={{ gap: 6 }}><input value={nm} maxLength={24} onChange={(e) => setNm(e.target.value)} /><button className="btn sm" style={{ minHeight: 44 }} onClick={() => apply({ name: nm })}>{L('Kaydet', 'Save')}</button></div>
    <div className="sm">{L('Tribün rengi', 'Tribune')}</div>{sw('tribune')}<div className="sm">{L('Koltuk rengi', 'Seats')}</div>{sw('seat')}
    <div className="sm">{L('LED ekran yazısı', 'LED text')}</div><div className="row2" style={{ gap: 6 }}><input value={led} maxLength={16} onChange={(e) => setLed(e.target.value)} /><button className="btn sm" style={{ minHeight: 44 }} onClick={() => apply({ led })}>{L('Kaydet', 'Save')}</button></div>
    <div className="sm">{L('Koreografi', 'Choreography')}</div><div className="row2" style={{ gap: 4, flexWrap: 'wrap' }}>{CHOREOS.map((c) => <button key={c} className={`btn sm ${lk.choreo === c ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => apply({ choreo: c })}>{c}</button>)}</div>
    <button className="btn sm sec" style={{ minHeight: 44, marginTop: 6 }} onClick={() => apply({ ...DEFAULT_LOOK, name: s.club.stadiumName || 'Arena' })}>{L('Varsayılana dön', 'Reset')}</button><p className="sm mut">{L('Görünüm kişiseldir; spor avantajı sağlamaz.', 'Cosmetic only; no sporting advantage.')}</p></div>;
}
export function StadiumCatalog() {
  const s = useStore((x) => x.save as Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const cur = modelOf(s); const [pick, setPick] = useState<string | null>(null); const lvl = s.stadiumStage;
  const pv = pick ? previewBuy(s, pick) : null;
  const buy = () => { if (!pick) return; const r = mut((x: any) => buyModel(x, pick)); setPick(null); notify(r?.ok ? L('Stadyum modeli değişti', 'Stadium model changed') : L(...(ERR[r?.err] || ['İşlem başarısız', 'Failed']))); };
  return <Page title={L('Stadyum kataloğu', 'Stadium catalogue')} back>
    <LookEditor />
    <div className="card sm mut">{L(`Genel seviye ${lvl.toLocaleString('tr-TR')} (sınırsız). Model, kalite yıldızı ve genel seviye ayrıdır; üst model aynı seviyede daha verimlidir. Takasta eski yatırımının %70'i sayılır.`, `General level ${lvl} (unbounded). Model, quality stars and level are separate; higher models are more efficient. Trade-in counts 70% of your investment.`)}</div>
    {S.STADIUM_MODELS.map((m, i) => { const mine = m.id === cur; const cap = S.capacityOfModel(m.id, lvl); const eff = S.efficiencyAt(m, lvl);
      return <div className="card" key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center', borderColor: mine ? 'var(--gold)' : undefined }}>
        <StadiumArt idx={i} w={110} />
        <div className="sp"><b>{m.name} {L('Stadyumu', 'Stadium')}</b><div className="sm mut">{m.capacity.toLocaleString('tr-TR')} {L('kapasite', 'capacity')} • {'★'.repeat(m.stars)}{'☆'.repeat(5 - m.stars)}</div>
          <div className="sm mut">{L('Seviyende', 'At your level')}: {cap.toLocaleString('tr-TR')} • {L('verim', 'eff.')} ×{eff}</div><div className="sm"><b className="gold">{m.price === 0 ? L('Ücretsiz', 'Free') : fmt(m.price)}</b></div></div>
        {mine ? <span className="tag">{L('Mevcut', 'Current')}</span> : <button className="btn sm" style={{ minHeight: 44 }} onClick={() => setPick(m.id)}>{L('İncele', 'Review')}</button>}</div>; })}
    {pv && <Modal onClose={() => setPick(null)}>
      <h3>{pv.model.name} {L('Stadyumu', 'Stadium')}</h3>
      <div className="sm">{L('Fiyat', 'Price')}: <b>{pv.price.toLocaleString('tr-TR')} Altın</b></div><div className="sm">{L('Takas değeri (%70)', 'Trade-in (70%)')}: <b>−{pv.credit.toLocaleString('tr-TR')} Altın</b></div>
      <div className="sm">{L('Ödenecek fark', 'To pay')}: <b className="gold">{pv.pay.toLocaleString('tr-TR')} Altın</b> • {L('bakiyen', 'balance')} {s.money.toLocaleString('tr-TR')}</div>
      <div className="sm mut">{L('Uygun yatırım değeri', 'Eligible investment')}: {pv.investedNow.toLocaleString('tr-TR')} Altın</div>
      <div className="sm mut">{L('Kapasite', 'Capacity')}: {pv.capNow.toLocaleString('tr-TR')} → {pv.capNew.toLocaleString('tr-TR')} • {L('Genel seviye korunur', 'General level kept')}</div>
      <div className="sm mut">{L('Kalite', 'Quality')}: {pv.qualityNow} → {pv.qualityNew} • {L('Verim', 'Efficiency')} ×{pv.effNow} → ×{pv.effNew}</div>
      <div className="sm mut">{L('Tur bakım gideri', 'Upkeep / round')}: {pv.runNow.toLocaleString('tr-TR')} → {pv.runNew.toLocaleString('tr-TR')} Altın</div>
      <div className="sm">{L('Taşınacak ekipman (ikinci kez değerlenmez)', 'Carried equipment (not valued twice)')}: <b>{pv.carry.length ? pv.carry.map((c) => `${c.id} ${c.level}`).join(', ') : '—'}</b></div>
      <div className="sm mut">{L('Sıfırlanacak (takas değerine dahil)', 'Reset (included in trade value)')}: {pv.reset.length ? pv.reset.map((c) => `${c.id} ${c.level}`).join(', ') : '—'}</div>
      {!pv.ok && <p className="sm" style={{ color: 'var(--red)' }}>{L(...(ERR[pv.err || ''] || ['Uygun değil', 'Not available']))}</p>}
      <div className="row2" style={{ gap: 8, marginTop: 8 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={() => setPick(null)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ minHeight: 44 }} disabled={!pv.ok || s.money < pv.pay} onClick={buy}>{L('Satın al', 'Buy')}</button></div></Modal>}
    <p className="sm mut">{L(`Toplam yatırım değerin: ${ensureStadInvested(s).toLocaleString('tr-TR')} Altın`, `Your investment value: ${ensureStadInvested(s).toLocaleString('tr-TR')} Altın`)}</p>
  </Page>;
}
const ensureStadInvested = (s: any) => (s.stad ? s.stad.invested : 0);
void ensureStad;
