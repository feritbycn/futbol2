// V4.3.97 — GEÇİCİ yönetim testi: "Şampiyonluk Videosu Testi". Gerçek şampiyonluk oynatıcısının AYNISI kullanılır; hiçbir ödül, kupa, sıralama, istatistik ya da
// tek seferlik kutlama hakkı yazılmaz/harcanmaz (mode:'test' kayıt üretmez). Yetki SUNUCUDA denetlenir; üretimden önce kaldırmak için CHAMP_TEST_ENABLED=false (istemci) /
// CHAMP_TEST=off (sunucu ortam değişkeni) yeterlidir.
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { useStore } from '../game/store';
import * as CV from '../game/champVideo';
import { Page } from './main';
import { SeasonFinanceReport } from '../ui/SeasonFinanceReport';
import type { FinReport, FinGroup } from '../game/finReport';

/** ÖRNEK (sahte) finans raporu: yalnızca görünüm testi; kayda/kasaya/deftere hiçbir şey yazılmaz. */
function sampleReport(rank: 1 | 2 | 3, club: string): FinReport {
  const rw = rank === 1 ? 750000 : rank === 2 ? 640000 : 560000; const t = (round: number, amt: number, note: string, cat: string) => ({ round, amt, note, cat });
  const g = (id: string, rows: [number, number, string, string][]): FinGroup => ({ id, amt: rows.reduce((a, r) => a + r[1], 0), tx: rows.map((r) => t(...r)) });
  const inc = [g('league', [[34, rw, 'league', 'prize']]), g('cup', [[20, 120000, 'cup', 'prize'], [30, 90000, 'cup', 'prize']]), g('tickets', Array.from({ length: 17 }, (_, i) => [i * 2 + 1, 62000 + i * 900, 'ticket', 'tickets'] as [number, number, string, string])), g('sponsor', [[1, 45000, 'sponsor', 'sponsor'], [17, 38000, 'sponsor', 'sponsor']]), g('tv', [[34, 210000, 'tv', 'tv']]), g('sales', [[12, 480000, 'sale', 'sales']]), g('task', [[8, 25000, 'task', 'task']])];
  const exp = [g('contracts', [[34, 640000, 'renew', 'contracts'], [34, 310000, 'renew', 'contracts']]), g('maint', [[34, 180000, 'maint', 'maint']]), g('staff', [[34, 90000, 'staff', 'staff']]), g('buy', [[10, 520000, 'buy', 'transfer']]), g('train', [[34, 70000, 'train', 'train']]), g('upgrades', [[15, 300000, 'upgrade', 'stadium']])];
  const sum = (a: FinGroup[]) => a.reduce((x, y) => x + y.amt, 0); const income = sum(inc), expense = sum(exp), open = 1250000;
  return { v: 1, season: 1, club, rank, teams: 18, champion: rank === 1, played: 34, won: rank === 1 ? 26 : rank === 2 ? 22 : 19, drawn: rank === 1 ? 5 : 7, lost: rank === 1 ? 3 : rank === 2 ? 5 : 8, open, openEstimated: false, close: open + income - expense, income, expense, net: income - expense, unbooked: 0, inc, exp, commission: 24000, upcoming: { n: 7, total: rank === 1 ? 980000 : 760000 }, at: Date.now() };
}

export function ChampTestScreen() {
  const [fr, setFr] = useState<1 | 2 | 3 | null>(null);
  const tr = getLang() !== 'en'; const s = useStore((x) => x.save); const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { let live = true; if (!CV.CHAMP_TEST_ENABLED) { setOk(false); return; } void api('GET', '/api/roles/champ-test').then((r) => { if (live) setOk(!!r.ok && (r.data as any)?.ok === true); }); return () => { live = false; }; }, []);
  const go = (g: CV.CVGender) => { CV.play({ gender: g, club: String(s?.club?.name || ''), mode: 'test' }); }; // kayıt yazılmaz; bitince/atlanınca bu ekran kalır
  return <Page title={tr ? 'Şampiyonluk Videosu Testi' : 'Champion Video Test'} back>
    {ok === null && <div className="card sm mut">{tr ? 'Yetki sunucudan denetleniyor…' : 'Checking permission…'}</div>}
    {ok === false && <div className="card sm">{tr ? 'Bu bölüm yalnız yetkili yöneticiler içindir (veya kapatılmıştır).' : 'Administrators only (or disabled).'}</div>}
    {ok && <div className="card">
      <p className="sm mut">{tr ? 'Geçici test bölümü. Gerçek şampiyonluk ile aynı oynatıcıyı kullanır; ödül, kupa, istatistik, sıralama ya da tek seferlik kutlama hakkına dokunmaz. Sınırsız tekrar edilebilir. Kulüp adı olarak mevcut kulübün gösterilir:' : 'Temporary test. Uses the real player; never touches rewards, trophies, stats or the one-time entitlement. Shows your current club name:'} <b>{s?.club?.name}</b></p>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" style={{ minHeight: 48 }} onClick={() => go('M')}>{tr ? 'Erkek Şampiyonluk Testi' : 'Male Champion Test'}</button>
        <button className="btn" style={{ minHeight: 48 }} onClick={() => go('F')}>{tr ? 'Kadın Şampiyonluk Testi' : 'Female Champion Test'}</button>
      </div>
    </div>}
    {ok && <div className="card">
      <b>{tr ? 'Sezon Sonu Finans Raporu Testi' : 'Season Finance Report Test'}</b>
      <p className="sm mut">{tr ? 'Örnek (sahte) rakamlarla raporun görünümünü dener. Kasaya, deftere ya da gerçek rapor geçmişine hiçbir şey yazılmaz.' : 'Previews the report with sample numbers. Nothing is written to your balance, ledger or report history.'}</p>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>{([1, 2, 3] as const).map((n) => <button key={n} className="btn" style={{ minHeight: 48 }} onClick={() => setFr(n)}>{tr ? `${n}. Olunca Finans Raporu` : `Finance Report · ${n}.`}</button>)}</div>
    </div>}
    {fr && s && <SeasonFinanceReport rep={sampleReport(fr, String(s.club?.name || 'Kulüp'))} save={s} readOnly onClose={() => setFr(null)} />}
  </Page>;
}
