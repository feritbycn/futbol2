import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api } from '../game/online';
import { countdownText } from './globalRank';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** V4.0.8 Aşama 53.3: ana sayfada kompakt haftalık sıralama kartı (gerçek sunucu zamanı; popup yok). */
export function RankCard() {
  const go = useStore((x) => x.go); const guest = !!(useStore((x) => x.save) as any)?.guest; const [wk, setWk] = useState<{ endsAt: number; serverNow: number; at: number } | null>(null); const [rank, setRank] = useState<number | null | undefined>(undefined); const [, tick] = useState(0);
  useEffect(() => { if (guest) return; void api('GET', '/api/rank/week').then((r) => { if (r.ok) setWk({ endsAt: (r.data as any).endsAt, serverNow: (r.data as any).serverNow, at: Date.now() }); }); void api('GET', '/api/rank/global?scope=user&cat=sport&period=wk&filter=global&page=1&size=1').then((r) => { if (r.ok) setRank((r.data as any)?.me?.rank ?? null); }); const i = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(i); }, [guest]);
  if (guest || !wk) return null; const remain = wk.endsAt - (wk.serverNow + (Date.now() - wk.at));
  return <button className="card" style={{ width: '100%', textAlign: 'left', minHeight: 44 }} onClick={() => go('globalRank')} aria-label={L('Haftalık sıralamayı görüntüle', 'View weekly ranking')}><small className="mut">{L('HAFTALIK SIRALAMA', 'WEEKLY RANKING')}</small><div className="row" style={{ gap: 10 }}><b className="sp">{rank ? L(`Senin sıran: #${rank}`, `Your rank: #${rank}`) : rank === null ? L('Sıralamaya henüz girmedin.', 'Not ranked yet.') : '…'}</b><span className="sm gold">{L('Kalan', 'Left')}: {countdownText(remain)}</span></div><small className="mut">{L('Sıralamayı Görüntüle', 'View ranking')} ›</small></button>;
}
