import * as G from '../game/state';
import * as W from '../game/wageReq';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const CAUSE: Record<W.Cause, [string, string]> = { topScorer: ['Gol kralı adayı', 'Top scorer'], performance: ['Yüksek performans', 'High performance'], offer: ['Başka kulüpten teklif', 'Offer from another club'] };
const TR: Record<W.Trait, [string, string]> = { ambitious: ['Hırslı', 'Ambitious'], loyal: ['Sadık', 'Loyal'], aggressive: ['Agresif', 'Aggressive'], professional: ['Profesyonel', 'Professional'] };
const ERR: Record<string, [string, string]> = { in_match: ['Aktif maçta yapılamaz.', 'Not during a match.'], below_current: ['Teklif mevcut maaşın altında.', 'Below current wage.'], no_more: ['Pazarlık hakkı bitti.', 'No more tries.'], already_postponed: ['Zaten ertelendi.', 'Already postponed.'] };
export function WageReqScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const w = W.wOf(s); const list = w.reqs.filter((r) => r.status === 'open');
  const run = (f: (x: G.Save) => any, ok: string) => { const r = mut((x: G.Save) => f(x)) as any; notify(r.ok ? (r.result === 'counter' ? `${L('Karşı teklif', 'Counter')}: ${r.salary}` : r.result === 'refused' ? L('Oyuncu reddetti', 'Player refused') : ok) : (ERR[r.err] ? L(...ERR[r.err]) : String(r.err))); };
  return <Page title={L('Maaş Talepleri', 'Wage Requests')} back>
    {!list.length && <div className="card muted">{L('Bekleyen talep yok. Otomatik yönetim talepleri asla kabul etmez; son tarihte talep süresi dolar.', 'No open requests. Auto-management never accepts; requests expire at the deadline.')}</div>}
    {list.map((r) => { const p = s.players.find((x) => x.id === r.pid); if (!p) return null; const ask = r.counter ?? r.ask; return <div key={r.id} className="card"><b>{p.name}</b> · {L(...TR[W.traitOf(p)])} · {L(...CAUSE[r.cause])}<div className="sm mut">{r.cur.toLocaleString()} → {ask.toLocaleString()} Altın/{L('hf', 'wk')} · {L('Son tarih', 'Deadline')}: {r.deadline > 900 ? L('sezon sonu', 'season end') : `${r.deadline}. ${L('hafta', 'round')}`} · {L('Liderlik', 'Leadership')} {W.leadership(p)}</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}><button className="btn sm" onClick={() => run((x) => W.accept(x, r.id), L('Kabul edildi', 'Accepted'))}>{L('Kabul', 'Accept')}</button>
        <button className="btn sm sec" onClick={() => run((x) => W.counter(x, r.id, Math.round((ask * 0.9) / 10) * 10), '')}>{L('Karşı teklif', 'Counter')}</button>
        <button className="btn sm sec" disabled={r.deadline > 900} onClick={() => run((x) => W.postpone(x, r.id), L('Sezon sonuna ertelendi', 'Postponed'))}>{L('Sezon sonuna ertele', 'Postpone')}</button>
        <button className="btn sm sec" onClick={() => run((x) => W.refuse(x, r.id), L('Reddedildi', 'Refused'))}>{L('Reddet', 'Refuse')}</button></div></div>; })}
    <h3>{L('Transfer sözü', 'Transfer promise')}</h3><div className="sm mut">{L('Söz verilen oyuncu sezon sonuna kadar satılmazsa moral ve yönetim güveni düşer.', 'Unkept promises hurt morale and trust.')}</div>
    {w.tprom.filter((t) => t.status === 'open').map((t) => <div key={t.id} className="card sm">{s.players.find((x) => x.id === t.pid)?.name}</div>)}
  </Page>;
}
