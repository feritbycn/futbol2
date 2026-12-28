// V4.3.236: ortak "Savaş Performansı" kartı (Klan Genel Bakış + Savaş İstatistikleri). Sayılar sunucudaki gerçek savaş kayıtlarından gelir; oran ve grafik aynı sayılardan çizilir.
import React from 'react';
import { getLang } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(n || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
/** Galibiyet oranı, tek ondalık (Türkçe: %53,6). Savaş yoksa tire. */
export const pct1 = (w: number, n: number) => (n > 0 ? `%${(Math.round((w / n) * 1000) / 10).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')}` : '—');
/** Üç renkli çubuk: bölümler gerçek G/B/M sayılarına orantılı; toplam 100. */
export const parts = (w: number, d: number, l: number): [number, number, number] => { const n = w + d + l; return n > 0 ? [(w / n) * 100, (d / n) * 100, (l / n) * 100] : [0, 0, 0]; };
export function Nums({ items }: { items: { v: React.ReactNode; k: string; c?: string; sub?: React.ReactNode }[] }) { return <div className="ko-nums">{items.map((x) => <div key={x.k}><b className={x.c || ''}>{x.v}</b><small>{x.k}</small>{x.sub}</div>)}</div>; }
export function WarPerf({ w, d, l, note }: { w: number; d: number; l: number; note?: React.ReactNode }) {
  const n = w + d + l; const [a, b, c] = parts(w, d, l);
  return <section className="ko-c"><h4>{L('SAVAŞ PERFORMANSI', 'WAR PERFORMANCE')}{note && <span className="ko-hn">{note}</span>}</h4>
    <Nums items={[{ v: nf(n), k: L('Savaş', 'Wars') }, { v: nf(w), k: L('Galibiyet', 'Wins'), c: 'g' }, { v: nf(d), k: L('Beraberlik', 'Draws'), c: 'y' }, { v: nf(l), k: L('Mağlubiyet', 'Losses'), c: 'r' }, { v: pct1(w, n), k: L('Galibiyet oranı', 'Win rate'), c: 'g' }]} />
    <div className="ko-tri" role="img" aria-label={L(`Galibiyet %${Math.round(a)}, beraberlik %${Math.round(b)}, mağlubiyet %${Math.round(c)}`, `Wins ${Math.round(a)}%, draws ${Math.round(b)}%, losses ${Math.round(c)}%`)}>{n > 0 && <><i className="g" style={{ width: `${a}%` }} /><i className="y" style={{ width: `${b}%` }} /><i className="r" style={{ width: `${c}%` }} /></>}</div></section>;
}
