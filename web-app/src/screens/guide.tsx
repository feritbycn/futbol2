import React, { useEffect } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Gd from '../game/guide';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAMES: Record<string, [string, string, string, string]> = {
  club: ['Takım oluştur', 'Arma ve forma', 'Create team', 'Crest and kit'], lineup: ['İlk 11 seç', 'Kadronu oluştur', 'Pick your XI', 'Build your squad'], tactics: ['Taktik kur', 'Diziliş ve roller', 'Set tactics', 'Formation and roles'],
  match: ['İlk maç', 'Canlı maç ve sonuç', 'First match', 'Live match and result'], transfer: ['Transfer', 'Pazarı gez veya takip et', 'Transfer', 'Browse the market or watch a player'], calendar: ['Takvim', 'Kariyer takvimini aç', 'Calendar', 'Open the career calendar'],
  clan: ['Klan', 'Bir klana katıl veya kur', 'Clan', 'Join or create a clan'], store: ['Mağaza', 'Mağazaya göz at', 'Store', 'Look around the store'], backup: ['Güvenli kayıt', 'Kayıt merkezini aç', 'Safe save', 'Open the save center'],
};
const money = (n: number) => `${n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
function useSync() { const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); useEffect(() => { const r = mut((x: G.Save) => Gd.sync(x)); if (r && r.total > 0) notify(L(`Eğitim ödülü: ${money(r.total)}`, `Guide reward: ${money(r.total)}`)); }, []); }
/** Ana ekran kartı: atlanabilir; kaldığın adımı gösterir. */
export function GuideCard() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate); useSync();
  if (!s || !Gd.shouldPrompt(s)) return null; const v = Gd.view(s); const nx = v.next; const nm = nx ? NAMES[nx.id] : null;
  return <div className="card" role="region" aria-label={L('Menajer eğitimi', 'Manager guide')}><div className="row" style={{ gap: 8 }}><b>{L('Menajer eğitimi', 'Manager guide')}</b><span className="sp" /><span className="chip">{v.n}/{v.total}</span></div>
    {nm && <div className="sm">{L('Sırada', 'Next')}: <b>{L(nm[0], nm[2])}</b> — {L(nm[1], nm[3])}</div>}
    <div className="grid2" style={{ marginTop: 6 }}><button className="btn sec sm" onClick={() => mut((x: G.Save) => Gd.skip(x))}>{L('Şimdilik atla', 'Skip for now')}</button><button className="btn sm" onClick={() => go('guide')}>{L('Eğitime devam', 'Continue guide')}</button></div></div>;
}
export function GuideScreen() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), mut = useStore((x) => x.mutate); useSync(); const v = Gd.view(s);
  return <Page title={L('Menajer eğitimi', 'Manager guide')} back>
    <div className="card sm">{L('İsteğe bağlıdır; istediğin zaman atlayıp sonra buradan kaldığın yerden devam edebilirsin. İlerleme gerçek işlemlerinden gelir; her adım ödülü yalnızca bir kez verilir.', 'Optional. Skip any time and resume here later. Progress comes from real actions; each step reward is paid only once.')}
      <div style={{ marginTop: 6 }}><b>{v.n}/{v.total}</b> • {v.complete ? L('Tamamlandı: rozet kazanıldı', 'Done: badge earned') : v.skipped ? L('Atlandı — kaldığın yerden devam edebilirsin', 'Skipped — you can resume') : L('Devam ediyor', 'In progress')}</div></div>
    {v.steps.map((st) => { const nm = NAMES[st.id]; return <div key={st.id} className="card row" style={{ gap: 8, borderColor: st.next ? 'var(--gold,#e8b923)' : undefined }}><div className="sp"><b>{L(nm[0], nm[2])}</b><div className="sm mut">{L(nm[1], nm[3])} • {money(st.reward)}</div></div>
      {st.done ? <span className="chip">{L('Tamam', 'Done')}</span> : st.next ? <button className="btn sm" onClick={() => go(st.go)}>{L('Başla', 'Start')}</button> : <span className="chip">{L('Sırada', 'Queued')}</span>}</div>; })}
    {v.skipped && !v.complete && <button className="btn full" onClick={() => mut((x: G.Save) => Gd.reopen(x))}>{L('Eğitime devam', 'Continue guide')}</button>}
    {!v.skipped && !v.complete && <button className="btn sec full" onClick={() => mut((x: G.Save) => Gd.skip(x))}>{L('Şimdilik atla', 'Skip for now')}</button>}
  </Page>;
}
