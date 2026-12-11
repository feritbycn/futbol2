import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as K from '../game/cards';
import { Page } from './main';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const TN: Record<K.CardType, [string, string]> = { shot: ['Şut', 'Shot'], pass: ['Pas', 'Pass'], speed: ['Hız', 'Speed'], dribble: ['Top sürme', 'Dribbling'], defense: ['Savunma', 'Defending'], physical: ['Fizik', 'Strength'], stamina: ['Dayanıklılık', 'Stamina'], keeper: ['Kalecilik', 'Goalkeeping'], vision: ['Oyun görüşü', 'Vision'], finishing: ['Bitiricilik', 'Finishing'], freekick: ['Frikik', 'Free kick'], penalty: ['Penaltı', 'Penalty'], xp: ['XP', 'XP'] };
const QN: Record<K.Quality, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], premium: ['Premium', 'Premium'] };
const ERR: Record<string, [string, string]> = { cap: ['Günlük/haftalık sınıra ulaşıldı', 'Daily/weekly cap reached'], potential: ['Potansiyel sınırında', 'At potential limit'], maxed: ['Özellik zaten tavanda', 'Attribute maxed'], gk_only: ['Yalnız kaleciler', 'Goalkeepers only'], not_gk: ['Kaleciye uygun değil', 'Not for goalkeepers'], no_card: ['Kart yok', 'No card'], no_player: ['Oyuncu yok', 'No player'], loaned: ['Kiralık futbolcu güçlendirilemez', 'Loaned players cannot be upgraded'] };
/** Gelişim kartları: kullanmadan önce beklenen fark görünür; başarısız işlemde kart harcanmaz. */
export function CardsScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [pid, setPid] = useState(''); const [t, setT] = useState<K.CardType>('pass'); const [q, setQ] = useState<K.Quality>('bronze');
  const pl = [...s.players].sort((a, b) => b.ovr - a.ovr); const p = pl.find((x) => x.id === pid) || pl[0]; const pv = p ? K.preview(s, p.id, t, q) : null; const test = K.isTest(s);
  return <Page title={L('Gelişim kartları', 'Development cards')} back>
    {test && <div className="card sm" style={{ borderColor: '#e0a030' }}><b>TEST MODU</b> — {L('sınırlar kapalı; test kartları yalnız bu modda geçerlidir. Ayarlardan kapatabilirsin.', 'caps are off; test cards only work in this mode. Turn off in Settings.')}</div>}
    <div className="card sm">{L('Kart doğrudan +GEN vermez; özellik puanı verir (bronz +1, gümüş +2, altın +3, premium +5). Yaşa, potansiyele, günlük/haftalık sınıra ve azalan getiriye bağlıdır.', 'Cards give attribute points (+1/+2/+3/+5), not direct OVR; age, potential, daily/weekly caps and diminishing returns apply.')}</div>
    <div className="card"><label>{L('Futbolcu', 'Player')}</label><Select value={p?.id} onChange={(e) => setPid(e.target.value)}>{pl.map((x) => <option key={x.id} value={x.id}>{x.name} • {x.position} • {x.ovr}/{x.potential}</option>)}</Select>
      <label>{L('Kart', 'Card')}</label><div className="seg" style={{ flexWrap: 'wrap' }}>{K.CARD_TYPES.map((c) => <button key={c} className={t === c ? 'on' : ''} onClick={() => setT(c)}>{L(...TN[c])}</button>)}</div>
      <div className="seg" style={{ marginTop: 6 }}>{K.QUALITIES.map((c) => <button key={c} className={q === c ? 'on' : ''} onClick={() => setQ(c)}>{L(...QN[c])} ×{K.count(s, t, c)}</button>)}</div>
      {pv && <p className="sm" style={{ marginTop: 8 }}>{pv.ok ? (t === 'xp' ? `+${pv.xp} XP` : `${pv.attr}: ${pv.before} → ${pv.after}`) : L(...(ERR[pv.err || ''] || ['Kullanılamaz', 'Unavailable']))}</p>}
      <button className="btn full" disabled={!pv?.ok} onClick={() => { const r = mut((x: G.Save) => K.use(x, p!.id, t, q)); notify(r.ok ? L('Kart kullanıldı', 'Card used') : L(...(ERR[r.err || ''] || ['Kullanılamadı', 'Failed']))); }}>{L('Kartı kullan', 'Use card')}</button></div>
    <div className="card"><b>{L('Envanter', 'Inventory')}: {K.total(s)}</b>{test && <button className="btn sm sec" style={{ marginLeft: 8 }} onClick={() => { const r = mut((x: G.Save) => K.grantTest(x)); notify(r.ok ? L(`+${r.n} test kartı`, `+${r.n} test cards`) : '!'); }}>{L('Test kartı al', 'Get test cards')}</button>}
      {!test && <p className="sm mut">{L('Kartlar görev/ödül ve paketlerden gelir. Denemek için Ayarlar → TEST MODU.', 'Cards come from tasks/rewards and packs. To try: Settings → TEST MODE.')}</p>}</div>
  </Page>;
}
